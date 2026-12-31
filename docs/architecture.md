# Architecture

## Overview

```
Admin (Next.js, Vercel) ──┐
                          ├── REST ──> API (NestJS, Render) ──> MongoDB Atlas (metadata)
Player (Vite, TV) ────────┘                    │
        │                                      └── signs URLs ──> Supabase Storage (media)
        └───────────── downloads media with signed URLs ─────────────────┘
```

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

Built: Auth, Users, Organizations, Locations, Devices, Media, Playlists, Schedules, Commands, Monitoring and Synchronization, plus Sessions, Storage and Audit, which the others use. Playback happens in the player, so it needs no API module. A module uses another module's exported service, never its Mongoose model. `ObjectStorage` hides Supabase, so it can be replaced.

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
- TVs report every 60 seconds. A device counts as offline after 150 seconds without a report.
- A location cannot be deleted while devices belong to it.

### Media

1. The admin asks for an upload. The API checks type and size, creates the record and returns a signed URL.
2. The browser sends the file straight to storage.
3. The admin reports completion, and the API checks the file in the background.

- The check streams the file from storage once. It confirms the size and real format, and records the SHA-256, picture size and duration. The file's name and declared type are not trusted.
- Files that fail are deleted, and the reason is shown in the dashboard. Videos must be H.264.
- Checks run inside the API process, two at a time. Their state is in MongoDB, so a restart resumes them.
- Checking downloads each file once, which counts towards Supabase traffic.
- A checked file cannot be overwritten through its upload URL. Uploads never completed are cleared after a day.
- Previews use signed URLs that expire after 15 minutes. The bucket itself is private.

### Playlists and synchronization

- A playlist's `version` goes up when its items change. Saving requires the version that was edited, so two people cannot overwrite each other.
- A TV's manifest holds its default playlist, its schedules, their time zone, and every playlist these need. The default playlist is the device's own, or else that of its group.
- The revision is a hash of all that, so it changes with any of it. Every heartbeat answer contains the current one, and the TV fetches its manifest only when the revision differs. Changes therefore arrive within about a minute without extra polling.
- The TV reports the revision it plays and any problem, which the dashboard shows.
- A TV gets download links only for files in the playlists of its manifest, one at a time.
- Media used in a playlist, and playlists, groups and devices used elsewhere, cannot be deleted. Modules register such rules through `UsageChecks`, which avoids circular imports.

### Schedules

- The TV evaluates schedules, because it has to switch without a network. The API sends them in order of importance, and the first one that applies wins.
- Dates and times are stored as entered rather than in UTC. "9:00 in every store" is a different moment in each time zone, and stays 9:00 when the clocks change. Timestamps such as `createdAt` are in UTC.
- TVs receive schedules 14 days before they start, and drop them two days after they end. This limits the storage they need. A TV that is offline for longer misses schedules that start later.
- `SynchronizationModule` builds on Devices and Schedules, so it gives `DevicesService` the function that computes revisions. This avoids a circular import.

### Commands

- Every heartbeat answer contains the commands that wait for the TV, until it reports a result. They expire after 24 hours, so that a TV returning after days does not suddenly restart.
- The TV carries out each command once. It reports a restart *before* restarting, because a lost report would otherwise restart it again and again. "Done" therefore means that the TV has accepted the command.
- The player refuses to restart when it could not load again, because the TV would be left on an error page.

### Monitoring

- `device_heartbeats` holds one document per unbroken period online, not one per heartbeat. For 100 TVs, that saves about 144,000 documents a day. A new period starts after 150 seconds of silence or when the reported problem changes.
- Uptime counts from the first recorded connection.
- MongoDB deletes periods and commands after 90 days.
- Nobody is notified when a TV goes offline. That would need an email or messaging service.

### Audit log

Sign-ins and changes are stored in `audit_logs` without passwords. Entries are kept indefinitely. IP addresses are not recorded, because the API sees only the admin server's address.

## Player

The build targets Chrome 69 syntax because smart TVs ship old browsers. Syntax is lowered but APIs are not polyfilled, and it has not been tried on a TV.

`DeviceSession` handles pairing, credentials and heartbeats without depending on React.

- It gives up its credentials only when our own API answers 401. Network failures, server errors and Wi-Fi sign-in pages never unpair a TV.
- While its organization is suspended, the API answers 403 and the TV keeps its credentials.
- Credentials are in the browser's local storage, behind the `CredentialStore` interface so TV platforms can use their own secure storage. If the browser clears its storage, the TV must be paired again.

### Content and playback

None of these parts depends on React:

| Part | Task |
| --- | --- |
| `ContentSync` | Downloads what is missing, then activates the new manifest |
| `downloadFile` | Streams a file and checks its size and SHA-256 |
| `ContentStore` | Stores files and the active manifest, today in IndexedDB |
| `Scheduler` | Picks the playlist for the current minute |
| `Clock` | Corrects the TV's clock with the server time from each heartbeat |
| `CommandRunner` | Carries out commands from the dashboard |
| `PlaybackEngine` | Decides what is on screen and when it changes |

- The current manifest stays in use until every file of the next one is stored and verified. A TV therefore needs room for both, including all scheduled playlists.
- Playback restarts only when the playlist on screen changes, not when another part of the manifest does.
- The clock correction is stored. A TV that forgets the time when switched off, and starts without a network, follows its schedules at the wrong time until it reconnects.
- Files are stored by SHA-256, so an interrupted update resumes with the missing files, and files shared by playlists are downloaded once.
- Files the browser has thrown away are skipped and downloaded again.
- Videos that fail or stall for 15 seconds are skipped. If nothing plays, the TV shows a message and retries every 30 seconds.
- Only one video is loaded at a time, because many TVs can decode only one. Images are loaded in advance. There can be a short black gap between two videos.
- SHA-256 is computed in JavaScript, because the browser's own function needs HTTPS and the whole file in memory.
- `public/sw.js` stores the player page itself, so the TV can start without a network. Browsers allow this only over HTTPS or on `localhost`.
- Disconnecting a device stops playback and deletes its content once the TV is online. While an organization is suspended, its TVs keep playing what they have but get no updates.

## Shared packages

Packages compile to `dist/`, so they must be built before the apps. The root scripts do this. `shared-types` contains only types and adds nothing to the bundles.

## Deployment

| App | Host | Build command (from the repository root) | Start |
| --- | --- | --- | --- |
| API | Render | `pnpm install --frozen-lockfile && pnpm --filter @signage/api... run build && pnpm --filter @signage/api run db:indexes` | `node apps/api/dist/main.js` |
| Admin | Vercel | `pnpm --filter @signage/admin... run build` | Vercel |

Use `/api/v1/health/live` as Render's health check, so a database outage does not cause restart loops. Hosting for the player is undecided.
