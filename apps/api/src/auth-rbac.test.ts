import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { digest, hasRole, sessionToken } from './auth.js';
import { makeApp } from './index.js';
import { claimAgentExecution } from './agent-runtime.js';
import { createServer } from 'node:http';

const databaseUrl = process.env.TEST_DATABASE_URL;

describe('administrative RBAC', () => {
  it('allows administrators to access candidate-scoped capabilities', () => {
    expect(hasRole('admin', 'candidate')).toBe(true);
    expect(hasRole('candidate', 'admin')).toBe(false);
    expect(hasRole('candidate', 'candidate')).toBe(true);
    expect(hasRole(undefined, 'admin')).toBe(false);
  });
});

it.skipIf(!databaseUrl)('streams only owner activity created after the live connection opens', async () => {
  const db = new PrismaClient({ datasourceUrl: databaseUrl });
  const server = createServer(makeApp(db));
  const abort = new AbortController();
  const addresses = [`${crypto.randomUUID()}@example.test`, `${crypto.randomUUID()}@example.test`];
  const token = sessionToken();
  try {
    const [owner, outsider] = await Promise.all(addresses.map(email => db.user.create({ data: { email, passwordHash: 'synthetic' } })));
    await db.session.create({ data: { userId: owner.id, tokenHash: digest(token), expiresAt: new Date(Date.now() + 60_000) } });
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw Error('Test server port unavailable');
    const response = await fetch(`http://127.0.0.1:${address.port}/api/events`, {
      headers: { Cookie: `careerpilot_session=${token}` },
      signal: AbortSignal.any([abort.signal, AbortSignal.timeout(6500)]),
    });
    expect(response.status).toBe(200);
    await db.notification.createMany({ data: [
      { userId: owner.id, kind: 'fixture', message: 'Owner-only event' },
      { userId: outsider.id, kind: 'fixture', message: 'Other-account event' },
    ] });
    const reader = response.body!.getReader();
    const decoder = new TextDecoder();
    let received = '';
    while (!received.includes('Owner-only event')) {
      const item = await reader.read();
      if (item.done) break;
      received += decoder.decode(item.value, { stream: true });
    }
    expect(received).toContain('Owner-only event');
    expect(received).not.toContain('Other-account event');
  } finally {
    abort.abort();
    server.closeAllConnections();
    server.close();
    await db.user.deleteMany({ where: { email: { in: addresses } } });
    await db.$disconnect();
  }
}, 10_000);

it.skipIf(!databaseUrl)('enforces roles and replay ownership across API instances', async () => {
  const db = new PrismaClient({ datasourceUrl: databaseUrl });
  const otherDb = new PrismaClient({ datasourceUrl: databaseUrl });
  const app = request(makeApp(db));
  const otherApp = request(makeApp(otherDb));
  const ids: string[] = [];
  async function fixture() {
    const token = sessionToken();
    const user = await db.user.create({ data: {
      email: `${crypto.randomUUID()}@example.test`, passwordHash: 'synthetic',
      sessions: { create: { tokenHash: digest(token), expiresAt: new Date(Date.now() + 60_000) } },
    } });
    ids.push(user.id);
    return { id: user.id, cookie: `careerpilot_session=${token}` };
  }
  try {
    const candidate = await fixture();
    const operator = await fixture();
    const claims = await Promise.all([db, otherDb].map(client =>
      claimAgentExecution(client, candidate.id, 'resume', 'test', {})));
    expect(claims.filter(Boolean)).toHaveLength(1);
    expect(await claimAgentExecution(otherDb, operator.id, 'resume', 'test', {})).not.toBeNull();
    expect(await claimAgentExecution(otherDb, candidate.id, 'analytics', 'test', {})).not.toBeNull();
    const audit = await db.auditLog.create({ data: { userId: candidate.id, action: 'fixture', entity: 'test', detail: { confidential: true } } });
    const execution = await db.agentExecution.create({ data: {
      userId: candidate.id, agent: 'eligibility', action: 'test', status: 'completed',
      metadata: { toolTrace: [{ tool: 'retrieve_evidence', outputIds: ['E1'] }, { invalid: true }] },
    } });
    const replay = `/api/automation/executions/${execution.id}/replay`;
    await app.get('/api/admin/audit').expect(401);
    await app.get('/api/admin/audit').set('Cookie', operator.cookie).expect(403);
    await db.user.update({ where: { id: operator.id }, data: { role: 'admin' } });
    const { body } = await otherApp.get('/api/admin/audit?limit=200').set('Cookie', operator.cookie).expect(200);
    expect(body.find((record: { id: string }) => record.id === audit.id)).not.toHaveProperty('detail');
    expect(await db.auditLog.count({ where: { userId: operator.id, action: 'admin.audit.read' } })).toBe(1);
    await otherApp.get(replay).set('Cookie', operator.cookie).expect(404);
    const owned = await otherApp.get(replay).set('Cookie', candidate.cookie).expect(200);
    expect(owned.body.toolTrace).toEqual([{ tool: 'retrieve_evidence', input: {}, outputIds: ['E1'] }]);
    await db.user.update({ where: { id: operator.id }, data: { role: 'candidate' } });
    await app.get('/api/admin/audit').set('Cookie', operator.cookie).expect(403);
  } finally {
    await db.user.deleteMany({ where: { id: { in: ids } } });
    await Promise.all([db.$disconnect(), otherDb.$disconnect()]);
  }
});
