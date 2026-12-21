// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button, Card } from './ui-primitives';
import { Activity } from './workspace-tools';
import { waitFor } from '@testing-library/react';

describe('accessible workspace primitives', () => {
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
    const api = async () => [
      { id: '1', step: 'eligibility', outcome: 'eligible', createdAt: new Date().toISOString(), detail: { source: 'fixture' } },
      { id: '2', step: 'company_check', outcome: 'matched', createdAt: new Date().toISOString(), detail: { source: 'fixture' } },
    ];
    render(<Activity api={api} perform={async action => action()} busy={false} />);
    expect(screen.getByRole('status', { name: 'Loading activity replay' })).toBeVisible();
    await waitFor(() => expect(screen.getByText(/Eligibility · Eligible/)).toBeVisible());
    await userEvent.setup().selectOptions(screen.getByLabelText('Activity type'), 'company_check');
    expect(screen.getByText(/Company check · Matched/)).toBeVisible();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Refresh replay' }));
    expect(screen.getByRole('status')).toHaveTextContent('Activity replay refreshed.');
  });
});
