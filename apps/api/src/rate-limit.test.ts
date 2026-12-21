import { describe, expect, it } from 'vitest';
import { createRateLimiter } from './rate-limit.js';

describe('rate limiter', () => {
  it('enforces a bounded fallback window when Redis is unavailable', async () => {
    const limiter = createRateLimiter('redis://127.0.0.1:1');
    await expect(limiter.consume('test', 2)).resolves.toMatchObject({ count: 1, limit: 2, distributed: false });
    await expect(limiter.consume('test', 2)).resolves.toMatchObject({ count: 2, distributed: false });
    await expect(limiter.consume('test', 2)).resolves.toMatchObject({ count: 3, distributed: false });
    await limiter.close();
  });
});
