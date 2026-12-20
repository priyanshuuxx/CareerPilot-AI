import { skillPattern, type Candidate } from './assessment.js';

export function marketSignals(jobs: { id: string; description: string }[], candidate: Candidate) {
  const terms = new Map<string, { term: string; jobs: Set<string> }>();
  for (const job of jobs) {
    for (const list of job.description.matchAll(/(?:required skills|preferred skills|must know)\s*:\s*([^.;\n]+)/gi)) {
      for (const candidateTerm of list[1].split(/,|\s+and\s+/i)) {
        const term = candidateTerm.trim();
        if (term.length < 2 || term.length > 60) continue;
        const key = term.toLowerCase();
        const previous = terms.get(key);
        if (previous) previous.jobs.add(job.id);
        else terms.set(key, { term, jobs: new Set([job.id]) });
      }
    }
  }
  return [...terms.values()].map(({ term, jobs: references }) => ({
    term, jobIds: [...references], count: references.size, confirmed: candidate.skills.some(skill => skillPattern(term).test(skill)),
  })).sort((left, right) => right.count - left.count || left.term.localeCompare(right.term)).slice(0, 30);
}

export function simulationStatus(status: string) {
  return status === 'simulated' || status === 'simulated_reply';
}
