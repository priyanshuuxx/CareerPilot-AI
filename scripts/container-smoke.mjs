const site = new URL(process.env.SMOKE_URL ?? 'http://127.0.0.1:4200');
if (!['127.0.0.1', 'localhost', '[::1]'].includes(site.hostname)) throw Error('Use a local disposable release container.');
const mode = process.argv[2];
const session = process.env.SMOKE_SESSION;
async function api(path, method = 'GET', body, cookie = session) {
  const response = await fetch(new URL(`/api${path}`, site), {
    method, signal: AbortSignal.timeout(7000),
    headers: { ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw Error(`${method} ${path}: HTTP ${response.status}`);
  return response;
}
if (mode === 'create') {
  const root = await fetch(site, { signal: AbortSignal.timeout(5000) });
  if (!root.ok || !(await root.text()).includes('CareerPilot')) throw Error('Built frontend not served');
  await api('/health');
  const registration = await api('/auth/register', 'POST', { name: 'Release Smoke Test',
    email: `release-${crypto.randomUUID()}@example.test`, password: crypto.randomUUID() });
  const setCookie = registration.headers.getSetCookie()[0];
  const cookie = setCookie?.split(';')[0];
  if (!cookie || !/HttpOnly/i.test(setCookie) || !/;\s*Secure/i.test(setCookie)) throw Error('Expected a secure production session cookie');
  try {
    const authenticated = await api('/session', 'GET', undefined, cookie).then(response => response.json());
    if (!authenticated.automation) throw Error('Background discovery unavailable');
    await api('/jobs', 'POST', { title: 'Container Persistence Fixture', company: 'Synthetic test company',
      description: 'Synthetic listing created only for the local restart smoke test.' }, cookie);
    process.stdout.write(cookie);
  } catch (failure) {
    await api('/account', 'DELETE', undefined, cookie).catch(() => {});
    throw failure;
  }
} else if (mode === 'verify' && session) {
  try {
    const jobs = await api('/jobs').then(response => response.json());
    if (!jobs.some(job => job.title === 'Container Persistence Fixture')) throw Error('Persistent fixture is missing after restart');
    if (!(await api('/session').then(response => response.json())).automation) throw Error('Background discovery unavailable after restart');
    console.log('Production frontend, secure session, PostgreSQL persistence, and Redis worker availability passed.');
  } finally {
    await api('/account', 'DELETE');
  }
} else {
  throw Error('Use create, then verify with the temporary SMOKE_SESSION passed in the environment.');
}
