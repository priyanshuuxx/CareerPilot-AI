import { readFile } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { chromium } from '@playwright/test';

import { assist, destination } from './assist-form.mjs';

async function main() {
  const [file, permittedOrigin] = process.argv.slice(2);
  if (!file || !permittedOrigin) throw new Error('Usage: node scripts/assist-application.mjs <plan.json> <permitted-origin>');
  const plan = JSON.parse(await readFile(file, 'utf8'));
  destination(plan, permittedOrigin);
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  let browser;
  try {
    const consent = await terminal.question(`Type AUTHORIZE to open ${permittedOrigin} and fill recognized fields without submitting: `);
    if (consent !== 'AUTHORIZE') return;
    browser = await chromium.launch({ headless: false, channel: process.env.PLAYWRIGHT_CHROME_CHANNEL || undefined });
    const page = await browser.newPage({ serviceWorkers: 'block' });
    const result = await assist(page, plan, permittedOrigin);
    process.stdout.write(`${result.reason}\nFields filled: ${result.filled.join(', ') || 'none'}\n`);
    await terminal.question('Press Enter to close the assisted preview.');
  } finally {
    terminal.close();
    await browser?.close();
  }
}

main().catch(error => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
