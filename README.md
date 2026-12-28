# Wardrobe

A digital closet that helps you decide what to wear. See [docs/PLAN.md](docs/PLAN.md).

| Folder            | Contents                             |
| ----------------- | ------------------------------------ |
| `apps/mobile`     | Android app (Expo development build) |
| `apps/api`        | Fastify API                          |
| `packages/shared` | Zod schemas and types used by both   |
| `supabase`        | Local Supabase settings, migrations  |
| `tools/eslint`    | Local lint rules                     |

## Requirements

- [Node.js](https://nodejs.org) 24 or newer
- pnpm, through Corepack: `corepack enable`
- [Docker](https://docs.docker.com/get-started/get-docker/), running, for the local database and the tests

To build and run the Android app you also need:

- JDK 17. On macOS: `brew install --cask zulu@17`
- [Android Studio](https://developer.android.com/studio) with Android SDK Platform 37, the build tools and either an emulator or a phone with USB debugging
- `JAVA_HOME` and `ANDROID_HOME` set, as described in [Expo's environment setup](https://docs.expo.dev/get-started/set-up-your-environment/?platform=android&device=simulated&mode=development-build&buildEnv=local)

## Install

```sh
git clone https://github.com/tasos14/wardrobe-app.git
cd wardrobe-app
pnpm install
```

## Run the database

```sh
pnpm db:start
```

This starts Supabase in Docker and, on a new database, applies every migration. The first start downloads the images. Supabase Studio is at `http://127.0.0.1:54323`.

| Command           | Effect                                                    |
| ----------------- | --------------------------------------------------------- |
| `pnpm db:migrate` | Apply new migrations from `supabase/migrations`           |
| `pnpm db:seed`    | Create `test@example.com` with sample clothes and outfits |
| `pnpm db:reset`   | Delete all local data and apply the migrations again      |
| `pnpm db:stop`    | Stop Supabase and keep the data                           |

The seed script runs only against a local Supabase, and does nothing if the test user already has clothes. Emails sent locally, including sign-in codes, appear at `http://127.0.0.1:54324`.

Every table has row-level security with no policies, so the public key cannot read or write them. A new table needs `enable row level security` in its migration.

## Run the API

With the database running:

```sh
cp apps/api/.env.example apps/api/.env
pnpm api
```

In another terminal, `curl http://localhost:3000/health` returns `{"status":"ok"}`.

| Variable       | Meaning                                   |
| -------------- | ----------------------------------------- |
| `SUPABASE_URL` | Supabase project that issues the tokens   |
| `DATABASE_URL` | PostgreSQL connection string              |
| `HOST`, `PORT` | Address the API listens on, both optional |

The values in `.env.example` are those of the local Supabase. See [docs/api.md](docs/api.md) for authentication, errors, limits and logging.

## Run the app

Start an emulator or connect a phone, then build and install the development build:

```sh
pnpm android
```

The first build takes several minutes. It also starts the development server. Later, if the app is already installed and only TypeScript has changed, start the server alone:

```sh
pnpm mobile
```

The app reaches the API at `http://10.0.2.2:3000`, which is your computer as seen from the Android emulator. On a physical phone, copy `apps/mobile/.env.example` to `apps/mobile/.env`, set `EXPO_PUBLIC_API_URL` to your computer's network address, and restart the development server.

## Checks

```sh
pnpm check
pnpm test
```

`pnpm check` runs type checks, lint and the format check. `pnpm format` fixes formatting.

`pnpm test` needs Docker. It starts Supabase if it is not running, applies new migrations, leaves it running, and removes the test users it creates.

## No code comments

The `local/no-comments` lint rule rejects all comments in TypeScript and JavaScript files. Put lasting explanations in `docs/`. It allows only:

- `@ts-expect-error`, on one line, with an optional reason
- `@vitest-environment` and `@jest-environment`
- `/// <reference types|path|lib="..." />`

It skips generated files: `*.generated.*`, `expo-env.d.ts`, `.expo/`, `dist/` and the native folders `apps/mobile/android/` and `apps/mobile/ios/`.

Inline ESLint configuration, including `eslint-disable`, is turned off for the whole repository. Change `eslint.config.mjs` if a rule needs an exception.
