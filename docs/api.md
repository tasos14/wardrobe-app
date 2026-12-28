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

## Rate limit

Each client address may make 300 requests a minute. The count is kept in memory, per API process. A deployment behind a proxy must configure Fastify's `trustProxy`, or all clients share the proxy's limit.

## Logging

Requests are logged with their method and route pattern only, never the URL, query, headers, body or client address. Errors are logged with their type, code and stack frames, without the message, because messages can contain request or database values. Do not log request data.
