import { z } from 'zod';

const entities = z.object({
  data: z.array(z.object({
    id: z.string().regex(/^[A-Z0-9]{20}$/),
    attributes: z.object({
      entity: z.object({
        legalName: z.object({ name: z.string() }),
        legalAddress: z.object({ country: z.string() }).optional(),
        status: z.string().optional(),
      }),
      registration: z.object({ status: z.string() }).optional(),
    }),
  })).max(20),
});

export const companyDomain = (value: string) => new URL(value).hostname.toLowerCase().replace(/^www\./, '');
const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export type ListingVerificationState = 'fresh' | 'stale' | 'withdrawn' | 'unknown';

/** Normalize source freshness into an explicit, conservative state for UI and ranking. */
export function listingVerificationState(input: {
  lastSeenAt?: Date | null; withdrawnAt?: Date | null; sourceUpdatedAt?: Date | null;
}, now = new Date(), staleAfterMs = 7 * 24 * 60 * 60 * 1000): ListingVerificationState {
  if (input.withdrawnAt) return 'withdrawn';
  const observed = input.sourceUpdatedAt ?? input.lastSeenAt;
  if (!observed) return 'unknown';
  return now.getTime() - observed.getTime() <= staleAfterMs ? 'fresh' : 'stale';
}

export async function checkCompany(company: string, legalName: string, fetcher: typeof fetch = fetch, lei?: string) {
  const url = new URL('https://api.gleif.org/api/v1/lei-records');
  url.searchParams.set('filter[entity.legalName]', legalName);
  url.searchParams.set('page[size]', '10');
  if (lei) url.searchParams.set('filter[lei]', lei);
  const response = await fetcher(url, { redirect: 'error', signal: AbortSignal.timeout(12000) });
  if (!response.ok || !response.body) throw Error('Registry unavailable');
  const reader = response.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 500_000) throw Error('Registry response is too large');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const records = entities.parse(JSON.parse(Buffer.concat(chunks).toString('utf8'))).data;
  const exact = records.filter(record => normalize(record.attributes.entity.legalName.name) === normalize(legalName) && (!lei || record.id === lei));
  return {
    source: 'GLEIF',
    sourceUrl: url.href,
    status: exact.length === 1 ? 'entity_name_matched' : exact.length > 1 ? 'ambiguous' : 'unverified',
    evidence: {
      searchedName: legalName, listingCompany: company, searchedLei: lei ?? null,
      namesDiffer: normalize(company) !== normalize(legalName),
      candidates: exact.map(({ id, attributes }) => ({
        lei: id, name: attributes.entity.legalName.name, country: attributes.entity.legalAddress?.country ?? null,
        entityStatus: attributes.entity.status ?? null, registrationStatus: attributes.registration?.status ?? null,
        url: `https://api.gleif.org/api/v1/lei-records/${id}`,
      })),
      limitation: 'A legal-entity name match does not verify the listing, recruiter, domain, or company affiliation. A missing record is inconclusive.',
    },
  };
}

export function listingRecruiters(description: string) {
  const found = new Map<string, string>();
  for (const line of description.split('\n')) {
    if (!/\b(recruit(?:ing|er|ment)|careers|hiring|talent acquisition|apply|applications?)\b/i.test(line)) continue;
    for (const match of line.matchAll(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)) {
      const email = match[0].toLowerCase();
      if (z.email().safeParse(email).success && found.size < 12) found.set(email, line.slice(0, 500));
    }
  }
  return [...found].map(([email, evidence]) => ({ email, evidence }));
}

export function companyRisk(status: string, evidence: string) {
  if (status === 'entity_name_matched') return { level: 'low' as const, blocked: false, evidence: `Independent registry entity matched. ${evidence}` };
  if (status === 'ambiguous') return { level: 'caution' as const, blocked: false, evidence: `Multiple registry entities matched; review affiliation. ${evidence}` };
  return { level: 'unverified' as const, blocked: false, evidence: `Independent registry verification did not establish the entity. ${evidence}` };
}

export function combineListingRisk<T extends { level: string; blocked: boolean; evidence: string }>(
  listing: T, registry?: ReturnType<typeof companyRisk>,
) {
  if (!registry) return listing;
  const level = listing.level === 'high_risk' || listing.level === 'caution' ? listing.level
    : registry.level === 'caution' ? 'caution' : listing.level;
  return { ...listing, level, evidence: `${listing.evidence} ${registry.evidence}` };
}

export function recruitmentChannelEvidence(listingUrl: string | undefined, recruiterEmail: string | undefined, companyDomains: string[]) {
  const listingDomain = listingUrl ? (() => { try { return companyDomain(listingUrl); } catch { return undefined; } })() : undefined;
  const recruiterDomain = recruiterEmail?.split('@')[1]?.toLowerCase().replace(/^www\./, '');
  const normalized = companyDomains.map(domain => domain.toLowerCase().replace(/^www\./, ''));
  const listingMatch = Boolean(listingDomain && normalized.some(domain => listingDomain === domain || listingDomain.endsWith(`.${domain}`)));
  const recruiterMatch = Boolean(recruiterDomain && normalized.some(domain => recruiterDomain === domain || recruiterDomain.endsWith(`.${domain}`)));
  return { listingDomain: listingDomain ?? null, recruiterDomain: recruiterDomain ?? null, listingMatch, recruiterMatch,
    status: listingMatch && recruiterMatch ? 'aligned' : listingMatch || recruiterMatch ? 'partially_aligned' : 'unverified' } as const;
}

export type RecruitmentContactEvidence = { email: string; sourceUrl: string; evidence: string };

/** Extract only explicitly published recruitment addresses from an already
 * authorized page payload. The caller is responsible for obtaining the page
 * lawfully; this function never performs crawling or bypasses access controls. */
export function extractPublishedRecruitmentContacts(html: string, sourceUrl: string): RecruitmentContactEvidence[] {
  const url = new URL(sourceUrl);
  if (url.protocol !== 'https:') throw new Error('Recruitment evidence must come from HTTPS');
  const text = html.replace(/<!--[\s\S]*?-->|<(script|style|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<a\b[^>]*\bhref\s*=\s*(["'])mailto:([^"'?]+)(?:\?[^"']*)?\1[^>]*>([\s\S]*?)<\/a\s*>/gi, '$3 $2')
    .replace(/<\/(?:p|li|div|h[1-6])\s*>|<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/[ \t]+/g, ' ').trim();
  const found = new Map<string, RecruitmentContactEvidence>();
  for (const match of text.matchAll(/[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)) {
    const email = match[0].toLowerCase();
    if (!z.email().safeParse(email).success || found.has(email)) continue;
    const start = text.lastIndexOf('\n', match.index ?? 0) + 1;
    const end = text.indexOf('\n', match.index ?? 0);
    const evidence = text.slice(start, end < 0 ? text.length : end).trim();
    if (!/\b(recruit\w*|careers?|hiring|talent|apply|jobs?)\b/i.test(evidence)) continue;
    found.set(email, { email, sourceUrl: url.href, evidence: evidence.slice(0, 500) });
  }
  return [...found.values()].slice(0, 20);
}

export function recruitmentVerificationState(input: {
  listingUrl?: string; recruiterEmail?: string; companyDomains: string[]; publishedContacts?: RecruitmentContactEvidence[];
}) {
  const channel = recruitmentChannelEvidence(input.listingUrl, input.recruiterEmail, input.companyDomains);
  const published = input.publishedContacts?.some(contact => contact.email === input.recruiterEmail?.toLowerCase()) ?? false;
  return { ...channel, publishedContact: published, verified: channel.status === 'aligned' && published } as const;
}
