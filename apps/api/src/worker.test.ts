import { describe, expect, it } from 'vitest';
import { notifyDueFollowUps } from './worker.js';

describe('scheduled follow-up maintenance', () => {
  it('creates one owner-scoped notification per due follow-up', async () => {
    const created: unknown[] = [];
    const db = {
      application: { findMany: async () => [{ id: 'a1', userId: 'u1', followUpAt: new Date(), job: { title: 'Frontend role', company: 'Example' } }] },
      notification: {
        findFirst: async () => created.length ? { id: 'n1' } : null,
        create: async (input: unknown) => { created.push(input); return input; },
      },
    } as never;
    expect(await notifyDueFollowUps(db)).toEqual({ due: 1, created: 1 });
    expect(created).toHaveLength(1);
    expect(await notifyDueFollowUps(db)).toEqual({ due: 1, created: 0 });
  });
});
