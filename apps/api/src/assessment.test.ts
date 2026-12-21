import { describe, expect, it } from 'vitest';
import { assess } from './assessment.js';
import { getBoard } from './sources.js';

const candidate = { name: 'Demo', email: 'candidate@example.test', cgpa: 8.1, skills: ['React', 'C++'], locations: ['Remote'], exclusions: [] };
const job = { company: 'Mica', location: 'Remote', description: 'Required skills: React and C++. Minimum CGPA: 9.' };

describe('eligibility and risk', () => {
  it('overrides positive evidence when a mandatory minimum is missed', () => {
    const result = assess(candidate, job);
    expect(result).toMatchObject({ score: 0, classification: 'ineligible' });
    expect(result.skills.map(item => item.skill)).toEqual(['React', 'C++']);
    expect(result.checks).toContainEqual(expect.objectContaining({ evidence: 'Minimum CGPA: 9.', result: 'fail' }));
  });

  it('does not count missing academic evidence or keyword substrings', () => {
    const result = assess({ ...candidate, cgpa: undefined }, { ...job, description: 'Required skills: Reactivity. Minimum CGPA: 9.' });
    expect(result).toMatchObject({ score: 10, classification: 'insufficient_information', skills: [], checks: [{ result: 'unknown' }] });
  });

  it('blocks a fee and preserves evidence while recognizing a no-fee clause', () => {
    expect(assess(candidate, { ...job, description: 'A registration fee is required.' }).risk).toMatchObject({ level: 'high_risk', blocked: true });
    expect(assess(candidate, { ...job, description: 'There is no registration fee.' }).risk).toMatchObject({ level: 'unverified', blocked: false });
  });
});

describe('board adapters', () => {
  it('loads Greenhouse only from its fixed host and normalizes listing text', async () => {
    const fetcher: typeof fetch = async (input, options) => {
      expect(input).toBe('https://boards-api.greenhouse.io/v1/boards/test/jobs?content=true');
      expect(options?.redirect).toBe('error');
      return Response.json({ jobs: [{ id: 4, title: 'Engineer', content: '&lt;p&gt;Required skills: React&lt;/p&gt;', absolute_url: 'https://example.test/jobs/4' }] });
    };
    await expect(getBoard({ provider: 'greenhouse', board: 'test', company: 'Test' }, fetcher))
      .resolves.toMatchObject([{ externalId: '4', description: 'Required skills: React' }]);
    await expect(getBoard({ provider: 'greenhouse', board: '..', company: 'Test' }, fetcher)).rejects.toThrow();
  });

  it('reports a failed source response and normalizes a Lever posting', async () => {
    const input = { provider: 'lever', board: 'test', company: 'Test' } as const;
    await expect(getBoard(input, async () => new Response('', { status: 429 }))).rejects.toThrow();
    await expect(getBoard(input, async () => Response.json([{ id: 'test-1', text: 'Engineer', hostedUrl: 'https://example.test', descriptionPlain: 'Remote engineer', lists: [{ text: 'Requirements', content: '<li>Required skills: React</li>' }] }])))
      .resolves.toMatchObject([{ description: 'Remote engineer\nRequirements\nRequired skills: React' }]);
  });
});

it('scores comparable salary and experience independently and reports unknown currencies', () => {
  const profile = { ...candidate, roles: 'Engineer', minCompensation: 'INR 50000/month', experienceYears: 3 };
  const vacancy = { title: 'Frontend Engineer', company: 'Fixture', location: 'Remote',
    description: 'Required skills: React and C++. Minimum CGPA: 7. Two years are typical. 2 years of work experience required. Salary INR 55,000–65,000/month.' };
  expect(assess(profile, vacancy)).toMatchObject({ score: 100, compensation: { status: 'meets_minimum' } });
  expect(assess({ ...profile, minCompensation: 'EUR 2000/month' }, vacancy)).toMatchObject({ score: 85, compensation: { status: 'unknown' } });
  expect(assess({ ...profile, experienceYears: 1 }, vacancy)).toMatchObject({ score: 0, classification: 'ineligible' });
});

it('preserves dotted skill names, handles experience ranges, and retains a distinct mandatory fee', () => {
  const profile = { ...candidate, experienceYears: 1, skills: ['Node.js', 'React'] };
  const listing = { ...job, description: 'Required skills: Node.js and React. 1–3 years of experience required.' };
  const report = assess(profile, listing);
  expect(report).toMatchObject({ classification: 'potentially_eligible', missingSkills: [] });
  expect(report.breakdown[0].points).toBe(35);
  expect(assess(profile, { ...job, description: 'Up to 2 years of experience required.' }).checks[0].result).toBe('unknown');
  expect(assess(profile, { ...job, description: 'No registration fee is charged, but a processing fee is required.' }).risk).toMatchObject({ blocked: true });
});

it('checks mandatory degree evidence and accepts a stated degree alternative', () => {
  const listing = { ...job, description: 'Required degree: B.Tech or B.E. in Computer Science.' };
  expect(assess({ ...candidate, degree: 'B.E. Computer Engineering' }, listing).checks)
    .toContainEqual(expect.objectContaining({ result: 'pass' }));
  expect(assess({ ...candidate, degree: 'BBA' }, listing).checks)
    .toContainEqual(expect.objectContaining({ result: 'fail' }));
  expect(assess({ ...candidate }, listing).checks)
    .toContainEqual(expect.objectContaining({ result: 'unknown' }));
});

it('keeps equivalence language reviewable instead of rejecting an unverified substitute', () => {
  const listing = { ...job, description: "Bachelor's degree or equivalent experience required." };
  expect(assess({ ...candidate, degree: 'Diploma' }, listing).checks)
    .toContainEqual(expect.objectContaining({ result: 'unknown' }));
});

it('evaluates mandatory graduation-year alternatives and ranges against the candidate year', () => {
  expect(assess({ ...candidate, graduationYear: 2026 }, { ...job, description: 'Only graduation year 2025 or 2026 is eligible.' }).checks)
    .toContainEqual(expect.objectContaining({ result: 'pass' }));
  expect(assess({ ...candidate, graduationYear: 2024 }, { ...job, description: 'Only graduation years 2025-2026 are eligible.' }).checks)
    .toContainEqual(expect.objectContaining({ result: 'fail' }));
});

it('accepts one skill from an explicit OR group and evaluates work authorization deterministically', () => {
  const listing = { ...job, description: 'Required skills: React or Vue. Work authorization required.' };
  const report = assess({ ...candidate, skills: ['React'], workAuthorization: true }, listing);
  expect(report.missingSkills).toEqual([]);
  expect(report.checks).toContainEqual(expect.objectContaining({ result: 'pass', explanation: expect.stringContaining('Work authorization') }));
});

it('keeps a usable provider listing when optional dates are malformed', async () => {
  const data = await getBoard({ provider: 'greenhouse', board: 'test', company: 'Test' }, async () => Response.json({ jobs: [
    { id: 1, title: 'Software Engineer', absolute_url: 'https://example.test/job', first_published: 'not a date', updated_at: '2026-12-20T15:00:00Z' },
  ] }));
  expect(data[0]).toMatchObject({ sourcePostedAt: undefined, sourceUpdatedAt: new Date('2026-12-20T15:00:00Z') });
});
