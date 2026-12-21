import { describe, expect, it } from 'vitest';
import { combineListingRisk, companyRisk, extractPublishedRecruitmentContacts, listingVerificationState, recruitmentChannelEvidence, recruitmentVerificationState } from './company.js';

it('preserves listing risk when an independent registry matches the company name', () => {
  const match = companyRisk('entity_name_matched', 'Registry verifies legal entity only.');
  expect(combineListingRisk({ level: 'high_risk', blocked: true, evidence: 'Registration fee' }, match))
    .toMatchObject({ level: 'high_risk', blocked: true, evidence: expect.stringContaining('Registration fee') });
  expect(combineListingRisk({ level: 'unverified', blocked: false, evidence: 'Listing unknown' }, match).level)
    .toBe('unverified');
});

describe('recruitment channel evidence', () => {
  it('aligns listing and recruiter domains only when both are independently supplied', () => {
    expect(recruitmentChannelEvidence('https://jobs.example.com/role', 'talent@example.com', ['example.com']).status).toBe('aligned');
    expect(recruitmentChannelEvidence('https://jobs.example.com/role', 'talent@freemail.test', ['example.com']).status).toBe('partially_aligned');
  });
  it('keeps absent domains unverified', () => {
    expect(recruitmentChannelEvidence(undefined, undefined, ['example.com']).status).toBe('unverified');
  });
  it('normalizes source freshness and withdrawal conservatively', () => {
    const now = new Date('2027-01-10T00:00:00.000Z');
    expect(listingVerificationState({ lastSeenAt: new Date('2027-01-09T00:00:00.000Z') }, now)).toBe('fresh');
    expect(listingVerificationState({ sourceUpdatedAt: new Date('2026-12-01T00:00:00.000Z') }, now)).toBe('stale');
    expect(listingVerificationState({ withdrawnAt: new Date('2027-01-09T00:00:00.000Z') }, now)).toBe('withdrawn');
    expect(listingVerificationState({}, now)).toBe('unknown');
  });
  it('extracts only recruitment-context addresses from an authorized HTTPS page', () => {
    const contacts = extractPublishedRecruitmentContacts('<p>Careers: hiring@example.com</p><p>Support: help@example.com</p>', 'https://example.com/careers');
    expect(contacts).toHaveLength(1);
    expect(contacts[0]).toMatchObject({ email: 'hiring@example.com', sourceUrl: 'https://example.com/careers' });
    expect(recruitmentVerificationState({ listingUrl: 'https://jobs.example.com/role', recruiterEmail: 'hiring@example.com', companyDomains: ['example.com'], publishedContacts: contacts }).verified).toBe(true);
    expect(() => extractPublishedRecruitmentContacts('Careers hiring@example.com', 'http://example.com/careers')).toThrow();
  });
});
