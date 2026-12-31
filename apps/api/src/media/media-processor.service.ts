import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { HydratedDocument, Model, Types } from 'mongoose';
import { ObjectNotFoundError, ObjectStorage } from '../storage/object-storage.js';
import { inspectMedia } from './inspection/inspect-media.js';
import { InvalidMediaError } from './inspection/invalid-media.error.js';
import { MediaAsset } from './media.schema.js';

const CONCURRENCY = 2;
const ATTEMPTS = 3;
const RETRY_DELAY_MS = 2_000;
const CLEANUP_INTERVAL_MS = 60 * 60_000;
const ABANDONED_AFTER_MS = 24 * 60 * 60_000;

/**
 * Checks uploaded files in the background, inside the API process. The database holds
 * the state, so checks interrupted by a restart are resumed on the next start.
 */
@Injectable()
export class MediaProcessor implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MediaProcessor.name);
  private readonly queue: Types.ObjectId[] = [];
  private running = 0;
  private stopped = false;
  private cleanupTimer?: NodeJS.Timeout;

  constructor(
    @InjectModel(MediaAsset.name) private readonly model: Model<MediaAsset>,
    private readonly storage: ObjectStorage,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const interrupted = await this.model.find({ status: 'processing' }).select('_id');
    interrupted.forEach(({ _id }) => this.enqueue(_id));

    this.cleanupTimer = setInterval(() => void this.removeAbandonedUploads(), CLEANUP_INTERVAL_MS);
    this.cleanupTimer.unref();
    void this.removeAbandonedUploads();
  }

  onApplicationShutdown(): void {
    this.stopped = true;
    clearInterval(this.cleanupTimer);
  }

  enqueue(id: Types.ObjectId): void {
    this.queue.push(id);
    this.startNext();
  }

  /** Clears uploads whose browser was closed before the file arrived. */
  async removeAbandonedUploads(): Promise<void> {
    try {
      const abandoned = await this.model.find({
        status: 'uploading',
        createdAt: { $lt: new Date(Date.now() - ABANDONED_AFTER_MS) },
      });
      for (const media of abandoned) {
        await this.storage.remove(media.storagePath);
        await this.model.deleteOne({ _id: media._id, status: 'uploading' });
      }
    } catch (error) {
      // The next run tries again.
      if (!this.stopped) this.logger.error(error, 'Could not remove abandoned uploads');
    }
  }

  private startNext(): void {
    while (!this.stopped && this.running < CONCURRENCY) {
      const id = this.queue.shift();
      if (!id) return;
      this.running += 1;
      void this.process(id)
        .catch((error: unknown) => {
          if (!this.stopped) this.logger.error(error, `Could not process media ${id.toString()}`);
        })
        .finally(() => {
          this.running -= 1;
          this.startNext();
        });
    }
  }

  private async process(id: Types.ObjectId): Promise<void> {
    const media = await this.model.findOne({ _id: id, status: 'processing' });
    if (!media) return;

    for (let attempt = 1; !this.stopped; attempt += 1) {
      try {
        const info = await inspectMedia(await this.storage.read(media.storagePath), media);
        await this.finish(media, { status: 'ready', ...info });
        return;
      } catch (error) {
        const reason = permanentReason(error);
        if (reason || attempt === ATTEMPTS) {
          if (!reason) this.logger.error(error, `Could not check media ${id.toString()}`);
          await this.reject(media, reason ?? 'The file could not be read from storage. Upload it again');
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS * attempt).unref());
      }
    }
  }

  private async reject(media: HydratedDocument<MediaAsset>, failureReason: string): Promise<void> {
    await this.finish(media, { status: 'failed', failureReason });
    // Deleting the record removes the file again, should this fail.
    await this.storage.remove(media.storagePath);
  }

  private async finish(media: HydratedDocument<MediaAsset>, result: Partial<MediaAsset>): Promise<void> {
    await this.model.updateOne({ _id: media._id, status: 'processing' }, { $set: result });
  }
}

function permanentReason(error: unknown): string | null {
  if (error instanceof InvalidMediaError) return error.message;
  if (error instanceof ObjectNotFoundError) return 'The file did not arrive. Upload it again';
  return null;
}
