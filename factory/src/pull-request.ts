import { metricsSection, type Metrics } from "./metrics.ts";
import { showFindings } from "./prompts.ts";
import type { Config, Issue, RunState, Verdict } from "./types.ts";

const MARK: Record<Verdict, string> = { met: "Met", unmet: "**Not met**", not_verified: "**Check by hand**" };

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();
const quiet = (text: string): string => text.replace(/@(?=[A-Za-z0-9])/g, "@\u200b");

export function pullRequestBody(config: Config, issue: Issue, state: RunState, metrics: Metrics): string {
  const criteria = state.criteria.map((item) => `- ${MARK[item.verdict]}: ${oneLine(item.criterion)}<br>${oneLine(item.evidence)}`);
  const parts = [
    `${state.assist ? "Refs" : "Closes"} #${issue.number}`,
    `## What changed\n\n${state.summaries.map((summary) => `- ${oneLine(summary)}`).join("\n")}`,
    `## Acceptance criteria\n\n${criteria.join("\n")}`,
  ];
  if (state.findings.length > 0) parts.push(`## Unresolved review findings\n\nThis is a draft because the reviewer still found problems.\n\n${showFindings(state.findings)}`);
  if (state.answers.length > 0) parts.push(`## Decisions from the owner\n\n${state.answers.map((answer) => `- ${oneLine(answer)}`).join("\n")}`);
  parts.push(`## Checks\n\nThe factory ran these on the final commit, and all passed:\n\n${config.gate.map((command) => `- \`${command}\``).join("\n")}`);
  parts.push(metricsSection(metrics));
  parts.push("🤖 Generated with [Claude Code](https://claude.com/claude-code)");
  return `${quiet(parts.join("\n\n"))}\n`;
}
