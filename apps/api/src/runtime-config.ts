import { z } from 'zod';

const flag = z.enum(['true', 'false']).optional();
const settingsSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }).optional(),
  WEB_ORIGIN: z.url({ protocol: /^https?$/ }).default('http://localhost:5173'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HOST: z.string().trim().min(1).max(253).default('127.0.0.1'),
  ALLOW_DEMO: flag,
  SERVE_WEB: flag,
  GMAIL_DAILY_LIMIT: z.coerce.number().int().min(1).max(50).default(5),
});

export function runtimeConfig(input: NodeJS.ProcessEnv) {
  const settings = settingsSchema.safeParse({ ...input, REDIS_URL: input.REDIS_URL || undefined });
  if (!settings.success) throw Error(`Invalid server configuration: ${settings.error.issues.map(issue => issue.path.join('.')).join(', ')}`);
  const result = settings.data;
  const site = new URL(result.WEB_ORIGIN);
  if (site.origin !== result.WEB_ORIGIN || site.username || site.password) throw Error('WEB_ORIGIN must be an exact origin without a path or credentials');
  if (result.NODE_ENV === 'production' && site.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(site.hostname)) {
    throw Error('WEB_ORIGIN must use HTTPS in production');
  }
  return result;
}
