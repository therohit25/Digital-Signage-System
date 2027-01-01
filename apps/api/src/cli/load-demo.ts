import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { getConnectionToken } from '@nestjs/mongoose';
import type { Connection } from 'mongoose';
import { AppModule } from '../app.module.js';
import { loadDemo } from '../demo/load-demo.js';

// Writes to the database and bucket in .env. Safe to repeat.
// pnpm passes a literal "--" through to the script.
const { values } = parseArgs({
  args: process.argv.slice(2).filter((argument) => argument !== '--'),
  options: { files: { type: 'string' } },
});
if (!values.files) {
  console.error('Usage: pnpm demo:load --files /path/to/folder-with-images-and-videos');
  process.exit(1);
}
// pnpm runs this in apps/api, but a relative path is meant from where the command was typed.
const folder = resolve(process.env.INIT_CWD ?? process.cwd(), values.files);

const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
const connection = app.get<Connection>(getConnectionToken());
console.log(`\nDatabase: ${connection.name} on ${connection.host}\n`);

let exitCode = 0;
try {
  // Unique names and emails rely on the indexes.
  for (const name of ['Organization', 'User']) await connection.model(name).createIndexes();
  const logins = await loadDemo(app, folder, (message) => console.log(message));
  if (logins.length > 0) {
    console.log('\nTemporary passwords, shown only once:');
    for (const { email, temporaryPassword } of logins) console.log(`  ${email}  ${temporaryPassword}`);
  }
  console.log('\nDone. Pair your TVs in the dashboard to finish.\n');
} catch (error) {
  console.error(`\nStopped: ${error instanceof Error ? error.message : String(error)}`);
  console.error('What was added so far stays. Run this again to continue.\n');
  exitCode = 1;
}
await app.close();
process.exit(exitCode);
