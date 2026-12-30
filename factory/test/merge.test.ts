import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { git } from "../src/git.ts";
import { capture } from "../src/process.ts";
import { runIssue } from "../src/run.ts";
import { readState, saveState } from "../src/state.ts";
import { built, finding, issue, reviewed, world, write, type Step } from "./helpers.ts";

const asAgent = ["-c", "user.name=A", "-c", "user.email=a@example.com"];

const startMerge = (cwd: string, from = "origin/main") => {
  git(cwd, "fetch", "--quiet", "origin");
  capture("git", [...asAgent, "merge", "--no-commit", "--no-ff", from], cwd);
};

const conflicted = async (steps: Step[]) => {
  const place = world([(job) => (write(job, "start.txt", "ours\n"), built()), () => reviewed(), ...steps]);
  assert.equal((await runIssue(place.deps, { issue: issue({}), assist: false })).kind, "done");
  place.commitToMain("start.txt", "theirs\n");
  place.commitToMain("docs/PLAN.md", "new plan\n");
  place.commitToMain("other.txt", "from main\n");
  const state = readState(place.deps.paths)!;
  saveState(place.deps.paths, { ...state, stage: "fix", findings: [finding] });
  return { ...place, before: state.head, revise: () => runIssue(place.deps, { issue: issue({}), assist: false }) };
};

const expectMerged = ({ remote, before }: { remote: string; before: string }) => {
  assert.equal(git(remote, "show", "factory/issue-7:start.txt"), "both");
  assert.equal(git(remote, "show", "factory/issue-7:docs/PLAN.md"), "new plan");
  assert.equal(git(remote, "rev-parse", "factory/issue-7^1"), before);
  assert.equal(git(remote, "rev-parse", "factory/issue-7^2"), git(remote, "rev-parse", "main"));
  assert.equal(git(remote, "diff", "--name-only", "main", "factory/issue-7"), "start.txt");
};

test("a merge of main that the job left open is committed as a merge", async () => {
  const place = await conflicted([(job) => (startMerge(job.cwd), write(job, "start.txt", "both\n"), built()), () => reviewed()]);
  assert.equal((await place.revise()).kind, "done");
  expectMerged(place);
});

test("a merge of main that the job committed stays a merge", async () => {
  const place = await conflicted([
    (job) => {
      startMerge(job.cwd);
      write(job, "start.txt", "both\n");
      git(job.cwd, "add", "-A");
      git(job.cwd, ...asAgent, "commit", "--quiet", "-m", "merge");
      return built();
    },
    () => reviewed(),
  ]);
  assert.equal((await place.revise()).kind, "done");
  expectMerged(place);
});

test("after a merge the reviewer is shown only the issue's own change", async () => {
  const place = await conflicted([(job) => (startMerge(job.cwd), write(job, "start.txt", "both\n"), built()), () => reviewed()]);
  await place.revise();
  const [, range] = place.jobs.at(-1)!.prompt.match(/git diff (\S+)`/)!;
  assert.equal(git(place.deps.paths.worktree, "diff", "--name-only", range!), "start.txt");
});

test("conflict markers left in a file are rejected, and the merge can be finished", async () => {
  const place = await conflicted([(job) => (startMerge(job.cwd), built()), (job) => (write(job, "start.txt", "both\n"), built()), () => reviewed()]);
  assert.equal((await place.revise()).kind, "done");
  assert.match(place.jobs.at(-2)!.prompt, /conflict markers[^\n]*start\.txt/);
  expectMerged(place);
});

test("a merge that changes or drops main's protected files is rejected", async () => {
  const take = (content: string): Step => (job) => (startMerge(job.cwd), write(job, "start.txt", "both\n"), write(job, "docs/PLAN.md", content), built());
  const place = await conflicted([take("old plan\n"), take("new plan\n"), () => reviewed()]);
  assert.equal((await place.revise()).kind, "done");
  assert.match(place.jobs.at(-2)!.prompt, /protected paths were changed[^\n]*docs\/PLAN\.md/);
  expectMerged(place);
});

test("merging another branch is rejected", async () => {
  const place = await conflicted([
    (job) => {
      git(job.cwd, "branch", "side", "HEAD~1");
      const tree = git(job.cwd, "rev-parse", "side^{tree}");
      startMerge(job.cwd, git(job.cwd, ...asAgent, "commit-tree", tree, "-p", "side", "-m", "side"));
      return built();
    },
    (job) => (git(job.cwd, "merge", "--abort"), startMerge(job.cwd), write(job, "start.txt", "both\n"), built()),
    () => reviewed(),
  ]);
  assert.equal((await place.revise()).kind, "done");
  assert.match(place.jobs.at(-2)!.prompt, /Only origin\/main may be merged/);
  expectMerged(place);
});

test("main moving on after a merge is merged again, not replayed", async () => {
  const place = await conflicted([
    (job) => (startMerge(job.cwd), write(job, "start.txt", "both\n"), built()),
    () => (place.commitToMain("later.txt", "later\n"), reviewed()),
  ]);
  assert.equal((await place.revise()).kind, "done");
  assert.equal(git(place.remote, "show", "factory/issue-7:start.txt"), "both");
  assert.equal(git(place.remote, "show", "factory/issue-7:later.txt"), "later");
  assert.equal(existsSync(join(place.root, ".git/worktrees/issue-7/MERGE_HEAD")), false);
});
