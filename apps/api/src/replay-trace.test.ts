import { describe, expect, it } from 'vitest';
import { parseAi, runGroundedAi } from './grounded-ai.js';

describe('agent replay traces', () => {
  it('records retrieval tool inputs and output count for replay', async () => {
    const payload = { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ items: [{ title: 'Fit', text: 'React is evidenced.', evidenceIds: ['E1'] }] }) }] }], usage: { input_tokens: 1, output_tokens: 1 } };
    const fetcher: typeof fetch = async () => new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } });
    const oldKey = process.env.OPENAI_API_KEY; const oldModel = process.env.OPENAI_MODEL;
    process.env.OPENAI_API_KEY = 'test-key'; process.env.OPENAI_MODEL = 'test-model';
    try {
      const result = await runGroundedAi('eligibility', [{ id: 'E1', text: 'React' }], fetcher);
      expect(result.toolTrace).toEqual([{ tool: 'retrieve_evidence', input: { ids: ['E1'] }, outputCount: 1, outputIds: ['E1'] }]);
      expect(parseAi(payload, [{ id: 'E1', text: 'React' }]).items[0].evidence[0].id).toBe('E1');
    } finally { process.env.OPENAI_API_KEY = oldKey; process.env.OPENAI_MODEL = oldModel; }
  });
});
