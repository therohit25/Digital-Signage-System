import { type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { ThrottlerOptions } from '@nestjs/throttler';
import type { Request } from 'express';

const LIMIT_CREDENTIALS = 'limitCredentials';

/** Marks a route that checks a password, to slow down guessing. */
export const LimitCredentials = () => SetMetadata(LIMIT_CREDENTIALS, true);

/**
 * Counts attempts per account rather than per IP address, because all dashboard
 * traffic arrives from the dashboard's own server.
 */
export const credentialThrottler: ThrottlerOptions = {
  name: 'credentials',
  ttl: 15 * 60_000,
  limit: 10,
  skipIf: (context: ExecutionContext) => !Reflect.getMetadata(LIMIT_CREDENTIALS, context.getHandler()),
  getTracker: (request) => {
    const { body, headers } = request as Request;
    const email: unknown = (body as { email?: unknown } | undefined)?.email;
    return typeof email === 'string' ? email.trim().toLowerCase() : (headers.authorization ?? 'unknown');
  },
};
