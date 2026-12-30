export type HealthStatus = 'ok' | 'error';

/** `GET /health/live`: the process is running. */
export interface LivenessResponse {
  status: 'ok';
  uptimeSeconds: number;
  /** ISO 8601, UTC. */
  timestamp: string;
}

/** `GET /health/ready`: 200 when every dependency is up, otherwise 503. */
export interface ReadinessResponse {
  status: HealthStatus;
  checks: {
    database: 'up' | 'down';
  };
  /** ISO 8601, UTC. */
  timestamp: string;
}
