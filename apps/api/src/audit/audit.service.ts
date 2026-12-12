import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { paginate, skipTake } from '../common/dto/pagination.dto';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { AuditQueryDto } from './dto/audit-query.dto';

export interface AuditEntry {
  actorId: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  /** Không đưa mật khẩu, token, họ tên đầy đủ học sinh vào đây. */
  metadata?: Prisma.InputJsonValue;
  ip?: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** Ghi nhật ký. Truyền `tx` để ghi cùng transaction nghiệp vụ (nhất quán). */
  async log(entry: AuditEntry, tx?: Tx): Promise<void> {
    const db = tx ?? this.prisma;
    try {
      await db.auditLog.create({
        data: {
          actorId: entry.actorId,
          action: entry.action,
          entityType: entry.entityType,
          entityId: entry.entityId ?? null,
          metadata: entry.metadata ?? {},
          ipAddress: entry.ip ?? null,
        },
      });
    } catch (err) {
      // Trong transaction: để lỗi nổi lên (rollback). Ngoài transaction: không làm hỏng nghiệp vụ chính.
      if (tx) throw err;
      this.logger.error(`Không ghi được audit log ${entry.action}: ${(err as Error).message}`);
    }
  }

  async list(q: AuditQueryDto) {
    const where: Prisma.AuditLogWhereInput = {
      action: q.action ? { startsWith: q.action } : undefined,
      entityType: q.entityType,
      actorId: q.actorId,
      createdAt: q.from || q.to ? { gte: q.from ? new Date(q.from) : undefined, lte: q.to ? new Date(q.to) : undefined } : undefined,
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: q.sortOrder },
        ...skipTake(q),
        include: { actor: { select: { id: true, email: true, username: true, profile: { select: { fullName: true } } } } },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return paginate(
      items.map((i) => ({
        id: i.id,
        action: i.action,
        entityType: i.entityType,
        entityId: i.entityId,
        metadata: i.metadata,
        ipAddress: i.ipAddress,
        createdAt: i.createdAt,
        actor: i.actor
          ? { id: i.actor.id, login: i.actor.email ?? i.actor.username, fullName: i.actor.profile?.fullName ?? null }
          : null,
      })),
      total,
      q,
    );
  }
}
