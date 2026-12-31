import { ConflictException } from '@nestjs/common';
import type { Types } from 'mongoose';

/** Returns why a record is still needed, or null. */
export type UsageCheck = (organizationId: Types.ObjectId, id: Types.ObjectId) => Promise<string | null>;

/** Lets modules that build on another one block its deletions without a circular import. */
export class UsageChecks {
  private readonly checks: UsageCheck[] = [];

  add(check: UsageCheck): void {
    this.checks.push(check);
  }

  async assertUnused(organizationId: Types.ObjectId, id: Types.ObjectId): Promise<void> {
    for (const check of this.checks) {
      const reason = await check(organizationId, id);
      if (reason) throw new ConflictException(reason);
    }
  }
}
