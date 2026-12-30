import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { git } from "../src/git.ts";
import { pathsFor } from "../src/state.ts";
import type { RunDeps } from "../src/run.ts";
import type { Agent, Config, Finding, Issue, PullRequest, StationJob, Verdict } from "../src/types.ts";

export const config: Config = { ...JSON.parse(readFileSync(new URL("../config.json", import.meta.url), "utf8")), workDir: "../work" };

export const issue = (over: Partial<Issue>): Issue => ({
  number: 7, title: "Add a thing", body: "- [ ] It works", open: true, author: "tasos14", labels: [], blockedBy: [], ...over,
});

const criteria = (verdict: Verdict) => [{ criterion: "It works", verdict, evidence: "ran it" }];

export const built = (over: object = {}) => ({ status: "done", summary: "Built it.", question: "", criteria: criteria("met"), ...over });
export const reviewed = (findings: Finding[] = [], verdict: Verdict = "met") => ({ summary: "Read it.", findings, criteria: criteria(verdict) });
export const finding: Finding = { severity: "must_fix", where: "a.txt:1", problem: "Wrong", evidence: "ran it" };

export type Step = (job: StationJob) => unknown;

export function world(steps: Step[], gate = "test ! -f broken.txt") {
  const base = mkdtempSync(join(tmpdir(), "factory-run-"));
  const remote = join(base, "remote.git");
  const root = join(base, "root");
  git(base, "init", "--quiet", "--bare", "-b", "main", remote);
  git(base, "clone", "--quiet", remote, root);
  const commitToMain = (name: string, content: string) => {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), content);
    git(root, "add", "-A");
    git(root, "-c", "user.name=T", "-c", "user.email=t@example.com", "commit", "--quiet", "-m", name);
    git(root, "push", "--quiet", "origin", "HEAD:main");
  };
  git(root, "checkout", "--quiet", "-B", "main");
  commitToMain("start.txt", "start\n");

  const settings: Config = { ...config, gate: [gate] };
  const jobs: StationJob[] = [];
  const agent: Agent = async (job) => {
    jobs.push(job);
    const step = steps.shift();
    if (!step) throw new Error(`unexpected ${job.station} station`);
    const output = step(job);
    return output === undefined ? { ok: false, error: "usage limit reached", usage: { tokensIn: null, tokensOut: null, costUsd: null } } : { ok: true, output, usage: { tokensIn: 1000, tokensOut: 10, costUsd: 1 } };
  };
  const opened: { branch: string; title: string; body: string; draft: boolean }[] = [];
  const updated: { number: number; body: string }[] = [];
  const pullRequests: PullRequest[] = [];
  const deps: RunDeps = {
    root,
    config: settings,
    paths: pathsFor(root, settings, 7),
    agent,
    print: () => undefined,
    run: async (command, cwd) => {
      const { runCommand } = await import("../src/process.ts");
      return runCommand(command, cwd, 1);
    },
    github: {
      issues: () => [issue({})],
      pullRequests: () => pullRequests,
      createPullRequest: (input) => {
        opened.push(input);
        const made: PullRequest = { number: 1, url: "https://example.test/pull/1", branch: input.branch, state: "OPEN" };
        pullRequests.push(made);
        return made;
      },
      updatePullRequest: (number, { body }) => void updated.push({ number, body }),
    },
  };
  const remoteFiles = (branch: string) => git(remote, "ls-tree", "-r", "--name-only", branch).split("\n");
  return { deps, jobs, opened, updated, remote, root, commitToMain, remoteFiles };
}

export const write = (job: StationJob, name: string, content = "x\n") => writeFileSync(join(job.cwd, name), content);
