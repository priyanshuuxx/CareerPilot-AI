import { createHash } from 'node:crypto';
import { z } from 'zod';

const calendarScopes = ['https://www.googleapis.com/auth/calendar.events'];
const eventInput = z.object({
  id: z.string().min(1).max(200), title: z.string().min(1).max(200), company: z.string().min(1).max(200),
  startsAt: z.coerce.date(), endsAt: z.coerce.date().optional(), url: z.string().url().optional(),
}).strict();

export function calendarConfigured() {
  return Boolean(process.env.GOOGLE_CALENDAR_CLIENT_ID && process.env.GOOGLE_CALENDAR_CLIENT_SECRET && process.env.GOOGLE_CALENDAR_REDIRECT_URI);
}

export function calendarAuthorizeUrl(state: string, verifier: string) {
  if (!calendarConfigured()) throw new Error('Google Calendar OAuth is not configured');
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CALENDAR_CLIENT_ID!, redirect_uri: process.env.GOOGLE_CALENDAR_REDIRECT_URI!,
    response_type: 'code', scope: calendarScopes.join(' '), access_type: 'offline', prompt: 'consent', state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

export function calendarEvent(input: unknown) {
  const value = eventInput.parse(input);
  const end = value.endsAt ?? new Date(value.startsAt.getTime() + 60 * 60 * 1000);
  return {
    id: value.id, summary: `${value.title} at ${value.company}`,
    description: value.url ?? 'CareerPilot interview preparation',
    start: { dateTime: value.startsAt.toISOString() }, end: { dateTime: end.toISOString() },
  };
}

export const calendarScopesForConsent = () => [...calendarScopes];
