import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DevicesModule } from '../devices/devices.module.js';
import { OrganizationsModule } from '../organizations/organizations.module.js';
import { CommandResultsController, CommandsController } from './commands.controllers.js';
import { CommandsService } from './commands.service.js';
import { DeviceCommandRecord, DeviceCommandSchema } from './device-command.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: DeviceCommandRecord.name, schema: DeviceCommandSchema }]),
    DevicesModule,
    // Needed by DeviceAuthGuard.
    OrganizationsModule,
  ],
  controllers: [CommandsController, CommandResultsController],
  providers: [CommandsService],
  exports: [CommandsService],
})
export class CommandsModule {}
