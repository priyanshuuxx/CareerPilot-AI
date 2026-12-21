export type AutomationChannel = 'gmail' | 'browser_handoff' | 'simulation';

export function policyAllowsChannel(policy: { allowedChannels: unknown } | null | undefined, channel: AutomationChannel) {
  if (!policy || !Array.isArray(policy.allowedChannels) || policy.allowedChannels.length === 0) return true;
  return policy.allowedChannels.includes(channel);
}

export function policyCanAutoApprove(policy: { autoApprove: boolean; allowedChannels: unknown } | null | undefined) {
  return Boolean(policy?.autoApprove && (policyAllowsChannel(policy, 'gmail') || policyAllowsChannel(policy, 'browser_handoff')));
}
