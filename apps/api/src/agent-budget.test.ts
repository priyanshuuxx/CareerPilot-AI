import { describe, expect, it } from 'vitest';
import { agentBudget, budgetExceeded } from './agent-budget.js';

describe('agent execution budgets', () => {
  it('provides bounded defaults and rejects over-budget usage', () => {
    expect(agentBudget('eligibility').maxOutputTokens).toBe(2200);
    expect(budgetExceeded('eligibility', { inputTokens: 12001 })).toBe(true);
    expect(budgetExceeded('eligibility', { inputTokens: 10, outputTokens: 10, estimatedCostUsd: 0.01 })).toBe(false);
  });

  it('accepts explicit non-negative environment overrides', () => {
    const previous = process.env.CAREERPILOT_INTERVIEW_MAX_OUTPUT_TOKENS;
    process.env.CAREERPILOT_INTERVIEW_MAX_OUTPUT_TOKENS = '42';
    try { expect(agentBudget('interview').maxOutputTokens).toBe(42); }
    finally { if (previous === undefined) delete process.env.CAREERPILOT_INTERVIEW_MAX_OUTPUT_TOKENS; else process.env.CAREERPILOT_INTERVIEW_MAX_OUTPUT_TOKENS = previous; }
  });
});
