import { Router, type Request, type Response, type RequestHandler } from 'express';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { digest, sessionToken } from './auth.js';
import {
  calendarAuthorizeUrl, calendarConfigured, calendarEvent, calendarEventId, calendarSchedule,
  cancelCalendarEvent, decryptCalendarToken, encryptCalendarToken, exchangeCalendarCode,
  refreshCalendarToken, revokeCalendarToken, saveCalendarEvent,
} from './calendar-provider.js';

const connected = 'google_calendar';
const pending = 'google_calendar_oauth';
const owner = (res: Response): { id: string; demo: boolean } => res.locals.user;
const wrap = (handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { void handler(req, res).catch(next); };

export function calendarRoutes(db: PrismaClient, limitAuth: RequestHandler, fetcher: typeof fetch = fetch) {
  const router = Router();
  const key = (userId: string, provider: string) => ({ userId_provider: { userId, provider } });
  const storedToken = z.object({ encryptedToken: z.string().min(1) });
  const available = (account: ReturnType<typeof owner>) => !account.demo && calendarConfigured();

  router.get('/calendar', wrap(async (_req, res) => {
    const account = owner(res);
    const record = await db.integration.findUnique({ where: key(account.id, connected), select: { id: true } });
    return res.json({ available: available(account), connected: Boolean(record) });
  }));

  router.post('/calendar/connect', limitAuth, wrap(async (_req, res) => {
    const account = owner(res);
    if (!available(account)) return res.status(503).json({ error: 'Google Calendar is unavailable in this workspace' });
    if (await db.integration.findUnique({ where: key(account.id, connected) })) {
      return res.status(409).json({ error: 'Disconnect Google Calendar before linking another account' });
    }
    const state = sessionToken();
    const verifier = sessionToken();
    const metadata = { stateHash: digest(state), verifier, expiresAt: Date.now() + 600_000 };
    await db.integration.upsert({ where: key(account.id, pending),
      create: { userId: account.id, provider: pending, status: 'pending', metadata },
      update: { metadata } });
    return res.json({ url: calendarAuthorizeUrl(state, verifier) });
  }));

  router.get('/calendar/callback', wrap(async (req, res) => {
    const account = owner(res);
    const callback = z.object({ state: z.string().regex(/^[a-f0-9]{64}$/),
      code: z.string().min(1).max(2048).optional() }).safeParse(req.query);
    const target = new URL('/?page=Integrations&calendar=failed', process.env.WEB_ORIGIN ?? 'http://localhost:5173');
    const redirect = () => res.set('Referrer-Policy', 'no-referrer').redirect(303, target.toString());
    if (!available(account) || !callback.success) return redirect();
    const record = await db.integration.findUnique({ where: key(account.id, pending) });
    const state = z.object({ stateHash: z.string(), verifier: z.string(), expiresAt: z.number() }).safeParse(record?.metadata);
    if (!record || !state.success || state.data.expiresAt <= Date.now()
      || state.data.stateHash !== digest(callback.data.state)) return redirect();
    const claim = await db.integration.deleteMany({ where: { id: record.id,
      metadata: { path: ['stateHash'], equals: state.data.stateHash } } });
    if (claim.count !== 1 || !callback.data.code) return redirect();
    try {
      const token = await exchangeCalendarCode(callback.data.code, state.data.verifier, fetcher);
      await db.integration.create({ data: { userId: account.id, provider: connected, status: 'connected',
        metadata: { encryptedToken: encryptCalendarToken(token, account.id) } } });
      target.searchParams.set('calendar', 'connected');
    } catch {
      console.warn(JSON.stringify({ event: 'calendar_connection_failed' }));
    }
    return redirect();
  }));

  router.delete('/calendar', limitAuth, wrap(async (_req, res) => {
    const account = owner(res);
    const record = await db.integration.findUniqueOrThrow({ where: key(account.id, connected) });
    let revoked = false;
    try { revoked = await revokeCalendarToken(decryptCalendarToken(storedToken.parse(record.metadata).encryptedToken, account.id), fetcher); }
    catch { /* A rotated encryption key must not prevent local disconnection. */ }
    await db.integration.deleteMany({ where: { id: record.id, userId: account.id } });
    return res.json({ revoked });
  }));

  const mutateEvent = (cancel: boolean) => wrap(async (req, res) => {
    const account = owner(res);
    if (!available(account)) return res.status(503).json({ error: 'Google Calendar is unavailable in this workspace' });
    const input = cancel ? null : calendarSchedule.parse(req.body);
    const id = z.uuid().parse(req.params.id);
    const item = await db.application.findFirstOrThrow({ where: { id, job: { userId: account.id } },
      include: { job: { select: { title: true, company: true } } } });
    if (!cancel && item.status !== 'interview_scheduled') {
      return res.status(409).json({ error: 'Schedule the interview in the tracker first' });
    }
    const record = await db.integration.findUnique({ where: key(account.id, connected) });
    if (!record) return res.status(409).json({ error: 'Connect Google Calendar before managing interviews' });
    const eventId = calendarEventId(account.id, item.id);
    try {
      const refresh = decryptCalendarToken(storedToken.parse(record.metadata).encryptedToken, account.id);
      const token = await refreshCalendarToken(refresh, fetcher);
      if (input) await saveCalendarEvent(token, calendarEvent({ ...input, id: eventId, ...item.job }), fetcher);
      else await cancelCalendarEvent(token, eventId, fetcher);
    } catch {
      return res.status(502).json({ error: 'Google Calendar could not confirm the change. Check your calendar or reconnect and try again.' });
    }
    return res.status(204).end();
  });
  router.put('/applications/:id/calendar', limitAuth, mutateEvent(false));
  router.delete('/applications/:id/calendar', limitAuth, mutateEvent(true));
  return router;
}
