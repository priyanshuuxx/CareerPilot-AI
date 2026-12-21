// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { afterEach, expect, it, vi } from 'vitest';
import { CalendarConnection, InterviewCalendar } from './calendar-controls';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('requires confirmation before saving or removing an interview', async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
  const calls: unknown[][] = [];
  const api = async <T,>(...args: unknown[]): Promise<T> => {
    calls.push(args);
    return undefined as T;
  };
  const setNotice = vi.fn();
  render(<InterviewCalendar applicationId="fixture" scheduled api={api} busy={false}
    perform={async action => action()} setNotice={setNotice} />);
  await user.click(screen.getByText('Google Calendar interview event'));
  const start = '2030-01-22T12:30';
  fireEvent.change(screen.getByLabelText(/Interview date and time/), { target: { value: start } });
  const save = screen.getByRole('button', { name: 'Save or update calendar event' });
  await user.click(save);
  expect(calls).toEqual([]);
  await user.click(save);
  const date = new Date(start);
  await waitFor(() => expect(calls).toEqual([['/applications/fixture/calendar', 'PUT', {
    startsAt: date.toISOString(), endsAt: new Date(date.getTime() + 3_600_000).toISOString(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }]]));
  expect(setNotice).toHaveBeenCalledWith('Google Calendar confirmed the interview event.');
  await user.click(screen.getByRole('button', { name: 'Remove calendar event' }));
  expect(confirm).toHaveBeenCalledTimes(3);
  expect(calls[1]).toEqual(['/applications/fixture/calendar', 'DELETE']);
});

it('explains that external Calendar is unavailable in the synthetic demo', () => {
  render(<CalendarConnection demo status={{ available: false, connected: false }} refresh={async () => undefined}
    api={async <T,>() => undefined as T} busy={false} perform={async action => action()} setNotice={vi.fn()} />);
  expect(screen.getByText('Google Calendar is disabled in this synthetic workspace.')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Connect Google Calendar' })).not.toBeInTheDocument();
});
