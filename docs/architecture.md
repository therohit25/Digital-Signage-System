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
- Mongoose does not build indexes in production. A deploy step has to do this once the first schemas exist.

### Modules (planned)

Auth, Users, Organizations, Locations, Devices, Media, Playlists, Schedules, Playback, Synchronization, Commands and Monitoring. A module uses another module's exported service, never its Mongoose model. Storage sits behind an interface so that Supabase can be replaced.

### Tenant isolation (planned)

Every tenant-owned document has an `organizationId`. Services take it from the authenticated user or device, never from the request body or query.

## Player

The build targets Chrome 69 syntax because smart TVs ship old browsers. Syntax is lowered but APIs are not polyfilled, and it has not been tried on a TV.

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
| API | Render | `pnpm install --frozen-lockfile && pnpm --filter @signage/api... run build` | `node apps/api/dist/main.js` |
| Admin | Vercel | `pnpm --filter @signage/admin... run build` | Vercel |

Use `/api/v1/health/live` as Render's health check, so a database outage does not cause restart loops. Hosting for the player is undecided.
