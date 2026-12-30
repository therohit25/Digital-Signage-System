import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { AuditAction, AuditLogResponse, Page } from '@signage/shared-types';
import type { HydratedDocument, Model, Types } from 'mongoose';
import { paginate } from '../common/database/paginate.js';
import type { PageQueryDto } from '../common/dto/page-query.dto.js';
import { AuditLog } from './audit-log.schema.js';

export interface AuditEntry {
  action: AuditAction;
  actor: { id: string; email: string };
  organizationId: Types.ObjectId | string | null;
  target: { id: Types.ObjectId | string; name: string };
  /** Never pass passwords or tokens. */
  changes?: object;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(@InjectModel(AuditLog.name) private readonly model: Model<AuditLog>) {}

  /** Never throws: the action has already happened, so failing the request would mislead. */
  async record({ action, actor, organizationId, target, changes }: AuditEntry): Promise<void> {
    try {
      await this.model.create({
        action,
        actorId: actor.id,
        actorEmail: actor.email,
        organizationId,
        targetId: target.id,
        targetName: target.name,
        changes: changes ?? null,
      });
    } catch (error) {
      this.logger.error(error, `Could not record ${action} by ${actor.id} on ${String(target.id)}`);
    }
  }

  list(organizationId: Types.ObjectId, query: PageQueryDto): Promise<Page<AuditLogResponse>> {
    return paginate(this.model, { organizationId }, query, { createdAt: -1 }, toResponse);
  }
}

function toResponse(log: HydratedDocument<AuditLog>): AuditLogResponse {
  return {
    id: log.id as string,
    action: log.action,
    actorEmail: log.actorEmail,
    targetName: log.targetName,
    changes: log.changes,
    createdAt: log.createdAt.toISOString(),
  };
}
