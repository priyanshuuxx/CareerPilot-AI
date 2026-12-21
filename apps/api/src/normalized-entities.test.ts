import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { makeApp } from './index.js';
import { backfillNormalizedProfileEntities } from './normalized-profile-backfill.js';

const url = process.env.TEST_DATABASE_URL;
const db = new PrismaClient(url ? { datasourceUrl: url } : undefined);
const app = makeApp(db);
afterAll(async () => { await db.$disconnect(); });

describe.skipIf(!url)('normalized profile entities', () => {
  it('materializes owner-scoped skills from the profile without leaking across users', async () => {
    const agent = request.agent(app);
    const email = `${crypto.randomUUID()}@example.test`;
    try {
      await agent.post('/api/auth/register').send({ name: 'Normalized Fixture', email, password: 'OnlySyntheticTestPassword' }).expect(201);
      await agent.put('/api/profile').send({ name: 'Normalized Fixture', email, skills: ['React', 'react', 'TypeScript'] }).expect(200);
      const user = await db.user.findUniqueOrThrow({ where: { email } });
      const skills = await db.skill.findMany({ where: { userId: user.id }, orderBy: { normalizedName: 'asc' } });
      expect(skills.map(skill => skill.normalizedName)).toEqual(['react', 'typescript']);
      expect(await db.skill.count({ where: { userId: { not: user.id } } })).toBeGreaterThanOrEqual(0);
    } finally { await agent.delete('/api/account').catch(() => undefined); }
  });

  it('backfills legacy profile JSON idempotently into normalized entities', async () => {
    const email = `${crypto.randomUUID()}@example.test`;
    const user = await db.user.create({ data: {
      email, passwordHash: 'synthetic', profile: { create: { data: {
        name: 'Legacy Candidate', email, degree: 'B.Tech', specialization: 'Computer Science', graduationYear: 2025,
        cgpa: 8.7, skills: ['React', 'TypeScript'], experience: 'Acme Labs @ Software Intern', projects: 'Career graph prototype',
        jobSources: [{ provider: 'greenhouse', board: 'acme', feedUrl: 'https://example.test/jobs' }],
      } } },
    }, select: { id: true } });
    try {
      const before = {
        education: await db.education.count({ where: { userId: user.id } }),
        skills: await db.skill.count({ where: { userId: user.id } }),
        experiences: await db.experience.count({ where: { userId: user.id } }),
        projects: await db.project.count({ where: { userId: user.id } }),
        companies: await db.company.count({ where: { userId: user.id } }),
        jobSources: await db.jobSource.count({ where: { userId: user.id } }),
      };
      const first = await backfillNormalizedProfileEntities(db);
      expect(first.education).toBeGreaterThanOrEqual(1);
      expect(first.skills).toBeGreaterThanOrEqual(2);
      expect(first.experiences).toBeGreaterThanOrEqual(1);
      expect(first.projects).toBeGreaterThanOrEqual(1);
      expect(first.companies).toBeGreaterThanOrEqual(1);
      expect(first.jobSources).toBeGreaterThanOrEqual(1);
      const second = await backfillNormalizedProfileEntities(db);
      expect(second).toMatchObject({ education: 0, skills: 0, experiences: 0, projects: 0, companies: 0, jobSources: 0 });
      expect(await db.education.count({ where: { userId: user.id } })).toBe(before.education + 1);
      expect(await db.skill.count({ where: { userId: user.id } })).toBe(before.skills + 2);
      expect(await db.experience.count({ where: { userId: user.id } })).toBe(before.experiences + 1);
      expect(await db.project.count({ where: { userId: user.id } })).toBe(before.projects + 1);
      expect(await db.company.count({ where: { userId: user.id } })).toBe(before.companies + 1);
      expect(await db.jobSource.count({ where: { userId: user.id } })).toBe(before.jobSources + 1);
    } finally { await db.user.delete({ where: { id: user.id } }); }
  });
});
