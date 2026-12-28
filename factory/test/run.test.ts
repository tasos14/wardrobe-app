import assert from "node:assert/strict";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { git } from "../src/git.ts";
import { runIssue } from "../src/run.ts";
import { readState, saveState } from "../src/state.ts";
import { built, finding, issue, reviewed, world, write } from "./helpers.ts";

const request = { issue: issue({}), assist: false };
const BRANCH = "factory/issue-7";

test("a clean build and review becomes a pull request, leaving main and the owner's checkout alone", async () => {
  const w = world([(job) => { write(job, "a.txt"); return built(); }, () => reviewed()]);
  const outcome = await runIssue(w.deps, request);
  assert.deepEqual(outcome, { kind: "done", url: "https://example.test/pull/1", draft: false });
  assert.deepEqual(w.remoteFiles(BRANCH), ["a.txt", "start.txt"]);
  assert.deepEqual(w.remoteFiles("main"), ["start.txt"]);
  assert.equal(git(w.root, "branch", "--show-current"), "main");
  assert.equal(git(w.root, "status", "--porcelain"), "");
  assert.equal(git(w.remote, "log", "-1", "--format=%ae", BRANCH), w.deps.config.commitAuthor.email);
});

test("a failing check is handed back with its output, on the stronger model", async () => {
  const w = world([
    (job) => { write(job, "broken.txt"); return built(); },
    (job) => { rmSync(join(job.cwd, "broken.txt")); write(job, "a.txt"); return built(); },
    () => reviewed(),
  ]);
  assert.equal((await runIssue(w.deps, request)).kind, "done");
  assert.match(w.jobs[1].prompt, /failed with exit code 1/);
  assert.deepEqual(w.jobs.map((job) => job.model), ["sonnet", "opus", "opus"]);
});

test("claims are not trusted: no changes, unmet criteria and protected files are all rejected", async () => {
  const w = world([
    () => built(),
    (job) => { write(job, "a.txt"); return built({ criteria: [{ criterion: "It works", verdict: "unmet", evidence: "no" }] }); },
    (job) => { write(job, ".nvmrc"); return built(); },
  ]);
  const outcome = await runIssue(w.deps, request);
  assert.equal(outcome.kind, "halt");
  assert.match(w.jobs[1].prompt, /No files were changed/);
  assert.match(w.jobs[2].prompt, /still unmet/);
  assert.match(outcome.kind === "halt" ? outcome.why : "", /protected paths/);
  assert.equal(w.opened.length, 0);
});

test("a commit made by the agent is folded into the factory's own commit", async () => {
  const w = world([
    (job) => {
      write(job, "a.txt");
      git(job.cwd, "add", "-A");
      git(job.cwd, "-c", "user.name=A", "-c", "user.email=a@example.com", "commit", "--quiet", "-m", "mine");
      return built();
    },
    () => reviewed(),
  ]);
  assert.equal((await runIssue(w.deps, request)).kind, "done");
  assert.equal(git(w.remote, "rev-list", "--count", `main..${BRANCH}`), "1");
});

test("review findings are fixed and reviewed again", async () => {
  const w = world([
    (job) => { write(job, "a.txt"); return built(); },
    () => reviewed([finding]),
    (job) => { write(job, "a.txt", "fixed\n"); return built({ summary: "Fixed it." }); },
    () => reviewed(),
  ]);
  const outcome = await runIssue(w.deps, request);
  assert.equal(outcome.kind === "done" && outcome.draft, false);
  assert.match(w.jobs[2].prompt, /Wrong/);
  assert.match(w.opened[0].body, /Fixed it\./);
});

test("findings left after the last round make a draft that lists them", async () => {
  const fix = () => built();
  const w = world([(job) => { write(job, "a.txt"); return built(); }, () => reviewed([finding]), fix, () => reviewed([finding]), fix, () => reviewed([finding])]);
  const outcome = await runIssue(w.deps, request);
  assert.equal(outcome.kind === "done" && outcome.draft, true);
  assert.equal(w.opened[0].draft, true);
  assert.match(w.opened[0].body, /Unresolved review findings/);
});

test("files the reviewer changes are discarded", async () => {
  const w = world([(job) => { write(job, "a.txt"); return built(); }, (job) => { write(job, "a.txt", "tampered\n"); write(job, "extra.txt"); return reviewed(); }]);
  assert.equal((await runIssue(w.deps, request)).kind, "done");
  assert.deepEqual(w.remoteFiles(BRANCH), ["a.txt", "start.txt"]);
  assert.equal(git(w.remote, "show", `${BRANCH}:a.txt`), "x");
});

test("a question waits for the owner's answer, then the run continues", async () => {
  const w = world([
    (job) => { write(job, "half.txt"); return built({ status: "blocked", question: "Which one?" }); },
    (job) => { write(job, "a.txt"); return built(); },
    () => reviewed(),
  ]);
  assert.deepEqual(await runIssue(w.deps, request), { kind: "question", question: "Which one?" });
  assert.equal((await runIssue(w.deps, request)).kind, "question");
  assert.equal(w.jobs.length, 1);
  assert.equal((await runIssue(w.deps, { ...request, answer: "The first" })).kind, "done");
  assert.match(w.jobs[1].prompt, /Which one\? Answer: The first/);
  assert.ok(w.remoteFiles(BRANCH).includes("half.txt"));
});

test("a run stopped by a usage limit continues at the same station", async () => {
  const w = world([(job) => { write(job, "a.txt"); return built(); }, () => undefined, () => reviewed()]);
  assert.equal((await runIssue(w.deps, request)).kind, "halt");
  assert.equal((await runIssue(w.deps, request)).kind, "done");
  assert.deepEqual(w.jobs.map((job) => job.station), ["build", "review", "review"]);
  assert.match(w.opened[0].body, /Total cost: at least \$2\.00/);
  assert.match(w.opened[0].body, /\| Review, round 1 \| opus \| failed \|.*unknown \|/);
});

test("the pull request shows what each job cost, the size of the change and the check times", async () => {
  const w = world([
    (job) => { write(job, "broken.txt"); return built(); },
    (job) => { rmSync(join(job.cwd, "broken.txt")); write(job, "a.ts", "1\n2\n"); write(job, "a.test.ts"); return built(); },
    () => reviewed(),
  ]);
  await runIssue(w.deps, request);
  const { body } = w.opened[0];
  assert.match(body, /Total cost: \$3\.00/);
  assert.match(body, /\| Build, attempt 1 \| sonnet \| rejected \| [\d.]+s \| 1,000 \| 10 \| \$1\.00 \|/);
  assert.match(body, /\| Build, attempt 2 \| opus \| accepted \|/);
  assert.match(body, /\| Review, round 1 \| opus \| nothing to fix \|/);
  assert.match(body, /\*\*3 jobs\*\* \| .* \| \*\*3,000\*\* \| \*\*30\*\* \| \*\*\$3\.00\*\* \|/);
  assert.match(body, /\| Code \| 1 \| \+2 \| -0 \|/);
  assert.match(body, /\| Tests \| 1 \| \+1 \| -0 \|/);
  assert.match(body, /\| `test ! -f broken\.txt` \| [\d.]+s \|/);
});

test("a job stopped before it reports still counts, with an unknown cost", async () => {
  const w = world([() => { throw new Error("killed"); }]);
  await assert.rejects(runIssue(w.deps, request));
  const saved = readState(w.deps.paths);
  assert.deepEqual(saved?.jobs.map((job) => [job.result, job.costUsd]), [["interrupted", null]]);
});

test("changes merged meanwhile are brought in before the pull request", async () => {
  const w = world([(job) => { write(job, "a.txt"); return built(); }, () => { w.commitToMain("other.txt", "y\n"); return reviewed(); }]);
  assert.equal((await runIssue(w.deps, request)).kind, "done");
  assert.deepEqual(w.remoteFiles(BRANCH), ["a.txt", "other.txt", "start.txt"]);
});

test("a conflict with main halts without pushing or damaging the work", async () => {
  const w = world([(job) => { write(job, "a.txt"); return built(); }, () => { w.commitToMain("a.txt", "different\n"); return reviewed(); }]);
  const outcome = await runIssue(w.deps, request);
  assert.match(outcome.kind === "halt" ? outcome.why : "", /conflicts with main/);
  assert.equal(w.opened.length, 0);
  assert.equal(git(w.deps.paths.worktree, "show", "HEAD:a.txt"), "x");
  assert.equal(git(w.deps.paths.worktree, "status", "--porcelain"), "");
});

test("a revision updates the same pull request", async () => {
  const w = world([
    (job) => { write(job, "a.txt"); return built(); }, () => reviewed(),
    (job) => { write(job, "b.txt"); return built(); }, () => reviewed(),
  ]);
  await runIssue(w.deps, request);
  const state = readState(w.deps.paths);
  assert.ok(state);
  saveState(w.deps.paths, { ...state, stage: "fix", rounds: 0, findings: [finding] });
  assert.equal((await runIssue(w.deps, request)).kind, "done");
  assert.equal(w.opened.length, 1);
  assert.deepEqual(w.updated.map((update) => update.number), [1]);
  assert.match(w.updated[0].body, /Total cost: \$4\.00/);
  assert.ok(w.remoteFiles(BRANCH).includes("b.txt"));
  assert.ok(existsSync(w.deps.paths.state));
});
