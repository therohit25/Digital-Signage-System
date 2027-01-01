# Digital Signage CMS

Manage images and videos centrally and play them on TV screens, including while a screen is offline.

**Status:** Phase 7 (remote control and monitoring). Every module of the specification is built. You can upload media, build playlists, and assign or schedule them for single TVs or groups. TVs also play and follow schedules without a network.

| Path | What it is |
| --- | --- |
| `apps/admin` | Admin dashboard: Next.js 16, Tailwind CSS, shadcn/ui |
| `apps/api` | REST API: NestJS, Mongoose |
| `apps/player` | TV player: React, Vite |
| `packages/shared-types` | API request and response types |
| `packages/api-client` | Typed HTTP client used by the admin and the player |
| `docs` | [Architecture](docs/architecture.md), [API contracts](docs/api-contracts.md), [Deployment](docs/deployment.md) |

## Set up

You need Node.js 24, pnpm 12 (`npm install -g pnpm@12.31.0`), a MongoDB Atlas database and a Supabase project.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/admin/.env.example apps/admin/.env.local
cp apps/player/.env.example apps/player/.env
```

Set `MONGODB_URI` in `apps/api/.env`. In Atlas, also add your IP address under **Network Access**. The other defaults work locally.

In Supabase, create a **private** bucket named `media` under **Storage**. Then set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `apps/api/.env` and test them. This uploads, reads and deletes one tiny file:

```bash
pnpm storage:check
```

Create the first super admin. This prints a temporary password, which you replace when you first sign in:

```bash
pnpm create-super-admin --email you@example.com --name "Your Name"
```

Optional: load a demo organization with locations, media, playlists, groups, schedules and users. The folder must contain the `images` and `videos` listed in `apps/api/src/demo/demo-data.ts`. This writes to the database and bucket in `apps/api/.env`, and repeating it only adds what is missing:

```bash
pnpm demo:load --files /path/to/folder
```

## Run

```bash
pnpm dev
```

| App | URL |
| --- | --- |
| Admin | http://localhost:3000 |
| Player | http://localhost:5173 |
| API | http://localhost:4000/api/v1/health/ready |

To run one app, use `pnpm dev:api`, `pnpm dev:admin` or `pnpm dev:player`. After changing a file in `packages/`, run `pnpm build:packages`.

## Roles

| Role | Can do |
| --- | --- |
| Super admin | Everything, in every organization. Created only with the command above. |
| Admin | Manage devices, groups, schedules, playlists, media, locations and users, and see activity, in their own organization |
| Viewer | See devices, groups, schedules, playlists, media and locations in their own organization |

There is no public sign-up and no password reset by email. An admin sets a temporary password instead. If a super admin is locked out, create another one with the command above.

## Pair a TV

1. Open the player on the TV, or at http://localhost:5173 to try it. It shows a code that is valid for 10 minutes.
2. In the dashboard, open the organization's **Devices** tab, choose **Add device** and enter the code.

The TV connects within a few seconds. The TV's browser must be able to reach the API address in `VITE_API_BASE_URL`, so `localhost` works only on the same computer. The player's own address must be listed in `CORS_ORIGINS`.

## Play something

1. Upload files in the **Media** tab.
2. In **Playlists**, add a playlist, choose its media and save.
3. In **Devices**, edit the device and choose the playlist.

The TV checks for changes every minute. It downloads all new files before it switches. Press Enter or click on the TV for full screen. Videos play without sound.

### Groups

A device can be in one group. It plays the group's playlist unless it has one of its own. Choose the members in the **Groups** tab, or edit a single device.

### Schedules

A schedule shows a playlist on a device or group at certain times, and replaces the usual playlist while it applies.

- It applies on the chosen weekdays from the first to the last day, between two times. An end time before the start time means the next day.
- Times are those of each TV's location, so "9:00" is 9:00 in every store.
- When schedules overlap, the highest priority wins. If equal, a schedule for one device wins over one for a group, then the newest.
- A schedule with an empty playlist is ignored.

## Watch and control TVs

The **Overview** tab counts TVs by status and lists those that are offline or cannot play. Click a device to see its times online over the last 90 days. Admins can also send it a command:

| Command | Effect |
| --- | --- |
| Sync now | Fetches playlists and schedules again and downloads missing files |
| Restart player | Loads the player again. Browsers leave full screen, unless the TV runs in kiosk mode. |
| Clear files | Deletes all stored files and downloads them again. The screen shows no content meanwhile. |

An online TV reacts within about a minute. Commands that an offline TV does not collect within 24 hours expire.

## Offline use

A TV plays its stored playlists and follows its schedules without a network. To also *start* without a network, the player must be opened once over HTTPS (or on `localhost`), because browsers store pages only then. This applies to production builds, not to `pnpm dev`.

## Media files

| Type | Formats | Limit |
| --- | --- | --- |
| Images | JPEG, PNG, WebP | 20 MB, 8192 pixels on each side |
| Videos | MP4 with H.264 | `MAX_VIDEO_SIZE_MB` |

Other video formats are rejected, because many TVs cannot play them. To raise the video limit, first raise the upload limit of your Supabase project.

## Check

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e   # starts a temporary MongoDB; the first run downloads it
pnpm build      # needs the admin and player env files
```

## Environment variables

| App | Variable | Required | Notes |
| --- | --- | --- | --- |
| API | `MONGODB_URI` | Yes | Secret. Include the database name. |
| API | `CORS_ORIGINS` | Yes | Comma-separated admin and player origins, no trailing slash |
| API | `NODE_ENV` | In production | `development` (default), `test` or `production` |
| API | `PORT` | No | Default `4000` |
| API | `LOG_LEVEL` | No | Default `info` |
| API | `SUPABASE_URL` | Yes | Project URL |
| API | `SUPABASE_SERVICE_ROLE_KEY` | Yes | Secret. Gives full access to the project. |
| API | `SUPABASE_BUCKET` | No | Default `media`. Must be private. |
| API | `MAX_VIDEO_SIZE_MB` | No | Default `50` |
| Admin | `NEXT_PUBLIC_API_BASE_URL` | Yes | Public. Includes `/api/v1`. |
| Player | `VITE_API_BASE_URL` | Yes | Public. Includes `/api/v1`. |

The admin and player values are compiled in at build time, so rebuild after changing them.
