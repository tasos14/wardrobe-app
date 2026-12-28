import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Config, JobRecord, RunState } from "./types.ts";

export type Paths = { work: string; worktree: string; state: string; log: string; lock: string };

const UNRECORDED = "not recorded";

export function pathsFor(root: string, config: Config, issue: number): Paths {
  const work = resolve(root, config.workDir);
  return {
    work,
    worktree: join(work, `issue-${issue}`),
    state: join(work, "runs", `issue-${issue}.json`),
    log: join(work, "runs", `issue-${issue}.log`),
    lock: join(work, "lock"),
  };
}

export const newState = (issue: number, assist: boolean, start: string): RunState => ({
  issue, assist, stage: "build", start, head: start, rounds: 0, answers: [], lastFailure: "", question: "",
  summaries: [], criteria: [], findings: [], jobs: [], pullRequest: "",
});

const earlierJobs = (costUsd: number): JobRecord => ({
  step: "Earlier jobs", model: UNRECORDED, result: UNRECORDED, seconds: null, tokensIn: null, tokensOut: null, costUsd,
});

export function readState(paths: Paths): RunState | undefined {
  if (!existsSync(paths.state)) return undefined;
  const { costUsd, ...saved }: RunState & { costUsd?: number } = JSON.parse(readFileSync(paths.state, "utf8"));
  return { ...saved, jobs: saved.jobs ?? (costUsd ? [earlierJobs(costUsd)] : []) };
}

export function saveState(paths: Paths, state: RunState): void {
  mkdirSync(join(paths.work, "runs"), { recursive: true });
  writeFileSync(`${paths.state}.tmp`, JSON.stringify(state, null, 2));
  renameSync(`${paths.state}.tmp`, paths.state);
}

export const forgetState = (paths: Paths): void => rmSync(paths.state, { force: true });

export function writeLog(paths: Paths, line: string): void {
  mkdirSync(join(paths.work, "runs"), { recursive: true });
  appendFileSync(paths.log, `${new Date().toISOString()} ${line}\n`);
}

const isRunning = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

export function takeLock(paths: Paths): () => void {
  mkdirSync(paths.work, { recursive: true });
  if (existsSync(paths.lock)) {
    const pid = Number(readFileSync(paths.lock, "utf8"));
    if (pid > 0 && isRunning(pid)) throw new Error(`Another factory run is active (process ${pid}).`);
    rmSync(paths.lock, { force: true });
  }
  writeFileSync(paths.lock, String(process.pid), { flag: "wx" });
  return () => rmSync(paths.lock, { force: true });
}
