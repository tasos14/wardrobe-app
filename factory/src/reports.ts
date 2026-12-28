import type { BuildReport, Criterion, Finding, ReviewReport, Verdict } from "./types.ts";

const text = { type: "string" };
const criteria = {
  type: "array",
  items: {
    type: "object",
    properties: { criterion: text, verdict: { type: "string", enum: ["met", "unmet", "not_verified"] }, evidence: text },
    required: ["criterion", "verdict", "evidence"],
  },
};

export const BUILD_SCHEMA = {
  type: "object",
  properties: { status: { type: "string", enum: ["done", "blocked"] }, summary: text, question: text, criteria },
  required: ["status", "summary", "question", "criteria"],
};

export const REVIEW_SCHEMA = {
  type: "object",
  properties: {
    summary: text,
    findings: {
      type: "array",
      items: {
        type: "object",
        properties: { severity: { type: "string", enum: ["must_fix", "note"] }, where: text, problem: text, evidence: text },
        required: ["severity", "where", "problem", "evidence"],
      },
    },
    criteria,
  },
  required: ["summary", "findings", "criteria"],
};

type Fields = Record<string, unknown>;

const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
const isVerdict = (value: unknown): value is Verdict => value === "met" || value === "unmet" || value === "not_verified";
const hasText = (value: Fields, ...names: string[]): boolean => names.every((name) => typeof value[name] === "string");

const isCriterion = (value: unknown): value is Criterion => isFields(value) && hasText(value, "criterion", "evidence") && isVerdict(value.verdict);
const isFinding = (value: unknown): value is Finding =>
  isFields(value) && hasText(value, "where", "problem", "evidence") && (value.severity === "must_fix" || value.severity === "note");

export function readBuild(value: unknown): BuildReport | undefined {
  if (!isFields(value) || !hasText(value, "summary", "question")) return undefined;
  if (value.status !== "done" && value.status !== "blocked") return undefined;
  if (!Array.isArray(value.criteria) || !value.criteria.every(isCriterion)) return undefined;
  return value as BuildReport;
}

export function readReview(value: unknown): ReviewReport | undefined {
  if (!isFields(value) || !hasText(value, "summary")) return undefined;
  if (!Array.isArray(value.findings) || !value.findings.every(isFinding)) return undefined;
  if (!Array.isArray(value.criteria) || !value.criteria.every(isCriterion)) return undefined;
  return value as ReviewReport;
}

export function criteriaProblem(expected: string[], reported: Criterion[]): string | undefined {
  const missing = expected.filter((criterion) => !reported.some((item) => item.criterion.trim() === criterion));
  return missing.length > 0 ? `The report must repeat every acceptance criterion word for word. Missing:\n${missing.map((m) => `- ${m}`).join("\n")}` : undefined;
}

export function mustFix(report: ReviewReport): Finding[] {
  const unmet = report.criteria
    .filter((item) => item.verdict === "unmet")
    .map((item): Finding => ({ severity: "must_fix", where: "acceptance criteria", problem: `Not met: ${item.criterion}`, evidence: item.evidence }));
  return [...report.findings.filter((finding) => finding.severity === "must_fix"), ...unmet];
}
