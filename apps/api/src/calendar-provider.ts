import { createHash } from 'node:crypto';
import { z } from 'zod';
import { seal, unseal } from './gmail.js';

const calendarScopes = ['https://www.googleapis.com/auth/calendar.events.owned'];
const timeZoneSchema = z.string().max(80).refine(zone => {
  try { new Intl.DateTimeFormat('en', { timeZone: zone }); return !/^[+-]/.test(zone); }
  catch { return false; }
}, 'Use a valid IANA time zone');
export const calendarSchedule = z.object({
  startsAt: z.iso.datetime({ offset: true }), endsAt: z.iso.datetime({ offset: true }).optional(),
  timeZone: timeZoneSchema.default('UTC'),
}).strict().refine(value => !value.endsAt || Date.parse(value.endsAt) > Date.parse(value.startsAt), 'End must be after start');
const eventInput = z.object({
  id: z.string().min(1).max(200), title: z.string().min(1).max(200), company: z.string().min(1).max(200),
  ...calendarSchedule.shape,
}).strict().refine(value => !value.endsAt || Date.parse(value.endsAt) > Date.parse(value.startsAt), 'End must be after start');

export function calendarConfigured() {
  return Boolean(process.env.GOOGLE_CALENDAR_CLIENT_ID && process.env.GOOGLE_CALENDAR_CLIENT_SECRET
    && process.env.GOOGLE_CALENDAR_REDIRECT_URI && /^[0-9a-f]{64}$/i.test(process.env.GOOGLE_CALENDAR_TOKEN_KEY ?? ''));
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
  const start = new Date(value.startsAt);
  const end = value.endsAt ? new Date(value.endsAt) : new Date(start.getTime() + 60 * 60 * 1000);
  return {
    id: value.id, summary: `${value.title} at ${value.company}`,
    description: 'CareerPilot interview',
    start: { dateTime: start.toISOString(), timeZone: value.timeZone },
    end: { dateTime: end.toISOString(), timeZone: value.timeZone },
    visibility: 'private',
    extendedProperties: { private: { careerpilotEvent: value.id } },
  };
}

export const calendarScopesForConsent = () => [...calendarScopes];

const calendarKey = () => Buffer.from(process.env.GOOGLE_CALENDAR_TOKEN_KEY ?? '', 'hex');
export const encryptCalendarToken = (token: string, owner: string) => seal(token, `calendar:${owner}`, calendarKey());
export const decryptCalendarToken = (token: string, owner: string) => unseal(token, `calendar:${owner}`, calendarKey());
export const calendarEventId = (ownerId: string, applicationId: string) =>
  createHash('sha256').update(JSON.stringify([ownerId, applicationId])).digest('hex');

async function tokenRequest(parameters: Record<string, string>, fetcher: typeof fetch) {
  const response = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8_000),
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CALENDAR_CLIENT_ID!, client_secret: process.env.GOOGLE_CALENDAR_CLIENT_SECRET!,
      ...parameters,
    }),
  });
  if (!response.ok) throw Error('Calendar authorization failed');
  return z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1).optional(), scope: z.string().optional() })
    .parse(await response.json());
}

export async function exchangeCalendarCode(code: string, verifier: string, fetcher: typeof fetch = fetch) {
  const token = await tokenRequest({ code, code_verifier: verifier, grant_type: 'authorization_code',
    redirect_uri: process.env.GOOGLE_CALENDAR_REDIRECT_URI! }, fetcher);
  if (!token.refresh_token || !calendarScopes.every(scope => token.scope?.split(' ').includes(scope))) {
    throw Error('Missing Calendar event consent or offline access');
  }
  return token.refresh_token;
}

export async function refreshCalendarToken(refreshToken: string, fetcher: typeof fetch = fetch) {
  return (await tokenRequest({ refresh_token: refreshToken, grant_type: 'refresh_token' }, fetcher)).access_token;
}

export async function revokeCalendarToken(refreshToken: string, fetcher: typeof fetch = fetch) {
  const response = await fetcher('https://oauth2.googleapis.com/revoke', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8_000),
    body: new URLSearchParams({ token: refreshToken }),
  });
  return response.ok;
}

const baseUrl = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';
const remoteEvent = z.object({
  id: z.string(), extendedProperties: z.object({ private: z.object({ careerpilotEvent: z.string() }) }),
});
const eventUrl = (id: string) => `${baseUrl}/${encodeURIComponent(id)}`;

function calendarRequest(token: string, method: string, url: string, fetcher: typeof fetch, body?: object) {
  return fetcher(method === 'GET' ? url : `${url}?sendUpdates=none`, {
    method, redirect: 'error', signal: AbortSignal.timeout(8_000),
    headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) },
    ...(body && { body: JSON.stringify(body) }),
  });
}

async function verifyEvent(response: Response, id: string) {
  if (!response.ok) throw Error('Calendar event request failed');
  const event = remoteEvent.parse(await response.json());
  if (event.id !== id || event.extendedProperties.private.careerpilotEvent !== id) throw Error('Calendar event ownership could not be verified');
}

export async function saveCalendarEvent(token: string, payload: ReturnType<typeof calendarEvent>, fetcher: typeof fetch = fetch) {
  const response = await calendarRequest(token, 'POST', baseUrl, fetcher, payload);
  if (response.status !== 409) return verifyEvent(response, payload.id);
  const { id, ...updates } = payload;
  const url = eventUrl(id);
  await verifyEvent(await calendarRequest(token, 'GET', url, fetcher), id);
  await verifyEvent(await calendarRequest(token, 'PATCH', url, fetcher, updates), id);
}

export async function cancelCalendarEvent(token: string, id: string, fetcher: typeof fetch = fetch) {
  const url = eventUrl(id);
  const existing = await calendarRequest(token, 'GET', url, fetcher);
  if ([404, 410].includes(existing.status)) return;
  await verifyEvent(existing, id);
  const response = await calendarRequest(token, 'DELETE', url, fetcher);
  if (!response.ok && ![404, 410].includes(response.status)) throw Error('Calendar cancellation failed');
}
