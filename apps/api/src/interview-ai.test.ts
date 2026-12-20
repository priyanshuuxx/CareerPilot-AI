import { expect, it } from 'vitest';
import { parseQuestions } from './interview-ai.js';

it('accepts grounded structured questions and rejects invented evidence and refusals', () => {
  const question = { question: 'How did you use React?', guidance: 'Give a concrete example.', evidence: 'Requires React experience' };
  const response = (value: typeof question) => ({
    status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ questions: [value] }) }] }],
  });
  expect(parseQuestions(response(question), ['Requires React experience for this role'])).toEqual([question]);
  expect(() => parseQuestions(response({ ...question, evidence: 'Made-up quote' }), [question.evidence])).toThrow();
  expect(() => parseQuestions({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal' }] }] }, [])).toThrow();
});
