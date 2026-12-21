import { expect, it } from 'vitest';
import { renderCareerIcs } from './calendar.js';

it('renders a local calendar fallback without contacting Google', () => {
  const output = renderCareerIcs([{ id: 'a1', title: 'Interview', company: 'Example, Inc.', startsAt: new Date('2027-01-02T10:00:00Z'), url: 'https://example.test/a' }], new Date('2027-01-01T00:00:00Z'));
  expect(output).toContain('BEGIN:VCALENDAR');
  expect(output).toContain('DTSTART:20270102T100000Z');
  expect(output).toContain('SUMMARY:Interview at Example\\, Inc.');
});
