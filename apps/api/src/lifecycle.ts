type LifecycleInput = {
  application?: { status: string } | null;
  eligibility?: string | null;
};

/** Stable user-facing lifecycle taxonomy without changing persisted delivery states. */
export function lifecycleStatus(input: LifecycleInput) {
  if (!input.application) return input.eligibility === 'eligible' ? 'eligible' : 'discovered';
  switch (input.application.status) {
    case 'awaiting_approval': return 'awaiting_approval';
    case 'approved': return 'ready';
    case 'simulated':
    case 'applied':
    case 'delivery_uncertain':
    case 'sending': return 'applied';
    case 'simulated_reply':
    case 'recruiter_replied': return 'replied';
    case 'interview_scheduled': return 'interview_scheduled';
    case 'offer_received': return 'offer_received';
    case 'assessment': return 'assessment';
    case 'shortlisted': return 'shortlisted';
    case 'rejected': return 'rejected';
    case 'withdrawn': return 'withdrawn';
    case 'blocked': return 'blocked';
    default: return 'discovered';
  }
}
