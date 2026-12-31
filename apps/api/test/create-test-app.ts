import type { Type } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import { vi } from 'vitest';
import { FakeSupabase } from './fake-supabase.js';

export interface TestApp {
  app: NestExpressApplication;
  mongo: MongoMemoryServer;
  connection: Connection;
  storage: FakeSupabase;
  close(): Promise<void>;
}

/** The real application on temporary services. Never uses the ones in `.env`. */
export async function createTestApp(controllers: Type[] = []): Promise<TestApp> {
  const mongo = await MongoMemoryServer.create();
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('MONGODB_URI', mongo.getUri('signage_test'));
  vi.stubEnv('CORS_ORIGINS', 'http://localhost:3000');
  vi.stubEnv('LOG_LEVEL', 'fatal');
  const storage = new FakeSupabase();
  vi.stubEnv('SUPABASE_URL', await storage.start());
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', FakeSupabase.KEY);
  vi.stubEnv('SUPABASE_BUCKET', 'media');
  vi.stubEnv('MAX_VIDEO_SIZE_MB', '50');

  // Imported after the environment is set, because AppModule reads it on load.
  const { AppModule } = await import('../src/app.module.js');
  const { configureApp } = await import('../src/configure-app.js');
  const testingModule = await Test.createTestingModule({ imports: [AppModule], controllers }).compile();
  const app = testingModule.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.init();

  const connection = app.get<Connection>(getConnectionToken());
  // Unique indexes must exist before tests rely on them.
  await Promise.all(Object.values(connection.models).map((model) => model.init()));

  return {
    app,
    mongo,
    connection,
    storage,
    async close() {
      await app.close();
      await mongo.stop();
      await storage.stop();
      vi.unstubAllEnvs();
    },
  };
}
