import { expect, it } from 'vitest';
import { formatSseEvent } from './event-feed.js';

it('formats an event as a standards-compliant SSE frame', () => {
  expect(formatSseEvent({ id: 'evt-1', type: 'decision', createdAt: new Date(), data: { step: 'eligibility' } }))
    .toBe('id: evt-1\nevent: decision\ndata: {"step":"eligibility"}\n\n');
});
