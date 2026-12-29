import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { claudeAgent } from "./agent.ts";
import { androidEnv } from "./android.ts";
import { fetchBase, isClean, mainFolder, removeWorktree } from "./git.ts";
import { gitHub } from "./github.ts";
import { capture, runCommand, stopRunning } from "./process.ts";
import { buildPrompt } from "./prompts.ts";
import { branchFor, describe, readyIssues, refusal, standing } from "./queue.ts";
import { runIssue } from "./run.ts";
import { forgetState, newState, pathsFor, readState, saveState, takeLock } from "./state.ts";
import type { Config, GitHub, Issue, Outcome } from "./types.ts";

const USAGE = `Usage: node factory/src/cli.ts <command>

  doctor                      check that this computer is ready
  status                      show every open issue and what it waits for
  run <issue>                 take one issue to a pull request, or continue it
  run --next                  run the first ready issue
  run --all                   run every ready issue, one after another
  revise <issue> "<request>"  change an open factory pull request
  clean                       remove worktrees whose pull request is merged

Options for run:
  --dry-run                   print the build prompt; change nothing
  --assist                    build the automatable part of a needs-person issue
  --answer "<text>"           answer the factory's question and continue
  --restart                   discard the local work on an issue and start over`;

const root = mainFolder(fileURLToPath(new URL("../../", import.meta.url)));
const config: Config = JSON.parse(readFileSync(new URL("../config.json", import.meta.url), "utf8"));

class Refused extends Error {}

Object.assign(process.env, androidEnv());

function doctor(): number {
  const [major, minor] = process.versions.node.split(".").map(Number);
  const checks: [string, boolean, string][] = [
    ["Node 22.18 or later", major > 22 || (major === 22 && minor >= 18), "run: nvm use"],
    ["git", capture("git", ["--version"], root).code === 0, "install git"],
    ["pnpm", capture("pnpm", ["--version"], root).code === 0, "run: corepack enable"],
    ["Claude Code", capture("claude", ["--version"], root).code === 0, "install Claude Code and sign in"],
    ["GitHub sign-in", capture("gh", ["auth", "status"], root).code === 0, "run: gh auth login"],
    ["Docker is running", capture("docker", ["info"], root).code === 0, "start Docker Desktop (needed from issue 2)"],
    ["Java", capture("java", ["-version"], root).code === 0, "run: pnpm phone setup (needed to build the app)"],
    ["Android SDK", existsSync(process.env.ANDROID_HOME ?? ""), "run: pnpm phone setup (needed to build the app)"],
    ["Factory files are committed", isClean(root), "commit your changes; runs start from the pushed base branch"],
  ];
  for (const [name, ok, fix] of checks) console.log(`${ok ? "ok     " : "MISSING"} ${name}${ok ? "" : `: ${fix}`}`);
  return checks.every(([, ok]) => ok) ? 0 : 1;
}

function status(github: GitHub): number {
  const pullRequests = github.pullRequests();
  for (const issue of github.issues().filter((item) => item.open)) {
    const saved = readState(pathsFor(root, config, issue.number));
    const local = saved && saved.stage !== "done" ? ` [local run: ${saved.question ? "has a question" : saved.stage}]` : "";
    console.log(`#${String(issue.number).padEnd(3)} ${issue.title}\n     ${describe(standing(config, issue, pullRequests))}${local}`);
  }
  return 0;
}

function report(issue: number, outcome: Outcome): number {
  if (outcome.kind === "done") {
    console.log(`\n#${issue}: ${outcome.draft ? "draft pull request with unresolved findings" : "pull request ready for you to review"}: ${outcome.url}`);
    return 0;
  }
  if (outcome.kind === "question") {
    console.log(`\n#${issue} has a question:\n${outcome.question}\n\nAnswer with: node factory/src/cli.ts run ${issue} --answer "<text>"`);
    return 4;
  }
  console.log(`\n#${issue} stopped: ${outcome.why}\n\nLog: ${pathsFor(root, config, issue).log}\nContinue with: node factory/src/cli.ts run ${issue}`);
  return 3;
}

const find = (issues: Issue[], number: number): Issue => {
  const issue = issues.find((item) => item.number === number);
  if (!issue) throw new Refused(`Issue ${number} does not exist in ${config.repo}.`);
  return issue;
};

async function execute(github: GitHub, issue: Issue, assist: boolean, answer?: string): Promise<number> {
  const paths = pathsFor(root, config, issue.number);
  const outcome = await runIssue({ root, config, paths, github, agent: claudeAgent(config), run: runCommand, print: console.log }, { issue, assist, answer });
  return report(issue.number, outcome);
}

type RunOptions = { next?: boolean; all?: boolean; "dry-run"?: boolean; assist?: boolean; restart?: boolean; answer?: string };

async function run(github: GitHub, target: string | undefined, options: RunOptions): Promise<number> {
  const issues = github.issues();
  const pullRequests = github.pullRequests();
  if (!target) {
    if (!options.next && !options.all) throw new Refused(USAGE);
    const ready = readyIssues(config, issues, pullRequests).slice(0, options.next ? 1 : undefined);
    if (ready.length === 0) console.log("No issue is ready. Run status to see what each one waits for.");
    let worst = 0;
    for (const issue of ready) {
      if (options["dry-run"]) console.log(`#${issue.number} ${issue.title}`);
      else worst = Math.max(worst, await execute(github, issue, false));
    }
    return worst;
  }

  const issue = find(issues, Number(target));
  const refused = refusal(config, issue, pullRequests, options.assist ?? false);
  if (refused) throw new Refused(refused);
  if (options["dry-run"]) {
    console.log(buildPrompt(config, "build", issue, newState(issue.number, options.assist ?? false, "")));
    return 0;
  }
  const paths = pathsFor(root, config, issue.number);
  if (options.restart) {
    removeWorktree(root, paths.worktree, branchFor(config, issue.number));
    forgetState(paths);
  }
  return execute(github, issue, options.assist ?? false, options.answer);
}

async function revise(github: GitHub, target: string | undefined, request: string | undefined): Promise<number> {
  if (!target || !request) throw new Refused(USAGE);
  const issue = find(github.issues(), Number(target));
  if (!config.trustedAuthors.includes(issue.author)) throw new Refused(`Issue ${issue.number} was not written by a trusted author.`);
  const now = standing(config, issue, github.pullRequests());
  const paths = pathsFor(root, config, issue.number);
  const state = readState(paths);
  if (now.kind !== "in-review" || !state || state.stage !== "done") throw new Refused(`Issue ${issue.number} has no finished local run with an open pull request.`);
  state.stage = "fix";
  state.rounds = 0;
  state.answers.push(request);
  state.findings = [...state.findings, { severity: "must_fix", where: "the project owner's request", problem: request, evidence: "asked for after reading the pull request" }];
  saveState(paths, state);
  return execute(github, issue, state.assist);
}

function clean(github: GitHub): number {
  fetchBase(root, config);
  for (const pr of github.pullRequests().filter((item) => item.state === "MERGED" && item.branch.startsWith(config.branchPrefix))) {
    const issue = Number(pr.branch.slice(config.branchPrefix.length));
    const paths = pathsFor(root, config, issue);
    const state = readState(paths);
    if (state?.pullRequest !== pr.url) continue;
    removeWorktree(root, paths.worktree, pr.branch);
    forgetState(paths);
    console.log(`Removed the worktree for #${issue}`);
  }
  return 0;
}

async function main(): Promise<number> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      next: { type: "boolean" }, all: { type: "boolean" }, "dry-run": { type: "boolean" }, assist: { type: "boolean" },
      restart: { type: "boolean" }, answer: { type: "string" }, help: { type: "boolean", short: "h" },
    },
  });
  const [command, target, request] = positionals;
  if (values.help || !command) {
    console.log(USAGE);
    return command || values.help ? 0 : 2;
  }
  if (command === "doctor") return doctor();
  const github = gitHub(config, root);
  if (command === "status") return status(github);
  if (command === "run" && values["dry-run"]) return run(github, target, values);
  if (!["run", "revise", "clean"].includes(command)) throw new Refused(USAGE);

  const release = takeLock(pathsFor(root, config, 0));
  const stop = () => {
    stopRunning();
    release();
    process.exit(130);
  };
  process.once("SIGINT", stop).once("SIGTERM", stop);
  try {
    if (command === "run") return await run(github, target, values);
    if (command === "revise") return await revise(github, target, request);
    return clean(github);
  } finally {
    release();
  }
}

try {
  process.exitCode = await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = error instanceof Refused ? 2 : 1;
}
