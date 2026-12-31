import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.validation.js';

const valid = {
  MONGODB_URI: 'mongodb+srv://user:secret@cluster.example.net/signage',
  CORS_ORIGINS: 'http://localhost:3000, https://admin.example.com',
  SUPABASE_URL: 'https://abcd.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'key',
};

describe('validateEnv', () => {
  it('applies defaults and converts types', () => {
    expect(validateEnv({ ...valid, PORT: '8080' })).toMatchObject({
      NODE_ENV: 'development',
      PORT: 8080,
      LOG_LEVEL: 'info',
      CORS_ORIGINS: ['http://localhost:3000', 'https://admin.example.com'],
    });
  });

  it('lists every missing variable', () => {
    expect(() => validateEnv({})).toThrow(/MONGODB_URI[\s\S]*CORS_ORIGINS[\s\S]*SUPABASE_URL[\s\S]*SUPABASE_SERVICE_ROLE_KEY/);
  });

  it('rejects the unedited example URI', () => {
    expect(() =>
      validateEnv({ ...valid, MONGODB_URI: 'mongodb+srv://<user>:<password>@<cluster>.mongodb.net/x' }),
    ).toThrow(/placeholders/);
  });

  it('does not put secret values in the error', () => {
    expect(() => validateEnv({ ...valid, MONGODB_URI: 'postgres://user:hunter2@db' })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining('hunter2') }),
    );
  });

  it.each(['*', 'localhost:3000', 'https://admin.example.com/'])('rejects the CORS origin %s', (origin) => {
    expect(() => validateEnv({ ...valid, CORS_ORIGINS: origin })).toThrow(/CORS_ORIGINS/);
  });

  it.each(['abc', '0', '70000'])('rejects the port %s', (PORT) => {
    expect(() => validateEnv({ ...valid, PORT })).toThrow(/PORT/);
  });
});
