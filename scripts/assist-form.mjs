const labels = {
  name: /^(full name|name)$/i,
  email: /^(email|email address)$/i,
  message: /^(cover letter|application message)$/i,
};

export function destination(plan, allowedOrigin) {
  const url = new URL(plan.url);
  const local = url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !local) || url.username || url.password || url.origin !== allowedOrigin) {
    throw new Error('The destination must match the expressly permitted HTTPS origin.');
  }
  return url;
}

export async function assist(page, plan, allowedOrigin) {
  const url = destination(plan, allowedOrigin);
  if (!plan.fields || !Object.keys(plan.fields).every(key => key in labels)
    || !Object.values(plan.fields).every(value => typeof value === 'string' && value.length <= 12000)) {
    throw new Error('Invalid assisted application plan.');
  }
  await page.route('**/*', async route => {
    const request = route.request();
    // Keep credentials and candidate data inside the explicitly permitted origin.
    if (new URL(request.url()).origin !== url.origin) {
      await route.abort();
      return;
    }
    // The helper opens a form and fills recognized text fields. Block writes,
    // including form autosaves, for the lifetime of this isolated tab.
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) {
      await route.abort();
      return;
    }
    await route.continue();
  });
  await page.routeWebSocket('**/*', socket => socket.close());
  await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 15000 });
  if (new URL(page.url()).origin !== url.origin) throw new Error('Unexpected destination change.');
  const challenge = page.locator('iframe[title*="captcha" i], [data-sitekey], input[type=password], input[type=file], input[type=checkbox], input[type=radio], [name*="captcha" i], [name*="legal" i], [name*="consent" i], [name*="terms" i]');
  const sensitiveLabel = page.getByLabel(/captcha|social security|tax|passport|legal declaration|terms|consent|authorization/i);
  if (await challenge.count() || await sensitiveLabel.count()) {
    return { filled: [], reason: 'Authentication, sensitive fields, or a verification challenge requires manual handoff.' };
  }

  const visibleFields = page.locator('input:visible, textarea:visible, select:visible');
  if (await visibleFields.count() > 70) return { filled: [], reason: 'This form requires manual review.' };
  const filled = [];
  for (const [field, pattern] of Object.entries(labels)) {
    const value = plan.fields[field];
    const target = page.getByLabel(pattern);
    if (!value || await target.count() !== 1 || !(await target.isVisible()) || !(await target.isEditable())) continue;
    const safe = await target.evaluate(element => {
      if (element instanceof HTMLTextAreaElement) return !element.readOnly;
      return element instanceof HTMLInputElement && ['text', 'email', 'search'].includes(element.type) && !element.readOnly;
    });
    if (!safe || new URL(page.url()).origin !== url.origin) continue;
    await target.fill(value, { timeout: 3000 });
    filled.push(field);
  }
  return { filled, reason: 'Review the fields here and complete the application yourself on the official site.' };
}

