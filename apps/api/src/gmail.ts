import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';

const scopes = ['gmail.send', 'gmail.metadata'].map(scope => `https://www.googleapis.com/auth/${scope}`);
const gmailBase = 'https://gmail.googleapis.com/gmail/v1/users/me';
const identity = z.object({ id: z.string().min(1), threadId: z.string().min(1) });
const tokenResponse = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().optional(),
});
const headers = z.array(z.object({ name: z.string(), value: z.string() }));
const threadSchema = z.object({ messages: z.array(z.object({
  id: z.string(), labelIds: z.array(z.string()).default([]),
  payload: z.object({ headers: headers.default([]) }).optional(),
})) });

export function gmailConfigured() {
  const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REDIRECT_URI, GMAIL_TOKEN_KEY } = process.env;
  return Boolean(GMAIL_CLIENT_ID && GMAIL_CLIENT_SECRET && GMAIL_REDIRECT_URI && /^[0-9a-f]{64}$/i.test(GMAIL_TOKEN_KEY ?? ''));
}

export function seal(value: string, owner: string, key: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(owner));
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

export function unseal(value: string, owner: string, key: Buffer) {
  const data = Buffer.from(value, 'base64url');
  const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  decipher.setAAD(Buffer.from(owner));
  decipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8');
}

const keyFromEnv = () => Buffer.from(process.env.GMAIL_TOKEN_KEY ?? '', 'hex');
export const storeToken = (token: string, owner: string) => seal(token, owner, keyFromEnv());
export const loadToken = (encrypted: string, owner: string) => unseal(encrypted, owner, keyFromEnv());

export function authorizeUrl(state: string, verifier: string) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: process.env.GMAIL_CLIENT_ID!,
    redirect_uri: process.env.GMAIL_REDIRECT_URI!,
    response_type: 'code',
    scope: scopes.join(' '),
    state,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    access_type: 'offline',
    prompt: 'consent',
  }).toString();
  return url.toString();
}

async function tokenRequest(params: Record<string, string>, fetcher = fetch) {
  const response = await fetcher('https://oauth2.googleapis.com/token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
    body: new URLSearchParams({ client_id: process.env.GMAIL_CLIENT_ID!, client_secret: process.env.GMAIL_CLIENT_SECRET!, ...params }),
  });
  if (!response.ok) throw Error('Gmail token request failed');
  return tokenResponse.parse(await response.json());
}

export async function exchangeCode(code: string, verifier: string) {
  const token = await tokenRequest({
    code, code_verifier: verifier, redirect_uri: process.env.GMAIL_REDIRECT_URI!, grant_type: 'authorization_code',
  });
  if (!token.refresh_token || !scopes.every(scope => token.scope?.split(' ').includes(scope))) throw Error('Gmail scopes or offline token missing');
  return { refreshToken: token.refresh_token, mailbox: await getMailbox(token.access_token) };
}

export async function accessToken(refreshToken: string) {
  return (await tokenRequest({ refresh_token: refreshToken, grant_type: 'refresh_token' })).access_token;
}

export async function revokeToken(refreshToken: string) {
  const response = await fetch('https://oauth2.googleapis.com/revoke', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ token: refreshToken }),
  });
  return response.ok;
}

async function gmailRequest(path: string, token: string, raw?: string, fetcher = fetch) {
  const response = await fetcher(`${gmailBase}${path}`, {
    method: raw ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, ...(raw ? { 'Content-Type': 'application/json' } : {}) },
    ...(raw ? { body: JSON.stringify({ raw }) } : {}),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error('Gmail request failed');
  return response.json() as Promise<unknown>;
}

async function getMailbox(token: string) {
  const data = z.object({ emailAddress: z.string().email() }).parse(await gmailRequest('/profile', token));
  return data.emailAddress.toLowerCase();
}

export const recipientSchema = z.string().trim().email().max(254).regex(/^[a-z0-9.!#$%&'*+\/=?^_`{|}~@-]+$/i);

function base64Lines(value: Uint8Array) {
  return Buffer.from(value).toString('base64').match(/.{1,76}/g)?.join('\r\n') ?? '';
}

export function makeMime(input: {
  recipient: string; subject: string; body: string; messageId: string;
  resume?: { filename: string; pdf: Uint8Array };
}) {
  const recipient = recipientSchema.parse(input.recipient);
  const messageId = z.string().uuid().parse(input.messageId);
  const chars = Array.from(input.subject.replace(/[\r\n]/g, ' '));
  const encoded = [];
  while (chars.length) {
    const part = chars.splice(0, 12).join('');
    encoded.push(`=?UTF-8?B?${Buffer.from(part).toString('base64')}?=`);
  }
  const common = [
    `To: ${recipient}`, `Subject: ${encoded.join('\r\n ')}`, 'MIME-Version: 1.0', `Message-ID: <${messageId}@careerpilot.invalid>`,
  ];
  const textPart = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', base64Lines(Buffer.from(input.body))];
  if (!input.resume) return Buffer.from([...common, ...textPart].join('\r\n')).toString('base64url');
  const boundary = randomBytes(24).toString('hex');
  const filename = input.resume.filename.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'resume.pdf';
  return Buffer.from([
    ...common, `Content-Type: multipart/mixed; boundary="${boundary}"`, '',
    `--${boundary}`, ...textPart, `--${boundary}`, 'Content-Type: application/pdf',
    `Content-Disposition: attachment; filename="${filename}"`, 'Content-Transfer-Encoding: base64',
    '', base64Lines(input.resume.pdf), `--${boundary}--`, '',
  ].join('\r\n')).toString('base64url');
}

export async function sendMessage(token: string, raw: string, fetcher = fetch) {
  return identity.parse(await gmailRequest('/messages/send', token, raw, fetcher));
}

export async function readThread(token: string, id: string, fetcher = fetch) {
  return threadSchema.parse(await gmailRequest(`/threads/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`, token, undefined, fetcher));
}

export function threadEvidence(thread: z.infer<typeof threadSchema>, sentId: string, recipient: string): { delivered: boolean; replyId?: string; category?: string } {
  const sentIndex = thread.messages.findIndex(message => message.id === sentId && message.labelIds.includes('SENT'));
  if (sentIndex === -1) return { delivered: false };
  const reply = thread.messages.slice(sentIndex + 1).reverse().find(message => {
    if (message.labelIds.includes('SENT')) return false;
    const from = message.payload?.headers.find(header => header.name.toLowerCase() === 'from')?.value.trim();
    const address = from?.match(/<([^<>]+)>\s*$/)?.[1] ?? from;
    return address?.toLowerCase() === recipient.toLowerCase();
  });
  const subject = reply?.payload?.headers.find(header => header.name.toLowerCase() === 'subject')?.value.slice(0, 200);
  const category = subject && categorizeSubject(subject);
  return { delivered: true, replyId: reply?.id, ...(category ? { category } : {}) };
}

export function categorizeSubject(subject: string) {
  const clean = subject.replace(/^(?:(?:re|fwd?):\s*)+/i, '');
  if (/\b(?:application (?:was )?unsuccessful|application update:.*(?:rejection|declined)|not moving forward|unable to proceed|we chose another|not selected)\b/i.test(clean)) return 'possible_rejection';
  if (/\b(?:interview invitation|schedule (?:an?|your) interview|interview availability|invite to interview|next steps.*interview|would like to meet)\b/i.test(clean)) return 'possible_interview';
  if (/\b(?:application (?:received|confirmation)|confirmation of (?:your )?application|thank you for applying|application submitted|we received your application)\b/i.test(clean)) return 'possible_confirmation';
  if (/\b(?:offer|congratulations.*(?:offer|selected)|pleased to offer)\b/i.test(clean)) return 'possible_offer';
  return undefined;
}
