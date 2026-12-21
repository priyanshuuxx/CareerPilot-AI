import { describe, expect, it } from 'vitest';
import { recruitmentChannelEvidence } from './company.js';

describe('recruitment channel evidence', () => {
  it('aligns listing and recruiter domains only when both are independently supplied', () => {
    expect(recruitmentChannelEvidence('https://jobs.example.com/role', 'talent@example.com', ['example.com']).status).toBe('aligned');
    expect(recruitmentChannelEvidence('https://jobs.example.com/role', 'talent@freemail.test', ['example.com']).status).toBe('partially_aligned');
  });
  it('keeps absent domains unverified', () => {
    expect(recruitmentChannelEvidence(undefined, undefined, ['example.com']).status).toBe('unverified');
  });
});
