import { explicitSkillTerms, skillPattern, type Candidate } from './assessment.js';

export function marketSignals(jobs: { id: string; description: string }[], candidate: Candidate) {
  const terms = new Map<string, { term: string; jobs: Set<string> }>();
  for (const job of jobs) {
    for (const term of explicitSkillTerms(job.description, true)) {
      const key = term.toLowerCase();
      const previous = terms.get(key);
      if (previous) previous.jobs.add(job.id);
      else terms.set(key, { term, jobs: new Set([job.id]) });
    }
  }
  return [...terms.values()].map(({ term, jobs: references }) => ({
    term, jobIds: [...references], count: references.size, confirmed: candidate.skills.some(skill => skillPattern(term).test(skill)),
  })).sort((left, right) => right.count - left.count || left.term.localeCompare(right.term)).slice(0, 30);
}

export function simulationStatus(status: string) {
  return status === 'simulated' || status === 'simulated_reply';
}

export const careerStages = ['awaiting_approval', 'approved', 'sending', 'delivery_uncertain', 'applied', 'recruiter_replied',
  'assessment', 'shortlisted', 'interview_scheduled', 'offer_received', 'rejected', 'withdrawn', 'blocked'] as const;

/** Count current application stages from the authoritative application status, including empty stages. */
export function stageCounts(applications: { status: string }[]) {
  const counts = Object.fromEntries(careerStages.map(stage => [stage, 0])) as Record<typeof careerStages[number], number>;
  for (const application of applications) if (application.status in counts) counts[application.status as typeof careerStages[number]]++;
  return counts;
}

export function learningRoadmap(signals: ReturnType<typeof marketSignals>) {
  return signals.filter(signal => !signal.confirmed).slice(0, 5).map((signal, index) => ({
    skill: signal.term,
    priority: index + 1,
    evidence: `${signal.count} distinct listing${signal.count === 1 ? '' : 's'} require or prefer this skill.`,
    steps: [
      `Review the fundamentals of ${signal.term} and document one takeaway.`,
      `Build or extend a small project demonstrating ${signal.term}.`,
      `Add only verified ${signal.term} evidence to your resume, then re-run the comparison.`,
    ],
  }));
}
