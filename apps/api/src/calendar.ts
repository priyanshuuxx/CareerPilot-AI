type CalendarItem = { id: string; title: string; company: string; startsAt: Date; url?: string | null };

const escapeIcs = (value: string) => value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const utc = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

export function renderCareerIcs(items: CalendarItem[], now = new Date()) {
  const events = items.map(item => [
    'BEGIN:VEVENT', `UID:${escapeIcs(item.id)}@careerpilot`, `DTSTAMP:${utc(now)}`, `DTSTART:${utc(item.startsAt)}`,
    `SUMMARY:${escapeIcs(`${item.title} at ${item.company}`)}`, `DESCRIPTION:${escapeIcs(item.url ?? 'CareerPilot interview preparation')}`, 'END:VEVENT',
  ].join('\r\n')).join('\r\n');
  return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//CareerPilot AI//Career Calendar//EN\r\n${events}${events ? '\r\n' : ''}END:VCALENDAR\r\n`;
}
