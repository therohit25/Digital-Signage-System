import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import { isEmail } from 'class-validator';
import { type Connection, mongo } from 'mongoose';
import { AppModule } from '../app.module.js';
import { UsersService } from '../users/users.service.js';

// pnpm passes a literal "--" through to the script.
const { values } = parseArgs({
  args: process.argv.slice(2).filter((argument) => argument !== '--'),
  options: { email: { type: 'string' }, name: { type: 'string' } },
});
const email = values.email?.trim().toLowerCase();
const name = values.name?.trim();
if (!isEmail(email) || !email || !name) {
  console.error('Usage: pnpm create-super-admin --email you@example.com --name "Your Name"');
  process.exit(1);
}

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
// The unique email index must exist before the first user does.
await app.get<Connection>(getConnectionToken()).model('User').createIndexes();

const temporaryPassword = randomBytes(12).toString('base64url');
let exitCode = 0;
try {
  await app.get(UsersService).createSuperAdmin(email, name, temporaryPassword);
  console.log(`\nSuper admin created: ${email}`);
  console.log(`Temporary password:  ${temporaryPassword}`);
  console.log('It is shown only once. You will choose a new one when you sign in.\n');
} catch (error) {
  if (!(error instanceof mongo.MongoServerError && error.code === 11000)) throw error;
  console.error(`A user with the email ${email} already exists.`);
  exitCode = 1;
}
await app.close();
process.exit(exitCode);
