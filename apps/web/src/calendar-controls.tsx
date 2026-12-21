import type { FormEvent } from 'react';

type CalendarProps = {
  api: <T>(path: string, method?: string, body?: unknown) => Promise<T>;
  busy: boolean;
  perform: (action: () => Promise<void>) => Promise<void>;
  setNotice: (notice: string) => void;
};

export type CalendarStatus = { available: boolean; connected: boolean };

export function CalendarConnection({ api, busy, perform, setNotice, demo, status, refresh }: CalendarProps & {
  demo: boolean;
  status?: CalendarStatus;
  refresh: () => Promise<void>;
}) {
  return <>
    <h2>Google Calendar</h2>
    {status?.connected ? <>
      <p>Manage private interview entries from Applications. Disconnecting keeps existing events in Google Calendar.</p>
      <button className="secondary" disabled={busy} onClick={() => {
        if (!window.confirm('Disconnect Google Calendar? Existing interview entries will remain in your calendar.')) return;
        void perform(async () => {
          const result = await api<{ revoked: boolean }>('/calendar', 'DELETE');
          await refresh();
          setNotice(result.revoked ? 'Google Calendar disconnected and access revoked.'
            : 'Google Calendar disconnected locally. Review CareerPilot access in your Google account.');
        });
      }}>Disconnect Google Calendar</button>
    </> : status?.available ? <>
      <p>Connect your Google account to save private interview events to your primary calendar.</p>
      <button className="primary" disabled={busy} onClick={() => void perform(async () => {
        const result = await api<{ url: string }>('/calendar/connect', 'POST');
        window.location.assign(result.url);
      })}>Connect Google Calendar</button>
    </> : <p>{demo ? 'Google Calendar is disabled in this synthetic workspace.'
      : 'The server operator can configure Google OAuth to enable Calendar.'}</p>}
  </>;
}

export function InterviewCalendar({ api, busy, perform, setNotice, applicationId, scheduled }: CalendarProps & {
  applicationId: string;
  scheduled: boolean;
}) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const path = `/applications/${applicationId}/calendar`;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = event.currentTarget.elements.namedItem('startsAt') as HTMLInputElement;
    const date = new Date(input.value);
    const duration = Number(new FormData(event.currentTarget).get('duration'));
    void perform(async () => {
      if (!Number.isFinite(date.getTime())) throw Error('Enter a valid interview date and time.');
      // Browsers normalize nonexistent local times during DST transitions.
      const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
      if (local !== input.value) throw Error('This local time does not exist. Choose a different interview time.');
      if (!window.confirm('Save this private interview event to your primary Google Calendar?')) return;
      await api(path, 'PUT', { startsAt: date.toISOString(), endsAt: new Date(date.getTime() + duration * 60_000).toISOString(), timeZone });
      setNotice('Google Calendar confirmed the interview event.');
    });
  }
  return <details>
    <summary>Google Calendar interview event</summary>
    {scheduled && <form className="form" onSubmit={submit}>
      <label>Interview date and time ({timeZone})<input type="datetime-local" name="startsAt" required /></label>
      <label>Duration (minutes)<input type="number" name="duration" min={5} max={480} defaultValue={60} required /></label>
      <button className="secondary" disabled={busy}>Save or update calendar event</button>
    </form>}
    <button className="secondary" disabled={busy} onClick={() => {
      if (!window.confirm('Remove the CareerPilot interview event from your Google Calendar?')) return;
      void perform(async () => {
        await api(path, 'DELETE');
        setNotice('No CareerPilot interview event remains on this calendar.');
      });
    }}>Remove calendar event</button>
  </details>;
}
