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

## Errors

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
