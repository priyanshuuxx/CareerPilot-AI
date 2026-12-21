import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('resume onboarding at the saved step across reload', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  await page.screenshot({ path: info.outputPath('mobile-landing.png') });
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Onboarding Fixture');
  await page.getByLabel('Email', { exact: true }).fill(`onboarding-${randomUUID()}@example.test`);
  await page.getByLabel('Password').fill('Synthetic-passphrase-1234');
  await page.getByRole('button', { name: 'Register', exact: true }).click();
  try {
    await page.getByLabel('Degree', { exact: true }).fill('BSc Computer Science');
    await page.getByRole('button', { name: 'Next profile step' }).click();
    await expect(page.getByText(/Step 2 of 3/)).toBeVisible();
    await page.reload();
    await expect(page.getByText(/Step 2 of 3/)).toBeVisible();
    await page.getByLabel('Skills, comma-separated').fill('React, Node.js');
    await page.getByRole('button', { name: 'Next profile step' }).click();
    await expect(page.getByText(/Step 3 of 3/)).toBeVisible();
    await page.getByRole('button', { name: 'Save profile', exact: true }).click();
    await expect(page.getByText('Profile saved.')).toBeVisible();
    await page.getByLabel('Go to page').selectOption('Career twin');
    await expect(page.getByText('BSc Computer Science', { exact: true })).toBeVisible();
    await expect(page.getByText('React, Node.js', { exact: true })).toBeVisible();
  } finally {
    await page.request.delete('/api/account', { headers: { Origin: new URL(page.url()).origin } });
  }
});
