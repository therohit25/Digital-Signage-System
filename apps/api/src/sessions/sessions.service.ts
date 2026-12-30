import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import { Session } from './session.schema.js';

const SESSION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class SessionsService {
  constructor(@InjectModel(Session.name) private readonly model: Model<Session>) {}

  async create(userId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);
    await this.model.create({ tokenHash: hash(token), userId, expiresAt });
    return { token, expiresAt };
  }

  async find(token: string): Promise<{ id: string; userId: string } | null> {
    // MongoDB removes expired sessions with a delay, so expiry is checked here too.
    const session = await this.model.findOne({
      tokenHash: hash(token),
      expiresAt: { $gt: new Date() },
    });
    return session && { id: session._id.toString(), userId: session.userId.toString() };
  }

  async revoke(sessionId: string): Promise<void> {
    await this.model.deleteOne({ _id: sessionId });
  }

  async revokeAllForUser(userId: string, exceptSessionId?: string): Promise<void> {
    await this.model.deleteMany({
      userId,
      ...(exceptSessionId && { _id: { $ne: exceptSessionId } }),
    });
  }
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
