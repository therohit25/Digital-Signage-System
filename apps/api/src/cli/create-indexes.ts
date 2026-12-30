import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { AppModule } from '../app.module.js';

// Production does not build indexes at startup, so run this on every deploy. Safe to repeat.
const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
const connection = app.get<Connection>(getConnectionToken());
for (const model of Object.values(connection.models)) {
  await model.createIndexes();
  console.log(`Indexes ready: ${model.collection.name}`);
}
await app.close();
process.exit(0);
