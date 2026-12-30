import { Body, Controller, Get, Post } from '@nestjs/common';
import { IsString } from 'class-validator';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Public } from '../src/common/auth/decorators.js';
import { createTestApp, type TestApp } from './create-test-app.js';

class SampleDto {
  @IsString()
  name: string;
}

/** Stands in for feature controllers to exercise the global pipe and filter. */
@Controller('sample')
@Public()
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
  let testApp: TestApp;
  let app: TestApp['app'];

  beforeAll(async () => {
    testApp = await createTestApp([SampleController]);
    app = testApp.app;
  });

  afterAll(() => testApp?.close());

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

  it('answers malformed JSON with 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/sample')
      .set('Content-Type', 'application/json')
      .send('{"name":')
      .expect(400);
  });

  // Last, because it stops the database.
  it('stays live but not ready when MongoDB goes away', async () => {
    await testApp.mongo.stop();
    const ready = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(503);
    expect(ready.body).toMatchObject({ status: 'error', checks: { database: 'down' } });
    await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
  });
});
