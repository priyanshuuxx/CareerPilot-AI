import { describe, expect, it } from 'vitest';
import { stageCounts } from './impact.js';

describe('career impact stage counts', () => {
  it('counts authoritative current statuses and preserves zero stages', () => {
    expect(stageCounts([
      { status: 'awaiting_approval' }, { status: 'applied' }, { status: 'applied' }, { status: 'recruiter_replied' },
      { status: 'unknown_legacy_status' },
    ])).toMatchObject({ awaiting_approval: 1, applied: 2, recruiter_replied: 1, offer_received: 0, rejected: 0 });
  });
});
