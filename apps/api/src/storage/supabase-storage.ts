import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { StorageClient } from '@supabase/storage-js';
import type { Env } from '../config/env.validation.js';
import { ObjectNotFoundError, ObjectStorage } from './object-storage.js';

const READ_URL_LIFETIME_SECONDS = 60;

@Injectable()
export class SupabaseStorage extends ObjectStorage {
  private readonly bucket: ReturnType<StorageClient['from']>;

  constructor(config: ConfigService<Env, true>) {
    super();
    const url = config.get('SUPABASE_URL', { infer: true }).replace(/\/+$/, '');
    const key = config.get('SUPABASE_SERVICE_ROLE_KEY', { infer: true });
    this.bucket = new StorageClient(`${url}/storage/v1`, {
      apikey: key,
      Authorization: `Bearer ${key}`,
    }).from(config.get('SUPABASE_BUCKET', { infer: true }));
  }

  async createUploadUrl(path: string): Promise<string> {
    const { data, error } = await this.bucket.createSignedUploadUrl(path);
    if (error) throw error;
    return data.signedUrl;
  }

  async createDownloadUrl(path: string, expiresInSeconds: number): Promise<string> {
    const { data, error } = await this.bucket.createSignedUrl(path, expiresInSeconds);
    if (error) throw isNotFound(error) ? new ObjectNotFoundError(path) : error;
    return data.signedUrl;
  }

  async read(path: string): Promise<AsyncIterable<Uint8Array>> {
    const response = await fetch(await this.createDownloadUrl(path, READ_URL_LIFETIME_SECONDS));
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw new Error(`Storage answered ${response.status} when reading ${path}`);
    }
    return response.body;
  }

  async remove(path: string): Promise<void> {
    const { error } = await this.bucket.remove([path]);
    if (error) throw error;
  }
}

/** Supabase reports a missing file as HTTP 400 with "not_found" or "404" in the body. */
function isNotFound(error: Error & { status?: number; statusCode?: string }): boolean {
  return (
    error.status === 404 ||
    error.statusCode === '404' ||
    /object not found/i.test(error.message)
  );
}
