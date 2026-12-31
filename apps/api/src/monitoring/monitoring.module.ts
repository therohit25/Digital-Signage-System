import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DevicesModule } from '../devices/devices.module.js';
import { DeviceHeartbeats, DeviceHeartbeatsSchema } from './device-heartbeat.schema.js';
import { MonitoringController } from './monitoring.controller.js';
import { MonitoringService } from './monitoring.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: DeviceHeartbeats.name, schema: DeviceHeartbeatsSchema }]),
    DevicesModule,
  ],
  controllers: [MonitoringController],
  providers: [MonitoringService],
  exports: [MonitoringService],
})
export class MonitoringModule {}
