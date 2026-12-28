# Wardrobe app: implementation plan

A digital closet that helps people decide what to wear, see what they own and learn what they actually use. Public product, Android first, iPhone later.

Each step in "Issues" becomes one GitHub issue. Every issue must also link to this file, because the shared rules below apply to all of them.

## Scope

**In version 1:** sign-in, clothes, outfits, wear log, daily suggestions, insights, reminder, data export, account deletion.

**Not in version 1:** laundry or availability tracking, AI styling, automatic category recognition, shop or email imports, splitting outfit photos, social features, ads, payments, two-way offline sync, iPhone and Mac builds.

**Version 1 is done when** a new user on a real Android phone can sign in, add clothes, create and reuse an outfit, get a suggestion, log it and see it in insights.

## Technology

| Area | Choice |
|---|---|
| Repository | One repository, pnpm workspaces: `apps/mobile`, `apps/api`, `packages/shared` |
| App | React Native with Expo, TypeScript, Expo Router, TanStack Query |
| API | Fastify, TypeScript, Drizzle |
| Shared | Zod schemas and types used by both app and API |
| Platform | Supabase: accounts, PostgreSQL, private photo storage. Local development uses the Supabase CLI in Docker |
| Tests | Vitest for API and shared code, React Native Testing Library for the app, Maestro for end-to-end |

Use current stable versions and pin them in the lockfile.

## Shared rules

1. **Data access:** the app uses Supabase directly only for sign-in and for uploading or downloading photos through signed links. Everything else goes through the API.
2. **Database lockdown:** enable row-level security on every table, with no policies for the `anon` or `authenticated` roles. The public Supabase key ships inside the app, so direct table access must be denied.
3. **Ownership:** the API takes the user ID from the verified token, never from the request. Every query is scoped to it. Another user's record returns 404. Every endpoint has a test for this.
4. **Secrets:** the Supabase service key, database URL and weather key exist only on the API. Commit `.env.example`, never `.env`.
5. **Development build:** background removal needs native code, so the app runs in an Expo development build, not Expo Go.
6. **Text:** all user-facing text goes through the translation layer. English only for now.
7. **Offline:** previously loaded data stays viewable. Saving needs a connection, and a failed save shows a clear error without losing what the user typed.
8. **Accessibility:** controls have labels, touch targets are at least 48dp, and colour is never the only signal.
9. **Dates:** wear dates are calendar dates in the user's local time zone. Timestamps are UTC.
10. **No code comments:** TypeScript and JavaScript files contain no comments, including JSX and doc comments. Use clear names and small functions; put lasting explanations in `docs/`. The only exceptions are directives that tools require, such as `@ts-expect-error`, and generated files. Never disable the lint rule to get around this.
11. **Root commands:** `pnpm check` runs type checks, lint and format checks for every workspace, and `pnpm test` runs every automated test. Both must work from a clean clone after `pnpm install`, starting any local service they need. The software factory and CI both rely on them.
12. **Software factory:** `factory/` builds this repository's issues and is not part of the product. Issues never change it. Keep it out of the pnpm workspaces, type checks and formatting, but not out of the `no-comments` rule.
13. **Every issue:** includes tests, passes CI and keeps the README setup steps correct.

## Data model

All tables have `id` (uuid) and `created_at`. User-owned tables have `user_id`.

- **profiles:** `user_id`, `currency`, `location_mode` (device, city, none), `city_name`, `city_lat`, `city_lon`, `reminder_time` (nullable)
- **items:** `category`, `color`, `warmth`, `occasions[]`, `brand`, `price`, `purchase_date`, `notes`, `original_photo_path`, `cutout_photo_path` (nullable), `updated_at`, `deleted_at`
- **outfits:** `name` (nullable), `updated_at`, `deleted_at`
- **outfit_items:** `outfit_id`, `item_id`
- **wear_logs:** `worn_on`, `outfit_id` (nullable), `source` (suggestion, outfit, manual)
- **wear_log_items:** `wear_log_id`, `item_id`
- **suggestion_feedback:** `item_ids[]`, `action` (worn, saved, skipped), `occasion`

**Allowed values**
- `category`: top, bottom, one_piece, outer, shoes, accessory
- `warmth`: light, medium, warm
- `occasions`: work, casual, formal, sport (at least one)
- `color`: black, white, grey, beige, brown, navy, blue, green, yellow, orange, red, pink, purple, multicolour

**Rules**
- A valid outfit has either one top and one bottom, or one one-piece; exactly one pair of shoes; and any number of outer layers and accessories. No item appears twice.
- Deleting an item or outfit sets `deleted_at`. It leaves the closet but remains, with its photo, in wear history.
- An outfit containing a deleted item is shown as incomplete. It cannot be logged or suggested until the piece is replaced.
- `wear_log_items` is a snapshot. Editing an outfit never changes past logs.
- An item counts as worn at most once per calendar date.

## API

JSON under `/v1`, authenticated with the Supabase access token. Errors use `{ "error": { "code", "message", "fields?" } }`. Lists use cursor pagination.

| Endpoint | Purpose |
|---|---|
| `GET /health` | Health check, no sign-in |
| `GET, PATCH /v1/profile` | Settings |
| `POST /v1/uploads` | Signed upload link for one photo |
| `GET, POST /v1/items`, `GET, PATCH, DELETE /v1/items/:id` | Clothes, with search and filters |
| `GET, POST /v1/outfits`, `GET, PATCH, DELETE /v1/outfits/:id` | Outfits |
| `GET, POST /v1/wear-logs`, `PATCH, DELETE /v1/wear-logs/:id` | Wear history |
| `GET /v1/weather` | Today's weather for a location |
| `GET /v1/cities?q=` | City search |
| `POST /v1/suggestions` | Up to three suggestions |
| `POST /v1/suggestions/feedback` | Record a skip or save |
| `GET /v1/insights` | Usage figures |
| `POST /v1/export` | Data export |
| `DELETE /v1/account` | Permanent account deletion |

## Suggestion rules

The engine is a pure function: the same input, date and random seed give the same result.

**Temperature bands**, using today's average daytime "feels like" temperature: cold is below 12°C, mild is 12 to 21°C, hot is 22°C and above.

**Filters**
1. Every piece matches the chosen occasion. Accessories are exempt.
2. Hot: no warm pieces and no outer layers.
3. Mild: any warmth, outer layer optional.
4. Cold: no light bottoms or one-pieces. Include a medium or warm outer layer when the user owns a match.
5. The result is a valid outfit.

**Score**

| Factor | Points |
|---|---|
| Recency | 0 to 40. Average across pieces: 0 if worn today or yesterday, rising to 40 at 30 days or never worn |
| Colour | 0 to 30. Neutrals (black, white, grey, beige, brown, navy) match everything; one accent colour scores full; two different accents score half; three or more score 0 |
| Feedback | -20 to 20. Based on worn, saved and skipped combinations in the last 60 days |
| Saved outfit | 10 if it matches a saved outfit |

**Selection:** return the best three. Do not repeat a top or one-piece across the three when alternatives exist. Do not return a combination skipped today. Each suggestion includes one or two plain reasons, such as "Not worn in 3 weeks" or "Good for 12°C".

**Not enough clothes:** return which categories are missing for this occasion and weather, not an empty list.

---

# Issues

"Needs a person" marks work an automated agent cannot complete alone.

## 1. Set up the repository, tooling and CI

**Depends on:** nothing

Create the workspace with the Expo app, Fastify API and shared package, each with a minimal working example.

**Acceptance criteria**
- [ ] A clean clone installs and starts using only the README
- [ ] The app builds as an Android development build and shows a placeholder screen
- [ ] `GET /health` returns 200
- [ ] App and API both import a schema from `packages/shared`
- [ ] TypeScript strict mode, ESLint and formatting are configured
- [ ] A local ESLint rule, `no-comments`, reports every line, block, JSX and doc comment as an error in all workspaces, including tests and config files
- [ ] The rule allows only a short, explicit list of tool directives, skips generated files, and cannot be turned off by an inline `eslint-disable` comment
- [ ] The rule has its own tests for each comment type, each allowed directive, and comment-like text inside strings and URLs
- [ ] GitHub Actions runs type checks, lint and tests on every pull request

## 2. Add local Supabase and the database schema

**Depends on:** 1

**Acceptance criteria**
- [ ] One command starts Supabase locally in Docker; another applies migrations
- [ ] Migrations create every table in "Data model", with foreign keys, value checks and indexes for per-user lists and wear dates
- [ ] Row-level security is on for every table, and a test proves the public key cannot read or write any of them, signed in or not
- [ ] A private `photos` bucket exists, accepts only JPEG, PNG and WebP, and has a 10 MB limit
- [ ] A seed script creates a test user with at least 15 varied items and 3 outfits
- [ ] CI runs migrations against a fresh database

## 3. Add API authentication and shared request handling

**Depends on:** 2

**Acceptance criteria**
- [ ] `/v1` routes verify the Supabase token's signature, expiry, issuer and audience; failures return 401
- [ ] Requests are validated with shared Zod schemas; failures return 400 with field details
- [ ] All errors use the documented shape and never expose internals
- [ ] A profile is created on a user's first request, and `GET` and `PATCH /v1/profile` work
- [ ] Rate limiting is on, and logs contain no tokens, emails or locations
- [ ] Test helpers exist for creating two users and checking ownership rules

## 4. Build the app shell, navigation and emailed-code sign-in

**Depends on:** 3

Tabs: Today, Closet, Outfits, Insights. Settings opens from the header. Unbuilt tabs show an empty state.

**Acceptance criteria**
- [ ] A user enters an email, receives a 6-digit code and signs in; a new email creates an account
- [ ] The local email template shows the code, and the README explains where to read local emails
- [ ] Wrong code, expired code, resend and no connection all have clear messages
- [ ] The session survives restarts, refreshes automatically and is stored securely
- [ ] Signing out clears the session and all cached data
- [ ] Theme, translation layer and shared loading, empty and error components exist, with light and dark mode
- [ ] The README covers reaching the local API and Supabase from an emulator and a physical phone

## 5. Test on-phone background removal with real garments

**Depends on:** 1. **Needs a person** to photograph garments and judge results.

Compare Expo-compatible libraries built on Google ML Kit subject segmentation. ML Kit's Android version is in beta and may download its model on first use.

**Acceptance criteria**
- [ ] A test screen takes or picks a photo and shows the original beside the cutout
- [ ] About 20 garments are tested, including dark, white, patterned, shoes and accessories, on plain and cluttered backgrounds
- [ ] Results record quality, processing time, maintenance status and licence
- [ ] A decision in `docs/decisions/background-removal.md` names the library, or recommends shipping without cutouts if fewer than 70% are usable
- [ ] The chosen library sits behind one function that returns either a cutout or "unavailable"

## 6. Add photo capture and upload

**Depends on:** 4, 5

**Acceptance criteria**
- [ ] The user can take a photo or choose one, and denied permission is handled
- [ ] Photos are rotated correctly, resized to 1600px on the long side, compressed and stripped of location data
- [ ] The user previews the cutout and can choose the original instead
- [ ] Failure or an undownloaded model falls back to the original without blocking the user
- [ ] `POST /v1/uploads` returns a short-lived link to a path under the user's own folder
- [ ] Uploads show progress and can be retried
- [ ] Photos display only through expiring signed links
- [ ] A cleanup job deletes uploads not attached to an item after 24 hours

## 7. Build the clothes API

**Depends on:** 3

**Acceptance criteria**
- [ ] All item endpoints work as documented
- [ ] Listing supports text search over brand and notes, filters for category, colour, warmth and occasion, and sorting by newest or least recently worn
- [ ] Photo paths are rejected unless they belong to the user and the file exists
- [ ] Deleted items disappear from lists but remain available to wear history
- [ ] Ownership, validation and pagination are tested

## 8. Build adding and editing clothes

**Depends on:** 6, 7

**Acceptance criteria**
- [ ] Adding needs only photo, category, colour, warmth and at least one occasion
- [ ] Main colour is suggested from the photo, using the cutout when there is one
- [ ] Warmth and occasions are prefilled from the category, and every suggestion can be changed
- [ ] Brand, price, purchase date and notes sit under optional details
- [ ] "Save and add another" supports cataloguing several items quickly
- [ ] Editing, replacing the photo and deleting with confirmation all work
- [ ] A failed save keeps everything entered

## 9. Build the closet screen

**Depends on:** 7, 8

**Acceptance criteria**
- [ ] A photo grid loads more items while scrolling and stays smooth with 300 items
- [ ] Search and combined filters work, show what is active and can be cleared in one tap
- [ ] Item details show all fields, times worn and last worn
- [ ] A new user sees a prompt to add their first item
- [ ] Previously loaded clothes and photos are viewable without a connection

## 10. Build the outfits API

**Depends on:** 7

**Acceptance criteria**
- [ ] All outfit endpoints work as documented
- [ ] Outfit validity lives in `packages/shared` and is used by both app and API
- [ ] Items must belong to the user and not be deleted
- [ ] Outfits containing a deleted item are marked incomplete
- [ ] Outfits can be filtered by occasion, meaning every piece except accessories suits it
- [ ] Every validity rule and ownership rule is tested

## 11. Build the outfit screens

**Depends on:** 9, 10

**Acceptance criteria**
- [ ] The builder has slots for top and bottom or one-piece, shoes, outer layers and accessories
- [ ] Each slot opens the closet filtered to that category
- [ ] Switching between top and bottom and one-piece is clear and does not silently lose choices
- [ ] Saving is disabled with an explanation until the outfit is valid
- [ ] Users can name, edit, duplicate and delete outfits
- [ ] Incomplete outfits are labelled and offer to replace the missing piece

## 12. Add wear logging and history

**Depends on:** 11

**Acceptance criteria**
- [ ] All wear-log endpoints work as documented
- [ ] A saved outfit can be logged for today in one tap, with undo
- [ ] Items can be logged manually without a saved outfit, and need not form a valid outfit
- [ ] Past dates can be filled in; future dates are rejected
- [ ] History shows days with photos, and entries can be edited or deleted
- [ ] Tests prove that editing an outfit or deleting an item leaves history unchanged
- [ ] Tests prove that two logs on one date count as one wear per item

## 13. Add weather and location

**Depends on:** 4

Use Open-Meteo behind a replaceable provider interface. Its free tier is for non-commercial use, so issue 21 covers a paid plan.

**Acceptance criteria**
- [ ] Location permission is requested only when needed, with an explanation, and only approximate location is used
- [ ] Users can search for and choose a city instead
- [ ] The API returns temperature, "feels like", rain chance and the temperature band
- [ ] Coordinates are rounded to about 10 km before leaving the phone; device location is never stored or logged
- [ ] Results are cached for an hour per rounded location
- [ ] If weather is unavailable, the app uses today's last result or asks "cold, mild or hot?"
- [ ] Tests use a fake provider

## 14. Build the suggestion engine

**Depends on:** 10, 12, 13

**Acceptance criteria**
- [ ] The engine implements "Suggestion rules" as a pure, tested function
- [ ] The suggestions endpoint accepts an occasion, and a temperature band or location
- [ ] The feedback endpoint records skips and saves; logging a suggestion records it as worn
- [ ] Tests cover each filter, score factor, variety rule, tie and missing-category case
- [ ] With 300 items the response takes under 500 ms, with a documented limit on combinations considered

## 15. Build the Today screen

**Depends on:** 14

**Acceptance criteria**
- [ ] Today is the opening screen and shows weather, an occasion selector and up to three suggestions
- [ ] The last-used occasion is remembered
- [ ] Each suggestion shows photos and reasons, with "Wearing this", "Skip" and "Save outfit"
- [ ] Any piece can be swapped for another suitable item of the same category
- [ ] "Wearing this" logs the outfit, confirms it and offers undo
- [ ] Skipping replaces the suggestion when another exists
- [ ] Missing categories lead directly to adding that kind of item

## 16. Add insights

**Depends on:** 12

**Acceptance criteria**
- [ ] Shows most worn and least worn items, and items unused for 90 days
- [ ] An item never worn counts as unused only once it has been in the closet for 90 days
- [ ] Cost per wear is price divided by wears; items without a price or wears are left out and explained
- [ ] Currency can be set in Settings and applies to all prices without conversion
- [ ] Selecting an item opens its details
- [ ] Calculations are tested, including deleted items and same-day logs

## 17. Add the evening reminder

**Depends on:** 12

**Acceptance criteria**
- [ ] The reminder is off by default, and its time can be chosen in Settings
- [ ] Notification permission is requested only when it is turned on
- [ ] It is scheduled on the phone and does not fire if today is already logged on that phone
- [ ] Tapping it opens wear logging for that day
- [ ] It survives a restart and time-zone changes

## 18. Add data export and account deletion

**Depends on:** 12, 14

**Acceptance criteria**
- [ ] Export produces a file with all the user's data as JSON plus their photos, through a link that expires within 24 hours
- [ ] Deletion requires typing a confirmation and explains that it is permanent
- [ ] Deletion removes the sign-in account, all rows, all photos and any exports
- [ ] An interrupted deletion can be retried safely
- [ ] Tests confirm nothing remains for the deleted user and other users are unaffected

## 19. Verify version 1 end to end

**Depends on:** 9, 15, 16, 17, 18. **Needs a person** for the physical phone check.

**Acceptance criteria**
- [ ] Maestro covers sign-in, adding clothes, creating and reusing an outfit, getting and logging a suggestion, and checking insights
- [ ] The end-to-end tests run in CI against a local backend
- [ ] A person completes the same journey on a real Android phone
- [ ] Screen reader, large text, dark mode and no-connection checks are recorded
- [ ] Problems found are fixed or filed as issues

## 20. Add Google sign-in

**Depends on:** 4. **Needs a person** to create the Google credentials.

**Acceptance criteria**
- [ ] Google sign-in works on Android alongside emailed codes
- [ ] The same verified email reaches the same account by either method
- [ ] Cancelling and failure are handled
- [ ] Credential setup is documented and no secrets are committed

## 21. Prepare the hosted service and Android beta

**Depends on:** 19, 20. **Needs a person** for accounts, payments, the app name and store submission.

**Acceptance criteria**
- [ ] The app name, package ID, icon and API host are decided
- [ ] Hosted Supabase and the API are deployed, with backups and separate test and production environments
- [ ] A production email provider sends sign-in codes
- [ ] A commercial weather plan is active, with its current terms and price confirmed
- [ ] Error reporting is on and excludes personal data
- [ ] A privacy policy and a web page for requesting account deletion are published
- [ ] Current Google Play rules are checked, including data safety, account deletion and testing requirements for new developer accounts
- [ ] A signed build is available to beta testers

## Build order

| Wave | Issues that can run in parallel |
|---|---|
| 1 | 1 |
| 2 | 2, 5 |
| 3 | 3 |
| 4 | 4, 7 |
| 5 | 6, 10, 13, 20 |
| 6 | 8 |
| 7 | 9 |
| 8 | 11 |
| 9 | 12 |
| 10 | 14, 16, 17 |
| 11 | 15, 18 |
| 12 | 19 |
| 13 | 21 |

An issue can start as soon as its own dependencies are merged; waves are only a guide. The iPhone version is planned after the Android launch.
