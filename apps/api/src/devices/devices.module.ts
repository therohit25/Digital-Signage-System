import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { LocationsModule } from '../locations/locations.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { PlaylistsModule } from '../playlists/playlists.module.js';
import { DevicePairing, DevicePairingSchema } from './device-pairing.schema.js';
import { DevicePairingsService } from './device-pairings.service.js';
import { DeviceGroup, DeviceGroupSchema } from './device-group.schema.js';
import { DeviceGroupsController } from './device-groups.controller.js';
import { DeviceGroupsService } from './device-groups.service.js';
import { Device, DeviceSchema } from './device.schema.js';
import { DevicesController } from './devices.controller.js';
import { DevicesService } from './devices.service.js';
import { DeviceController, DevicePairingsController } from './player.controllers.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Device.name, schema: DeviceSchema },
      { name: DeviceGroup.name, schema: DeviceGroupSchema },
      { name: DevicePairing.name, schema: DevicePairingSchema },
    ]),
    AuditModule,
    LocationsModule,
    OrganizationsModule,
    PlaylistsModule,
  ],
  controllers: [DevicesController, DeviceGroupsController, DevicePairingsController, DeviceController],
  providers: [DevicesService, DeviceGroupsService, DevicePairingsService],
  exports: [DevicesService, DeviceGroupsService],
})
export class DevicesModule {}
