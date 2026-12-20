import { expect, it } from 'vitest';
import { runtimeConfig } from './runtime-config.js';
import { openAiResponse } from './openai-transport.js';

it('fails fast without printing malformed connection strings', () => {
  expect(() => runtimeConfig({ DATABASE_URL: 'invalid-sensitive-value' })).toThrow('Invalid server configuration: DATABASE_URL');
  expect(() => runtimeConfig({ DATABASE_URL: 'postgresql://localhost/db', NODE_ENV: 'production', WEB_ORIGIN: 'http://example.test' })).toThrow('HTTPS');
  expect(runtimeConfig({ DATABASE_URL: 'postgresql://localhost/db', REDIS_URL: '', PORT: '4200' })).toMatchObject({ PORT: 4200, REDIS_URL: undefined });
});

it('retries an explicit short-lived rejection once and leaves uncertain billable requests alone', async () => {
  let calls = 0;
  const result = await openAiResponse({}, async (_url, options) => {
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    return ++calls === 1
      ? Response.json({ error: { code: 'rate_limit_exceeded' } }, { status: 429, headers: { 'retry-after': '0' } })
      : Response.json({ fixture: true });
  });
  expect(result).toEqual({ fixture: true });
  expect(calls).toBe(2);
  calls = 0;
  await expect(openAiResponse({}, async () => {
    calls++;
    return Response.json({ error: { code: 'server_error' } }, { status: 504 });
  })).rejects.toThrow('504');
  expect(calls).toBe(1);
});

it('rejects oversized provider data before parsing', async () => {
  await expect(openAiResponse({}, async () => Response.json({ data: 'a'.repeat(301000) }))).rejects.toThrow('response exceeds');
});
