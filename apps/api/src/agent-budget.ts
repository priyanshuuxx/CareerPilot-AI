export type AgentName = 'eligibility' | 'application' | 'resume' | 'analytics' | 'interview' | 'discovery' | 'recruiter' | 'follow_up';

export type AgentBudget = { maxInputTokens: number; maxOutputTokens: number; maxCostUsd: number };

const defaults: Record<AgentName, AgentBudget> = {
  eligibility: { maxInputTokens: 12000, maxOutputTokens: 2200, maxCostUsd: 0.25 },
  application: { maxInputTokens: 12000, maxOutputTokens: 2200, maxCostUsd: 0.25 },
  resume: { maxInputTokens: 12000, maxOutputTokens: 2200, maxCostUsd: 0.25 },
  analytics: { maxInputTokens: 12000, maxOutputTokens: 2200, maxCostUsd: 0.25 },
  interview: { maxInputTokens: 12000, maxOutputTokens: 1600, maxCostUsd: 0.2 },
  discovery: { maxInputTokens: 0, maxOutputTokens: 0, maxCostUsd: 0 },
  recruiter: { maxInputTokens: 0, maxOutputTokens: 0, maxCostUsd: 0 },
  follow_up: { maxInputTokens: 0, maxOutputTokens: 0, maxCostUsd: 0 },
};

const numberEnv = (name: string, fallback: number) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};

export function agentBudget(agent: AgentName): AgentBudget {
  const base = defaults[agent];
  const key = agent.toUpperCase();
  return {
    maxInputTokens: numberEnv(`CAREERPILOT_${key}_MAX_INPUT_TOKENS`, base.maxInputTokens),
    maxOutputTokens: numberEnv(`CAREERPILOT_${key}_MAX_OUTPUT_TOKENS`, base.maxOutputTokens),
    maxCostUsd: numberEnv(`CAREERPILOT_${key}_MAX_COST_USD`, base.maxCostUsd),
  };
}

export function budgetExceeded(agent: AgentName, usage: { inputTokens?: number; outputTokens?: number; estimatedCostUsd?: number }) {
  const budget = agentBudget(agent);
  return (usage.inputTokens ?? 0) > budget.maxInputTokens
    || (usage.outputTokens ?? 0) > budget.maxOutputTokens
    || (usage.estimatedCostUsd ?? 0) > budget.maxCostUsd;
}
