import type { PrismaClient } from '@prisma/client';

/** Delete audit records older than the configured privacy retention window. */
export async function purgeExpiredAuditLogs(db: { auditLog: Pick<PrismaClient['auditLog'], 'deleteMany'> }, now = new Date(), retentionDays = Number(process.env.AUDIT_RETENTION_DAYS ?? 365)) {
  if (!Number.isInteger(retentionDays) || retentionDays < 30 || retentionDays > 3650) {
    throw new Error('AUDIT_RETENTION_DAYS must be an integer between 30 and 3650');
  }
  const cutoff = new Date(now.getTime() - retentionDays * 86400000);
  return db.auditLog.deleteMany({ where: { createdAt: { lt: cutoff } } });
}
