import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

/** Argon2id with the library's defaults: 19 MiB of memory, 2 passes, 1 lane. */
@Injectable()
export class PasswordService {
  private readonly decoyHash = hash(randomBytes(16));

  hash(password: string): Promise<string> {
    return hash(password);
  }

  /** Does the same work when there is no hash, so timing does not reveal which emails exist. */
  async verify(passwordHash: string | undefined, password: string): Promise<boolean> {
    const matches = await verify(passwordHash ?? (await this.decoyHash), password);
    return passwordHash !== undefined && matches;
  }
}
