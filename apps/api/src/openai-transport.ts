import { setTimeout as delay } from 'node:timers/promises';

const defaultEndpoint = 'https://api.openai.com/v1/responses';
const retryStatuses = new Set([429, 502, 503, 504]);
const retryableRejection = /^(?:rate_limit_exceeded|server_error|overloaded)$/;
const capacity = 300_000;

async function readResponse(response: Response) {
  if (!response.body) throw Error('Provider returned an empty response');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > capacity) throw Error('Provider response exceeds the configured limit');
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
}

export async function openAiResponse(body: object, fetcher: typeof fetch = fetch, timeoutMs = 20_000) {
  const signal = AbortSignal.timeout(timeoutMs);
  const endpoint = new URL(process.env.OPENAI_BASE_URL?.trim() || defaultEndpoint).toString().replace(/\/$/, '') + '/responses';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (process.env.OPENAI_API_KEY?.trim()) headers.Authorization = `Bearer ${process.env.OPENAI_API_KEY}`;
  const request: RequestInit = {
    method: 'POST', redirect: 'error', signal,
    headers,
    body: JSON.stringify(body),
  };
  let response = await fetcher(endpoint, request);
  if (retryStatuses.has(response.status)) {
    const retryAfter = response.headers.get('retry-after');
    const waitMs = retryAfter !== null && Number.isFinite(Number(retryAfter)) ? Number(retryAfter) * 1000 : 350;
    const payload = await readResponse(response).catch(() => null) as { error?: { code?: string } } | null;
    // Retry explicit temporary rejections only. A lost response or a gateway
    // timeout can represent a completed billable request.
    if (response.status !== 504 && retryableRejection.test(payload?.error?.code ?? '') && waitMs >= 0 && waitMs < 1500) {
      await delay(waitMs, undefined, { signal });
      response = await fetcher(endpoint, request);
    }
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw Error(`Provider request failed (${response.status})`);
  }
  return readResponse(response);
}

export function estimateCost(input?: number, output?: number) {
  const inRate = Number(process.env.OPENAI_INPUT_USD_PER_MILLION);
  const outRate = Number(process.env.OPENAI_OUTPUT_USD_PER_MILLION);
  if (input === undefined || output === undefined || !Number.isFinite(inRate) || !Number.isFinite(outRate)
    || inRate < 0 || outRate < 0 || !process.env.OPENAI_INPUT_USD_PER_MILLION || !process.env.OPENAI_OUTPUT_USD_PER_MILLION) return null;
  return (input * inRate + output * outRate) / 1_000_000;
}
