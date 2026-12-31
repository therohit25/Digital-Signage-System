import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { validateEnv } from '../config/env.validation.js';
import { ObjectNotFoundError, ObjectStorage } from '../storage/object-storage.js';
import { StorageModule } from '../storage/storage.module.js';

// Uploads, reads and deletes one tiny file, using the settings in .env.
@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }), StorageModule],
})
class CheckStorageModule {}

// 1 x 1 PNG, in case the bucket only accepts media types.
const FILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const app = await NestFactory.createApplicationContext(CheckStorageModule, { logger: ['error'] });
const storage = app.get(ObjectStorage);
const path = `storage-check/${randomUUID()}.png`;

async function step<T>(name: string, action: () => Promise<T>): Promise<T> {
  try {
    const result = await action();
    console.log(`ok      ${name}`);
    return result;
  } catch (error) {
    console.error(`FAILED  ${name}: ${error instanceof Error ? error.message : String(error)}`);
    console.error('Check SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SUPABASE_BUCKET, and that the bucket exists.');
    process.exit(1);
  }
}

const uploadUrl = await step('create an upload link', () => storage.createUploadUrl(path));
await step('upload a file', async () => {
  const response = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': 'image/png' },
    body: FILE,
  });
  if (!response.ok) throw new Error(`${response.status} ${await response.text()}`);
});
await step('read it back unchanged', async () => {
  const chunks: Uint8Array[] = [];
  for await (const chunk of await storage.read(path)) chunks.push(chunk);
  if (!Buffer.concat(chunks).equals(FILE)) throw new Error('the contents differ');
});
await step('keep the bucket private', async () => {
  const url = new URL(uploadUrl);
  url.pathname = url.pathname.replace('/object/upload/sign/', '/object/public/');
  url.search = '';
  if ((await fetch(url)).ok) throw new Error('anyone can read files; make the bucket private');
});
await step('delete it', () => storage.remove(path));
await step('recognize a missing file', async () => {
  try {
    await storage.createDownloadUrl(path, 60);
  } catch (error) {
    if (error instanceof ObjectNotFoundError) return;
    throw error;
  }
  throw new Error('the deleted file still has a link');
});
console.log('Storage is ready.');
await app.close();
process.exit(0);
