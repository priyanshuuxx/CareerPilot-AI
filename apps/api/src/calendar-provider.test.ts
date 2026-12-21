import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  calendarAuthorizeUrl, calendarConfigured, calendarEvent, calendarEventId, calendarScopesForConsent,
  cancelCalendarEvent, decryptCalendarToken, encryptCalendarToken, exchangeCalendarCode,
  refreshCalendarToken, saveCalendarEvent,
} from './calendar-provider.js';

afterEach(() => vi.unstubAllEnvs());

describe('Google Calendar provider boundary', () => {
  it('builds a least-privilege event payload without contacting Google', () => {
    const event = calendarEvent({ id: 'a', title: 'Interview', company: 'Tern', startsAt: '2030-01-01T10:00:00Z' });
    expect(event.summary).toBe('Interview at Tern');
    expect(event.end.dateTime).toBe('2030-01-01T11:00:00.000Z');
    expect(calendarScopesForConsent()).toEqual(['https://www.googleapis.com/auth/calendar.events.owned']);
  });

  it('requires explicit OAuth configuration before generating an authorization URL', () => {
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_ID', '');
    expect(calendarConfigured()).toBe(false);
    expect(() => calendarAuthorizeUrl('state', 'verifier')).toThrow(/not configured/);
  });

  it('exchanges a PKCE code and refreshes access while binding encrypted storage to the owner', async () => {
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_ID', 'test-client');
    vi.stubEnv('GOOGLE_CALENDAR_CLIENT_SECRET', 'test-secret');
    vi.stubEnv('GOOGLE_CALENDAR_REDIRECT_URI', 'http://localhost:5173/api/calendar/callback');
    vi.stubEnv('GOOGLE_CALENDAR_TOKEN_KEY', '41'.repeat(32));
    const url = new URL(calendarAuthorizeUrl('owned-state', 'owned-verifier'));
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).not.toBe('owned-verifier');
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (_url, request) => {
      const form = request?.body as URLSearchParams;
      if (form.get('grant_type') === 'authorization_code') {
        expect(form.get('code_verifier')).toBe('owned-verifier');
        return Response.json({ access_token: 'access', refresh_token: 'refresh', scope: calendarScopesForConsent().join(' ') });
      }
      expect(form.get('refresh_token')).toBe('refresh');
      return Response.json({ access_token: 'refreshed-access' });
    });
    const token = await exchangeCalendarCode('test-code', 'owned-verifier', fetcher);
    const encrypted = encryptCalendarToken(token, 'owner-one');
    expect(encrypted).not.toContain('refresh');
    expect(() => decryptCalendarToken(encrypted, 'owner-two')).toThrow();
    await expect(refreshCalendarToken(decryptCalendarToken(encrypted, 'owner-one'), fetcher)).resolves.toBe('refreshed-access');
    const missingGrant = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ access_token: 'access', refresh_token: 'refresh' }));
    await expect(exchangeCalendarCode('test-code', 'owned-verifier', missingGrant)).rejects.toThrow('Missing Calendar');
  });

  it('uses the same private event to retry creation, update and cancel without adding guests', async () => {
    const id = calendarEventId('owner', 'application');
    expect(id).not.toBe(calendarEventId('other-owner', 'application'));
    const payload = calendarEvent({ id, title: 'Engineer', company: 'Tern',
      startsAt: '2030-01-01T10:00:00+05:30', timeZone: 'Asia/Kolkata' });
    expect(payload.start).toEqual({ dateTime: '2030-01-01T04:30:00.000Z', timeZone: 'Asia/Kolkata' });
    expect(payload.end.dateTime).toBe('2030-01-01T05:30:00.000Z');
    expect(payload).not.toHaveProperty('attendees');
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(payload))
      .mockResolvedValueOnce(new Response(null, { status: 409 }))
      .mockResolvedValueOnce(Response.json(payload)).mockResolvedValueOnce(Response.json(payload))
      .mockResolvedValueOnce(Response.json(payload)).mockResolvedValueOnce(new Response(null, { status: 204 }));
    await saveCalendarEvent('access', payload, fetcher);
    await saveCalendarEvent('access', payload, fetcher);
    await cancelCalendarEvent('access', id, fetcher);
    expect(fetcher.mock.calls.map(call => call[1]?.method)).toEqual(['POST', 'POST', 'GET', 'PATCH', 'GET', 'DELETE']);
    expect(String(fetcher.mock.calls[5][0])).toContain(`${id}?sendUpdates=none`);
    const mismatched = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ...payload, id: 'another-event' }));
    await expect(cancelCalendarEvent('access', id, mismatched)).rejects.toThrow(/ownership/);
    expect(mismatched).toHaveBeenCalledTimes(1);
    expect(() => calendarEvent({ ...payload, title: 'Engineer', company: 'Tern', startsAt: '2030-01-01T10:00:00' })).toThrow();
  });
});
