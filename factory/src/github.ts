import { capture } from "./process.ts";
import type { Config, GitHub, Issue, PullRequest } from "./types.ts";

const ISSUES_QUERY = `query($owner: String!, $name: String!, $endCursor: String) {
  repository(owner: $owner, name: $name) {
    issues(first: 100, after: $endCursor, orderBy: {field: CREATED_AT, direction: ASC}) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number title body state
        author { login }
        labels(first: 50) { nodes { name } }
        blockedBy(first: 100) { nodes { number state } }
      }
    }
  }
}`;

type IssueNode = {
  number: number;
  title: string;
  body: string;
  state: string;
  author: { login: string } | null;
  labels: { nodes: { name: string }[] };
  blockedBy: { nodes: { number: number; state: string }[] };
};

type IssuePage = { data: { repository: { issues: { nodes: IssueNode[] } } } };

export function toIssue(node: IssueNode): Issue {
  return {
    number: node.number,
    title: node.title,
    body: node.body,
    open: node.state === "OPEN",
    author: node.author?.login ?? "",
    labels: node.labels.nodes.map((label) => label.name),
    blockedBy: node.blockedBy.nodes.map((blocker) => ({ number: blocker.number, open: blocker.state === "OPEN" })),
  };
}

export function gitHub(config: Config, root: string): GitHub {
  const gh = (args: string[], input?: string): string => {
    const result = capture("gh", args, root, input);
    if (result.code !== 0) throw new Error(`gh ${args.slice(0, 2).join(" ")} failed: ${result.errors.trim()}`);
    return result.output.trim();
  };
  const [owner, name] = config.repo.split("/");

  const pullRequests = (): PullRequest[] => {
    const listed = JSON.parse(gh(["pr", "list", "-R", config.repo, "--state", "all", "--limit", "500", "--json", "number,url,headRefName,state,isCrossRepository"]));
    return listed
      .filter((pr: { isCrossRepository: boolean }) => !pr.isCrossRepository)
      .map((pr: { number: number; url: string; headRefName: string; state: PullRequest["state"] }) => ({ number: pr.number, url: pr.url, branch: pr.headRefName, state: pr.state }));
  };

  return {
    issues: () => {
      const pages: IssuePage[] = JSON.parse(gh(["api", "graphql", "--paginate", "--slurp", "-f", `query=${ISSUES_QUERY}`, "-f", `owner=${owner}`, "-f", `name=${name}`]));
      return pages.flatMap((page) => page.data.repository.issues.nodes.map(toIssue));
    },
    pullRequests,
    createPullRequest: ({ branch, title, body, draft }) => {
      const url = gh(["pr", "create", "-R", config.repo, "--base", config.baseBranch, "--head", branch, "--title", title, "--body-file", "-", ...(draft ? ["--draft"] : [])], body);
      return { number: Number(url.split("/").at(-1)), url, branch, state: "OPEN" };
    },
    updatePullRequest: (number, { body, draft }) => {
      gh(["pr", "edit", String(number), "-R", config.repo, "--body-file", "-"], body);
      gh(["pr", "ready", String(number), "-R", config.repo, ...(draft ? ["--undo"] : [])]);
    },
  };
}
