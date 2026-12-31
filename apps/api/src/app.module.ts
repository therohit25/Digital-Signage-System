import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { AuditModule } from './audit/audit.module.js';
import { AuthModule } from './auth/auth.module.js';
import { RateLimitModule } from './common/rate-limit.module.js';
import { CommandsModule } from './commands/commands.module.js';
import { type Env, validateEnv } from './config/env.validation.js';
import { DatabaseModule } from './database/database.module.js';
import { DevicesModule } from './devices/devices.module.js';
import { HealthModule } from './health/health.module.js';
import { LocationsModule } from './locations/locations.module.js';
import { MediaModule } from './media/media.module.js';
import { MonitoringModule } from './monitoring/monitoring.module.js';
import { OrganizationsModule } from './organizations/organizations.module.js';
import { PlaylistsModule } from './playlists/playlists.module.js';
import { SchedulesModule } from './schedules/schedules.module.js';
import { SynchronizationModule } from './synchronization/synchronization.module.js';
import { UsersModule } from './users/users.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL', { infer: true }),
          redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
          // Host health probes would otherwise dominate the logs.
          autoLogging: { ignore: (request) => request.url?.includes('/health/') ?? false },
          ...(config.get('NODE_ENV', { infer: true }) === 'development' && {
            transport: { target: 'pino-pretty', options: { singleLine: true } },
          }),
        },
      }),
    }),
    DatabaseModule,
    // Before AuthModule, so requests are limited before any session lookup.
    RateLimitModule,
    AuthModule,
    HealthModule,
    OrganizationsModule,
    LocationsModule,
    DevicesModule,
    MediaModule,
    PlaylistsModule,
    SchedulesModule,
    CommandsModule,
    MonitoringModule,
    SynchronizationModule,
    UsersModule,
    AuditModule,
  ],
})
export class AppModule {}
