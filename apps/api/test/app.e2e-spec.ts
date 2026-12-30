import { Body, Controller, Get, type INestApplication, Post } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { IsString } from 'class-validator';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

class SampleDto {
  @IsString()
  name: string;
}

/** Stands in for feature controllers to exercise the global pipe and filter. */
@Controller('sample')
class SampleController {
  @Post()
  create(@Body() dto: SampleDto): SampleDto {
    return dto;
  }

  @Get('crash')
  crash(): never {
    throw new Error('secret internal detail');
  }
}

describe('API', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication<App>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('MONGODB_URI', mongo.getUri('signage_test'));
    vi.stubEnv('CORS_ORIGINS', 'http://localhost:3000');
    vi.stubEnv('LOG_LEVEL', 'fatal');

    // Imported after the environment is set, because AppModule reads it on load.
    const { AppModule } = await import('../src/app.module.js');
    const { configureApp } = await import('../src/configure-app.js');
    const testingModule = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [SampleController],
    }).compile();
    app = testingModule.createNestApplication({ logger: false });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
    vi.unstubAllEnvs();
  });

  it('reports liveness', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
    expect(response.body).toMatchObject({ status: 'ok' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('reports ready while MongoDB is reachable', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);
    expect(response.body).toMatchObject({ status: 'ok', checks: { database: 'up' } });
  });

  it('allows only configured CORS origins', async () => {
    const from = (origin: string) =>
      request(app.getHttpServer()).get('/api/v1/health/live').set('Origin', origin);
    expect((await from('http://localhost:3000')).headers['access-control-allow-origin']).toBe(
      'http://localhost:3000',
    );
    expect((await from('http://evil.test')).headers['access-control-allow-origin']).toBeUndefined();
  });

  it('returns the standard error body for unknown routes', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/nope?token=abc').expect(404);
    expect(response.body).toMatchObject({ statusCode: 404, code: 'NOT_FOUND', path: '/api/v1/nope' });
    expect(response.body.requestId).toBeDefined();
  });

  it('lists validation failures and rejects unknown fields', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/sample')
      .send({ name: 5, extra: true })
      .expect(400);
    expect(response.body).toMatchObject({ code: 'BAD_REQUEST', message: 'Validation failed' });
    expect(response.body.details).toHaveLength(2);
  });

  it('hides internal error details', async () => {
    const response = await request(app.getHttpServer()).get('/api/v1/sample/crash').expect(500);
    expect(response.body.message).toBe('Internal server error');
    expect(JSON.stringify(response.body)).not.toContain('secret internal detail');
  });

  // Last, because it stops the database.
  it('stays live but not ready when MongoDB goes away', async () => {
    await mongo.stop();
    const ready = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(503);
    expect(ready.body).toMatchObject({ status: 'error', checks: { database: 'down' } });
    await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
  });
});
