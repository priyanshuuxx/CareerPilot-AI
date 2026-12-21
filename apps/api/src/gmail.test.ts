import { randomBytes } from 'node:crypto';
import { expect, it } from 'vitest';
import { categorizeSubject, makeMime, readThread, seal, sendMessage, threadEvidence, unseal } from './gmail.js';

it('encrypts a Gmail credential with account-bound authenticated encryption', () => {
  const key = randomBytes(32);
  const sealed = seal('fixture-token', 'owner', key);
  expect(unseal(sealed, 'owner', key)).toBe('fixture-token');
  expect(() => unseal(sealed, 'other', key)).toThrow();
});

it('prepares an attachment and processes only metadata-confirmed evidence', async () => {
  const raw = makeMime({
    recipient: 'recruiter@example.test', subject: 'Application', body: 'Hello',
    messageId: crypto.randomUUID(), resume: { filename: 'sample.pdf', pdf: Buffer.from('fixture') },
  });
  expect(Buffer.from(raw, 'base64url').toString()).toContain('Content-Disposition: attachment; filename="sample.pdf"');
  const send: typeof fetch = async (url, options) => {
    expect(url).toMatch(/\/messages\/send$/);
    expect(options?.method).toBe('POST');
    return Response.json({ id: 'gmail-message', threadId: 'gmail-thread' });
  };
  const message = await sendMessage('fixture', raw, send);
  const lookup: typeof fetch = async url => {
    expect(url).toContain('format=metadata');
    return Response.json({ messages: [
      { id: message.id, labelIds: ['SENT'] },
      { id: 'unrelated', payload: { headers: [{ name: 'From', value: 'Other <other@example.test>' }] } },
      { id: 'reply', payload: { headers: [{ name: 'From', value: 'Recruiter <recruiter@example.test>' }] } },
    ] });
  };
  const thread = await readThread('fixture', message.threadId, lookup);
  expect(threadEvidence(thread, message.id, 'recruiter@example.test')).toEqual({ delivered: true, replyId: 'reply' });
  expect(threadEvidence(thread, 'missing', 'recruiter@example.test')).toEqual({ delivered: false });
  await expect(sendMessage('fixture', raw, async () => new Response('', { status: 500 }))).rejects.toThrow();
});

it('rejects additional recipient headers', () => {
  expect(() => makeMime({ recipient: 'x@example.test\r\nBcc: y@example.test', subject: 'A', body: 'B', messageId: crypto.randomUUID() })).toThrow();
});

it('treats recognized recruiter subjects as advisory metadata signals', async () => {
  const thread = await readThread('fixture', 'thread', async url => {
    expect(url).toContain('metadataHeaders=Subject');
    return Response.json({ messages: [{ id: 'sent', labelIds: ['SENT'] }, {
      id: 'reply', payload: { headers: [{ name: 'From', value: 'recruiter@example.test' }, { name: 'Subject', value: 'Re: Interview invitation' }] },
    }] });
  });
  expect(threadEvidence(thread, 'sent', 'recruiter@example.test')).toMatchObject({ category: 'possible_interview', replyId: 'reply' });
});

it('classifies common confirmation, interview, offer and rejection subjects conservatively', () => {
  expect(categorizeSubject('We received your application')).toBe('possible_confirmation');
  expect(categorizeSubject('Next steps: interview')).toBe('possible_interview');
  expect(categorizeSubject('Congratulations, offer details')).toBe('possible_offer');
  expect(categorizeSubject('We chose another candidate')).toBe('possible_rejection');
  expect(categorizeSubject('Your application')).toBeUndefined();
});
