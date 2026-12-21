import { describe, expect, it, vi } from 'vitest';
import { purgeExpiredAuditLogs } from './retention.js';

describe('audit retention', () => {
  it('deletes only records older than the configured privacy window', async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 3 });
    const notificationDeleteMany = vi.fn().mockResolvedValue({ count: 2 });
    const now = new Date('2026-12-20T00:00:00.000Z');
    await expect(purgeExpiredAuditLogs({ auditLog: { deleteMany }, notification: { deleteMany: notificationDeleteMany } }, now, 90)).resolves.toEqual({ audit: { count: 3 }, notifications: { count: 2 } });
    expect(deleteMany).toHaveBeenCalledWith({ where: { createdAt: { lt: new Date('2026-09-21T00:00:00.000Z') } } });
    expect(notificationDeleteMany).toHaveBeenCalledWith({ where: { createdAt: { lt: new Date('2026-09-21T00:00:00.000Z') }, readAt: { not: null } } });
  });

  it('rejects unsafe retention windows', async () => {
    await expect(purgeExpiredAuditLogs({ auditLog: { deleteMany: vi.fn() } }, new Date(), 7)).rejects.toThrow(/between 30 and 3650/);
  });
});
