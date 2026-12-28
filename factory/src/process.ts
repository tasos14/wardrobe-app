import { spawn, spawnSync } from "node:child_process";
import { delimiter, dirname } from "node:path";
import type { CommandResult, RunCommand } from "./types.ts";

const KEEP_CHARACTERS = 12_000;
const PASSED_ON = /^(PATH|HOME|USER|LOGNAME|SHELL|LANG|LC_.*|TERM|TMPDIR|TZ|JAVA_HOME|ANDROID_.*|DOCKER_.*|PNPM_HOME|COREPACK_.*|NVM_DIR|CLAUDE_CONFIG_DIR|ANTHROPIC_.*|HTTPS?_PROXY|NO_PROXY)$/;

const runningGroups = new Set<number>();

export function stationEnv(source: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const kept = Object.fromEntries(Object.entries(source).filter(([name]) => PASSED_ON.test(name)));
  return {
    ...kept,
    PATH: [dirname(process.execPath), source.PATH ?? ""].join(delimiter),
    COREPACK_ENABLE_DOWNLOAD_PROMPT: "0",
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "credential.helper",
    GIT_CONFIG_VALUE_0: "",
  };
}

export function gateEnv(source: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env = stationEnv(source);
  for (const name of Object.keys(env)) if (name.startsWith("ANTHROPIC_")) delete env[name];
  return { ...env, CI: "true" };
}

export function hostEnv(source: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env = { ...source };
  delete env.GITHUB_TOKEN;
  delete env.GH_TOKEN;
  return env;
}

export function capture(bin: string, args: string[], cwd: string, input?: string): CommandResult & { errors: string } {
  const result = spawnSync(bin, args, { cwd, input, env: hostEnv(), encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (result.error) return { code: 127, output: "", errors: result.error.message };
  return { code: result.status ?? 1, output: result.stdout, errors: result.stderr };
}

export function killGroup(pid: number): void {
  try {
    process.kill(-pid, "SIGKILL");
  } catch {
    runningGroups.delete(pid);
  }
}

export function stopRunning(): void {
  for (const pid of runningGroups) killGroup(pid);
}

export type StreamJob = {
  bin: string;
  args: string[];
  cwd: string;
  env: NodeJS.ProcessEnv;
  timeoutMinutes: number;
  input?: string;
  onLine?: (line: string) => void;
};

export function stream(job: StreamJob): Promise<CommandResult & { timedOut: boolean }> {
  return new Promise((resolve) => {
    const child = spawn(job.bin, job.args, { cwd: job.cwd, env: job.env, detached: true, stdio: ["pipe", "pipe", "pipe"] });
    if (child.pid) runningGroups.add(child.pid);
    let output = "";
    let partial = "";
    let timedOut = false;
    let settled = false;

    const finish = (code: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (partial) job.onLine?.(partial);
      child.stdout.destroy();
      child.stderr.destroy();
      if (child.pid) runningGroups.delete(child.pid);
      resolve({ code, output, timedOut });
    };
    const keep = (text: string) => {
      output = (output + text).slice(-KEEP_CHARACTERS);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      if (child.pid) killGroup(child.pid);
      finish(124);
    }, job.timeoutMinutes * 60_000);

    child.stdout.setEncoding("utf8").on("data", (text: string) => {
      keep(text);
      const lines = (partial + text).split("\n");
      partial = lines.pop() ?? "";
      for (const line of lines) job.onLine?.(line);
    });
    child.stderr.setEncoding("utf8").on("data", keep);
    child.stdin.on("error", () => undefined);
    child.stdin.end(job.input ?? "");
    child.on("error", (error) => {
      keep(error.message);
      finish(127);
    });
    child.on("exit", (code) => {
      if (child.pid) killGroup(child.pid);
      const drained = setTimeout(() => finish(code ?? 1), 2000);
      child.on("close", () => {
        clearTimeout(drained);
        finish(code ?? 1);
      });
    });
  });
}

export const runCommand: RunCommand = async (command, cwd, timeoutMinutes) => {
  const result = await stream({ bin: "sh", args: ["-c", command], cwd, env: gateEnv(), timeoutMinutes });
  return result.timedOut ? { code: 124, output: `${result.output}\nTimed out after ${timeoutMinutes} minutes.` } : result;
};
