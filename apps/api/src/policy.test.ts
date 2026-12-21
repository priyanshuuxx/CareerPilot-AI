import { describe, expect, it } from 'vitest';
import { policyAllowsChannel, policyCanAutoApprove } from './policy.js';

describe('automation authorization policy', () => {
  it('defaults to permissive channel checks only when no restriction is configured', () => {
    expect(policyAllowsChannel(undefined, 'gmail')).toBe(true);
    expect(policyAllowsChannel({ allowedChannels: ['browser_handoff'] }, 'gmail')).toBe(false);
  });

  it('requires explicit auto approval and an actionable channel', () => {
    expect(policyCanAutoApprove({ autoApprove: false, allowedChannels: ['gmail'] })).toBe(false);
    expect(policyCanAutoApprove({ autoApprove: true, allowedChannels: ['simulation'] })).toBe(false);
    expect(policyCanAutoApprove({ autoApprove: true, allowedChannels: ['gmail'] })).toBe(true);
  });
});
