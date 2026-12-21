import { expect, test } from '@playwright/test';
import { assist, destination } from '../../scripts/assist-form.mjs';
import { createServer } from 'node:http';

test('authorized browser preview fills only named text fields and blocks writes', async ({ page }) => {
  let writes = 0;
  const server = createServer((request, response) => {
    if (request.method === 'POST') writes++;
    response.setHeader('Content-Type', 'text/html');
    response.end('<form action="/submit" method="post"><label>Full name<input name="name"></label><label>Email<input type="email"></label><label>Legal consent<input type="checkbox"></label><button>Submit</button></form>');
  });
  await new Promise<void>(resolve => { server.listen(0, '127.0.0.1', resolve); });
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Loopback fixture unavailable');
  try {
    const origin = `http://127.0.0.1:${address.port}`;
    const plan = { url: origin, fields: { name: 'Synthetic Name', email: 'demo@example.test', message: 'Draft' } };
    expect(() => destination(plan, 'https://other.example')).toThrow();
    const result = await assist(page, plan, origin);
    expect(result.filled).toEqual([]);
    expect(result.reason).toMatch(/sensitive fields/);
    await expect(page.getByLabel('Full name')).toHaveValue('');
    await expect(page.getByLabel('Legal consent')).not.toBeChecked();
    const interception = page.waitForEvent('requestfailed', request => request.method() === 'POST');
    await page.getByRole('button', { name: 'Submit' }).click();
    await interception;
    expect(writes).toBe(0);
  } finally { await new Promise<void>(resolve => { server.close(() => resolve()); }); }
});
