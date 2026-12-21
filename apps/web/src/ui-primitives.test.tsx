// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button, Card } from './ui-primitives';
import { Activity, NotificationsPanel, type Api } from './workspace-tools';
import { pageFromUrl } from './ui';
import { waitFor } from '@testing-library/react';

describe('accessible workspace primitives', () => {
  it('resolves encoded query and hash deep links case-insensitively', () => {
    expect(pageFromUrl('http://localhost/?page=Saved%20jobs')).toBe('Saved jobs');
    expect(pageFromUrl('http://localhost/#activity-replay')).toBe('Activity replay');
    expect(pageFromUrl('http://localhost/?page=unknown#EMAIL-WORKSPACE')).toBe('Email workspace');
    expect(pageFromUrl('http://localhost/?page=unknown')).toBe('Overview');
  });
  it('renders a named button and handles keyboard activation', async () => {
    const user = userEvent.setup();
    let count = 0;
    render(<Button onClick={() => { count++; }}>Save profile</Button>);
    await user.tab();
    await user.keyboard('{Enter}');
    expect(count).toBe(1);
    expect(screen.getByRole('button', { name: 'Save profile' })).toHaveFocus();
  });

  it('renders card content with semantic heading', () => {
    render(<Card><h2>Career intelligence</h2><p>Evidence-backed recommendations</p></Card>);
    expect(screen.getByRole('heading', { name: 'Career intelligence' })).toBeVisible();
  });

  it('exposes replay loading, filtering, and refresh feedback', async () => {
    const api = async <T,>(): Promise<T> => [
      { id: '1', step: 'eligibility', outcome: 'eligible', createdAt: new Date().toISOString(), detail: { source: 'fixture' } },
      { id: '2', step: 'company_check', outcome: 'matched', createdAt: new Date().toISOString(), detail: { source: 'fixture' } },
    ] as T;
    render(<Activity api={api as Api} perform={async action => action()} busy={false} />);
    expect(screen.getByRole('status', { name: 'Loading activity replay' })).toBeVisible();
    await waitFor(() => expect(screen.getByText(/Eligibility · Eligible/)).toBeVisible());
    await userEvent.setup().selectOptions(screen.getByLabelText('Activity type'), 'company_check');
    expect(screen.getByText(/Company check · Matched/)).toBeVisible();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Refresh replay' }));
    expect(screen.getByRole('status')).toHaveTextContent('Activity replay refreshed.');
  });

  it('renders owner-scoped live activity events and closes the stream on unmount', async () => {
    class FixtureEventSource {
      static latest?: FixtureEventSource;
      onmessage?: (event: MessageEvent<string>) => void;
      onerror?: () => void;
      closed = false;
      constructor() { FixtureEventSource.latest = this; }
      close() { this.closed = true; }
    }
    const previous = globalThis.EventSource;
    Object.defineProperty(globalThis, 'EventSource', { configurable: true, value: FixtureEventSource });
    const api = async <T,>(path: string): Promise<T> => (path === '/activity' ? [] : []) as T;
    const view = render(<Activity api={api as Api} perform={async action => action()} busy={false} />);
    await waitFor(() => expect(FixtureEventSource.latest).toBeDefined());
    FixtureEventSource.latest?.onmessage?.({ data: JSON.stringify({ type: 'decision', createdAt: new Date().toISOString(), data: { owner: 'fixture' } }) } as MessageEvent<string>);
    expect(await screen.findByText('Decision', { exact: true })).toBeVisible();
    view.unmount();
    expect(FixtureEventSource.latest?.closed).toBe(true);
    Object.defineProperty(globalThis, 'EventSource', { configurable: true, value: previous });
  });

  it('exposes notification loading, empty and mark-read states', async () => {
    const calls: string[] = [];
    const api = async <T,>(path: string): Promise<T> => {
      calls.push(path);
      return (path === '/notifications' ? [{ id: 'n1', title: 'Reply detected', message: 'Synthetic reply', createdAt: new Date().toISOString() }] : undefined) as T;
    };
    render(<NotificationsPanel api={api as Api} perform={async action => action()} busy={false} />);
    expect(screen.getByRole('status', { name: 'Loading notifications' })).toBeVisible();
    await waitFor(() => expect(screen.getByText('Reply detected')).toBeVisible());
    await userEvent.setup().click(screen.getByRole('button', { name: 'Mark read' }));
    await waitFor(() => expect(calls).toContain('/notifications/n1/read'));
  });
});
