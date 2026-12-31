import { Module } from '@nestjs/common';
import { DevicesModule } from '../devices/devices.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { MediaModule } from '../media/media.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { PlaylistsModule } from '../playlists/playlists.module.js';
import { SchedulesModule } from '../schedules/schedules.module.js';
import { SynchronizationController } from './synchronization.controller.js';
import { SynchronizationService } from './synchronization.service.js';

@Module({
  // DeviceAuthGuard also needs Devices and Organizations.
  imports: [
    DevicesModule,
    LocationsModule,
    MediaModule,
    OrganizationsModule,
    PlaylistsModule,
    SchedulesModule,
  ],
  controllers: [SynchronizationController],
  providers: [SynchronizationService],
})
export class SynchronizationModule {}
