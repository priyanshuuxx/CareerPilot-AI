import { describe, expect, it, vi } from 'vitest';
import { purgeExpiredAuditLogs } from './retention.js';

describe('audit retention', () => {
  it('deletes only records older than the configured privacy window', async () => {
    const deleteMany = vi.fn().mockResolvedValue({ count: 3 });
    const now = new Date('2026-12-20T00:00:00.000Z');
    await expect(purgeExpiredAuditLogs({ auditLog: { deleteMany } }, now, 90)).resolves.toEqual({ count: 3 });
    expect(deleteMany).toHaveBeenCalledWith({ where: { createdAt: { lt: new Date('2026-09-21T00:00:00.000Z') } } });
  });

  it('rejects unsafe retention windows', async () => {
    await expect(purgeExpiredAuditLogs({ auditLog: { deleteMany: vi.fn() } }, new Date(), 7)).rejects.toThrow(/between 30 and 3650/);
  });
});
