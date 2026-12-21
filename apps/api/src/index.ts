import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import express, { type NextFunction, type Request, type Response, type RequestHandler } from 'express';
import helmet from 'helmet';
import { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { estimateCost } from './openai-transport.js';
import { runtimeConfig } from './runtime-config.js';
import { listingIdentity } from './job-identity.js';
import { parseListingCsv } from './tabular-import.js';
import { semanticResumeMatch, workspaceFeatures } from './workspace-features.js';
import { configuredLocalEmbeddingProvider } from './local-embedding.js';
import { rankSemanticListings, semanticScoreThreshold } from './semantic-ranking.js';
import { combineListingRisk, companyRisk, extractPublishedRecruitmentContacts, listingVerificationState } from './company.js';
import { lifecycleStatus } from './lifecycle.js';
import { prepareDraft, qualityReview } from './quality.js';
import { scheduling, nextDiscovery } from './scheduling.js';
import { assess } from './assessment.js';
import { aiAvailable, generateInterview } from './interview-ai.js';
import { boardInput, fetchSourceText, normalizeManualBoardListing } from './sources.js';
import { approvedRecruitmentSources, approvedRecruitmentUrl, authorizedCompanyPage, companyPageInput, importCompanyPage } from './company-page.js';
import { purgeExpiredAuditLogs } from './retention.js';
import { policyAllowsChannel, policyCanAutoApprove } from './policy.js';
import { formatSseEvent, type CareerEvent } from './event-feed.js';
import { backfillNormalizedProfileEntities } from './normalized-profile-backfill.js';
import { createRateLimiter } from './rate-limit.js';
import { claimAgentExecution, normalizeToolTrace } from './agent-runtime.js';
import { calendarConfigured } from './calendar-provider.js';
import { calendarRoutes } from './calendar-routes.js';
import { importBoard, startDiscovery } from './discovery.js';
import { digest, hashPassword, hasRole, sessionToken, validPassword } from './auth.js';
import { GmailSyncError, syncTrackedGmailThread } from './gmail-sync.js';
import {
  accessToken, authorizeUrl, exchangeCode, gmailConfigured, loadToken, makeMime,
  readThread, recipientSchema, revokeToken, sendMessage, storeToken, threadEvidence,
} from './gmail.js';

const profileSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().email().max(254),
  graduationYear: z.number().int().min(1980).max(2100).optional(),
  cgpa: z.number().min(0).max(10).optional(),
  degree: z.string().trim().max(160).optional(),
  specialization: z.string().trim().max(160).optional(),
  class10: z.number().min(0).max(100).optional(),
  class12: z.number().min(0).max(100).optional(),
  availability: z.string().trim().max(100).optional(),
  minCompensation: z.string().trim().max(100).optional(),
  internships: z.string().trim().max(4000).optional(),
  github: z.union([z.literal(''), z.string().max(500).url().refine(value => /^https:\/\//i.test(value))]).optional(),
  linkedin: z.union([z.literal(''), z.string().max(500).url().refine(value => /^https:\/\//i.test(value))]).optional(),
  workMode: z.enum(['', 'remote', 'hybrid', 'on_site']).optional(),
  canRelocate: z.boolean().optional(),
  portfolio: z.union([z.literal(''), z.url({ protocol: /^https$/ }).max(500)]).optional(),
  minStipend: z.string().trim().max(100).optional(),
  experienceYears: z.number().min(0).max(70).optional(),
  rejectUnpaid: z.boolean().default(true),
  onboardingStep: z.enum(['Education', 'Experience', 'Preferences', 'complete']).optional(),
  dailyLimit: z.number().int().min(1).max(50).optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(50).default([]),
  locations: z.array(z.string().trim().min(1).max(100)).max(20).default([]),
  exclusions: z.array(z.string().trim().min(1).max(160)).max(50).default([]),
  projects: z.string().trim().max(4000).optional(),
  experience: z.string().trim().max(4000).optional(),
  roles: z.string().trim().max(500).optional(),
});
const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12).max(128),
});
const jobSchema = z.object({
  title: z.string().trim().min(2).max(160),
  company: z.string().trim().min(1).max(160),
  location: z.string().trim().max(160).default('Unspecified'),
  description: z.string().trim().min(30).max(30000),
  url: z.string().max(2000).url().refine(value => /^https?:\/\//i.test(value)).optional(),
});
function manualFingerprint(item: z.infer<typeof jobSchema>) {
  return digest(JSON.stringify([item.title, item.company, item.location, item.description].map(value => value.toLowerCase().replace(/\s+/g, ' '))));
}
const cookie = { httpOnly: true, sameSite: 'lax' as const, secure: process.env.NODE_ENV === 'production', path: '/' };
const sessionLife = 7 * 24 * 60 * 60 * 1000;
const resumeMetadata = { id: true, filename: true, text: true, createdAt: true } as const;
const demoEmail = (token: string) => `demo+${token.slice(0, 24)}@example.test`;
const wrap = (handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => { void handler(req, res, next).catch(next); };

function tokenFrom(req: Request) {
  return req.headers.cookie?.match(/(?:^|;\s*)careerpilot_session=([a-f0-9]{64})(?:;|$)/)?.[1];
}

export function makeApp(db: PrismaClient, discovery?: Awaited<ReturnType<typeof startDiscovery>>) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      if (req.get('sec-fetch-site') === 'cross-site') return res.status(403).json({ error: 'Cross-site writes are not allowed' });
      const allowed = process.env.WEB_ORIGIN ?? 'http://localhost:5173';
      if (req.get('origin') && req.get('origin') !== allowed) return res.status(403).json({ error: 'Request origin is not allowed' });
    }
    return next();
  });
  app.use(express.json({ limit: '3mb' }));
  // Retention is idempotent and bounded; production deployments should also invoke this from a scheduler.
  void purgeExpiredAuditLogs(db).catch(() => {});

  const rateLimiter = createRateLimiter();
  const authLimit = Number(process.env.AUTH_RATE_LIMIT ?? (process.env.NODE_ENV === 'production' ? 20 : 100));
  const limitAuth: RequestHandler = (req, res, next) => {
    void rateLimiter.consume(`auth:${req.ip ?? 'unknown'}`, authLimit).then(window => {
    res.set('RateLimit-Limit', String(authLimit));
    res.set('RateLimit-Remaining', String(Math.max(0, authLimit - window.count)));
    if (window.count > authLimit) return void res.set('Retry-After', String(window.retryAfter)).status(429).json({ error: 'Try again in a minute' });
    next();
    }).catch(next);
  };
  const limitMutation: RequestHandler = (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    void rateLimiter.consume(`mutation:${req.ip ?? 'unknown'}`, 120).then(window => {
      res.set('RateLimit-Limit', '120');
      res.set('RateLimit-Remaining', String(Math.max(0, 120 - window.count)));
      if (window.count > 120) return void res.set('Retry-After', String(window.retryAfter)).status(429).json({ error: 'Too many write requests. Try again shortly.' });
      next();
    }).catch(next);
  };
  app.use('/api', limitMutation);

  async function setSession(req: Request, res: Response, userId: string, expectedPasswordHash?: string) {
    const token = sessionToken();
    const old = tokenFrom(req);
    const issued = await db.$transaction(async tx => {
      if (expectedPasswordHash) {
        // Serialize session issuance against a concurrent password reset.
        const current = await tx.user.updateMany({
          where: { id: userId, passwordHash: expectedPasswordHash },
          data: { passwordHash: expectedPasswordHash },
        });
        if (!current.count) return false;
      }
      await tx.session.deleteMany({ where: { OR: [{ expiresAt: { lte: new Date() } }, ...(old ? [{ tokenHash: digest(old) }] : [])] } });
      await tx.session.create({ data: { tokenHash: digest(token), userId, expiresAt: new Date(Date.now() + sessionLife) } });
      return true;
    });
    if (issued) res.cookie('careerpilot_session', token, { ...cookie, maxAge: sessionLife });
    return issued;
  }

  app.get('/api/health', wrap(async (_req, res) => {
    try {
      await db.$queryRaw`SELECT 1`;
      res.json({ status: 'ok', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'unavailable', database: 'unreachable' });
    }
  }));

  app.post('/api/auth/register', limitAuth, wrap(async (req, res) => {
    const input = credentials.extend({ name: profileSchema.shape.name }).parse(req.body);
    const data = profileSchema.parse({ name: input.name, email: input.email, onboardingStep: 'Education' });
    const user = await db.user.create({ data: { email: input.email, passwordHash: await hashPassword(input.password), profile: { create: { data } } } });
    await setSession(req, res, user.id);
    res.status(201).json({ demo: false });
  }));

  app.post('/api/auth/login', limitAuth, wrap(async (req, res) => {
    const input = credentials.parse(req.body);
    const user = await db.user.findUnique({ where: { email: input.email } });
    if (!await validPassword(input.password, user?.passwordHash) || !user || user.demo) return res.status(401).json({ error: 'Invalid credentials' });
    if (!await setSession(req, res, user.id, user.passwordHash)) return res.status(401).json({ error: 'Invalid credentials' });
    return res.json({ demo: false });
  }));

  app.post('/api/auth/recover', limitAuth, wrap(async (req, res) => {
    const input = credentials.extend({ code: z.string().trim().regex(/^[a-f0-9]{64}$/) }).parse(req.body);
    const record = await db.user.findUnique({ where: { email: input.email }, select: { id: true, demo: true } });
    const passwordHash = await hashPassword(input.password);
    if (!record || record.demo) return res.status(401).json({ error: 'Invalid recovery credentials' });
    const changed = await db.$transaction(async tx => {
      const user = await tx.user.updateMany({
        where: { id: record.id, recoveryHash: digest(input.code) },
        data: { passwordHash, recoveryHash: null },
      });
      if (user.count) await tx.session.deleteMany({ where: { userId: record.id } });
      return user.count;
    });
    if (!changed) return res.status(401).json({ error: 'Invalid recovery credentials' });
    return res.clearCookie('careerpilot_session', cookie).status(204).end();
  }));

  app.post('/api/auth/demo', limitAuth, wrap(async (req, res) => {
    if (process.env.ALLOW_DEMO === 'false') return res.status(404).json({ error: 'Demo unavailable' });
    const email = demoEmail(sessionToken());
    const demoJobs = [
      { title: 'Frontend Engineering Intern', company: 'Tern Systems', location: 'Remote', description: 'Required skills: TypeScript and React. Minimum CGPA: 7.5.\nRecruitment contact: hiring@tern.example.test' , url: 'https://tern.example.test/careers/front-end' },
      { title: 'Platform Engineering Intern', company: 'Mica Works', location: 'Hybrid', description: 'Required skills: Node.js and TypeScript. Minimum CGPA: 9.0.' },
      { title: 'Junior Web Developer', company: 'Synthetic Careers', location: 'Remote', description: 'Required skills: React. A registration fee is required before application review.' },
    ];
    const user = await db.user.create({ data: {
      demo: true, email, passwordHash: await hashPassword(sessionToken()),
      profile: { create: { data: profileSchema.parse({ name: 'Demo Candidate', email, cgpa: 8.1, graduationYear: 2026, skills: ['TypeScript', 'React', 'Node.js'], locations: ['Remote'] }) } },
      jobs: { create: demoJobs.map(job => ({ ...job, fingerprint: digest(job.title), source: 'synthetic_demo' })) },
    } });
    await setSession(req, res, user.id);
    return res.status(201).json({ demo: true });
  }));

  app.use('/api', wrap(async (req, res, next) => {
    const token = tokenFrom(req);
    const session = token && await db.session.findUnique({ where: { tokenHash: digest(token) }, include: { user: { select: { id: true, demo: true, role: true } } } });
    if (!session || session.expiresAt <= new Date()) return res.status(401).json({ error: 'Sign in to continue' });
    res.locals.user = session.user;
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !req.path.endsWith('/account/export')) {
      res.once('finish', () => {
        void db.auditLog.create({ data: {
          userId: session.user.id, action: `${req.method} ${req.path}`, entity: 'http_request',
          detail: { status: res.statusCode, origin: req.get('origin') ?? null },
        } }).catch(() => {});
      });
    }
    return next();
  }));
  const owner = (res: Response): { id: string; demo: boolean; role: string } => res.locals.user;
  const requireAdmin: RequestHandler = (_req, res, next) => {
    if (!hasRole(owner(res).role, 'admin')) return res.status(403).json({ error: 'Administrator role required' });
    return next();
  };
  app.get('/api/admin/audit', requireAdmin, wrap(async (req, res) => {
    const limit = z.coerce.number().int().min(1).max(200).default(50).parse(req.query.limit);
    const records = await db.auditLog.findMany({
      orderBy: { createdAt: 'desc' }, take: limit,
      select: { id: true, userId: true, action: true, entity: true, createdAt: true },
    });
    await db.auditLog.create({ data: {
      userId: owner(res).id, action: 'admin.audit.read', entity: 'audit_log', detail: { resultCount: records.length },
    } });
    return res.json(records);
  }));
  const userProfile = async (id: string) => profileSchema.parse((await db.profile.findUniqueOrThrow({ where: { userId: id } })).data);
  const userJob = (res: Response, id: string) => db.job.findFirstOrThrow({ where: { id, userId: owner(res).id } });

  app.get('/api/session', (_req, res) => res.json({ demo: owner(res).demo, automation: Boolean(discovery), ai: !owner(res).demo && aiAvailable(),
    companyPages: !owner(res).demo && Boolean(process.env.CAREER_PAGE_URLS?.split(',').some(url => authorizedCompanyPage(url.trim()))),
    recruitmentPages: !owner(res).demo && approvedRecruitmentSources().some(([, urls]) => urls.length > 0) }));
  app.get('/api/events', wrap(async (req, res) => {
    const after = z.iso.datetime().safeParse(req.query.after).success ? new Date(String(req.query.after)) : new Date(Date.now() - 60_000);
    const userId = owner(res).id;
    type Cursor = { createdAt: Date; id: string };
    const cursors: Partial<Record<CareerEvent['type'], Cursor>> = {};
    const orderBy = [{ createdAt: 'asc' }, { id: 'asc' }] as const;
    function since(type: CareerEvent['type']) {
      const cursor = cursors[type];
      return cursor ? { OR: [{ createdAt: { gt: cursor.createdAt } }, { createdAt: cursor.createdAt, id: { gt: cursor.id } }] }
        : { createdAt: { gt: after } };
    }
    async function readEvents(): Promise<CareerEvent[]> {
      const [decisions, notifications, audit] = await Promise.all([
        db.decisionEvent.findMany({ where: { job: { userId }, ...since('decision') }, orderBy: [...orderBy], take: 100 }),
        db.notification.findMany({ where: { userId, ...since('notification') }, orderBy: [...orderBy], take: 100 }),
        db.auditLog.findMany({ where: { userId, ...since('audit') }, orderBy: [...orderBy], take: 100 }),
      ]);
      const events: CareerEvent[] = [
        ...decisions.map(item => ({ id: item.id, type: 'decision' as const, createdAt: item.createdAt, data: { jobId: item.jobId, step: item.step, outcome: item.outcome } })),
        ...notifications.map(item => ({ id: item.id, type: 'notification' as const, createdAt: item.createdAt, data: { kind: item.kind, message: item.message } })),
        ...audit.map(item => ({ id: item.id, type: 'audit' as const, createdAt: item.createdAt, data: { action: item.action, entity: item.entity, entityId: item.entityId } })),
      ];
      for (const item of events) cursors[item.type] = { id: item.id, createdAt: item.createdAt };
      return events.sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());
    }
    const initial = await readEvents();
    res.status(200).set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.flushHeaders();
    for (const event of initial) res.write(formatSseEvent(event));
    if (String(req.query.once) === 'true') return res.end();
    let timer: ReturnType<typeof setTimeout>;
    const tokenHash = digest(tokenFrom(req)!);
    const poll = async () => {
      try {
        const active = await db.session.findUnique({ where: { tokenHash }, select: { expiresAt: true } });
        if (!active || active.expiresAt <= new Date()) return void res.end();
        const events = await readEvents();
        if (res.destroyed || res.writableEnded) return;
        if (!events.length) res.write(': keep-alive\n\n');
        else for (const event of events) res.write(formatSseEvent(event));
        timer = setTimeout(() => void poll(), 3000);
      } catch {
        res.end();
      }
    };
    timer = setTimeout(() => void poll(), 3000);
    res.on('close', () => clearTimeout(timer));
  }));
  app.get('/api/automation-policy', wrap(async (_req, res) => {
    const policy = await db.automationPolicy.upsert({ where: { userId: owner(res).id }, create: { userId: owner(res).id }, update: {} });
    return res.json(policy);
  }));
  app.patch('/api/automation-policy', limitAuth, wrap(async (req, res) => {
    const input = z.object({
      autoApprove: z.boolean().optional(),
      allowedChannels: z.array(z.enum(['gmail', 'browser_handoff', 'simulation'])).max(5).optional(),
      maxDailySends: z.number().int().min(1).max(100).optional(),
      requireVerifiedDelivery: z.boolean().optional(),
    }).strict().parse(req.body);
    const policy = await db.automationPolicy.upsert({ where: { userId: owner(res).id }, create: { userId: owner(res).id, ...input }, update: input });
    await db.auditLog.create({ data: { userId: owner(res).id, action: 'automation_policy.updated', entity: 'automation_policy', entityId: owner(res).id, detail: input } });
    return res.json(policy);
  }));
  app.get('/api/notifications', wrap(async (_req, res) => res.json(await db.notification.findMany({
    where: { userId: owner(res).id }, orderBy: { createdAt: 'desc' }, take: 50,
  }))));
  app.patch('/api/notifications/:id/read', wrap(async (req, res) => {
    const result = await db.notification.updateMany({ where: { id: String(req.params.id), userId: owner(res).id }, data: { readAt: new Date() } });
    if (!result.count) return res.status(404).json({ error: 'Notification not found' });
    return res.status(204).end();
  }));
  app.post('/api/auth/logout', wrap(async (req, res) => {
    await db.session.deleteMany({ where: { tokenHash: digest(tokenFrom(req)!) } });
    res.clearCookie('careerpilot_session', cookie).status(204).end();
  }));
  app.post('/api/account/recovery-code', limitAuth, wrap(async (req, res) => {
    const { id, demo } = owner(res);
    const input = credentials.pick({ password: true }).parse(req.body);
    const user = await db.user.findUniqueOrThrow({ where: { id }, select: { passwordHash: true } });
    if (demo || !await validPassword(input.password, user.passwordHash)) return res.status(403).json({ error: 'Password verification failed' });
    const code = sessionToken();
    const result = await db.user.updateMany({
      where: { id, passwordHash: user.passwordHash }, data: { recoveryHash: digest(code) },
    });
    if (!result.count) return res.status(409).json({ error: 'Password changed. Sign in again.' });
    return res.status(201).json({ code });
  }));
  app.delete('/api/account', wrap(async (_req, res) => {
    const { id } = owner(res);
    const connection = await db.gmailConnection.findUnique({ where: { userId: id } });
    if (connection && gmailConfigured()) {
      try { await revokeToken(loadToken(connection.encryptedToken, id)); } catch { /* Local removal still deletes the token. */ }
    }
    await db.user.delete({ where: { id } });
    res.clearCookie('careerpilot_session', cookie).status(204).end();
  }));
  app.get('/api/account/export', wrap(async (_req, res) => {
    const data = await db.user.findUniqueOrThrow({ where: { id: owner(res).id }, select: {
      email: true, demo: true, createdAt: true, profile: true,
      schedules: { include: { runs: true } },
      jobs: { include: { application: { include: { events: true } }, checks: true, decisions: true, reviews: true } },
      contacts: true,
      resumes: { select: resumeMetadata },
    } });
    res.json(data);
  }));

  const gmailReturn = () => new URL('/', process.env.WEB_ORIGIN ?? 'http://localhost:5173');
  app.get('/api/providers', (_req, res) => {
    const demo = owner(res).demo;
    res.json({ demo, openai: { configured: !demo && aiAvailable(), model: !demo && aiAvailable() ? process.env.OPENAI_MODEL : null },
      gmail: { configured: !demo && gmailConfigured(), callback: !demo ? process.env.GMAIL_REDIRECT_URI ?? null : null },
      calendar: { configured: !demo && calendarConfigured(), callback: !demo ? process.env.GOOGLE_CALENDAR_REDIRECT_URI ?? null : null } });
  });
  app.use('/api', calendarRoutes(db, limitAuth));
  app.get('/api/gmail', wrap(async (_req, res) => {
    const account = owner(res);
    const connection = await db.gmailConnection.findUnique({ where: { userId: account.id },
      select: { mailbox: true, syncEnabled: true } });
    res.json({ available: !account.demo && gmailConfigured(), mailbox: connection?.mailbox,
      syncEnabled: connection?.syncEnabled ?? false });
  }));
  app.patch('/api/gmail/sync-settings', limitAuth, wrap(async (req, res) => {
    const { id, demo } = owner(res);
    if (demo) return res.status(503).json({ error: 'Scheduled Gmail sync is disabled in this workspace' });
    const settings = z.object({ syncEnabled: z.boolean() }).strict().parse(req.body);
    if (settings.syncEnabled && !gmailConfigured()) return res.status(503).json({ error: 'Gmail is not configured' });
    const result = await db.gmailConnection.update({ where: { userId: id }, data: settings,
      select: { syncEnabled: true } });
    return res.json(result);
  }));
  app.post('/api/gmail/connect', limitAuth, wrap(async (_req, res) => {
    const { id, demo } = owner(res);
    if (demo || !gmailConfigured()) return res.status(503).json({ error: 'Gmail is unavailable in this workspace' });
    if (await db.gmailConnection.findUnique({ where: { userId: id } })) return res.status(409).json({ error: 'Disconnect the existing Gmail account first' });
    const state = sessionToken();
    const verifier = sessionToken();
    const data = { stateHash: digest(state), verifier, expiresAt: new Date(Date.now() + 10 * 60_000) };
    await db.gmailState.upsert({ where: { userId: id }, create: { ...data, userId: id }, update: data });
    return res.json({ url: authorizeUrl(state, verifier) });
  }));
  app.get('/api/gmail/callback', wrap(async (req, res) => {
    const { id, demo } = owner(res);
    const query = z.object({ state: z.string().regex(/^[a-f0-9]{64}$/), code: z.string().max(2048) }).safeParse(req.query);
    const target = gmailReturn();
    target.searchParams.set('gmail', 'failed');
    if (demo || !gmailConfigured() || !query.success) return res.redirect(303, target.toString());
    const saved = await db.gmailState.findUnique({ where: { userId: id } });
    if (!saved || saved.stateHash !== digest(query.data.state) || saved.expiresAt <= new Date()) return res.redirect(303, target.toString());
    const claimed = await db.gmailState.deleteMany({ where: { userId: id, stateHash: saved.stateHash } });
    if (claimed.count !== 1) return res.redirect(303, target.toString());
    try {
      const connection = await exchangeCode(query.data.code, saved.verifier);
      const data = { encryptedToken: storeToken(connection.refreshToken, id), mailbox: connection.mailbox };
      await db.gmailConnection.upsert({ where: { userId: id }, create: { ...data, userId: id }, update: data });
      target.searchParams.set('gmail', 'connected');
    } catch {
      console.warn(JSON.stringify({ event: 'gmail_connection_failed' }));
    }
    return res.redirect(303, target.toString());
  }));
  app.delete('/api/gmail', wrap(async (_req, res) => {
    const { id } = owner(res);
    const connection = await db.gmailConnection.findUniqueOrThrow({ where: { userId: id } });
    let revoked = false;
    try { revoked = await revokeToken(loadToken(connection.encryptedToken, id)); } catch { /* Remove the local record even after key rotation. */ }
    await db.gmailConnection.deleteMany({ where: { userId: id, encryptedToken: connection.encryptedToken } });
    res.json({ revoked });
  }));
  app.post('/api/applications/:id/gmail', limitAuth, wrap(async (req, res) => {
    const { id, demo } = owner(res);
    if (demo || !gmailConfigured()) return res.status(503).json({ error: 'Live Gmail sending is unavailable' });
    const { recipient, resumeId } = z.object({ recipient: recipientSchema, resumeId: z.string().uuid().optional() }).parse(req.body);
    const [draft, connection, resume, candidate] = await Promise.all([
      db.application.findFirstOrThrow({ where: { id: String(req.params.id), job: { userId: id } }, include: { job: true } }),
      db.gmailConnection.findUniqueOrThrow({ where: { userId: id } }),
      resumeId ? db.resume.findFirstOrThrow({ where: { id: resumeId, userId: id } }) : Promise.resolve(undefined),
      userProfile(id),
    ]);
    if (draft.status !== 'approved') return res.status(409).json({ error: 'Only an approved draft can be sent' });
    const contact = await db.recruiterContact.findFirst({ where: { userId: id, company: draft.job.company, email: recipient.toLowerCase(), source: 'listing_text' } });
    const policy = await db.automationPolicy.findUnique({ where: { userId: id } });
    if (!policyAllowsChannel(policy, 'gmail')) return res.status(403).json({ error: 'Gmail is not enabled by the automation policy' });
    const review = qualityReview(candidate, draft.job, draft, recipient, Boolean(contact), Boolean(resume));
    await db.decisionEvent.create({ data: { jobId: draft.jobId, step: 'gmail_quality_guardian',
      outcome: review.blocked ? 'blocked' : 'reviewed', detail: { checks: review.checks } } });
    if (review.blocked) return res.status(422).json({ error: 'Application blocked. Check eligibility, restrictions, and promised attachments.' });
    const raw = makeMime({ recipient, subject: draft.subject, body: draft.body, messageId: draft.id, resume });
    const token = await Promise.resolve().then(() => accessToken(loadToken(connection.encryptedToken, id))).catch(() => null);
    if (!token) return res.status(502).json({ error: 'Reconnect Gmail. The draft remains approved.' });
    const midnight = new Date();
    midnight.setUTCHours(0, 0, 0, 0);
    const configuredLimit = z.coerce.number().int().min(1).max(50).parse(process.env.GMAIL_DAILY_LIMIT ?? 5);
    const maxDaily = Math.min(configuredLimit, policy?.maxDailySends ?? configuredLimit);
    const claim = await db.$transaction(async tx => {
      const attempts = await tx.application.count({ where: { job: { userId: id }, sentAt: { gte: midnight } } });
      if (attempts >= Math.min(maxDaily, candidate.dailyLimit ?? maxDaily)) return false;
      await tx.application.update({
        where: { id: draft.id, status: 'approved' },
        data: { status: 'sending', recipient, sentAt: new Date(), gmailMailbox: connection.mailbox,
          attachmentName: resume?.filename, resumeId: resume?.id, channel: 'gmail', matchScore: review.report.score,
          actionEvidence: { authorization: 'candidate_approved', policyId: policy?.userId ?? null, mailbox: connection.mailbox },
          events: { create: { status: 'sending', note: 'Gmail send authorized by candidate approval' } } },
      });
      return true;
    }, { isolationLevel: 'Serializable' });
    if (!claim) return res.status(429).json({ error: 'Daily Gmail limit reached' });
    try {
      const accepted = await sendMessage(token, raw);
      await db.application.update({ where: { id: draft.id, status: 'sending' }, data: { gmailMessageId: accepted.id, gmailThreadId: accepted.threadId } });
      const evidence = threadEvidence(await readThread(token, accepted.threadId), accepted.id, recipient);
      if (!evidence.delivered) throw Error('Sent message is not visible in Gmail');
      const result = await db.application.update({
        where: { id: draft.id, status: 'sending' },
        data: { status: 'applied', actionEvidence: { authorization: 'candidate_approved', delivery: 'gmail_thread_verified', gmailMessageId: accepted.id, gmailThreadId: accepted.threadId, verifiedAt: new Date().toISOString() }, events: { create: { status: 'applied', note: 'Gmail thread delivery verified' } } },
      });
      await db.auditLog.create({ data: { userId: id, action: 'application.gmail_verified', entity: 'application', entityId: draft.id, detail: { gmailMessageId: accepted.id, gmailThreadId: accepted.threadId } } });
      return res.json(result);
    } catch {
      await db.application.update({
        where: { id: draft.id, status: 'sending' },
        data: { status: 'delivery_uncertain', actionEvidence: { authorization: 'candidate_approved', delivery: 'unverified', recordedAt: new Date().toISOString() }, events: { create: { status: 'delivery_uncertain', note: 'Gmail delivery requires candidate review' } } },
      });
      return res.status(502).json({ error: 'Gmail delivery could not be verified. Check Sent mail before taking further action.' });
    }
  }));
  app.post('/api/applications/:id/gmail/sync', limitAuth, wrap(async (req, res) => {
    const { id, demo } = owner(res);
    if (demo || !gmailConfigured()) return res.status(503).json({ error: 'Live Gmail is unavailable' });
    const [item, connection] = await Promise.all([
      db.application.findFirstOrThrow({ where: { id: String(req.params.id), job: { userId: id } } }),
      db.gmailConnection.findUniqueOrThrow({ where: { userId: id } }),
    ]);
    try {
      const result = await syncTrackedGmailThread(db, item, connection);
      return res.json(result);
    } catch (error) {
      if (error instanceof GmailSyncError) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  }));

  app.get('/api/profile', wrap(async (_req, res) => res.json(await userProfile(owner(res).id))));
  app.put('/api/profile', wrap(async (req, res) => {
    const data = profileSchema.parse(req.body);
    const userId = owner(res).id;
    await db.$transaction(async tx => {
      await tx.profile.update({ where: { userId }, data: { data } });
      const skills = [...new Map(data.skills.map(skill => skill.trim()).filter(Boolean).map(name => [name.toLowerCase(), name])).values()];
      await tx.skill.deleteMany({ where: { userId } });
      if (skills.length) await tx.skill.createMany({ data: skills.map(name => ({ userId, name, normalizedName: name.toLowerCase() })) });
    });
    res.json(data);
  }));

  app.get('/api/resumes', wrap(async (_req, res) => res.json(await db.resume.findMany({
    where: { userId: owner(res).id }, select: resumeMetadata, orderBy: { createdAt: 'desc' },
  }))));
  app.post('/api/resumes', wrap(async (req, res) => {
    const { filename, base64 } = z.object({
      filename: z.string().min(5).max(150).regex(/^[^/\\\x00-\x1f]+\.pdf$/i),
      base64: z.string().max(2_800_000).regex(/^[a-z0-9+/]+={0,2}$/i),
    }).parse(req.body);
    const pdf = Buffer.from(base64, 'base64');
    if (pdf.length > 2_000_000 || !pdf.subarray(0, 5).equals(Buffer.from('%PDF-'))) return res.status(400).json({ error: 'Upload a valid PDF smaller than 2 MB' });
    let text: string;
    try {
      text = await new Promise<string>((resolveText, reject) => {
        const child = execFile('pdftotext', ['-f', '1', '-l', '10', '-layout', '-', '-'], { timeout: 5000, maxBuffer: 512000 }, (error, stdout) => {
          if (error) reject(error);
          else resolveText(stdout.trim().slice(0, 50000));
        });
        child.stdin?.on('error', () => {});
        child.stdin?.end(pdf);
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return res.status(503).json({ error: 'PDF extraction requires Poppler pdftotext' });
      return res.status(422).json({ error: 'This PDF could not be read' });
    }
    if (!text) return res.status(422).json({ error: 'No selectable text was found in the first ten pages' });
    const resume = await db.resume.create({ data: { userId: owner(res).id, filename, pdf: new Uint8Array(pdf), text }, select: resumeMetadata });
    return res.status(201).json(resume);
  }));
  app.get('/api/resumes/:id/pdf', wrap(async (req, res) => {
    const resume = await db.resume.findFirstOrThrow({ where: { id: String(req.params.id), userId: owner(res).id } });
    res.attachment(resume.filename).type('application/pdf').send(Buffer.from(resume.pdf));
  }));
  app.post('/api/resumes/:id/compare', wrap(async (req, res) => {
    const { jobId } = z.object({ jobId: z.string().uuid() }).parse(req.body);
    const [resume, job] = await Promise.all([
      db.resume.findFirstOrThrow({ where: { id: String(req.params.id), userId: owner(res).id } }),
      userJob(res, jobId),
    ]);
    res.json({ matches: semanticResumeMatch(resume.text, job.description) });
  }));
  app.delete('/api/resumes/:id', wrap(async (req, res) => {
    await db.resume.delete({ where: { id: String(req.params.id), userId: owner(res).id } });
    res.status(204).end();
  }));

  app.get('/api/jobs', wrap(async (_req, res) => {
    const jobs = await db.job.findMany({ where: { userId: owner(res).id }, orderBy: { createdAt: 'desc' } });
    return res.json(jobs.map(job => ({ ...job, sourceVerificationState: listingVerificationState(job) })));
  }));
  app.post('/api/jobs', wrap(async (req, res) => {
    const data = jobSchema.parse(req.body);
    const fingerprint = manualFingerprint(data);
    const job = await db.job.create({ data: { ...data, fingerprint, listingKey: listingIdentity(data.url), source: 'manual', userId: owner(res).id } });
    res.status(201).json(job);
  }));
  app.post('/api/jobs/manual-source', limitAuth, wrap(async (req, res) => {
    const listing = normalizeManualBoardListing(req.body);
    const data = jobSchema.parse({ title: listing.title, company: listing.company, location: listing.location,
      description: listing.description, url: listing.url });
    const job = await db.job.create({ data: { ...data, fingerprint: manualFingerprint(data), listingKey: listingIdentity(data.url), source: listing.source, userId: owner(res).id } });
    res.status(201).json(job);
  }));
  app.post('/api/jobs/csv', limitAuth, wrap(async (req, res) => {
    const { csv } = z.object({ csv: z.string().min(1).max(300000) }).parse(req.body);
    let rows: ReturnType<typeof parseListingCsv>;
    try { rows = parseListingCsv(csv); }
    catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : 'CSV could not be parsed' }); }
    const rejected: number[] = [];
    const data = rows.flatMap((row, index) => {
      const input = jobSchema.safeParse({ ...row, location: row.location || undefined, url: row.url || undefined });
      if (!input.success) { rejected.push(index + 1); return []; }
      return [{ ...input.data, userId: owner(res).id, source: 'csv',
        fingerprint: manualFingerprint(input.data), listingKey: listingIdentity(input.data.url) }];
    });
    const candidateKeys = data.map(item => item.listingKey).filter((key): key is string => Boolean(key));
    const existing = await db.job.findMany({
      where: { userId: owner(res).id, OR: [{ fingerprint: { in: data.map(item => item.fingerprint) } }, ...(candidateKeys.length ? [{ listingKey: { in: candidateKeys } }] : [])] },
      select: { fingerprint: true, listingKey: true },
    });
    const knownFingerprints = new Set(existing.map(item => item.fingerprint));
    const knownListingKeys = new Set(existing.flatMap(item => item.listingKey ? [item.listingKey] : []));
    const seenFingerprints = new Set<string>();
    const seenListingKeys = new Set<string>();
    const fresh = data.filter(item => {
      const duplicate = knownFingerprints.has(item.fingerprint) || Boolean(item.listingKey && knownListingKeys.has(item.listingKey))
        || seenFingerprints.has(item.fingerprint) || Boolean(item.listingKey && seenListingKeys.has(item.listingKey));
      if (duplicate) return false;
      seenFingerprints.add(item.fingerprint);
      if (item.listingKey) seenListingKeys.add(item.listingKey);
      return true;
    });
    const result = await db.job.createMany({ data: fresh, skipDuplicates: true });
    return res.status(201).json({ imported: result.count, duplicates: data.length - result.count, rejected });
  }));
  app.post('/api/jobs/board', limitAuth, wrap(async (req, res) => {
    const input = boardInput.parse(req.body);
    try {
      return res.status(201).json(await importBoard(db, input, owner(res).id));
    } catch (error) {
      console.warn(JSON.stringify({ event: 'board_import_failed', provider: input.provider,
        type: error instanceof Error ? error.name : 'UnknownError',
        code: error instanceof Error ? (error.cause as NodeJS.ErrnoException | undefined)?.code : undefined }));
      return res.status(502).json({ error: 'Job board unavailable or returned unsupported data' });
    }
  }));
  app.post('/api/jobs/company-page', limitAuth, wrap(async (req, res) => {
    const { url } = companyPageInput.parse(req.body);
    const approvedUrl = authorizedCompanyPage(url);
    if (owner(res).demo || !approvedUrl) return res.status(403).json({ error: 'This employer page is not approved for import' });
    try {
      return res.json(await importCompanyPage(db, owner(res).id, approvedUrl));
    } catch (error) {
      console.warn(JSON.stringify({ event: 'company_page_import_failed', type: error instanceof Error ? error.name : 'UnknownError' }));
      return res.status(502).json({ error: 'The employer page is unavailable or does not contain a supported posting' });
    }
  }));
  app.post('/api/jobs/:id/recruiters/official', limitAuth, wrap(async (req, res) => {
    const { url } = companyPageInput.parse(req.body);
    const job = await userJob(res, String(req.params.id));
    const approvedUrl = approvedRecruitmentUrl(job.company, url);
    if (owner(res).demo || !approvedUrl) return res.status(403).json({ error: 'This source is not approved for the selected employer' });
    const html = await fetchSourceText(approvedUrl, fetch).catch(() => null);
    if (html === null) return res.status(502).json({ error: 'The recruitment source is unavailable' });
    const contacts = extractPublishedRecruitmentContacts(html, approvedUrl);
    const count = await db.$transaction(async tx => {
      const added = await tx.recruiterContact.createMany({ skipDuplicates: true, data: contacts.map(contact => ({
        ...contact, jobId: job.id, userId: owner(res).id, company: job.company, name: '', role: 'Recruitment contact', source: 'approved_employer_page',
      })) });
      await tx.decisionEvent.create({ data: { jobId: job.id, step: 'recruiter_discovery', outcome: 'completed',
        detail: { source: approvedUrl, found: contacts.length, added: added.count } } });
      return added.count;
    });
    return res.json({ found: contacts.length, created: count });
  }));
  app.get('/api/automation', wrap(async (_req, res) => res.json(await db.discoverySchedule.findMany({
    where: { userId: owner(res).id }, include: { runs: { take: 10, orderBy: { createdAt: 'desc' } } },
  }))));
  app.get('/api/automation/executions', wrap(async (req, res) => {
    const limit = z.coerce.number().int().min(1).max(100).default(50).parse(req.query.limit);
    return res.json(await db.agentExecution.findMany({ where: { userId: owner(res).id }, orderBy: { startedAt: 'desc' }, take: limit }));
  }));
  app.get('/api/automation/executions/:id/replay', wrap(async (req, res) => {
    const execution = await db.agentExecution.findFirstOrThrow({ where: { id: String(req.params.id), userId: owner(res).id } });
    const metadata = execution.metadata && typeof execution.metadata === 'object' && !Array.isArray(execution.metadata)
      ? execution.metadata as Record<string, unknown> : {};
    return res.json({ execution: {
      id: execution.id, agent: execution.agent, action: execution.action, status: execution.status,
      startedAt: execution.startedAt, finishedAt: execution.finishedAt, durationMs: execution.durationMs,
    }, runtime: metadata.runtime ?? null, toolTrace: normalizeToolTrace(metadata.toolTrace) });
  }));
  app.get('/api/automation/:id/preview', wrap(async (req, res) => {
    const schedule = await db.discoverySchedule.findFirstOrThrow({ where: { id: String(req.params.id), userId: owner(res).id } });
    res.json({ scheduleId: schedule.id, source: schedule.provider, board: schedule.board, nextRun: nextDiscovery(schedule),
      prepareDrafts: schedule.prepareDrafts, maximumDraftsPerRun: schedule.prepareDrafts ? 5 : 0, imports: 25, sends: 0 });
  }));
  app.post('/api/automation', limitAuth, wrap(async (req, res) => {
    if (!discovery) return res.status(503).json({ error: 'Redis scheduling is unavailable' });
    const data = boardInput.extend(scheduling.shape).parse(req.body);
    const schedule = await db.discoverySchedule.create({ data: { ...data, userId: owner(res).id, nextRun: nextDiscovery(data) } });
    return res.status(201).json(schedule);
  }));
  app.patch('/api/automation/:id', wrap(async (req, res) => {
    const changes = scheduling.partial().extend({ enabled: z.boolean().optional(), stopped: z.boolean().optional() }).parse(req.body);
    const where = { id: String(req.params.id), userId: owner(res).id };
    const current = await db.discoverySchedule.findFirstOrThrow({ where });
    const settings = { ...current, ...changes };
    if (settings.enabled && settings.stopped) return res.status(400).json({ error: 'Start a stopped schedule before enabling it' });
    const entry = await db.discoverySchedule.update({ where, data: { ...changes, nextRun: nextDiscovery(settings) } });
    res.json(entry);
  }));
  app.post('/api/automation/:id/run', limitAuth, wrap(async (req, res) => {
    if (!discovery) return res.status(503).json({ error: 'Redis scheduling is unavailable' });
    const { id, stopped } = await db.discoverySchedule.findFirstOrThrow({ where: { id: String(req.params.id), userId: owner(res).id } });
    if (stopped) return res.status(409).json({ error: 'Start this schedule before running it' });
    await discovery.queue.add('import', { scheduleId: id }, {
      jobId: `${id}-manual-${Math.floor(Date.now() / 60_000)}`, attempts: 3,
      backoff: { type: 'exponential', delay: 3000 }, removeOnComplete: 100, removeOnFail: 100,
    });
    return res.status(202).json({ queued: true });
  }));
  app.post('/api/automation/:id/retry/:runId', limitAuth, wrap(async (req, res) => {
    if (!discovery) return res.status(503).json({ error: 'Redis scheduling is unavailable' });
    const run = await db.discoveryRun.findFirstOrThrow({
      where: { id: String(req.params.runId), scheduleId: String(req.params.id), schedule: { userId: owner(res).id, stopped: false } },
    });
    if (run.status !== 'failed') return res.status(409).json({ error: 'Only failed runs can be retried' });
    const retryId = `${run.id}-retry-${Math.floor(Date.now() / 60_000)}`;
    await discovery.queue.add('import', { scheduleId: run.scheduleId }, {
      jobId: retryId, attempts: 3, backoff: { type: 'exponential', delay: 3000 }, removeOnComplete: 100, removeOnFail: 100,
    });
    return res.status(202).json({ queued: true, retryOf: run.id });
  }));
  app.post('/api/automation/:id/cancel/:runId', limitAuth, wrap(async (req, res) => {
    if (!discovery) return res.status(503).json({ error: 'Redis scheduling is unavailable' });
    const schedule = await db.discoverySchedule.findFirstOrThrow({ where: { id: String(req.params.id), userId: owner(res).id } });
    const run = await db.discoveryRun.findFirstOrThrow({ where: { id: String(req.params.runId), scheduleId: schedule.id } });
    if (['completed', 'failed', 'cancelled'].includes(run.status)) return res.status(409).json({ error: 'This run is already terminal' });
    discovery.cancel(run.id);
    const queued = await discovery.queue.getJob(run.id);
    if (queued) await queued.remove().catch(() => {});
    await db.discoveryRun.update({ where: { id: run.id }, data: { status: 'cancelled', error: 'Cancelled by candidate.' } });
    await db.agentExecution.updateMany({ where: { userId: owner(res).id, status: 'running', metadata: { path: ['runId'], equals: run.id } }, data: { status: 'cancelled', error: 'Cancelled by candidate.', finishedAt: new Date() } });
    await db.auditLog.create({ data: { userId: owner(res).id, action: 'automation.cancelled', entity: 'discovery_run', entityId: run.id, detail: { scheduleId: schedule.id } } });
    return res.json({ cancelled: true, runId: run.id });
  }));
  app.delete('/api/automation/:id', wrap(async (req, res) => {
    await db.discoverySchedule.delete({ where: { id: String(req.params.id), userId: owner(res).id } });
    res.status(204).end();
  }));
  app.patch('/api/jobs/:id/saved', wrap(async (req, res) => {
    const input = z.object({ saved: z.boolean() }).parse(req.body);
    const item = await db.job.update({ where: { id: String(req.params.id), userId: owner(res).id }, data: input });
    res.json(item);
  }));
  app.get('/api/intelligence', wrap(async (_req, res) => {
    const { id } = owner(res);
    const [candidate, jobs] = await Promise.all([
      userProfile(id),
      db.job.findMany({ where: { userId: id }, include: { checks: { take: 1, orderBy: { createdAt: 'desc' } } }, orderBy: { createdAt: 'desc' }, take: 100 }),
    ]);
    const provider = configuredLocalEmbeddingProvider();
    const semantic = provider
      ? await rankSemanticListings(db, id, provider, [candidate.roles, ...candidate.skills].filter(Boolean).join(', '), jobs).catch(() => [])
      : [];
    const semanticByJob = new Map(semantic.map(item => [item.jobId, item]));
    const opportunities = jobs.map(job => {
      const report = assess(candidate, job);
      const activityDate = job.sourceUpdatedAt ?? job.sourcePostedAt ?? job.createdAt;
      const ageDays = Math.max(0, Math.floor((Date.now() - activityDate.getTime()) / 86400000));
      const verified = job.checks[0];
      const risk = combineListingRisk(report.risk, verified ? companyRisk(verified.status,
        typeof verified.evidence === 'object' && verified.evidence && 'limitation' in verified.evidence
          ? String(verified.evidence.limitation ?? '') : '') : undefined);
      const match = semanticByJob.get(job.id);
      const semanticBoost = match && match.score >= semanticScoreThreshold ? 5 * match.score : 0;
      return {
        id: job.id, title: job.title, company: job.company, score: report.score,
        classification: report.classification, blocked: report.risk.blocked,
        keywords: report.skills, risk, createdAt: job.createdAt,
        rank: report.score + Math.max(0, 10 - ageDays)
          + (job.url ? 3 : 0) - (risk.level === 'caution' ? 10 : 0) + semanticBoost,
        rankingEvidence: [`Eligibility score ${report.score}`, job.url ? 'Listing link available' : 'No listing link',
          risk.level === 'caution' ? 'Caution penalty' : 'No caution penalty',
          job.sourceUpdatedAt ? `Source modified ${ageDays} days ago` : job.sourcePostedAt ? `Source posted ${ageDays} days ago` : `Imported ${ageDays} days ago. Posting date unavailable.`,
          `Compensation: ${report.compensation.status.replaceAll('_', ' ')}`,
          ...(match ? [`Local semantic similarity ${match.score.toFixed(2)} (${match.model})`] : [])],
      };
    }).sort((left, right) => Number(left.blocked) - Number(right.blocked)
      || Number(left.classification === 'ineligible') - Number(right.classification === 'ineligible')
      || right.rank - left.rank || right.createdAt.getTime() - left.createdAt.getTime());
    const missingSkills = [...new Set(opportunities.flatMap(item => item.keywords.map(keyword => keyword.skill)))]
      .filter(skill => !candidate.skills.some(confirmed => confirmed.toLowerCase() === skill.toLowerCase()));
    res.json({ skills: candidate.skills, missingSkills, opportunities });
  }));
  app.post('/api/jobs/:id/analyze', wrap(async (req, res) => {
    const [job, candidate] = await Promise.all([userJob(res, String(req.params.id)), userProfile(owner(res).id)]);
    const report = assess(candidate, job);
    await db.decisionEvent.create({ data: { jobId: job.id, step: 'eligibility_and_risk', outcome: report.classification,
      detail: { score: report.score, checks: report.checks, skills: report.skills, breakdown: report.breakdown, compensation: report.compensation, risk: report.risk } } });
    res.json(report);
  }));

  app.get('/api/jobs/:id/interview', wrap(async (req, res) => {
    const [job, candidate] = await Promise.all([userJob(res, String(req.params.id)), userProfile(owner(res).id)]);
    const report = assess(candidate, job);
    res.json({
      questions: [
        { question: `Why are you interested in the ${job.title} position at ${job.company}?`, guidance: 'Pick one responsibility from the listing and connect it to a specific piece of work you can discuss.' },
        ...report.skills.slice(0, 5).map(({ skill, evidence }) => ({
          question: `Describe a situation where you used ${skill}. What trade-offs did you consider?`,
          guidance: 'Describe your own contribution and what you would change. Use a class exercise if you lack professional experience.',
          evidence,
        })),
        { question: 'Tell me about feedback that changed how you approached a project.', guidance: 'Describe the situation, the change you made, and what you observed afterward.' },
      ],
    });
  }));
  app.post('/api/jobs/:id/interview/ai', limitAuth, wrap(async (req, res) => {
    if (owner(res).demo || !aiAvailable()) return res.status(503).json({ error: 'AI practice is unavailable in this workspace' });
    const job = await userJob(res, String(req.params.id));
    const evidence = job.description.split(/\n|(?<=[.!?])\s+/).map(line => line.trim().slice(0, 350))
      .filter(line => line.length >= 5).slice(0, 12);
    const started = Date.now();
    let generated: Awaited<ReturnType<typeof generateInterview>>;
    try {
      generated = await generateInterview(job, evidence);
    } catch {
      await db.decisionEvent.create({ data: { jobId: job.id, step: 'interview_practice', outcome: 'provider_unavailable',
        durationMs: Date.now() - started, detail: {} } });
      return res.status(502).json({ error: 'AI practice could not be generated. Local interview practice is available.' });
    }
    await db.decisionEvent.create({ data: {
      jobId: job.id, step: 'interview_practice', outcome: 'openai', durationMs: Date.now() - started,
      model: process.env.OPENAI_MODEL, inputTokens: generated.inputTokens, outputTokens: generated.outputTokens,
      detail: { estimatedCostUsd: estimateCost(generated.inputTokens, generated.outputTokens), questionCount: generated.questions.length },
    } });
    return res.json({ ...generated, source: 'openai' });
  }));
  app.get('/api/applications', wrap(async (_req, res) => {
    const applications = await db.application.findMany({
      where: { job: { userId: owner(res).id } }, orderBy: { createdAt: 'desc' }, include: { job: true, events: { orderBy: { createdAt: 'asc' } } },
    });
    return res.json(applications.map(application => ({ ...application, lifecycleStatus: lifecycleStatus({ application }) })));
  }));
  app.post('/api/applications', wrap(async (req, res) => {
    const { jobId, formAnswers } = z.object({
      jobId: z.string().uuid(),
      formAnswers: z.record(z.string().trim().min(1).max(500), z.string().max(4000)).default({}).refine(value => Object.keys(value).length <= 30, 'At most 30 application answers are allowed'),
    }).parse(req.body);
    const account = owner(res);
    const [job, candidate] = await Promise.all([userJob(res, jobId), userProfile(account.id)]);
    const { subject, body, report } = prepareDraft(candidate, job);
    if (report.risk.blocked || report.classification === 'ineligible') {
      await db.decisionEvent.create({ data: { jobId, step: 'application_guardian', outcome: 'blocked',
        detail: { classification: report.classification, risk: report.risk } } });
      return res.status(422).json({ error: 'Application blocked by a risk or eligibility rule' });
    }
    const execution = await claimAgentExecution(db, account.id, 'application', 'prepare_application', { jobId, source: account.demo ? 'synthetic' : 'deterministic' });
    if (!execution) return res.status(409).json({ error: 'The application agent is already running for your workspace' });
    const policy = await db.automationPolicy.findUnique({ where: { userId: account.id } });
    const autoApproved = policyCanAutoApprove(policy) && Object.keys(formAnswers).length === 0;
    const initialStatus = autoApproved ? 'approved' : 'awaiting_approval';
    const item = await db.$transaction(async tx => {
      const created = await tx.application.create({ data: { jobId, subject, body, formAnswers, status: initialStatus, matchScore: report.score, policyDecision: { autoApproved, policyId: policy?.userId ?? null }, events: { create: { status: initialStatus } }, ...(autoApproved ? { approvals: { create: { action: 'auto_approve', actor: 'automation_policy', detail: { reason: 'Candidate-configured policy', channel: policy?.allowedChannels } } } } : {}) } });
      await tx.decisionEvent.create({ data: { jobId, step: 'draft_preparation', outcome: initialStatus,
        detail: { score: report.score, channel: job.url ? 'browser_handoff_or_email' : 'email' } } });
      return created;
    });
    await db.agentExecution.update({ where: { id: execution.id }, data: { status: 'completed', finishedAt: new Date(), durationMs: Date.now() - execution.startedAt.getTime(),
      metadata: { jobId, source: account.demo ? 'synthetic' : 'deterministic', toolTrace: [{ tool: 'prepare_application_draft', input: { formAnswerCount: Object.keys(formAnswers).length }, outputIds: [item.id, jobId], outputCount: 2, durationMs: Date.now() - execution.startedAt.getTime() }] } as Prisma.InputJsonValue } });
    return res.status(201).json(item);
  }));
  app.patch('/api/applications/:id/draft', wrap(async (req, res) => {
    const { subject, body, formAnswers } = z.object({
      subject: z.string().trim().min(1).max(250).regex(/^[^\r\n]+$/),
      body: z.string().trim().min(1).max(12000),
      formAnswers: z.record(z.string().trim().min(1).max(500), z.string().max(4000)).default({}).refine(value => Object.keys(value).length <= 30, 'At most 30 application answers are allowed'),
    }).parse(req.body);
    const result = await db.application.updateMany({
      where: { id: String(req.params.id), job: { userId: owner(res).id }, status: 'awaiting_approval' },
      data: { subject, body, formAnswers },
    });
    if (!result.count) return res.status(404).json({ error: 'Editable draft not found' });
    return res.status(204).end();
  }));
  app.post('/api/applications/:id/transition', wrap(async (req, res) => {
    const { action } = z.object({ action: z.enum(['approve', 'simulate', 'simulate_reply', 'withdraw']) }).parse(req.body);
    const account = owner(res);
    if ((action === 'simulate' || action === 'simulate_reply') && !account.demo) return res.status(403).json({ error: 'Simulation requires a demo workspace' });
    const item = await db.application.findFirstOrThrow({ where: { id: String(req.params.id), job: { userId: account.id } }, include: { job: true } });
    const status = { approve: 'approved', simulate: 'simulated', simulate_reply: 'simulated_reply', withdraw: 'withdrawn' }[action] as 'approved' | 'simulated' | 'simulated_reply' | 'withdrawn';
    const allowed = { approve: ['awaiting_approval'], simulate: ['approved'], simulate_reply: ['simulated'], withdraw: ['awaiting_approval', 'approved'] }[action];
    if (!allowed.includes(item.status)) return res.status(409).json({ error: 'This action is unavailable from the current status' });
    if (action === 'approve' || action === 'simulate') {
      const report = assess(await userProfile(account.id), item.job);
      if (report.risk.blocked || report.classification === 'ineligible') return res.status(422).json({ error: 'Application blocked by a risk or eligibility rule' });
    }
    const result = await db.application.update({
      where: { id: item.id, status: item.status },
      data: { status, actionEvidence: { authorization: account.demo ? 'synthetic_candidate' : 'candidate', action, timestamp: new Date().toISOString() }, events: { create: { status, note: `Authorized transition: ${action}` } }, approvals: { create: { action, actor: account.demo ? 'synthetic_candidate' : 'candidate', detail: { previous: item.status, next: status } } } },
    });
    return res.json(result);
  }));

  app.use('/api', workspaceFeatures(db, userProfile, limitAuth));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Route not found' }));
  if (process.env.SERVE_WEB === 'true') {
    const web = resolve('apps/web/dist');
    app.use(express.static(web));
    app.get('*', (_req, res) => res.sendFile(resolve(web, 'index.html')));
  }
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof z.ZodError) return res.status(400).json({ error: error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join(', ') });
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2025') return res.status(404).json({ error: 'Record not found or changed' });
      if (error.code === 'P2034') return res.status(409).json({ error: 'The operation conflicted with another request' });
      if (error.code === 'P2002') return res.status(409).json({ error: 'This record already exists' });
    }
    const status = (error as { status?: number })?.status;
    if (status === 400 || status === 413) return res.status(status).json({ error: status === 413 ? 'Request too large' : 'Invalid JSON' });
    console.error(JSON.stringify({ event: 'request_failed', type: error instanceof Error ? error.name : 'UnknownError' }));
    return res.status(500).json({ error: 'Request could not be completed' });
  });
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const config = runtimeConfig(process.env);
  const db = new PrismaClient();
  const port = config.PORT;
  const discovery = config.REDIS_URL
    ? await startDiscovery(db, config.REDIS_URL).catch(() => { console.warn(JSON.stringify({ event: 'discovery_disabled' })); })
    : undefined;
  await backfillNormalizedProfileEntities(db);
  const server = createServer(makeApp(db, discovery || undefined));
  server.listen(port, config.HOST, () => console.info(JSON.stringify({ event: 'api_listening', port })));
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => server.close(() => { void (async () => { await discovery?.close(); await db.$disconnect(); })(); }));
}
