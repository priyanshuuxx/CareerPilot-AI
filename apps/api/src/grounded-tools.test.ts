import { describe, expect, it } from 'vitest';
import { parseAi, retrieveEvidence } from './grounded-ai.js';

describe('grounded retrieval contract', () => {
  it('retrieves only explicitly requested evidence IDs', () => {
    const evidence = [{ id: 'E1', text: 'React' }, { id: 'E2', text: 'GraphQL' }];
    expect(retrieveEvidence(evidence, ['E2'])).toEqual([{ id: 'E2', text: 'GraphQL' }]);
    expect(() => retrieveEvidence(evidence, ['E3'])).toThrow();
  });

  it('rejects model output that cites unknown evidence', () => {
    expect(() => parseAi({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ items: [{ title: 'x', text: 'valid', evidenceIds: ['E9'] }] }) }] }] }, [{ id: 'E1', text: 'known' }])).toThrow();
  });
});
