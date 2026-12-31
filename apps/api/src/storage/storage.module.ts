import { Module } from '@nestjs/common';
import { ObjectStorage } from './object-storage.js';
import { SupabaseStorage } from './supabase-storage.js';

@Module({
  providers: [{ provide: ObjectStorage, useClass: SupabaseStorage }],
  exports: [ObjectStorage],
})
export class StorageModule {}
