import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { makeTestPdf } from '../../apps/api/src/test-pdf';

test('competition features share one persistent synthetic workspace', async ({ page }) => {
  // The synthetic workspace intentionally exercises the full lifecycle and its
  // cascading account cleanup can exceed Playwright's 30s default on slower
  // local PostgreSQL volumes. Keep the assertion strict while allowing teardown
  // to finish instead of reporting a false product failure.
  test.setTimeout(120_000);
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore a synthetic demo' }).click();
  const nav = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
  try {
    await page.getByRole('button', { name: 'Compare job evidence' }).click();
    await expect(page.getByRole('status')).toHaveText(/Compared 3 synthetic listings/);
    const tern = page.getByRole('article').filter({ hasText: 'Frontend Engineering Intern' });
    const mica = page.getByRole('article').filter({ hasText: 'Platform Engineering Intern' });
    const fee = page.getByRole('article').filter({ hasText: 'Junior Web Developer' });
    await expect(tern.getByText('Potentially eligible', { exact: true })).toBeVisible();
    await expect(mica.getByText('Ineligible', { exact: true })).toBeVisible();
    await expect(mica.getByRole('button', { name: 'Prepare draft' })).toBeDisabled();
    await expect(fee.getByText(/Draft preparation blocked. Listing requests a payment/)).toBeVisible();
    await expect(fee.getByRole('button', { name: 'Prepare draft' })).toBeDisabled();
    await nav('Company checks');
    await page.getByLabel('Company listing').selectOption({ label: 'Tern Systems · Frontend Engineering Intern' });
    await page.getByRole('button', { name: 'Check company registry' }).click();
    await expect(page.getByText('Entity name matched · Synthetic fixture')).toBeVisible();
    await nav('Recruiters');
    await page.getByLabel('Listing to inspect').selectOption({ label: 'Frontend Engineering Intern · Tern Systems' });
    await page.getByRole('button', { name: 'Find published addresses' }).click();
    await page.getByLabel('Search contacts').fill('tern');
    await expect(page.getByRole('heading', { name: /hiring@tern/ })).toBeVisible();
    await page.getByLabel('Contact notes').fill('Synthetic provenance reviewed.');
    await page.getByRole('button', { name: 'Update contact' }).click();
    await expect(page.getByText('Contact updated.')).toBeVisible();

    await nav('Discover jobs');
    await page.getByText('Import listings from CSV', { exact: true }).click();
    await page.getByLabel('Listing CSV').setInputFiles({ name: 'jobs.csv', mimeType: 'text/csv',
      buffer: Buffer.from('title,company,description\nCSV QA Fixture,Test Firm,Required skills: React and TypeScript.') });
    await page.getByRole('button', { name: 'Import CSV' }).click();
    await expect(page.getByRole('heading', { name: 'CSV QA Fixture' })).toBeVisible();
    const job = page.getByRole('article').filter({ hasText: 'Frontend Engineering Intern' });
    await job.getByRole('button', { name: 'Analyze' }).click();
    await expect(job.locator('.analysis')).toBeVisible();
    await expect(job.locator('.analysis')).toBeFocused();
    await job.getByText('Decision timeline and insights').click();
    await job.getByRole('button', { name: 'Simulate eligibility insight' }).click();
    await expect(job.getByText('Synthetic eligibility explanation')).toBeVisible();
    await job.getByRole('button', { name: 'Practice interview' }).click();
    await expect(job.locator('details[id^="interview-result-"]')).toBeFocused();
    await job.getByLabel('Practice answer').fill('On a class project I built a React interface and learned how to manage component state.');
    await job.getByRole('button', { name: 'Review practice answer' }).click();
    await expect(job.getByText(/Own contribution · Evidence cue found/)).toBeVisible();
    await job.getByRole('button', { name: 'Load decision timeline' }).click();
    await expect(job.getByText(/Company verification · Entity name matched/)).toBeVisible();
    await job.getByRole('button', { name: 'Prepare draft' }).click();
    await page.getByLabel('Tracker view').selectOption('board');
    await expect(page.getByLabel('Application Kanban')).toBeVisible();
    await page.getByLabel('Search applications').fill('Frontend');
    await page.getByLabel('Sort applications').selectOption('score');
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Approve draft' }).click();
    await page.getByRole('button', { name: 'Run quality dry run' }).click();
    await expect(page.getByLabel('Quality checks')).toBeVisible();
    await page.getByRole('button', { name: 'Prepare browser handoff' }).click();
    await expect(page.getByRole('heading', { name: 'Synthetic handoff preview' })).toBeVisible();
    await page.getByRole('button', { name: 'Simulate submission' }).click();
    await page.getByRole('button', { name: 'Simulate recruiter reply' }).click();
    await page.getByText('Tracking details', { exact: true }).click();
    await page.getByLabel('Record an outcome').selectOption('interview_scheduled');
    await page.getByLabel('Follow-up date').fill('2030-01-01');
    await page.getByRole('button', { name: 'Save tracking details' }).click();
    await expect(page.getByRole('article').locator('.badge').getByText('Interview scheduled', { exact: true })).toBeVisible();
    await page.getByLabel('Status filter').selectOption('interview_scheduled');
    const lifecycleOptions = await page.getByLabel('Status filter').locator('option').allTextContents();
    expect(lifecycleOptions).toEqual(expect.arrayContaining([
      'Discovered', 'Eligible', 'Ready', 'Awaiting approval', 'Applied', 'Replied',
      'Assessment', 'Shortlisted', 'Interview scheduled', 'Offer received', 'Rejected', 'Withdrawn', 'Blocked',
    ]));
    await page.getByRole('button', { name: 'Prepare follow-up draft' }).click();
    await expect(page.getByLabel('Follow-up draft')).toHaveValue(/following up/);
    const card = page.getByRole('article').filter({ hasText: 'Frontend Engineering Intern' }).locator('..');
    page.once('dialog', dialog => dialog.accept());
    await card.dragTo(page.getByRole('region', { name: 'Offer', exact: true }));
    await page.getByLabel('Status filter').selectOption('');
    await expect(page.getByRole('region', { name: 'Offer', exact: true }).locator('.badge').getByText('Offer received', { exact: true })).toBeVisible();

    await nav('Resumes');
    await page.getByLabel('Resume PDF').setInputFiles({ name: 'synthetic.pdf', mimeType: 'application/pdf', buffer: makeTestPdf() });
    await page.getByRole('button', { name: 'Upload and extract text' }).click();
    await page.getByText('Resume optimization studio', { exact: true }).click();
    await page.getByLabel('Target listing').selectOption({ label: 'Frontend Engineering Intern · Tern Systems' });
    await page.getByRole('button', { name: 'Create optimization review' }).click();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Approve resume review' }).click();
    await expect(page.getByRole('heading', { name: /Reviewed and approved/ })).toBeVisible();
    const exported = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Download approved cover letter PDF' }).click();
    expect((await exported).suggestedFilename()).toBe('careerpilot-cover-letter.pdf');
    await nav('Email workspace');
    await expect(page.getByText(/Synthetic recruiter correspondence/)).toBeVisible();
    await page.getByLabel('Search tracked correspondence').fill('Tern Systems');
    await expect(page.getByRole('heading', { name: /Frontend Engineering Intern · Tern Systems/ })).toBeVisible();
    await page.getByRole('button', { name: 'Refresh email workspace' }).click();
    await expect(page.getByRole('status')).toContainText('Email workspace refreshed.');

    await nav('Intelligence');
    const graph = page.getByLabel('Skill nodes');
    await graph.getByRole('button', { name: 'React', exact: true }).click();
    await page.getByLabel('Role nodes').getByRole('button', { name: /Frontend Engineering Intern/ }).click();
    await expect(page.getByLabel('Evidence connections').getByText(/React → Required skills/)).toBeVisible();
    await page.getByRole('button', { name: 'Practice interview for this role' }).click();
    await expect(page.getByRole('heading', { name: 'Discover jobs' })).toBeVisible();
    await expect(page.getByText('Interview practice', { exact: true })).toBeVisible();
    await nav('Intelligence');
    await nav('Analytics');
    await page.getByLabel('Activity period').selectOption('7');
    await page.getByRole('button', { name: 'Impact activity chart' }).click();
    await expect(page.getByText(/records created/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Recorded impact and learning' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Evidence-based learning roadmap' })).toBeVisible();
    await nav('Activity replay');
    await page.getByRole('button', { name: 'Load recent executions' }).click();
    await page.getByRole('button', { name: /View replay for Eligibility · Completed/ }).first().click();
    await expect(page.getByText('No tool calls were recorded for this execution.')).toBeVisible();
    await page.getByLabel('Activity type').selectOption('resume_review');
    await expect(page.getByText(/Resume review · Awaiting candidate review/)).toBeVisible();
    await nav('Career twin');
    await page.getByRole('button', { name: 'Edit candidate profile' }).click();
    await expect(page.getByRole('button', { name: 'Save profile' })).toBeVisible();
    await page.getByRole('button', { name: 'Use dark theme' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.getByRole('button', { name: 'Use light theme' }).click();
    await page.getByRole('button', { name: 'Collapse sidebar' }).click();
    await page.getByRole('button', { name: 'Expand sidebar' }).click();
    await nav('Integrations');
    await page.getByRole('button', { name: 'Check provider configuration' }).click();
    await expect(page.getByText(/Configure OPENAI_API_KEY and OPENAI_MODEL/)).toBeVisible();
  } finally {
    // The workflow itself exercises account deletion. Avoid issuing a second
    // stale-session delete after that irreversible action has succeeded.
    if (!page.isClosed() && !await page.getByRole('heading', { name: 'Sign in to CareerPilot' }).count()) {
      await page.request.delete('/api/account', { headers: { Origin: new URL(page.url()).origin }, timeout: 10_000 }).catch(() => undefined);
    }
  }
});

test('inspect all implemented Chrome pages at desktop and mobile widths', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Sign in to CareerPilot' })).toBeVisible();
  await page.getByRole('button', { name: 'Create an account' }).click();
  await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to sign in' }).click();
  await page.getByRole('button', { name: 'Explore a synthetic demo' }).click();
  const labels = ['Overview', 'Discover jobs', 'Saved jobs', 'Applications', 'Intelligence', 'Analytics', 'Resumes',
    'Automation', 'Email workspace', 'Integrations', 'Company checks', 'Recruiters', 'Activity replay', 'Career twin', 'Profile'];
  test.setTimeout(60000);
  const failures = [];
  try {
    for (const theme of ['light', 'dark']) {
      await page.getByRole('navigation').getByRole('button', { name: 'Profile', exact: true }).click();
      const themeControl = page.getByRole('button', { name: theme === 'dark' ? 'Use dark theme' : 'Use light theme' });
      if (await themeControl.count()) await themeControl.click();
      for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      for (const name of labels) {
        await page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
        await expect(page.getByRole('heading', { name, exact: true }).first()).toBeVisible();
        const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
        const violations = scan.violations.map(item => ({ id: item.id, selectors: item.nodes.map(node => node.target) }));
        if (violations.length) failures.push({ width, name, theme, violations });
        if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) failures.push({ width, name, theme, problem: 'document horizontal overflow' });
        await page.screenshot({ path: info.outputPath(`${theme}-${width}-${name.replace(/ /g, '-').toLowerCase()}.png`) });
      }
    }
    }
    expect(failures).toEqual([]);
  } finally { await page.request.delete('/api/account', { headers: { Origin: new URL(page.url()).origin } }); }
});

test('workspace controls persist across reloads and show honest empty states', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Explore a synthetic demo' }).click();
  const selectPage = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
  try {
    await selectPage('Recruiters');
    await page.getByLabel('Email', { exact: true }).fill('candidate-provided@example.test');
    await page.getByLabel('Company', { exact: true }).fill('Example Recruiting');
    await page.getByLabel('Source description').fill('Candidate-provided official recruitment post');
    await page.getByRole('button', { name: 'Save contact' }).click();
    await expect(page.getByText('Contact saved with candidate-provided provenance.')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: /candidate-provided@example.test/ })).toBeVisible();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Remove contact' }).click();
    await expect(page.getByText('No matching contacts.')).toBeVisible();

    await selectPage('Profile');
    await page.getByRole('button', { name: 'Preferences', exact: true }).click();
    await page.getByLabel('Preferred roles').fill('Frontend Engineering');
    await page.getByLabel('Daily Gmail application limit').fill('2');
    await page.getByLabel('Block unpaid roles').uncheck();
    await page.getByRole('button', { name: 'Save profile' }).click();
    await expect(page.getByText('Profile saved.')).toBeVisible();
    await page.reload();
    await page.getByRole('button', { name: 'Preferences', exact: true }).click();
    await expect(page.getByLabel('Daily Gmail application limit')).toHaveValue('2');
    await expect(page.getByLabel('Block unpaid roles')).not.toBeChecked();
    const exported = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export workspace data' }).click();
    expect((await exported).suggestedFilename()).toBe('careerpilot-export.json');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByLabel('Go to page').selectOption('Saved jobs');
    await expect(page.getByRole('heading', { name: 'Saved jobs', exact: true })).toBeVisible();
    await page.goto('/?page=Saved%20jobs');
    await expect(page.getByRole('heading', { name: 'Saved jobs', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Saved jobs', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Profile', exact: true })).toBeVisible();
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Delete account' }).click();
    await expect(page.getByRole('heading', { name: 'Sign in to CareerPilot' })).toBeVisible();
  } finally { await page.request.delete('/api/account', { headers: { Origin: new URL(page.url()).origin } }); }
});

test('deep links, lifecycle filters, and accessible empty states remain usable', async ({ page }) => {
  await page.goto('/?page=Saved%20jobs');
  await page.getByRole('button', { name: 'Explore a synthetic demo' }).click();
  await expect(page.getByRole('heading', { name: 'Saved jobs', exact: true })).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Applications', exact: true }).click();
  const statuses = await page.getByLabel('Status filter').locator('option').allTextContents();
  expect(statuses).toEqual(expect.arrayContaining(['Discovered', 'Eligible', 'Ready', 'Applied', 'Replied', 'Assessment', 'Shortlisted', 'Interview scheduled', 'Offer received', 'Rejected', 'Withdrawn', 'Blocked']));
  await page.getByRole('navigation').getByRole('button', { name: 'Email workspace', exact: true }).click();
  await expect(page.getByRole('status', { name: 'Loading tracked correspondence' }).or(page.getByRole('status'))).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Company checks', exact: true }).click();
  await expect(page.getByLabel('Company listing')).toBeVisible();
  await page.getByRole('navigation').getByRole('button', { name: 'Profile', exact: true }).click();
  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeVisible();
  await page.getByRole('button', { name: 'Expand sidebar' }).click();
});
