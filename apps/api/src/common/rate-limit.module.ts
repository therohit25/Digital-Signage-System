import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { credentialThrottler } from './auth/credential-limit.js';

/** Counts are kept in memory, which is correct while the API runs as one instance. */
@Module({
  imports: [
    ThrottlerModule.forRoot({
      errorMessage: 'Too many requests. Try again later.',
      throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }, credentialThrottler],
    }),
  ],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class RateLimitModule {}
