# API contracts

Base path: `/api/v1`. Bodies are JSON and timestamps are ISO 8601 in UTC. The TypeScript types are in `packages/shared-types`.

## Health

### `GET /health/live`

Returns 200 while the process is running. It does not check dependencies.

```json
{ "status": "ok", "uptimeSeconds": 42, "timestamp": "2026-12-28T10:00:00.000Z" }
```

### `GET /health/ready`

Returns 200 when MongoDB answers a ping, otherwise 503 with the same shape.

```json
{ "status": "error", "checks": { "database": "down" }, "timestamp": "2026-12-28T10:00:00.000Z" }
```

## Authentication

Send `Authorization: Bearer <token>` with every request except health, login and device pairing.

| Request | Body | Success |
| --- | --- | --- |
| `POST /auth/login` | `email`, `password` | 200 `LoginResponse` |
| `GET /auth/me` | | 200 `AuthenticatedUser` |
| `POST /auth/logout` | | 204 |
| `POST /auth/change-password` | `currentPassword`, `newPassword` | 204, and other sessions end |

New passwords have 12 to 128 characters.

## Organizations, locations, devices and users

All paths below start with `/organizations`. `:org` is an organization ID.

| Request | Roles | Body |
| --- | --- | --- |
| `GET /` | Super admin | |
| `POST /` | Super admin | `name` |
| `GET /:org` | Any | |
| `PATCH /:org` | Super admin | `name?`, `status?` (`active`, `suspended`) |
| `GET /:org/locations` | Any | |
| `POST /:org/locations` | Admins | `name`, `address?`, `timezone` (IANA name) |
| `GET /:org/locations/:id` | Any | |
| `PATCH /:org/locations/:id` | Admins | `name?`, `address?`, `timezone?` |
| `DELETE /:org/locations/:id` | Admins | |
| `GET /:org/devices` | Any | |
| `POST /:org/devices` | Admins | `code`, `name`, `locationId` |
| `POST /:org/devices/:id/pair` | Admins | `code` |
| `PATCH /:org/devices/:id` | Admins | `name?`, `locationId?` |
| `POST /:org/devices/:id/disconnect` | Admins | |
| `DELETE /:org/devices/:id` | Admins | |
| `GET /:org/users` | Admins | |
| `POST /:org/users` | Admins | `email`, `name`, `role` (`org_admin`, `viewer`), `temporaryPassword` |
| `PATCH /:org/users/:id` | Admins | `name?`, `role?`, `active?` |
| `POST /:org/users/:id/reset-password` | Admins | `temporaryPassword` |
| `GET /:org/audit-logs` | Admins | |

"Admins" means organization admins and super admins. Admins cannot change their own role, deactivate themselves or reset their own password here.

A device's `status` is `connecting` (paired, not yet used), `online`, `offline` or `disconnected` (must be paired again).

### Lists

Lists accept `?page=` (from 1) and `?limit=` (1 to 100, default 20) and return `{ "items": [], "total": 0, "page": 1, "limit": 20 }`.

## TV players

A TV without credentials calls these without a token:

| Request | Body | Success |
| --- | --- | --- |
| `POST /device-pairings` | | 201 `code`, `secret`, `expiresAt` |
| `POST /device-pairings/status` | `secret` | 200 `{ "status": "pending" }`, or `paired` with `token` and `device`. 404 means it needs a new code. |

A paired TV sends its own token as `Authorization: Bearer <token>`:

| Request | Body | Success |
| --- | --- | --- |
| `POST /device/heartbeat` | `playerVersion`, `screenSize` (`1920x1080`) | 200 `device`, `rotateCredentials` |
| `POST /device/credentials/rotate` | | 200 `token` |

For a TV, 401 means its credentials are gone and it must pair again. 403 means the organization is suspended, so it should keep its credentials and retry.

## Errors

| Status | Meaning |
| --- | --- |
| 400 | Invalid input |
| 401 | Not signed in, or the session ended |
| 403 | Role not allowed, account deactivated, or temporary password not yet replaced |
| 404 | No such record, or it belongs to another organization |
| 409 | Name or email already in use, or a location that still has devices |
| 429 | Too many requests |

Every other error response has this body:

```json
{
  "statusCode": 400,
  "code": "BAD_REQUEST",
  "message": "Validation failed",
  "details": ["name must be a string"],
  "path": "/api/v1/example",
  "timestamp": "2026-12-28T10:00:00.000Z",
  "requestId": "1"
}
```

- `details` appears only for validation failures.
- `requestId` matches the request's log entries.
- Unexpected errors return 500 with a generic message. The cause is only logged.
- Request bodies containing unknown fields are rejected with 400.
