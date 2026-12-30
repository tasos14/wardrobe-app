import { existsSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { capture } from "./process.ts";
import type { Config } from "./types.ts";

export class GitError extends Error {}

export function git(cwd: string, ...args: string[]): string {
  const result = capture("git", args, cwd);
  if (result.code !== 0) throw new GitError(`git ${args[0]} failed: ${(result.errors || result.output).trim()}`);
  return result.output.trimEnd();
}

export const mainFolder = (cwd: string): string => dirname(git(cwd, "rev-parse", "--path-format=absolute", "--git-common-dir"));

const succeeds = (cwd: string, ...args: string[]): boolean => capture("git", args, cwd).code === 0;

export const head = (cwd: string): string => git(cwd, "rev-parse", "HEAD");

export const currentBranch = (cwd: string): string => git(cwd, "branch", "--show-current");

export const branchExists = (cwd: string, branch: string): boolean => succeeds(cwd, "show-ref", "--verify", "--quiet", `refs/heads/${branch}`);

export const isClean = (cwd: string): boolean => git(cwd, "status", "--porcelain") === "";

export function fetchBase(root: string, config: Config): string {
  git(root, "fetch", "--quiet", config.remote, config.baseBranch);
  return git(root, "rev-parse", `${config.remote}/${config.baseBranch}`);
}

export function addWorktree(root: string, path: string, branch: string, start: string): void {
  if (existsSync(path)) throw new GitError(`${path} already exists but the factory has no record of it`);
  if (branchExists(root, branch)) throw new GitError(`branch ${branch} already exists but the factory has no record of it`);
  git(root, "worktree", "add", "--quiet", "--no-track", "-b", branch, path, start);
}

const isWorktree = (root: string, path: string): boolean =>
  git(root, "worktree", "list", "--porcelain").split("\n").includes(`worktree ${realpathSync(path)}`);

export function removeWorktree(root: string, path: string, branch: string): void {
  if (existsSync(path)) {
    const removed = capture("git", ["worktree", "remove", "--force", path], root);
    if (existsSync(path)) {
      if (isWorktree(root, path)) throw new GitError(`${path} could not be removed: ${removed.errors.trim()}`);
      rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
  git(root, "worktree", "prune");
  if (branchExists(root, branch)) git(root, "branch", "-D", branch);
}

const isAncestor = (cwd: string, older: string, newer: string): boolean => succeeds(cwd, "merge-base", "--is-ancestor", older, newer);

const stagedAgainst = (cwd: string, from: string): string[] =>
  git(cwd, "diff", "--cached", "--name-only", "--no-renames", "-z", from).split("\0").filter(Boolean);

function openMerge(cwd: string): string | undefined {
  const result = capture("git", ["rev-parse", "--quiet", "--verify", "MERGE_HEAD"], cwd);
  return result.code === 0 ? result.output.trim() : undefined;
}

function committedMerge(cwd: string, main: string, onto: string): string | undefined {
  if (head(cwd) === onto || !succeeds(cwd, "rev-parse", "--quiet", "--verify", main)) return undefined;
  const shared = git(cwd, "merge-base", "HEAD", main);
  return isAncestor(cwd, shared, onto) ? undefined : shared;
}

export type Staged = { files: string[]; merged?: string; problem?: string };

export function stageAll(cwd: string, config: Config, onto: string): Staged {
  const main = `${config.remote}/${config.baseBranch}`;
  const open = openMerge(cwd);
  if (open && !isAncestor(cwd, open, main)) return { files: [], problem: `Only ${main} may be merged. Undo the other merge with \`git merge --abort\`.` };
  const merged = open ?? committedMerge(cwd, main, onto);
  git(cwd, "add", "-A");
  if (open) git(cwd, "merge", "--quit");
  git(cwd, "reset", "--soft", onto);
  const changed = stagedAgainst(cwd, onto);
  if (!merged) return { files: changed };

  writeFileSync(git(cwd, "rev-parse", "--path-format=absolute", "--git-path", "MERGE_HEAD"), `${merged}\n`);
  const changedOnMain = git(cwd, "diff", "--name-only", "--no-renames", "-z", git(cwd, "merge-base", onto, merged), merged).split("\0");
  const files = stagedAgainst(cwd, merged).filter((path) => changed.includes(path) || changedOnMain.includes(path));
  const marked = capture("git", ["diff", "--cached", "--check", merged], cwd).output.split("\n").filter((line) => line.endsWith(": leftover conflict marker"));
  const unresolved = [...new Set(marked.map((line) => line.replace(/:\d+: leftover conflict marker$/, "")))];
  return { files, merged, problem: unresolved.length > 0 ? `These files still have conflict markers: ${unresolved.join(", ")}` : undefined };
}

export const numstat = (cwd: string, base: string): string => git(cwd, "diff", "--numstat", "--no-renames", "-z", base, "HEAD");

export function commit(cwd: string, config: Config, message: string): string {
  const { name, email } = config.commitAuthor;
  git(cwd, "-c", `user.name=${name}`, "-c", `user.email=${email}`, "commit", "--quiet", "--no-verify", "-m", message);
  return head(cwd);
}

export function discardChanges(cwd: string, onto: string): void {
  git(cwd, "reset", "--hard", "--quiet", onto);
  git(cwd, "clean", "-fdq");
}

export function bringIn(cwd: string, config: Config, onto: string): boolean {
  const { name, email } = config.commitAuthor;
  if (isAncestor(cwd, onto, "HEAD")) return true;
  const hasMerge = git(cwd, "rev-list", "--merges", `${onto}..HEAD`) !== "";
  const update = hasMerge ? ["merge", "--quiet", "--no-edit", "--no-verify", onto] : ["rebase", "--quiet", onto];
  if (succeeds(cwd, "-c", `user.name=${name}`, "-c", `user.email=${email}`, ...update)) return true;
  capture("git", [update[0], "--abort"], cwd);
  return false;
}

export function push(cwd: string, config: Config, branch: string): void {
  git(cwd, "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "push", "--quiet", "--no-verify", "--force-with-lease", "-u", config.remote, `${branch}:${branch}`);
}
