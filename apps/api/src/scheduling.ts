import { z } from 'zod';

const timezone = z.string().max(70).refine(value => {
  try { new Intl.DateTimeFormat('en', { timeZone: value }); return true; } catch { return false; }
}, 'Choose a valid IANA timezone');

export const scheduling = z.object({
  hours: z.number().int().min(1).max(168),
  timezone: timezone.default('UTC'),
  localTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).nullable().default(null),
  prepareDrafts: z.boolean().default(false),
});

export function nextDiscovery(schedule: z.infer<typeof scheduling>, now = new Date()) {
  if (!schedule.localTime) return new Date(now.getTime() + schedule.hours * 3_600_000);
  const format = new Intl.DateTimeFormat('en-GB', { timeZone: schedule.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  // The tick uses UTC instants. Scan the next 26 hours for a matching local minute,
  // including days with a daylight-saving transition.
  const start = Math.floor(now.getTime() / 60000) * 60000 + 60000;
  for (let minutes = 0; minutes < 26 * 60; minutes++) {
    const candidate = new Date(start + minutes * 60000);
    if (format.format(candidate) === schedule.localTime) return candidate;
  }
  return new Date(start + 24 * 60 * 60000);
}
