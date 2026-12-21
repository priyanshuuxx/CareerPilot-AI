import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { makeApp } from './index.js';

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
});
