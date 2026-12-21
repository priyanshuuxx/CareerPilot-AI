import { describe, expect, it } from 'vitest';
import { calendarAuthorizeUrl, calendarConfigured, calendarEvent, calendarScopesForConsent } from './calendar-provider.js';

describe('Google Calendar provider boundary', () => {
  it('builds a least-privilege event payload without contacting Google', () => {
    const event = calendarEvent({ id: 'a', title: 'Interview', company: 'Tern', startsAt: '2030-01-01T10:00:00Z' });
    expect(event.summary).toBe('Interview at Tern');
    expect(event.end.dateTime).toBe('2030-01-01T11:00:00.000Z');
    expect(calendarScopesForConsent()).toEqual(['https://www.googleapis.com/auth/calendar.events']);
  });

  it('requires explicit OAuth configuration before generating an authorization URL', () => {
    const prior = { ...process.env };
    delete process.env.GOOGLE_CALENDAR_CLIENT_ID; delete process.env.GOOGLE_CALENDAR_CLIENT_SECRET; delete process.env.GOOGLE_CALENDAR_REDIRECT_URI;
    expect(calendarConfigured()).toBe(false);
    expect(() => calendarAuthorizeUrl('state', 'verifier')).toThrow(/not configured/);
    Object.assign(process.env, prior);
  });
});
