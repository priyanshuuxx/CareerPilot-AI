import { z } from 'zod';

export const boardInput = z.object({
  provider: z.enum(['greenhouse', 'lever']),
  board: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/),
  company: z.string().trim().min(1).max(160),
});

/** Named, permission-safe adapters for user-pasted listings from major job boards.
 * These adapters normalize supplied text and never scrape or bypass access controls. */
export const manualBoardInput = z.object({
  provider: z.enum(['linkedin', 'internshala', 'naukri', 'indeed', 'wellfound', 'foundit', 'unstop', 'hirist']),
  title: z.string().trim().min(1).max(200), company: z.string().trim().min(1).max(160),
  location: z.string().trim().min(1).max(160).default('Unspecified'), description: z.string().trim().min(20).max(100000),
  url: z.string().url().max(2048),
});

export const companyFeedInput = z.object({
  source: z.string().trim().min(1).max(120),
  feedUrl: z.string().url().refine(value => /^https:\/\//i.test(value), 'Company feeds must use HTTPS'),
});

export function normalizeManualBoardListing(input: z.input<typeof manualBoardInput>) {
  const value = manualBoardInput.parse(input);
  return { ...value, source: value.provider, description: plainText(value.description) };
}

const greenhouse = z.object({ jobs: z.array(z.object({
  id: z.number(), title: z.string(), absolute_url: z.string(), content: z.string().nullish(),
  first_published: z.unknown().optional(), updated_at: z.unknown().optional(),
  location: z.object({ name: z.string() }).nullish(),
})) });
const lever = z.array(z.object({
  id: z.string(), text: z.string(), hostedUrl: z.string(), descriptionPlain: z.string().optional(),
  createdAt: z.unknown().optional(),
  lists: z.array(z.object({ text: z.string(), content: z.string() })).optional(),
  categories: z.object({ location: z.string().optional() }).optional(),
}));

function plainText(html: string) {
  const entities: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'", nbsp: ' ', '#39': "'" };
  return html.replace(/&(lt|gt|amp|quot|apos|nbsp|#39);/g, (_, key: string) => entities[key])
    .replace(/<\/?(?:p|li|div|ul|h[1-6]|br)\b[^>]*>/gi, '\n')
    .replace(/<[^>]*>/g, '').replace(/\n{2,}/g, '\n').trim();
}

export async function fetchSourceText(url: string, fetcher: typeof fetch, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(15000);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const response = await fetcher(url, { redirect: 'error', signal: combined });
  if (response.status === 404 || response.status === 410) return null;
  if (!response.ok || !response.body) throw Error('The provider did not return a successful response');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let json = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 5_000_000) throw Error('The provider response exceeded the import limit');
      json += decoder.decode(value, { stream: true });
    }
    return json + decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function fetchBoard(url: string, fetcher: typeof fetch, signal?: AbortSignal) {
  const text = await fetchSourceText(url, fetcher, signal);
  if (text === null) throw Error('The provider did not return a job list');
  return JSON.parse(text) as unknown;
}

function isoDate(value: unknown) {
  const parsed = z.iso.datetime({ offset: true }).safeParse(value);
  return parsed.success ? new Date(parsed.data) : undefined;
}

function epochDate(value: unknown) {
  const parsed = z.number().int().positive().max(8640000000000000).safeParse(value);
  return parsed.success ? new Date(parsed.data) : undefined;
}

export type SourceListing = {
  externalId: string; title: string; url: string; location: string; description: string;
  sourcePostedAt?: Date; sourceUpdatedAt?: Date;
};

export async function getBoard(input: z.infer<typeof boardInput>, fetcher = fetch, signal?: AbortSignal): Promise<SourceListing[]> {
  const { provider, board } = boardInput.parse(input);
  const url = provider === 'greenhouse'
    ? `https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`
    : `https://api.lever.co/v0/postings/${board}?mode=json&limit=25`;
  const payload = await fetchBoard(url, fetcher, signal);
  if (provider === 'greenhouse') {
    return greenhouse.parse(payload).jobs.slice(0, 25).map(job => ({
      externalId: String(job.id), title: job.title, url: job.absolute_url,
      sourcePostedAt: isoDate(job.first_published),
      sourceUpdatedAt: isoDate(job.updated_at),
      location: job.location?.name ?? 'Unspecified', description: plainText(job.content ?? ''),
    }));
  }
  return lever.parse(payload).slice(0, 25).map(job => ({
    externalId: job.id, title: job.text, url: job.hostedUrl, sourcePostedAt: epochDate(job.createdAt), location: job.categories?.location ?? 'Unspecified',
    description: [job.descriptionPlain, ...((job.lists ?? []).map(list => `${list.text}\n${plainText(list.content)}`))].filter(Boolean).join('\n'),
  }));
}

const companyFeed = z.object({ listings: z.array(z.object({
  id: z.string().trim().min(1).max(200), title: z.string().trim().min(1).max(200), url: z.string().url(),
  location: z.string().trim().max(160).default('Unspecified'), description: z.string().trim().min(20).max(100000),
  postedAt: z.unknown().optional(), updatedAt: z.unknown().optional(),
})).max(500) });

/** Ingests an employer-provided HTTPS JSON feed. No crawling, authentication
 * bypass or CAPTCHA handling is performed; authorization remains the caller's
 * responsibility and the feed URL is retained as provenance by the caller. */
export async function getCompanyCareerFeed(input: z.infer<typeof companyFeedInput>, fetcher = fetch, signal?: AbortSignal): Promise<SourceListing[]> {
  const value = companyFeedInput.parse(input);
  const payload = companyFeed.parse(await fetchBoard(value.feedUrl, fetcher, signal));
  return payload.listings.map(item => ({ externalId: item.id, title: item.title, url: item.url,
    location: item.location, description: plainText(item.description), sourcePostedAt: isoDate(item.postedAt), sourceUpdatedAt: isoDate(item.updatedAt) }));
}
