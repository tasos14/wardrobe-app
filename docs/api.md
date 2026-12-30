# API conventions

## Authentication

Every `/v1` route needs `Authorization: Bearer <Supabase access token>`. The API checks the signature against the project's public keys at `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`, the expiry, the issuer (`<SUPABASE_URL>/auth/v1`) and the audience (`authenticated`). The Supabase project must use asymmetric signing keys (ES256 or RS256), as the local one does. Tokens signed with the legacy shared secret are rejected.

The user ID comes from the token. A profile is created on the user's first request.

## Adding a route

- Register it under `/v1` in `apps/api/src/app.ts`.
- Validate input with `validate` and a schema from `packages/shared`.
- Scope every query to `request.userId`, and throw `notFound()` when nothing matches.
- Test ownership with `createTwoUsers` and `expectOwnerOnly` from `apps/api/src/testing`.

## Profile

`GET /v1/profile` returns, and `PATCH /v1/profile` accepts any part of:

```json
{
  "currency": "EUR",
  "locationMode": "city",
  "city": { "name": "Athens", "lat": 37.98, "lon": 23.73 },
  "reminderTime": "20:30"
}
```

`city` and `reminderTime` can be `null`. Unknown fields are rejected.

## Uploads

`POST /v1/uploads` takes `{ "contentType": "image/jpeg" }`, or `image/png` or `image/webp`, and returns 201:

```json
{
  "path": "<user id>/<random id>.jpg",
  "url": "<SUPABASE_URL>/storage/v1/object/upload/sign/photos/<path>?token=...",
  "expiresAt": "2026-03-01T11:30:00.000Z"
}
```

Send the file to `url` with `PUT`, then give `path` to `POST` or `PATCH /v1/items`. The link stores one file at that path and works for 2 hours, the lifetime Supabase fixes for upload links. A file can have up to 10 MB.

The origin of every photo link is the API's `SUPABASE_URL`. A phone can reach a local Supabase at another address, so the app keeps the path and query and uses its own `EXPO_PUBLIC_SUPABASE_URL` (`onSupabase` in `apps/mobile/src/photos/uploadPhoto.ts`). Do the same when showing a photo.

A file in the `photos` bucket that no item refers to, deleted items included, is removed once it is 24 hours old. `apps/api/src/photos/cleanup.ts` runs when the API starts and every hour after.

## Items

| Endpoint               | Success                                    |
| ---------------------- | ------------------------------------------ |
| `GET /v1/items`        | 200, `{ "items": [], "nextCursor": null }` |
| `POST /v1/items`       | 201, the new item                          |
| `GET /v1/items/:id`    | 200, the item                              |
| `PATCH /v1/items/:id`  | 200, the changed item                      |
| `DELETE /v1/items/:id` | 204, no body                               |

```json
{
  "id": "6f1d0c9e-4a53-4f0e-9a43-6f6f0b7a2d11",
  "category": "top",
  "color": "navy",
  "warmth": "light",
  "occasions": ["work", "casual"],
  "originalPhotoPath": "<user id>/shirt.jpg",
  "cutoutPhotoPath": null,
  "originalPhotoUrl": "<signed link>",
  "cutoutPhotoUrl": null,
  "brand": "Acme",
  "price": 19.99,
  "purchaseDate": "2026-02-28",
  "notes": null,
  "timesWorn": 2,
  "lastWorn": "2026-03-04",
  "createdAt": "2026-03-01T09:30:00.000Z",
  "updatedAt": "2026-03-01T09:30:00.000Z",
  "deletedAt": null
}
```

`POST` needs `category`, `color`, `warmth`, `occasions` and `originalPhotoPath`. `PATCH` accepts any part of an item except `id` and the timestamps. `cutoutPhotoPath`, `brand`, `price`, `purchaseDate` and `notes` can be `null`, and blank `brand` or `notes` are stored as `null`. `brand` has up to 100 characters and `notes` up to 2000. `price` has at most two decimal places.

`POST` also takes an optional `requestId`, a UUID that makes a retry safe. Sending the same `requestId` again returns 201 with the item it created before, changed to match the latest request: optional fields left out are cleared, and an item deleted in the meantime returns to the closet. Identical requests that arrive together create one item. A `requestId` belongs to the signed-in user, so two users can send the same one. Without it, every request creates an item. The app makes a new one each time the add form opens and after "Save and add another". `requestId` is not part of the returned item and `PATCH` rejects it.

A photo path must start with the signed-in user's ID and name a file that exists in the `photos` bucket. Otherwise the request fails with `validation_failed`, with the same message whether or not another user has that file.

`timesWorn` is the number of calendar dates with a wear log that includes the item, and `lastWorn` is the latest of them, or `null`. Both are read only.

`originalPhotoUrl` and `cutoutPhotoUrl` are signed links for showing the photos, the only way to read the private bucket. A link works for at most an hour and at least 30 minutes from the response that carries it. The API reuses a link for half an hour so the app can cache the image. A link is `null` when there is no photo, the file no longer exists or storage cannot sign it; the request still succeeds and the failure is logged.

`DELETE` sets `deletedAt` and keeps the item and its photos. A deleted item is left out of lists and cannot be changed or deleted again, but `GET /v1/items/:id` still returns it so that wear history can show it.

### Listing

| Parameter  | Meaning                                         |
| ---------- | ----------------------------------------------- |
| `q`        | Text found in `brand` or `notes`, ignoring case |
| `category` | One category                                    |
| `color`    | One colour                                      |
| `warmth`   | One warmth                                      |
| `occasion` | Items whose `occasions` include it              |
| `sort`     | `newest` (default) or `least_recently_worn`     |
| `limit`    | Page size from 1 to 100, 30 by default          |
| `cursor`   | `nextCursor` of the previous page               |

Filters combine. `least_recently_worn` puts items never worn first, then orders by the last wear date, oldest first; ties go to the item added first.

`nextCursor` is `null` on the last page. A cursor is opaque and works only with the `sort` that produced it; send the same filters with it.

## Outfits

| Endpoint                 | Success                                      |
| ------------------------ | -------------------------------------------- |
| `GET /v1/outfits`        | 200, `{ "outfits": [], "nextCursor": null }` |
| `POST /v1/outfits`       | 201, the new outfit                          |
| `GET /v1/outfits/:id`    | 200, the outfit                              |
| `PATCH /v1/outfits/:id`  | 200, the changed outfit                      |
| `DELETE /v1/outfits/:id` | 204, no body                                 |

```json
{
  "id": "0b3d9a52-8f8e-4d55-9f57-1f0f4f2b9c10",
  "name": "Office",
  "items": [],
  "incomplete": false,
  "createdAt": "2026-03-01T09:30:00.000Z",
  "updatedAt": "2026-03-01T09:30:00.000Z",
  "deletedAt": null
}
```

`items` holds whole items, as described above, ordered by category: top, bottom, one-piece, outer, shoes, accessory.

`POST` needs `itemIds`, and takes an optional `name` of up to 100 characters. `PATCH` accepts either or both. `itemIds` replaces all the items. `name` can be `null`, and a blank name is stored as `null`.

`itemIds` holds from 1 to 100 different items. Each must belong to the signed-in user and not be deleted, or the request fails with `validation_failed` and `Unknown item`. Together they must make a valid outfit: either one top and one bottom, or one one-piece; exactly one pair of shoes; and any number of outer layers and accessories. `outfitProblems` in `packages/shared` holds this rule for both the app and the API.

`incomplete` is `true` when an item in the outfit has been deleted, or when a later change of an item's category leaves the outfit invalid. Sending a valid `itemIds` replaces the missing piece. An incomplete outfit can still be renamed.

`DELETE` sets `deletedAt` and keeps the outfit. A deleted outfit is left out of lists and cannot be changed or deleted again, but `GET /v1/outfits/:id` still returns it.

The list is newest first and takes `limit` and `cursor` as items do. `occasion` keeps the outfits in which every item except accessories suits that occasion.

## Wear logs

| Endpoint                   | Success                                       |
| -------------------------- | --------------------------------------------- |
| `GET /v1/wear-logs`        | 200, `{ "wearLogs": [], "nextCursor": null }` |
| `POST /v1/wear-logs`       | 201, the new entry                            |
| `PATCH /v1/wear-logs/:id`  | 200, the changed entry                        |
| `DELETE /v1/wear-logs/:id` | 204, no body                                  |

```json
{
  "id": "3c2b0c9e-4a53-4f0e-9a43-6f6f0b7a2d33",
  "wornOn": "2026-03-04",
  "source": "outfit",
  "outfitId": "0b3d9a52-8f8e-4d55-9f57-1f0f4f2b9c10",
  "items": [],
  "createdAt": "2026-03-04T18:30:00.000Z"
}
```

`items` holds whole items, deleted ones included, ordered as in outfits. An entry keeps its own list of items, so editing or deleting an outfit or deleting an item does not change it. Several entries can share a date, and an item still counts as worn once on that date.

`POST` needs `source`, `wornOn` and `utcOffsetMinutes`, and one of:

| `source`     | Also needs            | The entry records                             |
| ------------ | --------------------- | --------------------------------------------- |
| `outfit`     | `outfitId`            | The outfit's items as they are now            |
| `manual`     | `itemIds`             | Those items, which need not be a valid outfit |
| `suggestion` | `itemIds`, `occasion` | Those items, and `worn` feedback              |

The outfit must be the user's own, not deleted and not incomplete. `itemIds` holds from 1 to 100 different items of the user that are not deleted.

`wornOn` is the calendar date where the user is. `utcOffsetMinutes` is how far that place is ahead of UTC, from -720 to 840, such as `120` for UTC+2. A `wornOn` later than today there fails with `validation_failed`.

`PATCH` accepts `wornOn`, `itemIds` or both. `wornOn` needs `utcOffsetMinutes`. `itemIds` replaces the items. It can keep a deleted item that the entry already has, but cannot add one. An entry whose items change becomes `manual` and loses its `outfitId`.

`DELETE` removes the entry permanently.

The list is ordered by `wornOn`, newest first, then by when the entry was made, and takes `limit` and `cursor` as items do.

## Insights

`GET /v1/insights?utcOffsetMinutes=120` returns usage figures for the items in the closet. `utcOffsetMinutes` is required and means the same as for wear logs.

```json
{
  "mostWorn": [],
  "leastWorn": [],
  "unused": [],
  "costPerWear": [{ "item": {}, "cost": 2.5 }],
  "leftOut": { "withoutPrice": 3, "withoutWears": 1 }
}
```

Items are whole items, as described above. Deleted items are left out of every figure. Wears are counted as in `timesWorn`, so several logs on one date count once.

- `mostWorn`: up to 5 items worn at least once, most wears first; ties go to the latest worn.
- `leastWorn`: up to 5 items, never worn ones included, fewest wears first; ties go to the longest unworn, then the longest owned. With few items it can repeat `mostWorn`.
- `unused`: every item last worn 90 days ago or more, and every never worn item added 90 days ago or more, longest unused first.
- `costPerWear`: `price` divided by `timesWorn`, rounded to two decimals, highest first.
- `leftOut`: items missing from `costPerWear`. `withoutPrice` counts those with no price; `withoutWears` counts priced items never worn.

Amounts are in the profile's `currency`. Changing it converts nothing.

## Weather

`GET /v1/weather?lat=38&lon=23.7` returns today's weather there:

```json
{ "temperature": 17.4, "feelsLike": 15.6, "rainChance": 40, "band": "mild" }
```

`temperature` and `feelsLike` are the averages of today's daytime hours in °C, using the location's own date, or of the whole day where the sun does not rise. `rainChance` is the highest hourly chance of rain in those hours, as a percentage. `band` follows `feelsLike`: `cold` below 12, `mild` below 22 and `hot` from 22.

The app rounds coordinates to one decimal place, about 10 km, before sending them, and the API rounds them again. The API keeps each result in memory, per process, for an hour per rounded location, and no longer than the end of that day. It stores no coordinates in the database and logs none.

`GET /v1/cities?q=Athens` searches for a city by 2 to 100 characters and returns up to 10 matches:

```json
{
  "cities": [
    { "name": "Athens", "region": "Attica", "country": "Greece", "lat": 37.98, "lon": 23.73 }
  ]
}
```

Both return 503 `weather_unavailable` when the provider cannot answer.

The data comes from [Open-Meteo](https://open-meteo.com/) through the `WeatherProvider` interface in `apps/api/src/weather/provider.ts`; pass another one as `weatherProvider` to `buildApp` to replace it. Its free tier needs no key, is for non-commercial use only and requires the attribution the app shows. Tests use the fake in `apps/api/src/testing/weather.ts`.

## Suggestions

`POST /v1/suggestions` returns up to three outfits, best first.

```json
{ "occasion": "work", "utcOffsetMinutes": 120, "location": { "lat": 38, "lon": 23.7 } }
```

Send `occasion`, `utcOffsetMinutes` and exactly one of `location` or `band` (`cold`, `mild` or `hot`). A `location` is rounded like a weather request and answers 503 `weather_unavailable` when the provider cannot answer, so the app can then ask for a `band`. `seed`, a whole number from 0, defaults to 0 and reorders equally scored outfits. `exclude`, up to six lists of item IDs, leaves those combinations out of this answer only; the app sends the ones already on screen when it looks for a replacement. The same closet, history, date and seed give the same answer.

```json
{
  "band": "mild",
  "suggestions": [{ "items": [], "reasons": [{ "code": "not_worn", "weeks": 3 }] }],
  "missing": []
}
```

`items` holds whole items, ordered as in outfits. Each suggestion has one or two `reasons`, which the app puts into words:

| `code`              | Also has    | Meaning                                       |
| ------------------- | ----------- | --------------------------------------------- |
| `never_worn`        |             | No piece has been worn                        |
| `not_worn`          | `weeks`     | No piece has been worn for this long          |
| `saved_outfit`      |             | It matches a saved outfit                     |
| `colours_match`     |             | It has at most one accent colour              |
| `suits_temperature` | `feelsLike` | It suits this "feels like" temperature        |
| `suits_band`        | `band`      | It suits this band, when no location was sent |

When nothing can be built, `suggestions` is empty and `missing` names the categories the closet lacks for this occasion and weather. A one-piece stands in for a top and a bottom, so `top` or `bottom` is listed only without one. Both lists are empty when every possible combination was skipped today.

### How outfits are chosen

The filters and scores are the "Suggestion rules" in [PLAN.md](PLAN.md), implemented by `suggest` in `apps/api/src/suggestions/engine.ts`. Where the rules leave room:

- A combination is its pieces without accessories. Feedback, skips and saved outfits are matched on it.
- Accessories are suggested only as part of a saved outfit. So are two or more outer layers.
- A saved outfit is left out when any piece is deleted or fails a filter.
- In cold weather without a medium or warm outer layer that suits the occasion, outfits have no outer layer.
- Recency rises evenly from 0 points at one day to 40 at 30 days.
- Each `worn` or `saved` entry adds 10 and each `skipped` entry takes 10, within -20 to 20.

### Combination limit

Before combining, each kind of piece is cut to the longest unworn: 20 tops, 20 bottoms, 20 one-pieces, 10 pairs of shoes and 8 outer layers (`slotLimits`). That is at most (20 × 20 + 20) × 10 × 9 = 37,800 generated combinations, whatever the size of the closet. Saved outfits are considered in addition and are not cut.

### Feedback

`POST /v1/suggestions/feedback` takes `{ "itemIds": [], "action": "skipped", "occasion": "work" }`, with `action` `skipped` or `saved`, and returns 204. The items must be the user's own and not deleted. A `skipped` combination is not suggested again that day. Saving the outfit itself is a separate `POST /v1/outfits`.

`worn` is recorded by logging a wear with `source` `suggestion`. Deleting that entry or changing its items removes the record.

## Export

`POST /v1/export` takes no body, builds a ZIP file of the signed-in user's data and returns 201:

```json
{
  "url": "<SUPABASE_URL>/storage/v1/object/sign/exports/<path>?token=...",
  "expiresAt": "2026-03-02T09:30:00.000Z"
}
```

The link downloads the file without any other key and works for 24 hours. As with photo links, the app replaces its origin with `EXPO_PUBLIC_SUPABASE_URL`.

The file holds `data.json` and a `photos` folder. `data.json` has `account` (ID, email and creation time), `profiles`, `items`, `outfits`, `outfitItems`, `wearLogs`, `wearLogItems` and `suggestionFeedback`, with deleted items and outfits included. The folder holds every file the user has in the `photos` bucket, so the part of a photo path after the user ID names its file in `photos`.

Exports are kept in the private `exports` bucket. A new export removes the user's earlier ones. A request made while the same user's export is still being built waits for it and returns the same link; the API tracks this in memory, so it holds for a single API process. If the account is deleted while an export is being built, the export removes its own file and returns 401. The cleanup job removes an export once its link has expired. An export can be much larger than a photo: the project's global storage file size limit must allow it. The local limit is set in `supabase/config.jsonc`.

## Account deletion

`DELETE /v1/account` takes `{ "confirmation": "DELETE" }` and returns 204. It removes the user's exports and photos, then the sign-in account, which removes every row with it, then any file that arrived in the meantime. It cannot be undone.

If it fails part way, send it again with the same access token. It also returns 204 when the account is already gone, and it is the one `/v1` route that does not create a profile.

An upload link issued before the deletion keeps working until it expires. The cleanup job, which runs when the API starts and every hour after, removes any file in the folder of a user who no longer exists (`apps/api/src/account/cleanup.ts`).

## Errors

```json
{ "error": { "code": "validation_failed", "message": "The request is invalid.", "fields": {} } }
```

| Status | Code                     |
| ------ | ------------------------ |
| 400    | `validation_failed`      |
| 400    | `bad_request`            |
| 401    | `unauthorized`           |
| 404    | `not_found`              |
| 413    | `payload_too_large`      |
| 415    | `unsupported_media_type` |
| 429    | `rate_limited`           |
| 500    | `internal_error`         |
| 503    | `weather_unavailable`    |

## Rate limit

Each client address may make 300 requests a minute. The count is kept in memory, per API process. A deployment behind a proxy must configure Fastify's `trustProxy`, or all clients share the proxy's limit.

## Logging

Requests are logged with their method and route pattern only, never the URL, query, headers, body or client address. Errors are logged with their type, code and stack frames, without the message, because messages can contain request or database values. Do not log request data.
