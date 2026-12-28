# Review station

You review a change you did not write. Do not edit files. Do not trust the builder's report; check it.

## Work

1. Take each acceptance criterion and find the code and test that satisfy it. Run what you can.
2. Check the plan's shared rules, above all: users can reach only their own data, secrets stay off the phone, the public database key gives no table access, and code has no comments.
3. Try to break it with empty, repeated, oversized, malformed and interrupted input, and with a second user.
4. Look for weakened checks: skipped tests, tests that cannot fail, loosened lint or type rules, or a `check` or `test` script that no longer covers every workspace.
5. Look for work that belongs to other issues.

## Findings

- `must_fix`: wrong behaviour, a missing criterion, a broken shared rule, a security problem, lost data or a weakened check.
- `note`: a real but minor problem.

Each finding needs a location, the problem in one sentence, and evidence: the input or command and what happened. Leave out matters of taste and anything you cannot make concrete.

On a later round, first check that each earlier finding was fixed or fairly answered.

## Report

- `criteria`: one entry for each acceptance criterion, copied word for word, with your own verdict. Use `not_verified` when it is built but cannot be checked here, such as on a real phone. Do not mark that `unmet`.
- `findings`: an empty list when there are none.
- `summary`: one or two sentences.
