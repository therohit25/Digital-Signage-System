/** Body of every non-2xx API response, except a failed readiness check. */
export interface ApiErrorResponse {
  statusCode: number;
  /** Short machine-readable name, for example `NOT_FOUND`. */
  code: string;
  message: string;
  /** Individual validation failures, when there are any. */
  details?: string[];
  path: string;
  /** ISO 8601, UTC. */
  timestamp: string;
  /** Matches the request's log entries. */
  requestId?: string;
}
