import { describe, expect, it } from 'vitest';
import { qualityReview } from './quality.js';

const candidate = { name: 'Asha', email: 'asha@example.test', skills: ['React'], locations: [], exclusions: [], cgpa: 8.1 };
const job = { title: 'Frontend Engineer', company: 'Example', location: 'Remote', description: 'Required skills: React' };

describe('quality guardian claims', () => {
  it('blocks unsupported academic claims in a draft', () => {
    const result = qualityReview(candidate, job, { subject: 'Application for Frontend Engineer', body: 'My CGPA is 9.9.' });
    expect(result.blocked).toBe(true);
    expect(result.unsupportedMarks).toContain(9.9);
  });
});
