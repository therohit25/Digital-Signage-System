import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { StorageModule } from '../storage/storage.module.js';
import { MediaProcessor } from './media-processor.service.js';
import { MediaController } from './media.controller.js';
import { MediaAsset, MediaAssetSchema } from './media.schema.js';
import { MediaService } from './media.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([{ name: MediaAsset.name, schema: MediaAssetSchema }]),
    AuditModule,
    StorageModule,
  ],
  controllers: [MediaController],
  providers: [MediaService, MediaProcessor],
  exports: [MediaService],
})
export class MediaModule {}
