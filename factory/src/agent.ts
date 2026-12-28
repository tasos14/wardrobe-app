import { stationEnv, stream } from "./process.ts";
import type { Agent, Config, Usage } from "./types.ts";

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
  modelUsage?: Record<string, { inputTokens?: number; outputTokens?: number; cacheReadInputTokens?: number; cacheCreationInputTokens?: number }>;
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

export function usageOf(result: StreamEntry | undefined): Usage {
  const models = result?.modelUsage ? Object.values(result.modelUsage) : undefined;
  const total = (pick: (model: NonNullable<typeof models>[number]) => number): number | null => models?.reduce((sum, model) => sum + pick(model), 0) ?? null;
  return {
    tokensIn: total((model) => (model.inputTokens ?? 0) + (model.cacheReadInputTokens ?? 0) + (model.cacheCreationInputTokens ?? 0)),
    tokensOut: total((model) => model.outputTokens ?? 0),
    costUsd: result?.total_cost_usd ?? null,
  };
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
    const usage = usageOf(result);
    if (run.timedOut) return { ok: false, error: `the ${job.station} station timed out after ${config.stationMinutes} minutes`, usage };
    if (!result) return { ok: false, error: `Claude Code exited with code ${run.code}: ${run.output.slice(-1500)}`, usage };
    if (result.is_error || result.structured_output === undefined) {
      return { ok: false, error: `Claude Code reported ${result.subtype ?? "an error"}: ${result.result ?? "no report was returned"}`, usage };
    }
    return { ok: true, output: result.structured_output, usage };
  };
}
