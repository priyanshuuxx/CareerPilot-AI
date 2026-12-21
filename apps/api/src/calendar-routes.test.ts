import { PrismaClient } from '@prisma/client';
import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import { calendarRoutes } from './calendar-routes.js';
import { calendarScopesForConsent } from './calendar-provider.js';

afterEach(() => vi.unstubAllEnvs());

const databaseUrl = process.env.TEST_DATABASE_URL;

it.skipIf(!databaseUrl)('claims owner-only Calendar consent and isolates event mutations', async () => {
  vi.stubEnv('GOOGLE_CALENDAR_CLIENT_ID', 'fixture');
  vi.stubEnv('GOOGLE_CALENDAR_CLIENT_SECRET', 'fixture');
  vi.stubEnv('GOOGLE_CALENDAR_REDIRECT_URI', 'http://localhost:5173/api/calendar/callback');
  vi.stubEnv('GOOGLE_CALENDAR_TOKEN_KEY', '61'.repeat(32));
  const db = new PrismaClient({ datasourceUrl: databaseUrl });
  const users: string[] = [];
  const addUser = async () => {
    const { id } = await db.user.create({ data: { email: `${crypto.randomUUID()}@example.test`, passwordHash: 'fixture' } });
    users.push(id);
    return id;
  };
  const events = new Map<string, { id: string; summary: string }>();
  const fetcher = vi.fn<typeof fetch>(async (target, init) => {
    const url = new URL(String(target));
    if (url.pathname === '/token') return Response.json({
      access_token: 'test-access', refresh_token: 'test-refresh', scope: calendarScopesForConsent().join(' '),
    });
    if (url.pathname === '/revoke') return new Response(null, { status: 200 });
    const id = url.pathname.split('/').at(-1)!;
    if (init?.method === 'POST') {
      const event = JSON.parse(String(init.body)) as { id: string; summary: string };
      if (events.has(event.id)) return new Response(null, { status: 409 });
      events.set(event.id, event);
      return Response.json(event);
    }
    const event = events.get(id);
    if (!event) return new Response(null, { status: 404 });
    if (init?.method === 'GET') return Response.json(event);
    if (init?.method === 'PATCH') {
      const updated = { ...event, ...JSON.parse(String(init.body)) } as typeof event;
      events.set(id, updated);
      return Response.json(updated);
    }
    expect(init?.method).toBe('DELETE');
    events.delete(id);
    return new Response(null, { status: 204 });
  });
  try {
    const [alice, bob] = await Promise.all([addUser(), addUser()]);
    const app = express().use(express.json()).use((req, res, next) => {
      res.locals.user = { id: req.get('fixture-user'), demo: req.get('fixture-demo') === 'true' };
      next();
    });
    const errors: ErrorRequestHandler = (error, _req, res, next) => {
      if (res.headersSent) { next(error); return; }
      res.status(error.code === 'P2025' ? 404 : 400).json({ message: 'Rejected fixture request' });
    };
    app.use(calendarRoutes(db, (_req, _res, next) => next(), fetcher)).use(errors);
    const consent = await request(app).post('/calendar/connect').set('fixture-user', alice).expect(200);
    const state = new URL(consent.body.url).searchParams.get('state');
    const callback = `/calendar/callback?code=fixture&state=${state}`;
    await request(app).get(callback).set('fixture-user', bob).expect(303).expect('Location', /failed/);
    expect(fetcher).not.toHaveBeenCalled();
    await request(app).get(callback).set('fixture-user', alice).expect(303).expect('Location', /connected/);
    await request(app).get(callback).set('fixture-user', alice).expect(303).expect('Location', /failed/);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await request(app).get('/calendar').set('fixture-user', alice).expect(200, { available: true, connected: true });
    await request(app).get('/calendar').set('fixture-user', bob).expect(200, { available: true, connected: false });
    const tokenRow = await db.integration.findUniqueOrThrow({ where: { userId_provider: { userId: alice, provider: 'google_calendar' } } });
    expect(JSON.stringify(tokenRow.metadata)).not.toContain('test-refresh');
    const item = await db.application.create({ data: { status: 'interview_scheduled', subject: 'Fixture', body: 'Fixture',
      job: { create: { userId: alice, title: 'Engineer', company: 'Tern', location: 'Remote',
        description: 'Synthetic vacancy', source: 'manual', fingerprint: crypto.randomUUID() } } } });
    const path = `/applications/${item.id}/calendar`;
    const input = { startsAt: '2030-01-01T10:00:00+05:30', timeZone: 'Asia/Kolkata' };
    await request(app).put(path).set('fixture-user', bob).send(input).expect(404);
    await request(app).put(path).set('fixture-user', alice).set('fixture-demo', 'true').send(input).expect(503);
    await request(app).put(path).set('fixture-user', alice).send({ ...input, timeZone: 'Moon/Test' }).expect(400);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await request(app).put(path).set('fixture-user', alice).send(input).expect(204);
    await request(app).put(path).set('fixture-user', alice).send({ ...input, startsAt: '2030-01-02T10:00:00+05:30' }).expect(204);
    expect(events.size).toBe(1);
    await request(app).delete(path).set('fixture-user', bob).expect(404);
    await request(app).delete(path).set('fixture-user', alice).expect(204);
    await request(app).delete(path).set('fixture-user', alice).expect(204);
    expect(events.size).toBe(0);
    await request(app).delete('/calendar').set('fixture-user', alice).expect(200, { revoked: true });
    await request(app).get('/calendar').set('fixture-user', alice).expect(200, { available: true, connected: false });
  } finally {
    await db.user.deleteMany({ where: { id: { in: users } } });
    await db.$disconnect();
  }
});
