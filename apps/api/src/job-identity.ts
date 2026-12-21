/**
 * Recognize canonical IDs only on documented public ATS hosts. Unknown
 * career-site URLs can point to a whole board and are never merged by URL.
 */
export function listingIdentity(value?: string) {
  if (!value) return undefined;
  const url = URL.parse(value);
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port) return undefined;
  if (['boards.greenhouse.io', 'job-boards.greenhouse.io'].includes(url.hostname)) {
    const match = url.pathname.match(/^\/([a-z0-9_-]+)\/jobs\/(\d+)\/?$/i);
    if (match) return `greenhouse:${match[1].toLowerCase()}:${match[2]}`;
  }
  if (['jobs.lever.co', 'jobs.eu.lever.co'].includes(url.hostname)) {
    const match = url.pathname.match(/^\/([a-z0-9_-]+)\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})(?:\/apply)?\/?$/i);
    if (match) return `lever:${url.hostname}:${match[1].toLowerCase()}:${match[2].toLowerCase()}`;
  }
  return undefined;
}

function normalizePart(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Conservative cross-provider identity for canonical ATS postings. */
export function opportunityIdentity(item: { company: string; title: string; location: string; url?: string | null }) {
  if (!listingIdentity(item.url ?? undefined)) return undefined;
  return `opportunity:${normalizePart(item.company)}:${normalizePart(item.title)}:${normalizePart(item.location)}`;
}
