import { existsSync } from "node:fs";
import { gateProblem, pathProblem } from "./checks.ts";
import { addWorktree, commit, currentBranch, discardChanges, fetchBase, head, isClean, push, rebase, stageAll } from "./git.ts";
import { buildPrompt } from "./prompts.ts";
import { pullRequestBody } from "./pull-request.ts";
import { branchFor, criteriaOf } from "./queue.ts";
import { BUILD_SCHEMA, criteriaProblem, mustFix, readBuild, readReview, REVIEW_SCHEMA } from "./reports.ts";
import { newState, readState, saveState, writeLog, type Paths } from "./state.ts";
import type { Agent, Config, GitHub, Issue, Outcome, RunCommand, RunState } from "./types.ts";

export type RunDeps = {
  root: string;
  config: Config;
  paths: Paths;
  github: GitHub;
  agent: Agent;
  run: RunCommand;
  print: (text: string) => void;
};

export type RunRequest = { issue: Issue; assist: boolean; answer?: string };

const ATTRIBUTION = "Co-Authored-By: Claude <noreply@anthropic.com>";

export async function runIssue(deps: RunDeps, request: RunRequest): Promise<Outcome> {
  const { config, paths } = deps;
  const { issue } = request;
  const branch = branchFor(config, issue.number);
  const state = open(deps, request, branch);
  const save = () => saveState(paths, state);
  const say = (text: string) => {
    deps.print(`#${issue.number} ${text}`);
    writeLog(paths, text);
  };
  if (currentBranch(paths.worktree) !== branch) return halt(save, `the worktree is no longer on ${branch}`);
  if (request.answer) {
    state.answers.push(state.question ? `Question: ${state.question} Answer: ${request.answer}` : request.answer);
    state.question = "";
    save();
  }
  if (state.question) return { kind: "question", question: state.question };

  while (state.stage !== "done") {
    if (state.stage === "build" || state.stage === "fix") {
      const stopped = await change(deps, issue, state, branch, save, say);
      if (stopped) return stopped;
    } else if (state.stage === "review") {
      const stopped = await review(deps, issue, state, save, say);
      if (stopped) return stopped;
    } else {
      return release(deps, issue, state, branch, save, say);
    }
  }
  return { kind: "done", url: state.pullRequest, draft: state.findings.length > 0 };
}

function open(deps: RunDeps, request: RunRequest, branch: string): RunState {
  const { root, config, paths } = deps;
  const saved = readState(paths);
  if (saved && existsSync(paths.worktree)) return saved;
  if (saved) throw new Error(`The worktree for issue ${request.issue.number} is missing. Use --restart to start over.`);
  const start = fetchBase(root, config);
  addWorktree(root, paths.worktree, branch, start);
  const state = newState(request.issue.number, request.assist, start);
  saveState(paths, state);
  return state;
}

function halt(save: () => void, why: string): Outcome {
  save();
  return { kind: "halt", why };
}

async function change(deps: RunDeps, issue: Issue, state: RunState, branch: string, save: () => void, say: (text: string) => void): Promise<Outcome | undefined> {
  const { config, paths } = deps;
  const station = state.stage === "fix" ? "fix" : "build";
  const cwd = paths.worktree;

  for (let attempt = 1; attempt <= config.attempts; attempt++) {
    const model = attempt === 1 ? config.models[station] : config.models.escalate;
    say(`${station}: attempt ${attempt} of ${config.attempts} with ${model}`);
    const prompt = buildPrompt(config, station, issue, state);
    const result = await deps.agent({ station, model, prompt, cwd, schema: BUILD_SCHEMA, readOnly: false, onActivity: (text) => say(`  ${text}`) });
    state.costUsd += result.costUsd;
    save();
    if (!result.ok) return halt(save, result.error);
    if (currentBranch(cwd) !== branch) return halt(save, `the ${station} station left the branch ${branch}`);

    const report = readBuild(result.output);
    if (report?.status === "blocked") {
      state.question = report.question || report.summary;
      save();
      return { kind: "question", question: state.question };
    }

    const changed = stageAll(cwd, state.head);
    const unmet = report?.criteria.filter((item) => item.verdict === "unmet") ?? [];
    const problem =
      (report ? criteriaProblem(criteriaOf(issue.body), report.criteria) : "The report did not match the required shape.") ??
      (station === "build" && changed.length === 0 ? "No files were changed." : undefined) ??
      pathProblem(config, changed) ??
      (unmet.length > 0 ? `These criteria are still unmet:\n${unmet.map((item) => `- ${item.criterion}: ${item.evidence}`).join("\n")}` : undefined) ??
      (await gateProblem(config, deps.run, cwd, say));

    if (problem === undefined && report) {
      const final = stageAll(cwd, state.head);
      const late = pathProblem(config, final);
      if (late) return halt(save, late);
      if (final.length > 0) {
        const subject = station === "build" ? issue.title : `Address review findings for #${issue.number}`;
        state.head = commit(cwd, config, `${subject}\n\n${report.summary}\n\nRefs #${issue.number}\n\n${ATTRIBUTION}`);
      }
      state.summaries.push(report.summary);
      state.criteria = report.criteria;
      state.lastFailure = "";
      state.stage = "review";
      save();
      say(`${station}: accepted`);
      return undefined;
    }
    state.lastFailure = problem ?? "";
    save();
    say(`${station}: rejected: ${state.lastFailure.split("\n")[0]}`);
  }
  return halt(save, `the ${station} station failed ${config.attempts} attempts. Last problem: ${state.lastFailure}`);
}

async function review(deps: RunDeps, issue: Issue, state: RunState, save: () => void, say: (text: string) => void): Promise<Outcome | undefined> {
  const { config, paths } = deps;
  const cwd = paths.worktree;
  say(`review: round ${state.rounds + 1} with ${config.models.review}`);
  const prompt = buildPrompt(config, "review", issue, state);
  const result = await deps.agent({ station: "review", model: config.models.review, prompt, cwd, schema: REVIEW_SCHEMA, readOnly: true, onActivity: (text) => say(`  ${text}`) });
  state.costUsd += result.costUsd;
  if (currentBranch(cwd) !== branchFor(config, issue.number)) return halt(save, "the review station left the branch");
  if (head(cwd) !== state.head || !isClean(cwd)) {
    say("review: discarded changes the reviewer made");
    discardChanges(cwd, state.head);
  }
  if (!result.ok) return halt(save, result.error);
  const report = readReview(result.output);
  const problem = report ? criteriaProblem(criteriaOf(issue.body), report.criteria) : "the review report did not match the required shape";
  if (!report || problem) return halt(save, problem ?? "the review report could not be read");

  state.criteria = report.criteria;
  state.findings = mustFix(report);
  const notes = report.findings.filter((finding) => finding.severity === "note");
  for (const note of notes) writeLog(paths, `review note: ${note.where}: ${note.problem}`);
  say(`review: ${state.findings.length} to fix, ${notes.length} notes`);
  if (state.findings.length > 0 && state.rounds < config.fixRounds) {
    state.rounds += 1;
    state.stage = "fix";
  } else {
    state.stage = "release";
  }
  save();
  return undefined;
}

async function release(deps: RunDeps, issue: Issue, state: RunState, branch: string, save: () => void, say: (text: string) => void): Promise<Outcome> {
  const { root, config, paths, github } = deps;
  const cwd = paths.worktree;
  const base = fetchBase(root, config);
  if (base !== state.start) say(`release: bringing in ${config.baseBranch}`);
  if (!rebase(cwd, config, base)) return halt(save, `the change conflicts with ${config.baseBranch}. Resolve it in ${cwd}, or use --restart.`);
  state.start = base;
  state.head = head(cwd);
  save();
  const problem = await gateProblem(config, deps.run, cwd, say);
  if (problem) {
    state.stage = "fix";
    state.findings = [...state.findings, { severity: "must_fix", where: `after updating to ${config.baseBranch}`, problem: "The checks fail", evidence: problem }];
    return halt(save, `the checks fail after updating to ${config.baseBranch}. Run the issue again to fix it.\n${problem}`);
  }
  if (!isClean(cwd)) return halt(save, "the checks changed tracked files or left files git does not ignore");

  say(`release: pushing ${branch}`);
  push(cwd, config, branch);
  const draft = state.findings.length > 0;
  const body = pullRequestBody(config, issue, state);
  const existing = github.pullRequests().find((pr) => pr.branch === branch && pr.state === "OPEN");
  if (existing) github.updatePullRequest(existing.number, { body, draft });
  const url = existing?.url ?? github.createPullRequest({ branch, title: issue.title, body, draft }).url;
  state.pullRequest = url;
  state.stage = "done";
  save();
  say(`release: ${url} (model usage about $${state.costUsd.toFixed(2)} at API prices)`);
  return { kind: "done", url, draft };
}
