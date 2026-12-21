import { describe, expect, it } from 'vitest';
import { assess } from './assessment.js';

describe('confirmed eligibility classification', () => {
  it('confirms only a high-scoring listing with every known mandatory check passing', () => {
    const report = assess({ name: 'A', email: 'a@example.test', degree: 'B.Tech', graduationYear: 2026, cgpa: 8.5,
      skills: ['React'], locations: ['Remote'], exclusions: [], minCompensation: 'INR 30000/month' },
      { title: 'Frontend Engineer', company: 'Example', location: 'Remote', description: 'B.Tech degree required. Minimum CGPA 8.0. Class of 2026 required. Required skills: React. INR 40000/month salary.' });
    expect(report.classification).toBe('eligible');
  });

  it('does not confirm when a mandatory value is unknown', () => {
    const report = assess({ name: 'A', email: 'a@example.test', skills: ['React'], locations: ['Remote'], exclusions: [] },
      { title: 'Frontend Engineer', company: 'Example', location: 'Remote', description: 'Minimum CGPA 8.0. Required skills: React.' });
    expect(report.classification).not.toBe('eligible');
  });
});
