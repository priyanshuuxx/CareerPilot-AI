import { describe, expect, it } from 'vitest';
import { normalizedRequirements } from './assessment.js';

describe('normalized job requirements', () => {
  it('normalizes skills, academics, experience and annualized compensation with evidence-safe fields', () => {
    expect(normalizedRequirements('Required skills: React and TypeScript. B.Tech required. 2 years of experience. Graduation years: 2025 or 2026. Salary INR 50,000/month'))
      .toMatchObject({ requiredSkills: ['React', 'TypeScript'], experienceYears: [2], graduationYears: [2025, 2026], compensation: { low: 600000, period: 'year' } });
  });
});
