import { assess, type Candidate } from './assessment.js';

export type DraftJob = { title: string; company: string; description: string; location: string };
export type Draft = { subject: string; body: string };

export function qualityReview(candidate: Candidate, job: DraftJob, draft: Draft, recipient?: string, sourcedContact = false, hasResume = false) {
  const report = assess(candidate, job);
  const text = `${draft.subject} ${draft.body}`.toLowerCase();
  const unsupportedMarks = [...text.matchAll(/\b(?:cgpa|gpa|score|percentage|graduat(?:ed|ion))\D{0,12}(\d+(?:\.\d+)?)\b/gi)]
    .map(match => Number(match[1])).filter(value => Number.isFinite(value))
    .filter(value => value !== candidate.cgpa && value !== candidate.graduationYear && value !== candidate.class10 && value !== candidate.class12);
  const checks = [
    { label: 'Eligibility and candidate restrictions', state: report.risk.blocked || report.classification === 'ineligible' ? 'block' : 'pass' },
    { label: 'Role and company appear in the draft', state: text.includes(job.title.toLowerCase()) && text.includes(job.company.toLowerCase()) ? 'pass' : 'review' },
    { label: 'A resume is attached when the draft promises one', state: /\b(?:attached|attachment|enclosed)\b/i.test(draft.body) && !hasResume ? 'block' : 'pass' },
    { label: 'Recipient exists in the sourced directory', state: recipient && sourcedContact ? 'pass' : 'review' },
    { label: 'Material marks and results are supported by the profile', state: unsupportedMarks.length ? 'block' : 'pass' },
    { label: 'Confirm qualifications and recipient authorization before sending', state: 'review' },
  ];
  return { checks, blocked: checks.some(check => check.state === 'block'), report, unsupportedMarks };
}

export function prepareDraft(candidate: Candidate, job: DraftJob) {
  const report = assess(candidate, job);
  const skills = report.skills.map(item => item.skill).join(', ');
  const body = `Hello ${job.company} hiring team,\n\nI would like to apply for the ${job.title} position.${skills ? ` My skills include ${skills}.` : ''}\n\nThank you for considering my application.\n\n${candidate.name}`;
  return { subject: `Application for ${job.title}`, body, report };
}
