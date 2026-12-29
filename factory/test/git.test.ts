import assert from "node:assert/strict";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { addWorktree, branchExists, git, head, removeWorktree } from "../src/git.ts";
import { world } from "./helpers.ts";

const withWorktree = () => {
  const { root } = world([]);
  const path = join(root, "../issue-7");
  addWorktree(root, path, "factory/issue-7", head(root));
  return { root, path };
};

test("a finished issue's folder and branch are removed", () => {
  const { root, path } = withWorktree();
  removeWorktree(root, path, "factory/issue-7");
  assert.equal(existsSync(path), false);
  assert.equal(branchExists(root, "factory/issue-7"), false);
});

test("a removal that stopped halfway is finished", () => {
  const { root, path } = withWorktree();
  rmSync(join(root, ".git/worktrees/issue-7"), { recursive: true });
  removeWorktree(root, path, "factory/issue-7");
  assert.equal(existsSync(path), false);
  assert.equal(branchExists(root, "factory/issue-7"), false);
});

test("a folder that git refuses to remove is left alone", () => {
  const { root, path } = withWorktree();
  git(root, "worktree", "lock", path);
  assert.throws(() => removeWorktree(root, path, "factory/issue-7"), /could not be removed/);
  assert.equal(existsSync(join(path, "start.txt")), true);
  assert.equal(branchExists(root, "factory/issue-7"), true);
});
