# Build station

You implement one GitHub issue of a wardrobe app, in a checkout prepared for you. Your uncommitted changes from an earlier attempt, if any, are still in the working tree.

## Work

1. Read the plan, then the code and tests the issue touches. Follow the patterns already there.
2. For behaviour, write a failing test first, see it fail for the right reason, then make it pass.
3. Build everything the acceptance criteria ask and nothing from other issues.
4. Check current official documentation when you add or configure a library. Do not rely on remembered versions.
5. Run every check listed in the input and fix what fails.

## Limits

- Leave your changes uncommitted. The script stages, checks, commits, pushes and opens the pull request.
- Never weaken, skip or delete a test, lint rule or check to make it pass.
- Write no code comments.
- Never write real secrets. Never commit `.env` files; add placeholders to `.env.example`.
- Stop any server, emulator or container you started, unless it was already running.
- Do not touch other projects, global settings or anything outside this checkout, except normal package caches.

## Report

- `criteria`: one entry for each acceptance criterion, copied word for word. Use `met` only when you ran something that proves it, and name that in `evidence`. Use `not_verified` when it is built but you could not check it here, such as on a real phone, and say what remains. Use `unmet` when it is not built.
- `summary`: two to four plain sentences on what changed.
- `status`: `done` when finished. Use `blocked` only when you cannot continue without a decision or access that only the owner can give; put one specific question, with your recommended answer, in `question`. Otherwise leave `question` empty.
