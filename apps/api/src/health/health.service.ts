import { Injectable, Logger } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { LivenessResponse, ReadinessResponse } from '@signage/shared-types';
import { type Connection, ConnectionStates } from 'mongoose';

const PING_TIMEOUT_MS = 2_000;

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);

  constructor(@InjectConnection() private readonly connection: Connection) {}

  live(): LivenessResponse {
    return {
      status: 'ok',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  async ready(): Promise<ReadinessResponse> {
    const databaseUp = await this.pingDatabase();
    return {
      status: databaseUp ? 'ok' : 'error',
      checks: { database: databaseUp ? 'up' : 'down' },
      timestamp: new Date().toISOString(),
    };
  }

  private async pingDatabase(): Promise<boolean> {
    if (this.connection.readyState !== ConnectionStates.connected || !this.connection.db) {
      return false;
    }
    let timer: NodeJS.Timeout | undefined;
    try {
      // The driver's own timeoutMS does not cover server selection, which is what stalls in an outage.
      const timeout = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(
          () => reject(new Error(`no answer within ${PING_TIMEOUT_MS} ms`)),
          PING_TIMEOUT_MS,
        );
      });
      await Promise.race([this.connection.db.command({ ping: 1 }), timeout]);
      return true;
    } catch (error) {
      this.logger.warn(`Database ping failed: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    } finally {
      clearTimeout(timer);
    }
  }
}
