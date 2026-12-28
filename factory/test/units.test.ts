import assert from "node:assert/strict";
import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { claudeAgent, claudeArgs } from "../src/agent.ts";
import { pathProblem } from "../src/checks.ts";
import { duration, sizeOf } from "../src/metrics.ts";
import { gateEnv, hostEnv, runCommand, stationEnv } from "../src/process.ts";
import { pullRequestBody } from "../src/pull-request.ts";
import { criteriaOf, readyIssues, refusal, standing } from "../src/queue.ts";
import { criteriaProblem, mustFix, readBuild, readReview } from "../src/reports.ts";
import { newState, pathsFor, readState, saveState, takeLock } from "../src/state.ts";
import { config, issue } from "./helpers.ts";

test("an issue is ready only when every blocker is closed", () => {
  const waiting = issue({ blockedBy: [{ number: 1, open: false }, { number: 2, open: true }] });
  assert.deepEqual(standing(config, waiting, []), { kind: "blocked", by: [2] });
  assert.equal(standing(config, issue({ blockedBy: [{ number: 1, open: false }] }), []).kind, "ready");
});

test("issues by strangers, in review or needing a person are not ready", () => {
  const open = { number: 9, url: "u", branch: "factory/issue-7", state: "OPEN" as const };
  assert.equal(standing(config, issue({ author: "stranger" }), []).kind, "untrusted");
  assert.equal(standing(config, issue({}), [open]).kind, "in-review");
  assert.equal(standing(config, issue({}), [{ ...open, state: "CLOSED" }]).kind, "ready");
  assert.equal(standing(config, issue({ labels: ["needs-person"] }), []).kind, "person");
});

test("ready issues come lowest number first", () => {
  assert.deepEqual(readyIssues(config, [issue({ number: 5 }), issue({ number: 2 }), issue({ number: 3, open: false })], []).map((i) => i.number), [2, 5]);
});

test("assist allows a needs-person issue but never a blocked or untrusted one", () => {
  const person = issue({ labels: ["needs-person"] });
  assert.match(refusal(config, person, [], false) ?? "", /--assist/);
  assert.equal(refusal(config, person, [], true), undefined);
  assert.match(refusal(config, issue({ labels: ["needs-person"], blockedBy: [{ number: 1, open: true }] }), [], true) ?? "", /#1/);
  assert.match(refusal(config, issue({ author: "stranger" }), [], true) ?? "", /trusted/);
});

test("criteria are read from the checklist", () => {
  assert.deepEqual(criteriaOf("intro\n- [ ] First `a`\n- [x] Second\n- plain"), ["First `a`", "Second"]);
});

test("protected paths, secrets and node_modules are rejected", () => {
  for (const path of ["factory/src/run.ts", "docs/PLAN.md", "apps/api/.env", ".env.production", "key.pem", "a/node_modules/b.js"]) {
    assert.ok(pathProblem(config, [path]), path);
  }
  assert.equal(pathProblem(config, ["apps/api/.env.example", "docs/PLAN.md.txt", "apps/factory/a.ts"]), undefined);
});

test("malformed reports are refused", () => {
  assert.equal(readBuild({ status: "done", summary: "s", question: "" }), undefined);
  assert.equal(readBuild({ status: "maybe", summary: "s", question: "", criteria: [] }), undefined);
  assert.equal(readReview({ summary: "s", findings: [{ severity: "must_fix" }], criteria: [] }), undefined);
  assert.equal(readReview(null), undefined);
});

test("a report must cover every criterion, and unmet ones must be fixed", () => {
  const unmet = { criterion: "A", verdict: "unmet" as const, evidence: "e" };
  assert.match(criteriaProblem(["A", "B"], [unmet]) ?? "", /- B/);
  assert.equal(mustFix({ summary: "", findings: [], criteria: [unmet] }).length, 1);
});

test("stations and checks do not receive the owner's tokens", () => {
  const source = { PATH: "/bin", GITHUB_TOKEN: "x", GH_TOKEN: "x", AWS_SECRET_ACCESS_KEY: "x", ANTHROPIC_API_KEY: "k" };
  const station = stationEnv(source);
  assert.deepEqual([station.GITHUB_TOKEN, station.GH_TOKEN, station.AWS_SECRET_ACCESS_KEY], [undefined, undefined, undefined]);
  assert.equal(station.ANTHROPIC_API_KEY, "k");
  assert.equal(gateEnv(source).ANTHROPIC_API_KEY, undefined);
  assert.equal(hostEnv(source).GITHUB_TOKEN, undefined);
});

test("the reviewer gets no editing tools", () => {
  const args = claudeArgs(config, "opus", {}, true);
  assert.equal(args[args.indexOf("--tools") + 1], "Read,Glob,Grep,Bash");
  assert.ok(args[args.indexOf("--disallowedTools") + 1].includes("Bash(git push:*)"));
});

test("Claude Code's stream is read, and a missing report is an error", async () => {
  const folder = mkdtempSync(join(tmpdir(), "factory-agent-"));
  const fake = (name: string, lines: object[]): string => {
    const path = join(folder, name);
    writeFileSync(path, `#!/bin/sh\ncat > /dev/null\ncat <<'END'\n${lines.map((line) => JSON.stringify(line)).join("\n")}\nEND\n`, { mode: 0o755 });
    return path;
  };
  const seen: string[] = [];
  const job = { station: "build" as const, model: "m", prompt: "p", cwd: folder, schema: {}, readOnly: false, onActivity: (text: string) => void seen.push(text) };
  const good = fake("good", [
    { type: "assistant", message: { content: [{ type: "tool_use", name: "Read", input: { file_path: "a.ts" } }] } },
    { total_cost_usd: 0.5, modelUsage: { a: { inputTokens: 1, cacheReadInputTokens: 20, cacheCreationInputTokens: 300, outputTokens: 4 }, b: { inputTokens: 1000, outputTokens: 5 } }, type: "result", is_error: false, structured_output: { a: 1 } },
  ]);
  assert.deepEqual(await claudeAgent(config, good)(job), { ok: true, output: { a: 1 }, usage: { tokensIn: 1321, tokensOut: 9, costUsd: 0.5 } });
  assert.deepEqual(seen, ["Read a.ts"]);
  assert.equal((await claudeAgent(config, fake("limit", [{ type: "result", is_error: true, result: "limit reached" }]))(job)).ok, false);
  assert.equal((await claudeAgent(config, fake("silent", []))(job)).ok, false);
  assert.equal((await claudeAgent(config, join(folder, "absent"))(job)).ok, false);
});

test("commands report their exit code and are stopped at the time limit", async () => {
  assert.equal((await runCommand("echo out; exit 3", tmpdir(), 1)).code, 3);
  const slow = await runCommand("sleep 30", tmpdir(), 0.005);
  assert.equal(slow.code, 124);
});

test("only one run holds the lock, and a dead run's lock is replaced", () => {
  const root = mkdtempSync(join(tmpdir(), "factory-lock-"));
  const paths = pathsFor(root, { ...config, workDir: "work" }, 1);
  const release = takeLock(paths);
  assert.throws(() => takeLock(paths), /Another factory run/);
  release();
  assert.equal(existsSync(paths.lock), false);
  writeFileSync(paths.lock, "99999999");
  takeLock(paths)();
});

test("the pull request closes the issue unless a person is still needed, and mentions nobody", () => {
  const state = { ...newState(7, false, "s"), summaries: ["Uses @types/node"], criteria: [{ criterion: "A", verdict: "not_verified" as const, evidence: "phone" }] };
  const metrics = { jobs: [], checks: [], size: sizeOf("") };
  const body = pullRequestBody(config, issue({}), state, metrics);
  assert.match(body, /^Closes #7/);
  assert.match(body, /Check by hand/);
  assert.doesNotMatch(body, /@types/);
  assert.match(pullRequestBody(config, issue({}), { ...state, assist: true }, metrics), /^Refs #7/);
});

test("changed lines are split into code, tests and the rest", () => {
  const size = sizeOf("3\t1\tapps/api/src/a.ts\0" + "5\t0\tapps/api/src/a.test.ts\0" + "900\t2\tpnpm-lock.yaml\0" + "-\t-\tapps/mobile/assets/icon.png\0");
  assert.deepEqual(size.code, { files: 1, added: 3, removed: 1 });
  assert.deepEqual(size.tests, { files: 1, added: 5, removed: 0 });
  assert.deepEqual(size.other, { files: 2, added: 900, removed: 2 });
});

test("times are easy to read", () => {
  assert.deepEqual([1.234, 42.4, 59.7, 299, 3720].map(duration), ["1.2s", "42s", "60s", "4m 59s", "1h 2m"]);
});

test("a run saved before metrics existed keeps its total cost", () => {
  const paths = pathsFor(mkdtempSync(join(tmpdir(), "factory-state-")), { ...config, workDir: "work" }, 1);
  const { jobs: _, ...old } = newState(1, false, "s");
  saveState(paths, { ...old, costUsd: 1.09 } as never);
  assert.deepEqual(readState(paths)?.jobs.map((job) => [job.step, job.costUsd, job.seconds]), [["Earlier jobs", 1.09, null]]);
});
