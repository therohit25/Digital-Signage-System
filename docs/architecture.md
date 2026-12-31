# Architecture

Sections marked **Planned** describe agreed design that is not built yet.

## Overview

```
Admin (Next.js, Vercel) ──┐
                          ├── REST ──> API (NestJS, Render) ──> MongoDB Atlas (metadata)
Player (Vite, TV) ────────┘                    │
        │                                      └── signs URLs ──> Supabase Storage (media)
        └───────────── downloads media with signed URLs ─────────────────┘
```

Supabase Storage is **planned**; everything else in the diagram is connected today.

## Decisions

| Decision | Reason |
| --- | --- |
| Modular monolith | 20 to 100 devices do not justify separate services. Module boundaries leave room to split later. |
| REST and polling, no WebSockets or queues | Screens must work offline anyway, so a few minutes' delay is acceptable and there is less to operate. |
| Metadata in MongoDB, files in Supabase Storage | Media never passes through the API, which keeps the API small. |
| The player shares only `packages/` with the admin | It can be released separately and later wrapped for Android TV, Tizen or webOS. |
| Feature modules are added with their feature | Empty modules would add structure with nothing to test. |

## API

- `src/config` validates environment variables. Invalid configuration stops startup with a list of every problem and never prints the values.
- `src/configure-app.ts` holds the HTTP setup shared by the server and the end-to-end tests: `/api/v1` prefix, Helmet, CORS, request validation and error handling.
- Logs are JSON in production. Authorization headers and cookies are redacted.
- If MongoDB is unreachable at startup, the process exits after five attempts so the host can restart it. If MongoDB fails later, the process stays up and `/health/ready` returns 503.
- Mongoose does not build indexes in production. Every deploy runs `db:indexes` instead.

### Modules

Built: Auth, Users, Organizations, Locations and Devices, plus Sessions and Audit, which the others use. **Planned:** Media, Playlists, Schedules, Playback, Synchronization, Commands and Monitoring. A module uses another module's exported service, never its Mongoose model. Storage will sit behind an interface so that Supabase can be replaced.

### Authentication

- A session is a random token that lasts seven days. MongoDB stores only its SHA-256 hash. Unlike a signed token such as a JWT, it can be revoked at once.
- Each request loads the session, user and organization, so deactivating a user or suspending an organization takes effect immediately.
- Passwords are hashed with Argon2id. Accounts with a temporary password can use only `/auth` until they replace it.
- Password checks are limited to 10 per account in 15 minutes. Someone who knows an email address can therefore block its sign-in for up to 15 minutes.
- Rate limit counts are kept in memory. They reset on restart and need shared storage before the API runs as several instances.

The admin's own server calls the API. It keeps the token in an HTTP-only cookie, so browser scripts cannot read it and no cookies cross between the Vercel and Render domains.

### Tenant isolation

- Every tenant-owned document has an `organizationId`, and tenant routes start with `/organizations/:organizationId`.
- `AuthGuard` runs on every route. When the route has an `organizationId`, it must be the user's own, unless they are a super admin. Other tenants get 404, so IDs cannot be probed.
- Services also filter every query by `organizationId`, so combining your own organization with another tenant's record finds nothing.
- Routes require sign-in unless marked `@Public()`. Use `@Roles()` to restrict them further.

### Devices

Pairing:

1. The TV asks for a pairing and gets a 6-character code to display and a secret to keep.
2. An administrator enters the code, which creates the device and uses the code up.
3. The TV polls with its secret and collects a token.

- Codes and secrets expire after 10 minutes. Entering codes is limited to 60 attempts per session in 15 minutes.
- MongoDB stores only hashes of secrets and tokens. A new token is held as pending until the TV first uses it, so a lost response never locks a TV out.
- The API asks TVs to rotate tokens older than 30 days. The old token works until the new one is used.
- Disconnecting a device revokes its token. Pairing it again keeps the device record, so a replaced TV keeps its name and location.
- Device tokens and user sessions are separate: neither works on the other's routes.
- TVs report every 60 seconds. A device counts as offline after 150 seconds without a report. Only the latest report is kept; the `device_heartbeats` history is **planned** with Monitoring.
- A location cannot be deleted while devices belong to it.

### Audit log

Sign-ins and changes are stored in `audit_logs` without passwords. Entries are kept indefinitely. IP addresses are not recorded, because the API sees only the admin server's address.

## Player

The build targets Chrome 69 syntax because smart TVs ship old browsers. Syntax is lowered but APIs are not polyfilled, and it has not been tried on a TV.

`DeviceSession` handles pairing, credentials and heartbeats without depending on React.

- It gives up its credentials only when our own API answers 401. Network failures, server errors and Wi-Fi sign-in pages never unpair a TV.
- While its organization is suspended, the API answers 403 and the TV keeps its credentials.
- Credentials are in the browser's local storage, behind the `CredentialStore` interface so TV platforms can use their own secure storage. If the browser clears its storage, the TV must be paired again.

### Offline playback (planned)

1. The player polls for a manifest and compares its version with the active one.
2. It downloads missing media to IndexedDB and checks each file's SHA-256.
3. It switches playlists only when every required file has been verified. Until then the current playlist keeps playing.

The playback engine, download manager and cache manager will not depend on React.

## Shared packages

Packages compile to `dist/`, so they must be built before the apps. The root scripts do this. `shared-types` contains only types and adds nothing to the bundles.

## Deployment

| App | Host | Build command (from the repository root) | Start |
| --- | --- | --- | --- |
| API | Render | `pnpm install --frozen-lockfile && pnpm --filter @signage/api... run build && pnpm --filter @signage/api run db:indexes` | `node apps/api/dist/main.js` |
| Admin | Vercel | `pnpm --filter @signage/admin... run build` | Vercel |

Use `/api/v1/health/live` as Render's health check, so a database outage does not cause restart loops. Hosting for the player is undecided.
