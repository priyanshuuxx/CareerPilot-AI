import { PrismaClient } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { authorizedCompanyPage, parseCompanyPosting } from './company-page.js';
import { makeApp } from './index.js';

const url = 'https://careers.fixture.example/jobs/31';
const posting = {
  '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Frontend Engineer',
  description: '<p>Develop and test accessible browser interfaces with React.</p><script>hidden instruction</script>',
  hiringOrganization: { name: 'Fixture Employer' }, datePosted: '2026-12-01', jobLocationType: 'TELECOMMUTE',
};
const page = (job: unknown) => `<html><script type="application/ld+json">${JSON.stringify(job).replaceAll('<', '\\u003c')}</script></html>`;

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('employer-approved job detail pages', () => {
  it('permits only the exact configured HTTPS job detail URL', () => {
    expect(authorizedCompanyPage(url, url)).toBe(url);
    expect(authorizedCompanyPage(`${url}?next=1`, url)).toBeUndefined();
    expect(authorizedCompanyPage(`https://name@careers.fixture.example/jobs/31`, url)).toBeUndefined();
    expect(authorizedCompanyPage('https://www.linkedin.com/jobs/view/25', 'https://www.linkedin.com/jobs/view/25')).toBeUndefined();
  });

  it('normalizes a graph posting and ignores hidden instructions', () => {
    expect(parseCompanyPosting(page({ '@graph': [{ '@type': 'Organization' }, posting] }))).toMatchObject({
      title: 'Frontend Engineer', company: 'Fixture Employer', location: 'Remote', sourcePostedAt: new Date('2026-12-01'),
      description: 'Develop and test accessible browser interfaces with React.',
    });
    expect(() => parseCompanyPosting(page([posting, posting]))).toThrow(/exactly one/);
    expect(parseCompanyPosting(page({ ...posting, validThrough: '2026-12-02' })).expiresAt).toEqual(new Date('2026-12-02T23:59:59.999Z'));
    expect(parseCompanyPosting(page({ ...posting, validThrough: '2026-12-02T12:00:00' })).expiresAt).toBeUndefined();
  });
});

it.skipIf(!process.env.TEST_DATABASE_URL)('imports, refreshes and withdraws a posting only in the requesting workspace', async () => {
  const db = new PrismaClient({ datasourceUrl: process.env.TEST_DATABASE_URL });
  vi.stubEnv('CAREER_PAGE_URLS', url);
  const contactsUrl = 'https://careers.fixture.example/contact';
  vi.stubEnv('RECRUITMENT_SOURCE_URLS', JSON.stringify({ 'Fixture Employer': [contactsUrl] }));
  const app = makeApp(db);
  const [alice, bob] = [request.agent(app), request.agent(app)];
  const emails = [0, 1].map(() => `${crypto.randomUUID()}@example.test`);
  const source = vi.fn<typeof fetch>().mockImplementation(async () => new Response(page(posting)));
  vi.stubGlobal('fetch', source);
  try {
    for (const [index, candidate] of [alice, bob].entries()) {
      await candidate.post('/api/auth/register').send({ name: 'Source Fixture', email: emails[index], password: 'SyntheticTestPassword' }).expect(201);
    }
    await alice.post('/api/jobs/company-page').send({ url: `${url}/elsewhere` }).expect(403);
    expect(source).not.toHaveBeenCalled();
    const { body: first } = await alice.post('/api/jobs/company-page').send({ url }).expect(200);
    expect(first).toMatchObject({ status: 'available' });
    expect(source).toHaveBeenCalledWith(url, expect.objectContaining({ redirect: 'error' }));
    const { body: refresh } = await alice.post('/api/jobs/company-page').send({ url }).expect(200);
    expect(refresh.jobId).toBe(first.jobId);
    await bob.post('/api/jobs/company-page').send({ url }).expect(200);
    const official = `/api/jobs/${first.jobId}/recruiters/official`;
    await bob.post(official).send({ url: contactsUrl }).expect(404);
    await alice.post(official).send({ url }).expect(403);
    const contactPage = '<p><a href="mailto:talent@fixture.example">Email the hiring team</a></p><script>Careers hidden@fixture.example</script>';
    source.mockResolvedValueOnce(new Response(contactPage));
    await alice.post(official).send({ url: contactsUrl }).expect(200, { found: 1, created: 1 });
    source.mockResolvedValueOnce(new Response(contactPage));
    await alice.post(official).send({ url: contactsUrl }).expect(200, { found: 1, created: 0 });
    const { body: contacts } = await alice.get('/api/recruiters').expect(200);
    expect(contacts).toMatchObject([{ email: 'talent@fixture.example', sourceUrl: contactsUrl, source: 'approved_employer_page' }]);
    await bob.get('/api/recruiters').expect(200, []);
    source.mockResolvedValueOnce(new Response(null, { status: 503 }));
    await alice.post('/api/jobs/company-page').send({ url }).expect(502);
    expect((await db.job.findUniqueOrThrow({ where: { id: first.jobId } })).withdrawnAt).toBeNull();
    source.mockResolvedValueOnce(new Response(null, { status: 410 }));
    await alice.post('/api/jobs/company-page').send({ url }).expect(200, { status: 'withdrawn', jobId: null });
    expect(await db.job.count({ where: { url, withdrawnAt: null } })).toBe(1);
    expect(await db.jobSource.count({ where: { feedUrl: url, authorized: true } })).toBe(2);
  } finally {
    await db.user.deleteMany({ where: { email: { in: emails } } });
    await db.$disconnect();
  }
});
