// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button, Card } from './ui-primitives';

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
});
