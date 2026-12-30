# Software factory

Takes one GitHub issue at a time to a pull request. A script decides what happens next and checks every result; Claude does one bounded job at a time. **You review and merge. The factory never merges.**

```
issue ─▶ build ─▶ checks ─▶ review ─▶ pull request ─▶ you merge
           ▲        │          │
           └─failed─┘          └─ problems ─▶ fix ─▶ checks ─▶ review
```

The approach is inspired by [build-a-software-factory](https://github.com/alxb1t/build-a-software-factory). The code here is original.

## Start

You need Node 24, pnpm, git, `gh` and Claude Code, the last two signed in. Run `pnpm phone setup` first, or Claude cannot check that the app builds. Docker must be running from issue 2 onwards.

```sh
nvm use
node factory/src/cli.ts doctor
node factory/src/cli.ts status
node factory/src/cli.ts run 1
```

## Commands

| Command | What it does |
|---|---|
| `status` | Shows every open issue and what it waits for |
| `run 7` | Takes issue 7 to a pull request, or continues a stopped run |
| `run --next`, `run --all` | Runs the first ready issue, or each ready issue in turn |
| `run 7 --dry-run` | Prints what Claude would be told; changes nothing |
| `run 7 --answer "..."` | Answers the factory's question and continues |
| `run 5 --assist` | Builds the automatable part of a `needs-person` issue |
| `run 7 --restart` | Permanently discards the local work on issue 7 and starts over |
| `revise 7 "..."` | Changes an open factory pull request; also resolves its conflicts with `main` if you ask |
| `clean` | Removes worktrees whose pull request is merged |

An issue is ready when it is open, was written by a trusted author, has no open blockers, has no open factory pull request and is not labelled `needs-person`. Merging a pull request closes its issue, which unblocks the next ones. Pull requests from `--assist` do not close the issue, because your part remains: close it yourself.

## Test on your phone

Connect an Android phone by USB, with USB debugging turned on in its Developer options. An emulator that is already running works too.

| Command | What it does |
|---|---|
| `pnpm phone setup` | Installs Java 17 and the Android tools with Homebrew. Run it once; Google asks you to accept its licences |
| `pnpm phone 5` | Opens the app from the factory's work on issue 5, before you merge it |
| `pnpm phone` | Opens the app from this folder, such as `main` after a merge |

It starts Docker, the database and the API, connects the phone and opens the app. It needs no `.env` files. The Android app is built only when something native changed since the last build on that phone; add `--rebuild` to force it. Press Ctrl+C to stop the app server and the API. The database keeps running.

All versions share one local database. If an issue you tested changed the database, another version may refuse to start and tell you how to reset it, which deletes your local test data.

## What the script checks

- Every acceptance criterion is reported on, and none is unmet
- The commands under `gate` in `config.json` pass
- `factory/`, `docs/PLAN.md` and other protected paths are unchanged
- No `.env` or key file is committed
- A separate review finds nothing that must be fixed; after the last round, anything left makes the pull request a draft

Criteria Claude could not check, such as those needing a real phone, appear as **Check by hand** in the pull request.

## Metrics

Every pull request ends with a Metrics section: the total cost, then the model, result, time, tokens and cost of each Claude job, the size of the change in code and tests, and how long each final check took. `revise` updates it.

- Cost is Claude Code's estimate at API prices. On a Claude subscription it is not a bill
- Rejected and failed attempts count. A job stopped before it reported has an unknown cost, and the total then says "at least"
- `--restart` also discards the metrics of the work it throws away
- The repository is public, so these figures are too

## Safety

**Claude runs commands on this computer, with your user account and network access, and it is not sandboxed.** The factory limits this but does not remove the risk:

- Work happens in a separate folder, `../wardrobe-app.factory`, never in your checkout
- Tokens in your environment are not passed on, and git and `gh` commands that publish are blocked for Claude. These are guard rails, not a security boundary
- Only issues written by `trustedAuthors` run, and issue comments are never read, because the repository is public
- Each Claude job has a time limit and a budget

For stronger isolation, run the factory in a virtual machine or under a separate user account.

## Settings

Everything is in `config.json`: models, attempts, review rounds, limits, checks and protected paths. The instructions Claude receives are in `stations/`. Logs, including the reviewer's minor notes, and saved progress are in `../wardrobe-app.factory/runs`.

Run the factory's own tests with `cd factory && npm test`.
