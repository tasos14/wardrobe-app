import { readFileSync } from "node:fs";
import { criteriaOf } from "./queue.ts";
import type { Config, Finding, Issue, RunState, StationName } from "./types.ts";

const section = (title: string, content: string): string => (content ? `## ${title}\n\n${content}\n` : "");
const list = (items: string[]): string => items.map((item) => `- ${item}`).join("\n");

export const showFindings = (findings: Finding[]): string =>
  list(findings.map((finding) => `**${finding.where}**: ${finding.problem} (${finding.evidence})`));

export function buildPrompt(config: Config, station: StationName, issue: Issue, state: RunState): string {
  const instructions = readFileSync(new URL(`../stations/${station}.md`, import.meta.url), "utf8").trim();
  const criteria = criteriaOf(issue.body);
  const parts = [
    `${instructions}\n`,
    `# Input\n`,
    section(`Issue ${issue.number}: ${issue.title}`, issue.body.trim()),
    section("Plan", `Read \`${config.planFile}\` in full. Its shared rules are requirements for every issue.`),
    section("Acceptance criteria to report on", list(criteria)),
    section("Checks the script will run", list(config.gate.map((command) => `\`${command}\``))),
    section("Paths you must not change", list(config.protectedPaths.map((path) => `\`${path}\``))),
    section("Answers from the project owner", list(state.answers)),
  ];
  if (state.assist) {
    parts.push(section("A person is needed", "This issue includes work only a person can do. Build and test everything else, report the person's part as `not_verified`, and say exactly what they must do. Never invent results, credentials or decisions on their behalf."));
  }
  if (station === "review") {
    parts.push(section("The change", `Inspect it with \`git diff ${state.start}...HEAD\` and \`git log ${state.start}..HEAD\`.`));
    parts.push(section("What the builder reported", list(state.summaries)));
  }
  if (station === "fix" || (station === "review" && state.findings.length > 0)) {
    parts.push(section(station === "fix" ? "Findings to fix" : "Findings from the previous round", showFindings(state.findings)));
  }
  if (station !== "review") parts.push(section("Your last attempt was rejected", state.lastFailure));
  return parts.filter(Boolean).join("\n");
}
