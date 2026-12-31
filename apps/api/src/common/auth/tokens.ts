import { createHash, randomBytes } from 'node:crypto';

export const createToken = () => randomBytes(32).toString('base64url');

/** A fast hash is enough here: unlike passwords, tokens are random and cannot be guessed. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
