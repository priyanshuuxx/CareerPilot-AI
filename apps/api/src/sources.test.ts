import { describe, expect, it } from 'vitest';
import { getBoard, normalizeManualBoardListing } from './sources.js';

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
    const fetcher = async (_url: string, init?: RequestInit) => {
      expect(init?.signal?.aborted).toBe(true);
      throw new DOMException('Aborted', 'AbortError');
    };
    await expect(getBoard({ provider: 'greenhouse', board: 'fixture', company: 'Example' }, fetcher, controller.signal))
      .rejects.toMatchObject({ name: 'AbortError' });
  });
});
