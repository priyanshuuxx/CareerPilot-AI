import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { makeApp } from './index.js';
import { makeTestPdf } from './test-pdf.js';

const url = process.env.TEST_DATABASE_URL;
const db = new PrismaClient(url ? { datasourceUrl: url } : undefined);
const app = makeApp(db);
const password = 'OnlySyntheticTestPassword';

afterAll(async () => { await db.$disconnect(); });

describe.skipIf(!url)('PostgreSQL lifecycle', () => {
  it('records opt-in policy approval and keeps custom answers and payment risks behind their guards', async () => {
    const candidate = request.agent(app);
    const email = `${crypto.randomUUID()}@example.test`;
    try {
      await candidate.post('/api/auth/register').send({ name: 'Policy Fixture', email, password }).expect(201);
      await candidate.patch('/api/automation-policy').send({ autoApprove: true, allowedChannels: ['gmail'] }).expect(200);
      const add = async (title: string, description: string) => (await candidate.post('/api/jobs')
        .send({ title, description, company: 'Policy Fixture Co' }).expect(201)).body.id;
      const jobId = await add('Policy role', 'We are hiring for a frontend engineering role.');
      const { body } = await candidate.post('/api/applications').send({ jobId }).expect(201);
      expect(body.status).toBe('approved');
      expect(await db.approval.count({ where: { applicationId: body.id, action: 'auto_approve' } })).toBe(1);
      const custom = await add('Custom role', 'We are hiring for a full-stack engineering role.');
      const answer = await candidate.post('/api/applications').send({ jobId: custom, formAnswers: { availability: 'Monday' } }).expect(201);
      expect(answer.body.status).toBe('awaiting_approval');
      const unsafe = await add('Payment role', 'A registration fee is required before application review.');
      await candidate.post('/api/applications').send({ jobId: unsafe }).expect(422);
    } finally { await candidate.delete('/api/account'); }
  });

  it('isolates accounts, persists profiles and jobs, blocks duplicates and deletes workspace data', async () => {
    const alice = request.agent(app);
    const bob = request.agent(app);
    const aliceEmail = `${crypto.randomUUID()}@example.test`;
    const bobEmail = `${crypto.randomUUID()}@example.test`;
    await request(app).get('/api/jobs').expect(401);
    await request(app).post('/api/auth/demo').set('Sec-Fetch-Site', 'cross-site').expect(403);
    await request(app).post('/api/auth/register').set('Origin', 'https://other.example.test').send({}).expect(403);
    try {
      const registration = await alice.post('/api/auth/register').send({ name: 'Alice', email: aliceEmail, password }).expect(201);
      expect(registration.headers['set-cookie'][0]).toContain('HttpOnly');
      await bob.post('/api/auth/register').send({ name: 'Bob', email: bobEmail, password }).expect(201);
      await alice.put('/api/profile').send({ name: 'Alice', email: aliceEmail, skills: ['React'], cgpa: 8.2 }).expect(200);
      await alice.post('/api/resumes').send({ filename: 'bad.pdf', base64: Buffer.from('invalid').toString('base64') }).expect(400);
      const { body: resume } = await alice.post('/api/resumes').send({ filename: 'synthetic.pdf', base64: makeTestPdf().toString('base64') }).expect(201);
      expect(resume.text).toContain('Demo Resume React TypeScript');
      await bob.get('/api/resumes').expect(200, []);
      await bob.delete(`/api/resumes/${resume.id}`).expect(404);
      const { body: job } = await alice.post('/api/jobs').send({
        title: 'Frontend Engineer', company: 'Test Corp', location: 'Remote', description: 'Required skills: React. Minimum CGPA: 7.0.',
      }).expect(201);
      const secondConnection = new PrismaClient({ datasourceUrl: url! });
      try {
        expect(await secondConnection.job.findUnique({ where: { id: job.id } })).toMatchObject({ title: 'Frontend Engineer' });
      } finally { await secondConnection.$disconnect(); }
      await bob.get('/api/jobs').expect(200, []);
      await bob.post(`/api/jobs/${job.id}/analyze`).expect(404);
      await alice.post('/api/jobs').send({ ...job, url: undefined }).expect(409);
      const { body: draft } = await alice.post('/api/applications').send({ jobId: job.id }).expect(201);
      expect(draft.body).toContain('My skills include React');
      await alice.post('/api/applications').send({ jobId: job.id }).expect(409);
      await bob.post(`/api/applications/${draft.id}/transition`).send({ action: 'approve' }).expect(404);
      await alice.patch(`/api/applications/${draft.id}/draft`).send({ subject: 'Updated subject', body: 'Reviewed text.' }).expect(204);
      await alice.post(`/api/applications/${draft.id}/transition`).send({ action: 'approve' }).expect(200);
      expect(await db.approval.count({ where: { applicationId: draft.id, action: 'approve' } })).toBe(1);
      expect(await db.auditLog.count({ where: { action: { contains: 'transition' } } })).toBeGreaterThan(0);
      await alice.get('/api/notifications').expect(200, []);
      await alice.post(`/api/applications/${draft.id}/transition`).send({ action: 'simulate' }).expect(403);
      await alice.post('/api/auth/logout').expect(204);
      await alice.get('/api/profile').expect(401);
      await alice.post('/api/auth/login').send({ email: aliceEmail, password: 'WrongPasswordTest' }).expect(401);
      await alice.post('/api/auth/login').send({ email: aliceEmail, password }).expect(200);
      const { body: data } = await alice.get('/api/account/export').expect(200);
      expect(data).not.toHaveProperty('passwordHash');
      expect(data.jobs[0].application.events.map((event: { status: string }) => event.status)).toEqual(['awaiting_approval', 'approved']);
      await alice.delete('/api/account').expect(204);
      expect(await db.job.count({ where: { id: job.id } })).toBe(0);
      await alice.get('/api/jobs').expect(401);
    } finally {
      await db.user.deleteMany({ where: { email: { in: [aliceEmail, bobEmail] } } });
    }
  });

  it('resets a password once, revokes earlier sessions, and keeps recovery material private', async () => {
    const email = `${crypto.randomUUID()}@example.test`;
    const current = request.agent(app);
    const login = request.agent(app);
    const replacement = 'AnotherSyntheticPassword';
    try {
      await current.post('/api/auth/register').send({ name: 'Reset Test', email, password }).expect(201);
      const { body } = await current.post('/api/account/recovery-code').send({ password }).expect(201);
      expect(body.code).toMatch(/^[a-f0-9]{64}$/);
      const { body: exported } = await current.get('/api/account/export').expect(200);
      expect(exported).not.toHaveProperty('recoveryHash');
      const payload = { email, password: replacement, code: body.code };
      await login.post('/api/auth/recover').send(payload).expect(204);
      await current.get('/api/session').expect(401);
      await login.post('/api/auth/recover').send(payload).expect(401);
      await login.post('/api/auth/login').send({ email, password }).expect(401);
      await login.post('/api/auth/login').send({ email, password: replacement }).expect(200);
    } finally { await db.user.deleteMany({ where: { email } }); }
  });

  it('deduplicates CSV rows against canonical ATS identities without aborting the batch', async () => {
    const agent = request.agent(app);
    const email = `${crypto.randomUUID()}@example.test`;
    const listingUrl = 'https://boards.greenhouse.io/fixture/jobs/421';
    await agent.post('/api/auth/register').send({ name: 'CSV Identity Fixture', email, password }).expect(201);
    try {
      await agent.post('/api/jobs').send({ title: 'Existing listing', company: 'Fixture Co', location: 'Remote',
        description: 'Required skills: React and TypeScript.', url: `${listingUrl}?utm_source=manual` }).expect(201);
      const csv = [
        'title,company,location,description,url',
        `Duplicate listing,Fixture Co,Remote,"Required skills: React and TypeScript.",${listingUrl}`,
        `Duplicate row,Fixture Co,Remote,"Required skills: React and TypeScript.",${listingUrl}`,
        'Fresh listing,Fixture Co,Remote,"Required skills: React and TypeScript.",https://example.test/fresh',
      ].join('\n');
      const { body } = await agent.post('/api/jobs/csv').send({ csv }).expect(201);
      expect(body).toMatchObject({ imported: 1, duplicates: 2, rejected: [] });
      const { body: jobs } = await agent.get('/api/jobs').expect(200);
      expect(jobs).toHaveLength(2);
      expect(jobs.filter((job: { listingKey?: string }) => job.listingKey === 'greenhouse:fixture:421')).toHaveLength(1);
    } finally { await agent.delete('/api/account').expect(204); }
  });

  it('lets a candidate disconnect Gmail after an unreadable local credential', async () => {
    const agent = request.agent(app);
    const email = `${crypto.randomUUID()}@example.test`;
    await agent.post('/api/auth/register').send({ name: 'OAuth Recovery Fixture', email, password }).expect(201);
    try {
      const user = await db.user.findUniqueOrThrow({ where: { email } });
      await db.gmailConnection.create({ data: { userId: user.id, encryptedToken: 'invalid-fixture', mailbox: email } });
      await agent.delete('/api/gmail').expect(200, { revoked: false });
      expect(await db.gmailConnection.count({ where: { userId: user.id } })).toBe(0);
    } finally { await db.user.deleteMany({ where: { email } }); }
  });

  it('runs a private demo with explicit simulation steps and blocks risky jobs', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/demo').expect(201);
    try {
      const { body: jobs } = await agent.get('/api/jobs').expect(200);
      const risky = jobs.find((job: { company: string }) => job.company === 'Synthetic Careers');
      await agent.post('/api/applications').send({ jobId: risky.id }).expect(422);
      const good = jobs.find((job: { company: string }) => job.company === 'Tern Systems');
      const { body: draft } = await agent.post('/api/applications').send({ jobId: good.id }).expect(201);
      const path = `/api/applications/${draft.id}/transition`;
      await agent.post(path).send({ action: 'simulate' }).expect(409);
      await agent.post(path).send({ action: 'approve' }).expect(200);
      const results = await Promise.all([agent.post(path).send({ action: 'simulate' }), agent.post(path).send({ action: 'simulate' })]);
      expect(results.map(item => item.status).filter(status => status === 200)).toHaveLength(1);
      await agent.post(path).send({ action: 'simulate_reply' }).expect(200);
    } finally { await agent.delete('/api/account').expect(204); }
  });
});

describe('application lifecycle taxonomy', () => {
  it('maps delivery states to the complete user-facing taxonomy', async () => {
    const { lifecycleStatus } = await import('./lifecycle.js');
    expect(lifecycleStatus({})).toBe('discovered');
    expect(lifecycleStatus({ eligibility: 'eligible' })).toBe('eligible');
    expect(lifecycleStatus({ application: { status: 'approved' } })).toBe('ready');
    expect(lifecycleStatus({ application: { status: 'recruiter_replied' } })).toBe('replied');
    expect(lifecycleStatus({ application: { status: 'offer_received' } })).toBe('offer_received');
    expect(lifecycleStatus({ application: { status: 'blocked' } })).toBe('blocked');
  });
});
