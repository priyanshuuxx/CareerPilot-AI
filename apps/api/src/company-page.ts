import { isIP } from 'node:net';
import type { PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { digest } from './auth.js';
import { fetchSourceText } from './sources.js';

function pageUrl(value: string) {
  const url = URL.parse(value);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return undefined;
  const host = url.hostname.replace(/\.$/, '');
  if (host === 'linkedin.com' || host.endsWith('.linkedin.com') || !host.includes('.') || isIP(host) || /\.(localhost|local|internal)$/.test(host)) return undefined;
  return url.href;
}

export const companyPageInput = z.object({ url: z.string().trim().max(2000).refine(pageUrl, 'Enter an HTTPS employer posting URL without credentials or a fragment') });

export function authorizedCompanyPage(input: string, configured = process.env.CAREER_PAGE_URLS ?? '') {
  const url = pageUrl(input);
  return url && configured.split(',').some(value => pageUrl(value.trim()) === url) ? url : undefined;
}

export function approvedRecruitmentSources(value = process.env.RECRUITMENT_SOURCE_URLS ?? '{}') {
  const schema = z.record(z.string().trim().min(1).max(160), z.array(companyPageInput.shape.url).max(50));
  try {
    const parsed = schema.safeParse(JSON.parse(value));
    return parsed.success ? Object.entries(parsed.data) : [];
  } catch { return []; }
}

export function approvedRecruitmentUrl(company: string, input: string) {
  const url = pageUrl(input);
  const urls = approvedRecruitmentSources().flatMap(([name, urls]) => name.toLowerCase() === company.trim().toLowerCase() ? urls : []);
  return url && urls.some(value => pageUrl(value) === url) ? url : undefined;
}

const postedDate = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);
const expiryDate = z.union([z.iso.date(), z.iso.datetime({ offset: true }), z.iso.datetime({ local: true })]);
const posting = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().max(100_000),
  hiringOrganization: z.object({ name: z.string().trim().min(1).max(160) }),
  datePosted: postedDate.optional(),
  validThrough: expiryDate.optional(),
  jobLocationType: z.string().optional(),
  jobLocation: z.unknown().optional(),
});

function nodes(value: unknown): unknown[] {
  const values: unknown[] = Array.isArray(value) ? value : [value];
  return values.flatMap(item => {
    if (typeof item !== 'object' || !item) return [];
    const graph = Reflect.get(item, '@graph');
    return Array.isArray(graph) ? [item, ...graph] : [item];
  });
}

export function parseCompanyPosting(html: string) {
  const candidates = [...html.matchAll(/<script\b(?=[^>]*\s+type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'))[^>]*>([\s\S]*?)<\/script\s*>/gi)]
    .flatMap(([, json]) => {
      try { return nodes(JSON.parse(json)); } catch { return []; }
    }).filter(item => {
      if (typeof item !== 'object' || !item) return false;
      const type = Reflect.get(item, '@type');
      return type === 'JobPosting' || (Array.isArray(type) && type.includes('JobPosting'));
    });
  if (candidates.length !== 1) throw Error('The approved page must contain exactly one JobPosting');
  const job = posting.parse(candidates[0]);
  const description = job.description.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(?:p|li|div|br|h[1-6])\b[^>]*>/gi, '\n').replace(/<[^>]*>/g, '').trim().slice(0, 30_000);
  if (description.length < 30) throw Error('The employer posting has an incomplete description');
  const address = z.object({ address: z.object({ addressLocality: z.string().optional(), addressRegion: z.string().optional(), addressCountry: z.string().optional() }) });
  const places: unknown[] = Array.isArray(job.jobLocation) ? job.jobLocation : [job.jobLocation];
  const locations = places.flatMap(place => {
    const parsed = address.safeParse(place);
    return parsed.success ? [Object.values(parsed.data.address).filter(Boolean).join(', ')] : [];
  }).filter(Boolean);
  return {
    title: job.title, company: job.hiringOrganization.name, description,
    location: job.jobLocationType === 'TELECOMMUTE' ? 'Remote' : locations.join(' / ').slice(0, 160) || 'Unspecified',
    sourcePostedAt: job.datePosted ? new Date(job.datePosted) : undefined,
    // Expire date-only entries at the end of the given day. Leave timestamps
    // without an offset for review because the employer's timezone is unknown.
    expiresAt: job.validThrough && postedDate.safeParse(job.validThrough).success
      ? new Date(job.validThrough.length === 10 ? `${job.validThrough}T23:59:59.999Z` : job.validThrough) : undefined,
  };
}

export async function importCompanyPage(db: PrismaClient, userId: string, url: string, fetcher = fetch) {
  if (authorizedCompanyPage(url) !== url) throw Error('Employer page is not configured for import');
  const html = await fetchSourceText(url, fetcher);
  const now = new Date();
  const job = html === null ? null : parseCompanyPosting(html);
  const board = digest(url);
  const fingerprint = digest(`company_page:${url}`);
  return db.$transaction(async tx => {
    await tx.jobSource.upsert({ where: { userId_provider_board: { userId, provider: 'company_page', board } },
      create: { userId, provider: 'company_page', board, feedUrl: url, authorized: true, lastFetchedAt: now },
      update: { lastFetchedAt: now, authorized: true } });
    if (!job || (job.expiresAt && job.expiresAt < now)) {
      await tx.job.updateMany({ where: { userId, fingerprint, withdrawnAt: null }, data: { withdrawnAt: now } });
      return { status: 'withdrawn' as const, jobId: null };
    }
    const existing = await tx.job.findFirst({ where: { userId, url, fingerprint: { not: fingerprint } }, select: { id: true } });
    if (existing) return { status: 'duplicate' as const, jobId: existing.id };
    const { title, company, description, location, sourcePostedAt } = job;
    const fields = { title, company, description, location, sourcePostedAt };
    const saved = await tx.job.upsert({ where: { userId_fingerprint: { userId, fingerprint } },
      create: { userId, fingerprint, source: 'company_page', sourceBoard: board, url, lastSeenAt: now, ...fields },
      update: { ...fields, lastSeenAt: now, withdrawnAt: null }, select: { id: true } });
    return { status: 'available' as const, jobId: saved.id };
  });
}
