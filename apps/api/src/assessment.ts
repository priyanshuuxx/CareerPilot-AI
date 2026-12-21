import { annualizedCompensation, convertAnnualized, parseCompensation } from './compensation.js';

export interface Candidate {
  name: string;
  email: string;
  graduationYear?: number;
  cgpa?: number;
  skills: string[];
  locations: string[];
  exclusions: string[];
  degree?: string;
  roles?: string;
  class10?: number;
  class12?: number;
  dailyLimit?: number;
  experienceYears?: number;
  rejectUnpaid?: boolean;
  minCompensation?: string;
  minStipend?: string;
  workAuthorization?: boolean;
}

interface Vacancy {
  title?: string;
  description: string;
  location: string;
  company: string;
}

export function skillPattern(skill: string) {
  return new RegExp(`(?<![\\w+#])${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w+#])`, 'i');
}

export function explicitSkillTerms(description: string, includePreferred = false) {
  const heading = includePreferred ? 'required skills|preferred skills|must know' : 'required skills|must know';
  const list = new RegExp(`(?:^|[^\\w])(?:${heading})\\s*:\\s*(.+)`, 'i');
  return [...new Set(description.split(/\n|(?<=[.!?])\s+/).flatMap(line => {
    const value = line.match(list)?.[1]?.replace(/[.!?]$/, '');
    if (!value) return [];
    return value.split(/[,;]|\s+and\s+/i).flatMap(term => term.split(/\s+or\s+/i).map(item => item.trim()))
      .filter(term => term.length >= 2 && term.length <= 60);
  }))];
}

/** Required skill alternatives, preserving the listing's OR semantics. */
export function requiredSkillGroups(description: string) {
  const heading = /(?:^|[^\w])(?:required skills|must know)\s*:\s*(.+)/i;
  return description.split(/\n|(?<=[.!?])\s+/).flatMap(line => {
    const value = line.match(heading)?.[1]?.replace(/[.!?]$/, '');
    if (!value) return [];
    return value.split(/[,;]|\s+and\s+/i).map(term => term.split(/\s+or\s+/i).map(item => item.trim())
      .filter(item => item.length >= 2 && item.length <= 60)).filter(group => group.length);
  });
}

export function normalizedRequirements(description: string) {
  const clauses = description.split(/\n|(?<=[.!?])\s+/).map(line => line.trim()).filter(Boolean);
  const requiredSkills = explicitSkillTerms(description);
  const experienceYears = clauses.flatMap(line => [...line.matchAll(/\b(\d+(?:\.\d+)?)\s*\+?\s+years? (?:of )?(?:professional |work )?experience/gi)].map(match => Number(match[1])));
  const graduationYears = [...new Set(clauses.flatMap(line => [...line.matchAll(/\b20\d\d\b/g)].map(match => Number(match[0]))))];
  const degrees = [...new Set(clauses.flatMap(line => line.match(/\b(?:btech|b\.\s*tech|b\.e\.?|be|bsc|mtech|m\.\s*tech|msc|bachelor(?:'s)?|master(?:'s)?)\b/gi) ?? []))];
  const compensation = clauses.map(line => parseCompensation(line)).find(Boolean);
  return { requiredSkills, experienceYears, graduationYears, degrees, compensation: annualizedCompensation(compensation) ?? null };
}

function normalizedDegree(value: string) {
  return value.toLowerCase().replace(/[.\-]/g, '').replace(/\s+/g, ' ').trim()
    .replace(/bachelor(?:'s)?\s+of\s+technology/g, 'btech')
    .replace(/bachelor(?:'s)?\s+of\s+engineering/g, 'be')
    .replace(/bachelor(?:'s)?\s+of\s+science/g, 'bsc')
    .replace(/master(?:'s)?\s+of\s+technology/g, 'mtech')
    .replace(/master(?:'s)?\s+of\s+science/g, 'msc');
}

function degreeTerms(evidence: string) {
  const terms = evidence.match(/\b(?:b\s*\.\s*tech|btech|b\s*\.\s*e\.?|b\s*\.\s*sc|bsc|m\s*\.\s*tech|mtech|m\s*\.\s*sc|msc|bachelor(?:'s)?(?:\s+degree)?|master(?:'s)?(?:\s+degree)?)\b/gi) ?? [];
  return [...new Set(terms.map(normalizedDegree))];
}

function degreeEquivalent(candidate: string, required: string) {
  if (candidate === required || candidate.includes(required) || required.includes(candidate)) return true;
  const groups = [
    new Set(['btech', 'be', 'bachelor', 'bachelor degree']),
    new Set(['bsc', 'bachelor science']),
    new Set(['mtech', 'master', 'master degree']),
    new Set(['msc', 'master science']),
  ];
  return groups.some(group => group.has(candidate) && group.has(required));
}

function skillMatches(candidate: string, required: string) {
  const normalize = (value: string) => value.toLowerCase().replace(/[.\s-]/g, '');
  const aliases: Record<string, string> = { javascript: 'js', typescript: 'ts', reactjs: 'react', nodejs: 'node' };
  const left = aliases[normalize(candidate)] ?? normalize(candidate);
  const right = aliases[normalize(required)] ?? normalize(required);
  return left === right;
}

function applicationDeadline(clauses: string[]) {
  const dates = clauses.flatMap(evidence => {
    const match = evidence.match(/\b(?:(original|extended|updated|revised|new)\s+)?(?:applications? close|application deadline)\s*:\s*(\d{4}-\d{2}-\d{2})\b/i);
    if (!match) return [];
    const date = new Date(`${match[2]}T00:00:00.000Z`);
    const valid = Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === match[2];
    return [{ revision: match[1]?.toLowerCase(), date: match[2], valid, evidence }];
  });
  const revisions = dates.filter(entry => entry.revision && entry.revision !== 'original');
  const effective = revisions.length ? revisions : dates.filter(entry => entry.revision !== 'original');
  const candidates = effective.length ? effective : dates;
  const first = candidates[0];
  const confirmed = first?.valid && candidates.every(entry => entry.valid && entry.date === first.date);
  return { current: confirmed ? first : undefined, needsReview: candidates.length > 0 && !confirmed };
}

function listingCompensation(clauses: string[]) {
  const stated = clauses.flatMap(clause => {
    if (!/\b(salary|stipend|compensation|pay)\b/i.test(clause)) return [];
    if (/\b(?:after|upon (?:completion|confirmation)|up to|performance[- ]based|bonus|commission)\b/i.test(clause)) return [];
    const pay = parseCompensation(clause);
    return pay ? [pay] : [];
  });
  const first = stated[0];
  if (!first || stated.some(pay => pay.currency !== first.currency || pay.period !== first.period)) return undefined;
  return stated.reduce((lowest, pay) => pay.low < lowest.low || (pay.low === lowest.low && pay.high < lowest.high) ? pay : lowest);
}

export function assess(profile: Candidate, job: Vacancy) {
  const clauses = job.description.split(/\n|(?<=[.!?])\s+/).map(line => line.trim()).filter(Boolean);
  const normalized = normalizedRequirements(job.description);
  const tech = clauses.filter(line => /\b(?:required skills|must know|experience with|proficien\w* in)\b/i.test(line));
  const skills = profile.skills.flatMap(skill => tech
    .filter(line => skillPattern(skill).test(line))
    .slice(0, 1).map(evidence => ({ skill, evidence })));
  const checks: { evidence: string; explanation: string; result: 'pass' | 'fail' | 'unknown' }[] = [];

  for (const evidence of clauses) {
    const cgpa = evidence.match(/\b(?:minimum|required)\s+(?:CGPA\s*(?:of|:)?\s*)?(\d+(?:\.\d+)?)\s*(?:\/\s*10\s*)?(?:CGPA\b|(?<=\d)\s*\/\s*10\b)/i)
      ?? evidence.match(/\bminimum\s+CGPA\s*(?:of|:)?\s*(\d+(?:\.\d+)?)/i);
    const cutoff = cgpa?.[1] === undefined ? undefined : Number(cgpa[1]);
    if (cutoff !== undefined && cutoff <= 10 && !/\/\s*(?!10\b)\d/.test(evidence)) {
      checks.push({ evidence, explanation: `Minimum CGPA ${cutoff}. Candidate CGPA ${profile.cgpa ?? 'unprovided'}.`,
        result: profile.cgpa === undefined ? 'unknown' : profile.cgpa >= cutoff ? 'pass' : 'fail' });
    }
    if (/\b(?:work authorization|authorized to work|right to work)\b/i.test(evidence)
      && /\b(?:required|must|eligible)\b/i.test(evidence)) {
      checks.push({ evidence, explanation: `Work authorization required. Candidate authorization ${profile.workAuthorization === undefined ? 'unprovided' : profile.workAuthorization ? 'confirmed' : 'not confirmed'}.`,
        result: profile.workAuthorization === undefined ? 'unknown' : profile.workAuthorization ? 'pass' : 'fail' });
    }
    for (const [level, value] of [[10, profile.class10], [12, profile.class12]] as const) {
      const requirement = evidence.match(new RegExp(`(?:minimum|required)\\s+(\\d{1,3}(?:\\.\\d+)?)\\s*%[\\s\\w]{0,20}class\\s*${level}\\b`, 'i'));
      const minimum = Number(requirement?.[1]);
      if (!requirement || minimum > 100) continue;
      checks.push({ evidence, explanation: `Class ${level} minimum ${minimum}%. Candidate result ${value ?? 'unprovided'}.`,
        result: value === undefined ? 'unknown' : value >= minimum ? 'pass' : 'fail' });
    }
    const degree = degreeTerms(evidence);
    if (degree.length && /\b(?:degree|qualification|graduate|education)\b/i.test(evidence)
      && /\b(?:required|mandatory|must have|minimum)\b/i.test(evidence)) {
      const candidateDegree = profile.degree ? normalizedDegree(profile.degree) : undefined;
      const candidateDegreeTerms = profile.degree ? degreeTerms(profile.degree) : [];
      const equivalent = /\b(?:or|and) equivalent\b/i.test(evidence);
      const matches = candidateDegree && degree.some(term => candidateDegreeTerms.some(candidateTerm => degreeEquivalent(candidateTerm, term)
        || candidateDegree.includes(term) || term.includes(candidateDegree)));
      checks.push({ evidence,
        explanation: `Required degree ${degree.join(' or ')}. Candidate degree ${profile.degree ?? 'unprovided'}.`,
        result: candidateDegree === undefined || (!matches && equivalent) ? 'unknown' : matches ? 'pass' : 'fail' });
    }
    const years = evidence.match(/\b(?:(minimum of|minimum|at least|requires|up to|at most)\s+)?(\d+(?:\.\d+)?)(?:\s*[-–]\s*(\d+(?:\.\d+)?)|\+)?\s+years? (?:of )?(?:professional |work )?experience(?:\s+required)?/i);
    if (years && (/\brequired\b/i.test(evidence) || /^(?:minimum|at least|requires)/i.test(years[1] ?? ''))) {
      const minimum = Number(years[2]);
      const ambiguous = /\b(up to|at most|preferred|or equivalent)\b/i.test(evidence) || (years[3] && Number(years[3]) < minimum);
      checks.push({ evidence, explanation: ambiguous ? 'Experience wording needs review before applying.' :
        `Required experience ${minimum} years. Candidate experience ${profile.experienceYears ?? 'unprovided'}.`,
        result: ambiguous || profile.experienceYears === undefined ? 'unknown' : profile.experienceYears >= minimum ? 'pass' : 'fail' });
    }
    const batchYears = [...evidence.matchAll(/\b20\d\d\b/g)].map(match => Number(match[0]));
    if (batchYears.length && /\b(?:class of|batch of|graduation years?)\b/i.test(evidence)
      && /\b(?:only|required|mandatory)\b/i.test(evidence)) {
      const alternatives = batchYears.filter((year, index) => batchYears.indexOf(year) === index);
      const range = /\b20\d\d\s*[-–]\s*20\d\d\b/.test(evidence);
      const accepted = range && alternatives.length >= 2
        ? profile.graduationYear !== undefined && profile.graduationYear >= Math.min(...alternatives) && profile.graduationYear <= Math.max(...alternatives)
        : profile.graduationYear !== undefined && alternatives.includes(profile.graduationYear);
      checks.push({ evidence, explanation: `Required graduation year${alternatives.length > 1 ? 's' : ''} ${alternatives.join(', ')}. Candidate year ${profile.graduationYear ?? 'unprovided'}.`,
        result: profile.graduationYear === undefined ? 'unknown' : accepted ? 'pass' : 'fail' });
    }
  }

  const payment = clauses.flatMap(clause => clause.split(/[,;]|\b(?:but|however|whereas)\b/i)).map(clause => clause.trim()).find(line => /\b(?:registration|application|assessment|processing)\s+fee\b|\bpayment required\b/i.test(line)
    && !/\b(?:no|without|zero)\s+(?:(?:registration|application|assessment|processing)\s+)?fees?\b/i.test(line));
  const unpaid = clauses.find(line => /\bunpaid (?:internship|role|position)\b/i.test(line) && !/\bnot unpaid\b/i.test(line));
  const caution = clauses.find(line => /\b(?:unpaid internship|commission[- ]only|performance[- ]only)\b/i.test(line));
  const deadline = applicationDeadline(clauses);
  const expired = Boolean(deadline.current && deadline.current.date < new Date().toISOString().slice(0, 10));
  const excluded = profile.exclusions.some(company => company.toLowerCase() === job.company.toLowerCase());
  const location = profile.locations.some(item => item.toLowerCase() === job.location.toLowerCase());
  const interest = profile.roles?.split(/[,;]/).some(role => role.trim().length >= 3 && 'title' in job && String(job.title).toLowerCase().includes(role.trim().toLowerCase()));
  const requiredSkills = explicitSkillTerms(job.description);
  const skillGroups = requiredSkillGroups(job.description);
  const matchedRequirements = requiredSkills.filter(item => profile.skills.some(skill => skillMatches(skill, item)));
  const matchedGroups = skillGroups.filter(group => group.some(item => profile.skills.some(skill => skillMatches(skill, item))));
  const effectiveMissingSkills = requiredSkills.filter(item => {
    const group = skillGroups.find(candidate => candidate.includes(item));
    return group ? !matchedGroups.some(matched => matched === group) : !matchedRequirements.includes(item);
  });
  const experience = checks.filter(check => check.explanation.startsWith('Required experience'));
  const education = checks.filter(check => !experience.includes(check));
  const preferredPay = /\bintern(?:ship)?\b/i.test(job.title ?? '') ? profile.minStipend || profile.minCompensation : profile.minCompensation;
  const minimum = parseCompensation(preferredPay ?? '');
  const postedPay = listingCompensation(clauses);
  const annualMinimum = annualizedCompensation(minimum);
  const annualPosted = annualizedCompensation(postedPay);
  const comparableMinimum = convertAnnualized(annualMinimum);
  const comparablePosted = convertAnnualized(annualPosted);
  const payComparable = comparableMinimum && comparablePosted && comparableMinimum.currency === comparablePosted.currency;
  const payDecision = payComparable ? comparablePosted.low >= comparableMinimum.low ? 'meets_minimum' : comparablePosted.high >= comparableMinimum.low ? 'range_overlaps' : 'below_minimum' : 'unknown';
  const breakdown = [
    { factor: 'Skills', points: requiredSkills.length ? Math.round(35 * matchedRequirements.length / requiredSkills.length) : Math.min(35, skills.length * 10), max: 35 },
    { factor: 'Education and graduation', points: education.length && education.every(check => check.result === 'pass') ? 20 : 0, max: 20 },
    { factor: 'Experience', points: experience.length && experience.every(check => check.result === 'pass') ? 15 : 0, max: 15 },
    { factor: 'Compensation', points: payDecision === 'meets_minimum' ? 15 : 0, max: 15 },
    { factor: 'Location', points: location ? 10 : 0, max: 10 },
    { factor: 'Role interest', points: interest ? 5 : 0, max: 5 },
  ];
  const points = breakdown.reduce((sum, row) => sum + row.points, 0);
  const failed = checks.some(check => check.result === 'fail');
  const missingSkills = effectiveMissingSkills;
  const confirmedEligible = !failed && checks.length > 0 && checks.every(check => check.result === 'pass') && missingSkills.length === 0 && points >= 70;
  return {
    score: failed ? 0 : points,
    classification: failed ? 'ineligible' : confirmedEligible ? 'eligible' : skills.length || checks.some(check => check.result === 'pass') ? 'potentially_eligible' : 'insufficient_information',
    skills,
    checks,
    breakdown,
    compensation: { status: payDecision, listing: postedPay ?? null, preference: minimum ?? null },
    missingSkills,
    normalizedRequirements: normalized,
    explanations: [...checks.map(check => check.explanation),
      ...skills.map(item => `${item.skill} appears in a qualifications clause.`),
      location ? 'Location matches a stated preference.' : 'Location preference match is unconfirmed.',
      ...(postedPay ? [`Listed compensation ${postedPay.evidence}. ${payDecision === 'unknown' ? 'No comparable confirmed preference.' : payDecision.replaceAll('_', ' ')}.`] : []),
      ...(interest ? ['Listing title matches a stated role interest.'] : []),
      ...(expired && deadline.current ? [`The stated application deadline has passed (UTC date). ${deadline.current.evidence}`] : []),
      ...(deadline.needsReview ? ['Review the conflicting or invalid deadline dates in the original listing.'] : []),
      'Unverified requirements earn zero points. Review requirements in the original listing.'],
    risk: {
      level: payment ? 'high_risk' : caution ? 'caution' : 'unverified',
      evidence: payment ?? caution ?? 'Independent company verification is unavailable.',
      blocked: Boolean(payment || excluded || expired || (unpaid && profile.rejectUnpaid)),
      excluded,
      expired,
      restrictions: [...(payment ? ['Listing requests a payment'] : []), ...(excluded ? ['Company is excluded in your preferences'] : []),
        ...(unpaid && profile.rejectUnpaid ? ['Unpaid roles are blocked in your preferences'] : []),
        ...(expired ? ['The stated application deadline has passed'] : [])],
    },
  };
}
