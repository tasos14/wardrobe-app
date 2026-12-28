import type { ChangeSize, CheckTime, JobRecord } from "./types.ts";

export type Metrics = { jobs: JobRecord[]; checks: CheckTime[]; size: ChangeSize };

const TEST_FILE = /(^|\/)(__tests__|tests?|e2e)\/|\.(test|spec)\.[cm]?[jt]sx?$/;
const CODE_FILE = /\.([cm]?[jt]sx?|sql)$/;
const UNKNOWN = "unknown";

const count = (amount: number, noun: string): string => `${amount.toLocaleString("en-US")} ${noun}${amount === 1 ? "" : "s"}`;
const cell = (text: string): string => text.replace(/\s+/g, " ").trim().replaceAll("|", "\\|");
const orUnknown = (value: number | null, show: (value: number) => string): string => (value === null ? UNKNOWN : show(value));
const sum = (values: (number | null)[]): number => values.reduce<number>((total, value) => total + (value ?? 0), 0);
const number = (value: number): string => value.toLocaleString("en-US");

export const dollars = (amount: number): string => `$${amount.toFixed(2)}`;

export function duration(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)}s`;
  const whole = Math.round(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m ${whole % 60}s`;
}

export function totalCost(jobs: JobRecord[]): string {
  const known = dollars(sum(jobs.map((job) => job.costUsd)));
  return jobs.some((job) => job.costUsd === null) ? `at least ${known}` : known;
}

export function sizeOf(numstat: string): ChangeSize {
  const size: ChangeSize = {
    code: { files: 0, added: 0, removed: 0 },
    tests: { files: 0, added: 0, removed: 0 },
    other: { files: 0, added: 0, removed: 0 },
  };
  for (const entry of numstat.split("\0").filter(Boolean)) {
    const [added, removed, ...rest] = entry.split("\t");
    const path = rest.join("\t");
    const group = size[TEST_FILE.test(path) ? "tests" : CODE_FILE.test(path) ? "code" : "other"];
    group.files += 1;
    group.added += Number(added) || 0;
    group.removed += Number(removed) || 0;
  }
  return size;
}

function table(head: string[], align: string[], rows: string[][]): string {
  return [head, align, ...rows].map((row) => `| ${row.join(" | ")} |`).join("\n");
}

function jobsTable(jobs: JobRecord[]): string {
  const time = (values: (number | null)[]): string => (values.every((value) => value === null) ? UNKNOWN : duration(sum(values)));
  const tokens = (values: (number | null)[]): string => (values.every((value) => value === null) ? UNKNOWN : number(sum(values)));
  const rows = jobs.map((job) => [
    cell(job.step), cell(job.model), cell(job.result), orUnknown(job.seconds, duration),
    orUnknown(job.tokensIn, number), orUnknown(job.tokensOut, number), orUnknown(job.costUsd, dollars),
  ]);
  const total = [
    "Total", "", count(jobs.length, "job"), time(jobs.map((job) => job.seconds)),
    tokens(jobs.map((job) => job.tokensIn)), tokens(jobs.map((job) => job.tokensOut)), totalCost(jobs),
  ].map((text) => (text ? `**${text}**` : ""));
  return table(["Job", "Model", "Result", "Time", "Tokens in", "Tokens out", "Cost"], ["---", "---", "---", "---:", "---:", "---:", "---:"], [...rows, total]);
}

function sizeTable(size: ChangeSize): string {
  const rows = ([["Code", size.code], ["Tests", size.tests], ["Other, such as settings, documents and lockfiles", size.other]] as const)
    .map(([name, group]) => [name, number(group.files), `+${number(group.added)}`, `-${number(group.removed)}`]);
  return table(["Change", "Files", "Lines added", "Lines removed"], ["---", "---:", "---:", "---:"], rows);
}

export function metricsSection({ jobs, checks, size }: Metrics): string {
  const notes = ["Cost is Claude Code's estimate at API prices, not a bill: on a Claude subscription this work counts towards the plan's usage limits. Tokens in include cached ones."];
  if (jobs.some((job) => [job.seconds, job.tokensIn, job.tokensOut, job.costUsd].includes(null))) notes.push("Totals leave out unknown values.");
  return [
    "## Metrics",
    `**Total cost: ${totalCost(jobs)}**`,
    jobsTable(jobs),
    notes.join(" "),
    sizeTable(size),
    table(["Final check", "Time"], ["---", "---:"], checks.map((check) => [`\`${cell(check.command)}\``, duration(check.seconds)])),
  ].join("\n\n");
}
