import { stationEnv, stream } from "./process.ts";
import type { Agent, Config } from "./types.ts";

const READ_TOOLS = ["Read", "Glob", "Grep", "Bash"];
const WRITE_TOOLS = [...READ_TOOLS, "Edit", "Write", "WebSearch", "WebFetch"];
const DENIED = ["Bash(git push:*)", "Bash(git commit:*)", "Bash(git checkout:*)", "Bash(git switch:*)", "Bash(git reset:*)", "Bash(git rebase:*)", "Bash(git worktree:*)", "Bash(gh:*)"];

type StreamEntry = {
  type?: string;
  message?: { content?: { type?: string; name?: string; input?: Record<string, unknown> }[] };
  is_error?: boolean;
  subtype?: string;
  result?: string;
  structured_output?: unknown;
  total_cost_usd?: number;
};

export function claudeArgs(config: Config, model: string, schema: object, readOnly: boolean): string[] {
  const tools = readOnly ? READ_TOOLS : WRITE_TOOLS;
  return [
    "-p", "--safe-mode", "--no-session-persistence", "--output-format", "stream-json", "--verbose",
    "--model", model,
    "--max-budget-usd", String(config.stationBudgetUsd),
    "--permission-mode", readOnly ? "dontAsk" : "acceptEdits",
    "--json-schema", JSON.stringify(schema),
    "--tools", tools.join(","),
    "--allowedTools", tools.join(","),
    "--disallowedTools", DENIED.join(","),
  ];
}

export function parseEntry(line: string): StreamEntry | undefined {
  try {
    const value: unknown = JSON.parse(line);
    return typeof value === "object" && value !== null ? (value as StreamEntry) : undefined;
  } catch {
    return undefined;
  }
}

export function activities(entry: StreamEntry): string[] {
  if (entry.type !== "assistant") return [];
  return (entry.message?.content ?? [])
    .filter((block) => block.type === "tool_use" && block.name !== "StructuredOutput")
    .map((block) => {
      const detail = block.input?.file_path ?? block.input?.command ?? block.input?.pattern ?? block.input?.query ?? "";
      return `${block.name} ${String(detail).split("\n")[0].slice(0, 100)}`.trim();
    });
}

export function claudeAgent(config: Config, bin = process.env.FACTORY_CLAUDE_BIN ?? "claude"): Agent {
  return async (job) => {
    let result: StreamEntry | undefined;
    const run = await stream({
      bin,
      args: claudeArgs(config, job.model, job.schema, job.readOnly),
      cwd: job.cwd,
      env: stationEnv(),
      timeoutMinutes: config.stationMinutes,
      input: job.prompt,
      onLine: (line) => {
        const entry = parseEntry(line);
        if (!entry) return;
        if (entry.type === "result") result = entry;
        for (const activity of activities(entry)) job.onActivity(activity);
      },
    });
    const costUsd = result?.total_cost_usd ?? 0;
    if (run.timedOut) return { ok: false, error: `the ${job.station} station timed out after ${config.stationMinutes} minutes`, costUsd };
    if (!result) return { ok: false, error: `Claude Code exited with code ${run.code}: ${run.output.slice(-1500)}`, costUsd };
    if (result.is_error || result.structured_output === undefined) {
      return { ok: false, error: `Claude Code reported ${result.subtype ?? "an error"}: ${result.result ?? "no report was returned"}`, costUsd };
    }
    return { ok: true, output: result.structured_output, costUsd };
  };
}
