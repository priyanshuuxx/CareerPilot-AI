import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { makeTestPdf } from '../../apps/api/src/test-pdf';

test('demo application workflow and accessibility on desktop and mobile', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore a synthetic demo' }).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  try {
    const frontend = await page.evaluate(() => {
      const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
      return { domContentLoadedMs: navigation.domContentLoadedEventEnd, loadMs: navigation.loadEventEnd };
    });
    await testInfo.attach('local-navigation', { body: JSON.stringify(frontend), contentType: 'application/json' });
    console.log('Local browser navigation', frontend);

    await page.getByRole('button', { name: 'Profile', exact: true }).click();
    await page.getByRole('button', { name: 'Experience', exact: true }).click();
    await page.getByLabel('Projects', { exact: true }).fill('Synthetic portfolio project');
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile saved.')).toBeVisible();
    await page.getByRole('button', { name: 'Overview', exact: true }).click();
    const job = page.getByRole('article').filter({ hasText: 'Frontend Engineering Intern' });
    await job.getByRole('button', { name: 'Analyze' }).click();
    await expect(job.getByText('Potentially eligible')).toBeVisible();
    await job.getByRole('button', { name: 'Practice interview' }).click();
    await expect(job.getByText('Interview practice')).toBeVisible();
    await job.getByRole('button', { name: 'Save job', exact: true }).click();
    await page.getByRole('button', { name: 'Saved jobs', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Frontend Engineering Intern' })).toBeVisible();
    await job.getByRole('button', { name: 'Prepare draft' }).click();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Approve draft' }).click();
    await page.getByRole('button', { name: 'Simulate submission' }).click();
    await page.getByRole('button', { name: 'Simulate recruiter reply' }).click();
    await expect(page.getByRole('article').getByText('Simulated reply', { exact: true })).toBeVisible();

    const exported = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export CSV' }).click();
    expect((await exported).suggestedFilename()).toBe('careerpilot-applications.csv');
    await page.getByRole('button', { name: 'Analytics', exact: true }).click();
    await expect(page.getByRole('table')).toBeVisible();
    await page.getByRole('button', { name: 'Intelligence', exact: true }).click();
    await page.getByLabel('Skill nodes').getByRole('button', { name: 'React', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Frontend Engineering Intern/ })).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole('button', { name: 'Discover jobs', exact: true }).click();
    await page.getByRole('button', { name: 'Import a job', exact: true }).click();
    await page.getByLabel('Title', { exact: true }).fill('Mobile QA Role');
    await page.getByLabel('Company', { exact: true }).fill('Demo QA');
    await page.getByLabel('Job description', { exact: true }).fill('Required skills: React and TypeScript. No registration fee.');
    await page.getByRole('button', { name: 'Import listing' }).click();
    await page.getByLabel('Search jobs').fill('Mobile QA Role');
    await expect(page.getByRole('heading', { name: 'Mobile QA Role' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(scan.violations.map(({ id, nodes }) => ({ id, targets: nodes.map(node => node.target) }))).toEqual([]);
  } finally {
    await page.request.delete('/api/account', { headers: { Origin: new URL(page.url()).origin } });
  }
});

test('PDF version review, keyword evidence, and optional schedule controls', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore a synthetic demo' }).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  try {
    await page.getByRole('button', { name: 'Resumes', exact: true }).click();
    await page.getByLabel('Resume PDF').setInputFiles({ name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: makeTestPdf() });
    await page.getByRole('button', { name: 'Upload and extract text' }).click();
    await page.getByText('synthetic.pdf', { exact: true }).click();
    await expect(page.getByText('Demo Resume React TypeScript', { exact: true })).toBeVisible();
    await page.getByLabel('Compare with listing').selectOption({ label: 'Frontend Engineering Intern · Tern Systems' });
    await page.getByRole('button', { name: 'Compare keywords' }).click();
    await expect(page.getByRole('heading', { name: 'Listing keywords and resume evidence' })).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'TypeScript' }).first()).toContainText('Demo Resume');
    const pdf = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download original' }).click();
    expect((await pdf).suggestedFilename()).toBe('synthetic.pdf');

    await page.getByRole('button', { name: 'Automation', exact: true }).click();
    if (!(await page.getByText('Connect Redis and restart the API to schedule board imports.').count())) {
      await page.getByLabel('Board name').fill('synthetic-board');
      await page.getByLabel('Company name').fill('Synthetic Company');
      await page.getByRole('button', { name: 'Create discovery schedule' }).click();
      await expect(page.getByRole('heading', { name: /Synthetic Company/ })).toBeVisible();
      await page.getByRole('button', { name: 'Pause', exact: true }).click();
      await expect(page.getByText('Paused', { exact: true })).toBeVisible();
      await page.getByLabel('Interval in hours', { exact: true }).fill('12');
      await page.getByRole('button', { name: 'Save interval' }).click();
      await expect(page.getByRole('status')).toContainText('Schedule updated.');
      await page.getByRole('button', { name: 'Preview schedule' }).click();
      await expect(page.getByText(/Dry run · greenhouse\/synthetic-board/)).toBeVisible();
      await page.getByRole('button', { name: 'Resume', exact: true }).click();
      await expect(page.getByText(/Next import/)).toBeVisible();
      await page.getByRole('button', { name: 'Stop schedule' }).click();
      await expect(page.getByText('Stopped', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Run now' })).toBeDisabled();
      await page.getByRole('button', { name: 'Start', exact: true }).click();
      await page.getByRole('button', { name: 'Run now', exact: true }).click();
      await expect(page.getByText('Import queued. Refresh activity to view the result.', { exact: true })).toBeVisible();
      let syntheticDeleted = false;
      await page.route('**/api/automation', async route => {
        if (route.request().method() !== 'GET') return route.continue();
        if (syntheticDeleted) return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
        const now = new Date().toISOString();
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{
          id: 'synthetic-schedule', provider: 'greenhouse', board: 'synthetic-board', company: 'Synthetic Company',
          hours: 12, enabled: true, stopped: false, timezone: 'UTC', localTime: null, prepareDrafts: false,
          nextRun: now, runs: [{ id: 'failed-fixture', status: 'failed', imported: 0, prepared: 0,
            error: 'Synthetic upstream failure', updatedAt: now, createdAt: now }],
        }]) });
      });
      await page.route('**/api/automation/*/retry/failed-fixture', route => route.fulfill({ status: 202, contentType: 'application/json', body: JSON.stringify({ queued: true }) }));
      await page.route('**/api/automation/synthetic-schedule', route => {
        if (route.request().method() === 'DELETE') {
          syntheticDeleted = true;
          return route.fulfill({ status: 204, body: '' });
        }
        return route.continue();
      });
      await page.getByRole('button', { name: 'Refresh activity' }).click();
      await expect(page.getByText(/Next import/)).toBeVisible();
      await page.getByRole('button', { name: 'Retry failed run' }).click();
      await expect(page.getByText('Retry queued. Refresh activity to view the attempt.', { exact: true })).toBeVisible();

      page.once('dialog', dialog => dialog.accept());
      await page.getByRole('button', { name: 'Delete schedule' }).click();
      await expect(page.getByText('No schedules have been created.')).toBeVisible();
    } else {
      await expect(page.getByText('Connect Redis and restart the API to schedule board imports.')).toBeVisible();
    }
  } finally {
    await page.request.delete('/api/account', { headers: { Origin: new URL(page.url()).origin } });
  }
});

test('one-time recovery code resets the password through the account UI', async ({ page }) => {
  const email = `browser-recovery-${crypto.randomUUID()}@example.test`;
  const oldPassword = 'SyntheticOldPassword';
  const newPassword = 'SyntheticNewPassword';
  await page.goto('/');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Recovery Browser Test');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(oldPassword);
  await page.getByRole('button', { name: 'Register', exact: true }).click();
  try {
    await page.getByLabel('Current password', { exact: true }).fill(oldPassword);
    await page.getByRole('button', { name: 'Generate recovery code' }).click();
    const printed = page.getByRole('status').locator('code');
    await expect(printed).toHaveText(/^[a-f0-9]{64}$/);
    const recoveryCode = await printed.textContent();
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByRole('button', { name: 'Use a recovery code' }).click();
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('New password', { exact: true }).fill(newPassword);
    await page.getByLabel('Recovery code', { exact: true }).fill(recoveryCode ?? '');
    await page.getByRole('button', { name: 'Reset password', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Password updated');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(newPassword);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await page.getByRole('button', { name: 'Automation', exact: true }).click();
    await page.getByRole('button', { name: 'Load approval settings' }).click();
    await page.getByLabel('Draft approval').selectOption('gmail');
    await page.getByRole('button', { name: 'Save approval settings' }).click();
    await expect(page.getByText('Approval settings saved.')).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Load approval settings' }).click();
    await expect(page.getByLabel('Draft approval')).toHaveValue('gmail');
  } finally {
    // Recover a signed-out test account for cleanup if an earlier browser step fails.
    const options = { headers: { Origin: new URL(page.url()).origin } };
    const removed = await page.request.delete('/api/account', options);
    if (!removed.ok()) {
      for (const password of [newPassword, oldPassword]) {
        const signedIn = await page.request.post('/api/auth/login', { ...options, data: { email, password } });
        if (signedIn.ok()) {
          await page.request.delete('/api/account', options);
          break;
        }
      }
    }
  }
});
