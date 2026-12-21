import { describe, expect, it } from 'vitest';
import { companyFeedInput, getBoard, getCompanyCareerFeed, normalizeManualBoardListing } from './sources.js';

describe('permission-safe named board adapters', () => {
  it('normalizes a user-pasted listing while preserving source attribution', () => {
    expect(normalizeManualBoardListing({ provider: 'naukri', title: 'Frontend Engineer', company: 'Example',
      location: 'Remote', description: '<p>Required skills: React and TypeScript</p>', url: 'https://www.naukri.com/job/123' }))
      .toMatchObject({ source: 'naukri', description: 'Required skills: React and TypeScript' });
  });

  it('rejects malformed or unsupported board input', () => {
    expect(() => normalizeManualBoardListing({ provider: 'unknown' as never, title: 'x', company: 'y', description: 'too short', url: 'not-url' })).toThrow();
  });

  it('propagates cancellation to provider fetches', async () => {
    const controller = new AbortController();
    controller.abort();
    const fetcher: typeof fetch = async (_url, init) => {
      expect(init?.signal?.aborted).toBe(true);
      throw new DOMException('Aborted', 'AbortError');
    };
    await expect(getBoard({ provider: 'greenhouse', board: 'fixture', company: 'Example' }, fetcher, controller.signal))
      .rejects.toMatchObject({ name: 'AbortError' });
  });

  it('ingests an authorized employer JSON feed with provenance-safe normalization', async () => {
    const result = await getCompanyCareerFeed({ source: 'Example employer', feedUrl: 'https://careers.example.test/feed.json' }, async () => new Response(JSON.stringify({ listings: [{ id: 'a1', title: 'Frontend Engineer', url: 'https://careers.example.test/a1', location: 'Remote', description: '<p>Build interfaces with React and TypeScript.</p>', postedAt: '2026-01-01T00:00:00Z' }] }), { headers: { 'content-type': 'application/json' } }));
    expect(result[0]).toMatchObject({ externalId: 'a1', title: 'Frontend Engineer', description: 'Build interfaces with React and TypeScript.' });
    expect(() => companyFeedInput.parse({ source: 'x', feedUrl: 'http://insecure.example.test/feed.json' })).toThrow();
  });
});
