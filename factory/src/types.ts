export type Config = {
  repo: string;
  remote: string;
  baseBranch: string;
  branchPrefix: string;
  workDir: string;
  trustedAuthors: string[];
  personLabel: string;
  planFile: string;
  protectedPaths: string[];
  gate: string[];
  models: { build: string; fix: string; review: string; escalate: string };
  attempts: number;
  fixRounds: number;
  stationMinutes: number;
  gateMinutes: number;
  stationBudgetUsd: number;
  commitAuthor: { name: string; email: string };
};

export type Issue = {
  number: number;
  title: string;
  body: string;
  open: boolean;
  author: string;
  labels: string[];
  blockedBy: { number: number; open: boolean }[];
};

export type PullRequest = { number: number; url: string; branch: string; state: "OPEN" | "MERGED" | "CLOSED" };

export type Verdict = "met" | "unmet" | "not_verified";

export type Criterion = { criterion: string; verdict: Verdict; evidence: string };

export type BuildReport = {
  status: "done" | "blocked";
  summary: string;
  question: string;
  criteria: Criterion[];
};

export type Finding = { severity: "must_fix" | "note"; where: string; problem: string; evidence: string };

export type ReviewReport = { summary: string; findings: Finding[]; criteria: Criterion[] };

export type StationName = "build" | "fix" | "review";

export type StationJob = {
  station: StationName;
  model: string;
  prompt: string;
  cwd: string;
  schema: object;
  readOnly: boolean;
  onActivity: (text: string) => void;
};

export type StationResult =
  | { ok: true; output: unknown; costUsd: number }
  | { ok: false; error: string; costUsd: number };

export type Agent = (job: StationJob) => Promise<StationResult>;

export type CommandResult = { code: number; output: string };

export type RunCommand = (command: string, cwd: string, timeoutMinutes: number) => Promise<CommandResult>;

export type GitHub = {
  issues: () => Issue[];
  pullRequests: () => PullRequest[];
  createPullRequest: (input: { branch: string; title: string; body: string; draft: boolean }) => PullRequest;
  updatePullRequest: (number: number, input: { body: string; draft: boolean }) => void;
};

export type Stage = "build" | "review" | "fix" | "release" | "done";

export type RunState = {
  issue: number;
  assist: boolean;
  stage: Stage;
  start: string;
  head: string;
  rounds: number;
  answers: string[];
  lastFailure: string;
  question: string;
  summaries: string[];
  criteria: Criterion[];
  findings: Finding[];
  costUsd: number;
  pullRequest: string;
};

export type Outcome =
  | { kind: "done"; url: string; draft: boolean }
  | { kind: "question"; question: string }
  | { kind: "halt"; why: string };
