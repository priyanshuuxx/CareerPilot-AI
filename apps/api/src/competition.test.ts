import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { makeApp } from './index.js';
import { checkCompany, companyRisk, listingRecruiters } from './company.js';
import { parseAi } from './grounded-ai.js';
import { nextDiscovery } from './scheduling.js';
import { qualityReview } from './quality.js';
import { marketSignals } from './impact.js';

const url = process.env.TEST_DATABASE_URL;
const db = new PrismaClient({ datasourceUrl: url });
afterAll(async () => { await db.$disconnect(); });

it('looks up the fixed GLEIF host and distinguishes exact name from listing verification', async () => {
  const result = await checkCompany('Market Brand', 'Fixture Corporation', async (input, init) => {
    expect(new URL(String(input)).hostname).toBe('api.gleif.org');
    expect(init?.redirect).toBe('error');
    return Response.json({ data: [{ id: 'AAAAAAAAAAAAAAAAAAAA', attributes: { entity: { legalName: { name: 'Fixture Corporation' } } } }] });
  });
  expect(result.status).toBe('entity_name_matched');
  expect(result.evidence.namesDiffer).toBe(true);
  expect(result.evidence.limitation).toContain('does not verify the listing');
  expect((await checkCompany('Fixture', 'Fixture', async () => Response.json({ data: [] }))).status).toBe('unverified');
});

it('extracts only explicit recruiter addresses and deduplicates them', () => {
  expect(listingRecruiters('Customer support: no@example.test\nRecruitment: HIRING@example.test\nApply to hiring@example.test'))
    .toEqual([{ email: 'hiring@example.test', evidence: 'Apply to hiring@example.test' }]);
});

it('classifies independent registry evidence conservatively', () => {
  expect(companyRisk('entity_name_matched', 'GLEIF')).toMatchObject({ level: 'low', blocked: false });
  expect(companyRisk('ambiguous', 'GLEIF')).toMatchObject({ level: 'caution', blocked: false });
  expect(companyRisk('unverified', 'GLEIF')).toMatchObject({ level: 'unverified', blocked: false });
});

it('parses model evidence IDs and refuses hallucinated citations', () => {
  const wrap = (id: string) => ({ status: 'completed', output: [{ type: 'message', content: [{
    type: 'output_text', text: JSON.stringify({ items: [{ title: 'Skill match', text: 'A documented match', evidenceIds: [id] }] }),
  }] }], usage: { input_tokens: 37, output_tokens: 19 } });
  expect(parseAi(wrap('E1'), [{ id: 'E1', text: 'TypeScript' }])).toMatchObject({ inputTokens: 37, outputTokens: 19, items: [{ evidence: [{ text: 'TypeScript' }] }] });
  expect(() => parseAi(wrap('unknown'), [{ id: 'E1', text: 'TypeScript' }])).toThrow();
});

it('computes daily local time and guards against an absent promised attachment', () => {
  expect(nextDiscovery({ hours: 24, timezone: 'Asia/Kolkata', localTime: '09:00', prepareDrafts: false },
    new Date('2026-12-20T00:00:00Z')).toISOString()).toBe('2026-12-20T03:30:00.000Z');
  const candidate = { name: 'Demo', email: 'demo@example.test', exclusions: [], skills: ['TypeScript'], locations: ['Remote'] };
  const job = { title: 'Developer', company: 'Test', location: 'Remote', description: 'Required skills: TypeScript and React.' };
  expect(qualityReview(candidate, job, { subject: 'Developer', body: 'Attached is my resume for Test.' }).blocked).toBe(true);
  const signals = marketSignals([{ id: '1', description: job.description }, { id: '2', description: 'Required skills: React.' }], candidate);
  expect(signals[0]).toMatchObject({ term: 'React', count: 2, confirmed: false });
});

describe.skipIf(!url)('competition workflow persistence', () => {
  it('isolates directory, company evidence, review and timeline data across workspaces', async () => {
    const app = makeApp(db);
    const agent = request.agent(app);
    const other = request.agent(app);
    await agent.post('/api/auth/demo').expect(201);
    await other.post('/api/auth/demo').expect(201);
    try {
      const { body: jobs } = await agent.get('/api/jobs').expect(200);
      const job = jobs.find((item: { company: string }) => item.company === 'Tern Systems');
      await other.get(`/api/jobs/${job.id}/timeline`).expect(404);
      await agent.post(`/api/jobs/${job.id}/analyze`).expect(200);
      await agent.post(`/api/jobs/${job.id}/company`).send({ legalName: 'Tern Systems' }).expect(201);
      await agent.post(`/api/jobs/${job.id}/recruiters`).expect(200, { found: 1, created: 1 });
      await agent.post(`/api/jobs/${job.id}/recruiters`).expect(200, { found: 1, created: 0 });
      const demoUser = await db.user.findFirstOrThrow({ where: { demo: true, email: { contains: 'demo' } }, select: { id: true } });
      expect(await db.agentExecution.findFirst({ where: { userId: demoUser.id, action: 'discover_recruiters' }, select: { metadata: true } })).toMatchObject({ metadata: { toolTrace: [{ tool: 'extract_published_recruitment_contacts', outputCount: 1 }] } });
      const { body: contacts } = await agent.get('/api/recruiters').expect(200);
      await other.delete(`/api/recruiters/${contacts[0].id}`).expect(404);
      await other.get('/api/recruiters').expect(200, []);
      const { body: insight } = await agent.post(`/api/jobs/${job.id}/insights`).send({ task: 'eligibility' }).expect(200);
      expect(insight.source).toBe('synthetic');
      const { body: appItem } = await agent.post('/api/applications').send({ jobId: job.id }).expect(201);
      await agent.patch(`/api/applications/${appItem.id}/tracking`).send({ status: 'external_reported', submissionReference: 'fixture-123' }).expect(409);
      await agent.post(`/api/applications/${appItem.id}/transition`).send({ action: 'approve' }).expect(200);
      await agent.post(`/api/applications/${appItem.id}/handoff`).expect(200);
      await agent.post(`/api/applications/${appItem.id}/transition`).send({ action: 'simulate' }).expect(200);
      await agent.patch(`/api/applications/${appItem.id}/tracking`).send({ status: 'interview_scheduled', notes: 'Candidate-reported fixture' }).expect(200);
      await agent.get(`/api/applications/${appItem.id}/follow-up`).expect(200);
      expect(await db.agentExecution.findFirst({ where: { userId: demoUser.id, action: 'prepare_follow_up' }, select: { metadata: true } })).toMatchObject({ metadata: { toolTrace: [{ tool: 'prepare_follow_up_message', outputCount: 1 }] } });
      const { body: timeline } = await agent.get(`/api/jobs/${job.id}/timeline`).expect(200);
      expect(timeline.decisions).toEqual(expect.arrayContaining([expect.objectContaining({ step: 'browser_handoff' })]));
      expect(timeline.applicationEvents).toEqual(expect.arrayContaining([expect.objectContaining({ status: 'interview_scheduled', source: 'candidate' })]));
      const { body: impact } = await agent.get('/api/impact').expect(200);
      expect(impact).toMatchObject({ evaluated: 1, drafts: 1, estimatedMinutes: 6 });
    } finally {
      await agent.delete('/api/account').expect(204);
      await other.delete('/api/account').expect(204);
    }
  });
});

it('requires the submitted LEI to agree with the exact legal name', async () => {
  const lei = 'AAAAAAAAAAAAAAAAAAAA';
  const result = await checkCompany('Fixture', 'Fixture', async input => {
    expect(new URL(String(input)).searchParams.get('filter[lei]')).toBe(lei);
    return Response.json({ data: [{ id: 'BBBBBBBBBBBBBBBBBBBB', attributes: { entity: { legalName: { name: 'Fixture' } } } }] });
  }, lei);
  expect(result.status).toBe('unverified');
});

it('parses CSV quoting and embedded newlines with bounded input', async () => {
  const { parseListingCsv } = await import('./tabular-import.js');
  expect(parseListingCsv('title,company,description\r\n"Dev, Junior",Tern,"Proof ""quoted""\nline"')).toEqual([
    { title: 'Dev, Junior', company: 'Tern', description: 'Proof "quoted"\nline' },
  ]);
  expect(() => parseListingCsv('title,company,description\n"missing')).toThrow('Unclosed');
});
