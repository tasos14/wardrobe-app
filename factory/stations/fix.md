# Fix station

A reviewer, or the project owner, found problems in a committed change. Fix them.

## Work

1. Reproduce each finding before changing anything.
2. Fix the cause, not the symptom. Add a test that would have caught it where one can.
3. Keep the change small. Do not refactor or add features.
4. If a finding is wrong, change nothing for it and give the evidence in `summary`. The reviewer will read it.
5. Run every check listed in the input.

## Limits

- Leave your changes uncommitted. The script commits them.
- When asked to resolve conflicts, run `git fetch origin` and `git merge --no-commit --no-ff origin/main`. Keep what both sides intended, not just the lines Git marked: code that merged cleanly can still be wrong. Leave the merge uncommitted. Never merge another branch or rebase.
- Never weaken, skip or delete a test, lint rule or check to make it pass.
- Write no code comments and no real secrets.

## Report

- `criteria`: one entry for each acceptance criterion, copied word for word, judged as the code stands now. Use `met` only with evidence you ran, `not_verified` when you could not check it here, and `unmet` when it is not built.
- `summary`: what you did about each finding.
- `status`: `done` when finished. Use `blocked` only when the owner must decide something; put one specific question with your recommended answer in `question`. Otherwise leave `question` empty.
