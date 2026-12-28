import type { Config, Issue, PullRequest } from "./types.ts";

export type Standing =
  | { kind: "ready" }
  | { kind: "closed" }
  | { kind: "blocked"; by: number[] }
  | { kind: "person" }
  | { kind: "in-review"; url: string }
  | { kind: "untrusted"; author: string };

export const branchFor = (config: Config, issue: number): string => `${config.branchPrefix}${issue}`;

export function standing(config: Config, issue: Issue, pullRequests: PullRequest[]): Standing {
  if (!issue.open) return { kind: "closed" };
  if (!config.trustedAuthors.includes(issue.author)) return { kind: "untrusted", author: issue.author };
  const branch = branchFor(config, issue.number);
  const open = pullRequests.find((pr) => pr.branch === branch && pr.state === "OPEN");
  if (open) return { kind: "in-review", url: open.url };
  const by = issue.blockedBy.filter((blocker) => blocker.open).map((blocker) => blocker.number);
  if (by.length > 0) return { kind: "blocked", by };
  if (issue.labels.includes(config.personLabel)) return { kind: "person" };
  return { kind: "ready" };
}

export function readyIssues(config: Config, issues: Issue[], pullRequests: PullRequest[]): Issue[] {
  return issues
    .filter((issue) => standing(config, issue, pullRequests).kind === "ready")
    .sort((a, b) => a.number - b.number);
}

export function refusal(config: Config, issue: Issue, pullRequests: PullRequest[], assist: boolean): string | undefined {
  const now = standing(config, issue, pullRequests);
  if (now.kind === "ready") return undefined;
  if (now.kind === "person") {
    return assist ? undefined : `Issue ${issue.number} needs a person. Use --assist to build only the parts an agent can do.`;
  }
  return `Issue ${issue.number} cannot run: ${describe(now)}.`;
}

export function describe(now: Standing): string {
  if (now.kind === "blocked") return `waiting for ${now.by.map((n) => `#${n}`).join(", ")}`;
  if (now.kind === "person") return "needs a person (--assist builds the automatable part)";
  if (now.kind === "in-review") return `pull request open: ${now.url}`;
  if (now.kind === "untrusted") return `written by ${now.author}, who is not a trusted author`;
  return now.kind;
}

export function criteriaOf(body: string): string[] {
  return [...body.matchAll(/^\s*- \[[ xX]\] (.+)$/gm)].map((match) => match[1].trim());
}
