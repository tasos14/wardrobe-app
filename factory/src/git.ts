import { existsSync, realpathSync, rmSync } from "node:fs";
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

export function stageAll(cwd: string, onto: string): string[] {
  git(cwd, "reset", "--soft", onto);
  git(cwd, "add", "-A");
  const names = git(cwd, "diff", "--cached", "--name-only", "--no-renames", "-z", onto);
  return names.split("\0").filter(Boolean);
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

export function rebase(cwd: string, config: Config, onto: string): boolean {
  const { name, email } = config.commitAuthor;
  if (succeeds(cwd, "merge-base", "--is-ancestor", onto, "HEAD")) return true;
  if (succeeds(cwd, "-c", `user.name=${name}`, "-c", `user.email=${email}`, "rebase", "--quiet", onto)) return true;
  capture("git", ["rebase", "--abort"], cwd);
  return false;
}

export function push(cwd: string, config: Config, branch: string): void {
  git(cwd, "-c", "credential.helper=", "-c", "credential.helper=!gh auth git-credential", "push", "--quiet", "--no-verify", "--force-with-lease", "-u", config.remote, `${branch}:${branch}`);
}
