import { describe, expect, it } from 'vitest';
import { lifecycleStatus } from './lifecycle.js';

describe('application lifecycle taxonomy', () => {
  it('maps delivery states to the complete user-facing taxonomy', () => {
    expect(lifecycleStatus({})).toBe('discovered');
    expect(lifecycleStatus({ eligibility: 'eligible' })).toBe('eligible');
    expect(lifecycleStatus({ application: { status: 'approved' } })).toBe('ready');
    expect(lifecycleStatus({ application: { status: 'recruiter_replied' } })).toBe('replied');
    expect(lifecycleStatus({ application: { status: 'offer_received' } })).toBe('offer_received');
    expect(lifecycleStatus({ application: { status: 'blocked' } })).toBe('blocked');
  });
});
