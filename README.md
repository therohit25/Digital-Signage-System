# Digital Signage CMS

Manage images and videos centrally and play them on TV screens, including while a screen is offline.

**Status:** Phase 1 (foundation). The apps start, connect to each other and report health. There are no accounts, media, playlists or devices yet.

| Path | What it is |
| --- | --- |
| `apps/admin` | Admin dashboard: Next.js 16, Tailwind CSS, shadcn/ui |
| `apps/api` | REST API: NestJS, Mongoose |
| `apps/player` | TV player: React, Vite |
| `packages/shared-types` | API request and response types |
| `packages/api-client` | Typed HTTP client used by the admin and the player |
| `docs` | [Architecture](docs/architecture.md), [API contracts](docs/api-contracts.md) |

## Set up

You need Node.js 24 or later, pnpm 12 (`npm install -g pnpm@12.31.0`) and a MongoDB Atlas database.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/admin/.env.example apps/admin/.env.local
cp apps/player/.env.example apps/player/.env
```

Set `MONGODB_URI` in `apps/api/.env`. In Atlas, also add your IP address under **Network Access**. The other defaults work locally.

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
| Admin | `NEXT_PUBLIC_API_BASE_URL` | Yes | Public. Includes `/api/v1`. |
| Player | `VITE_API_BASE_URL` | Yes | Public. Includes `/api/v1`. |

The admin and player values are compiled in at build time, so rebuild after changing them.
