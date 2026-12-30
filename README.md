# Wardrobe

A digital closet that helps you decide what to wear. See [docs/PLAN.md](docs/PLAN.md).

| Folder            | Contents                             |
| ----------------- | ------------------------------------ |
| `apps/mobile`     | Android app (Expo development build) |
| `apps/api`        | Fastify API                          |
| `packages/shared` | Zod schemas and types used by both   |
| `supabase`        | Local Supabase settings, migrations  |
| `tools/eslint`    | Local lint rules                     |
| `tools/e2e`       | Builds and runs the end-to-end tests |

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

The seed script runs only against a local Supabase, and does nothing if the test user already has clothes.

Changes to `supabase/config.jsonc` or `supabase/templates` take effect after `pnpm db:stop` and `pnpm db:start`.

### Read local emails

The local Supabase sends no real email. Every message, including sign-in codes, is caught by Mailpit: open `http://127.0.0.1:54324` in a browser on your computer. The code is in the newest "Your Wardrobe sign-in code" message. Any address works, and a new address creates an account.

A code is 6 digits and works for 10 minutes. The template is `supabase/templates/sign-in-code.html`. A hosted Supabase project needs the same template for both "Magic Link" and "Confirm signup", a 6-digit code and a 600-second expiry; the app relies on that expiry to tell an expired code from a wrong one.

Just after `pnpm db:start`, Auth can send its default link email for about 10 seconds. Request another code.

Every table has row-level security with no policies, so the public key cannot read or write them. A new table needs `enable row level security` in its migration.

## Run the API

With the database running:

```sh
cp apps/api/.env.example apps/api/.env
pnpm api
```

The weather and city search need the computer to reach [Open-Meteo](https://open-meteo.com/). No key is needed.

While it runs, the API deletes uploads that no item has used for 24 hours, exports older than 24 hours and any files left by deleted accounts. It does this at start and then every hour.

In another terminal, `curl http://localhost:3000/health` returns `{"status":"ok"}`.

| Variable               | Meaning                                                                                             |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| `SUPABASE_URL`         | Supabase project that issues the tokens                                                             |
| `DATABASE_URL`         | PostgreSQL connection string                                                                        |
| `SUPABASE_SERVICE_KEY` | Service key, used to sign photo links. Can stay empty for a local Supabase. Never put it in the app |
| `HOST`, `PORT`         | Address the API listens on, both optional                                                           |

The values in `.env.example` are those of the local Supabase. See [docs/api.md](docs/api.md) for authentication, errors, limits and logging.

## Run the app

On macOS, one command does everything below for a phone connected by USB:

```sh
pnpm phone setup
pnpm phone
```

Run `setup` once; it installs Java and the Android tools. See [factory/README.md](factory/README.md#test-on-your-phone). To do it by hand instead:

With the database and the API running, create the app's settings:

```sh
cp apps/mobile/.env.example apps/mobile/.env
pnpm exec supabase status
```

Copy the publishable key from the status output into `apps/mobile/.env`.

| Variable                               | Meaning                                         |
| -------------------------------------- | ----------------------------------------------- |
| `EXPO_PUBLIC_API_URL`                  | Address of the API, as the phone sees it        |
| `EXPO_PUBLIC_SUPABASE_URL`             | Address of Supabase, as the phone sees it       |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public key, safe to ship. Never the service key |

Start an emulator or connect a phone, then build and install the development build:

```sh
pnpm android
```

The first build takes several minutes. It also starts the development server. Later, if the app is already installed and only TypeScript has changed, start the server alone:

```sh
pnpm mobile
```

Build again with `pnpm android` after pulling a change that adds a native library or edits `apps/mobile/app.json`. Restart the development server after editing `.env`.

Sign in with any email address and [read the code](#read-local-emails). Settings, in the header, shows whether the app can reach the API.

"Add item", on the Closet tab, takes or chooses a photo, shows it beside its cutout and saves it with the item's details. The photo is uploaded when you save. The Closet tab shows the clothes as a photo grid that loads more as you scroll, with search and filters. Tap an item to see its details, then "Edit item" to change it, replace its photo or delete it.

"New outfit", on the Outfits tab, puts together a top and bottom or a one-piece, shoes, outer layers and accessories. Each slot opens the closet at that category. Tap a saved outfit to edit, duplicate or delete it. An outfit with a deleted or missing piece is marked "Incomplete" and offers to replace it.

"Wear today", under a saved outfit, logs it in one tap and offers to undo. "History", in the header, shows what was worn day by day. "Log clothes" there records any items for today or an earlier date, and each entry can be edited or deleted.

The Today tab shows the weather for the phone's approximate location or for a city you choose, also under "Location" in Settings. The app asks for location permission only when you tap "Use my approximate location". Without the weather, it shows today's last result, or asks whether it is cold, mild or hot.

The Insights tab shows the most and least worn items, those not worn in 90 days and the cost per wear. Choose the currency for all prices in Settings; amounts are not converted.

"Export my data" in Settings prepares a ZIP file of your data and photos and gives a download link that works for 24 hours. "Delete account", also there, permanently removes the account and everything in it after you type `DELETE`.

Settings also turns on an evening reminder, which is off by default, and sets its time. Android asks for notification permission only then. The reminder is scheduled on the phone, skips a day already logged on that phone and opens "Log clothes" for that day when tapped. Android may deliver it a few minutes late. The phone holds the next 60 days of reminders and tops them up whenever the app is opened.

`expo-notifications` does not move its alarms when the time zone changes, so the local module in `apps/mobile/modules/reminder-time-zone` does. It needs the library built from source, set under `expo.autolinking` in `apps/mobile/package.json`.

The app keeps the clothes, outfits, history and insights it has loaded, their photos, your settings and today's weather on the phone, so they can be viewed without a connection. Search, filters and saving need one. Signing out removes them all.

In a development build, Settings also has "Test background removal", which shows a photo beside its cutout. Use a real phone with Google Play services: the model is downloaded on first use. See [docs/decisions/background-removal.md](docs/decisions/background-removal.md).

## Reach the local API and Supabase

`localhost` on a phone or emulator means that device, not your computer.

### Android emulator

The emulator reaches your computer at `10.0.2.2`. The values in `.env.example` already use it:

```sh
EXPO_PUBLIC_API_URL=http://10.0.2.2:3000
EXPO_PUBLIC_SUPABASE_URL=http://10.0.2.2:54321
```

### Physical phone over USB

With USB debugging on, forward the phone's ports to your computer:

```sh
adb reverse tcp:8081 tcp:8081
adb reverse tcp:3000 tcp:3000
adb reverse tcp:54321 tcp:54321
```

Then set:

```sh
EXPO_PUBLIC_API_URL=http://localhost:3000
EXPO_PUBLIC_SUPABASE_URL=http://localhost:54321
```

Run the `adb reverse` commands again after reconnecting the phone.

### Physical phone over Wi-Fi

Put the phone and computer on the same network and find the computer's address, for example with `ipconfig getifaddr en0` on macOS, `hostname -I` on Linux or `ipconfig` on Windows. With the address `192.168.1.20`, set:

```sh
EXPO_PUBLIC_API_URL=http://192.168.1.20:3000
EXPO_PUBLIC_SUPABASE_URL=http://192.168.1.20:54321
```

Allow ports 3000, 8081 and 54321 through the computer's firewall. To check the connection, open `http://192.168.1.20:3000/health` in the phone's browser. Use this only on a network you trust: the local Supabase has well-known keys.

In all three cases, leave `SUPABASE_URL` in `apps/api/.env` as `http://127.0.0.1:54321`. Local tokens name that address as their issuer, whichever address the phone used.

## Checks

```sh
pnpm check
pnpm test
```

`pnpm check` runs type checks, lint and the format check. `pnpm format` fixes formatting.

`pnpm test` needs Docker. It starts Supabase if it is not running, applies new migrations, leaves it running, and removes the test users it creates.

## End-to-end tests

[Maestro](https://docs.maestro.dev/maestro-cli/how-to-install-maestro-cli) signs in, adds clothes, creates and wears an outfit, logs a suggestion and checks Insights. It runs a release build against the local backend, and CI runs it on every pull request. It is not part of `pnpm test`, because it needs an emulator.

You need Docker, the Android tools above, Maestro 2.14.0 and one running emulator with Google APIs (CI uses API 35). Stop the API first, then:

```sh
pnpm e2e:build
pnpm e2e
```

`pnpm e2e:build` regenerates `apps/mobile/android` and builds the app for `10.0.2.2`, the emulator's name for your computer. Only this build allows plain HTTP (`WARDROBE_LOCAL_HTTP=true`). `pnpm e2e` installs it, starts the API, creates a new account and adds three pictures to the emulator's gallery. Screenshots, logs and the API log are in `apps/mobile/.maestro/output/`.

The checks made before releasing version 1 are recorded in [docs/verification/version-1.md](docs/verification/version-1.md).

## No code comments

The `local/no-comments` lint rule rejects all comments in TypeScript and JavaScript files. Put lasting explanations in `docs/`. It allows only:

- `@ts-expect-error`, on one line, with an optional reason
- `@vitest-environment` and `@jest-environment`
- `/// <reference types|path|lib="..." />`

It skips generated files: `*.generated.*`, `expo-env.d.ts`, `.expo/`, `dist/` and the native folders `apps/mobile/android/` and `apps/mobile/ios/`.

Inline ESLint configuration, including `eslint-disable`, is turned off for the whole repository. Change `eslint.config.mjs` if a rule needs an exception.
