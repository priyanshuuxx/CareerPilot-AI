import { describe, expect, it } from 'vitest';
import { scoreInterviewAnswer } from './interview-ai.js';

describe('deterministic interview scoring', () => {
  it('scores context, contribution and outcome independently', () => {
    expect(scoreInterviewAnswer('In a project, I built a dashboard and improved response time.').score).toBe(100);
    expect(scoreInterviewAnswer('I built a dashboard.').score).toBe(33);
  });
});
