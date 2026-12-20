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
}

interface Vacancy {
  description: string;
  location: string;
  company: string;
}

export function skillPattern(skill: string) {
  return new RegExp(`(?<![\\w+#])${skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w+#])`, 'i');
}

export function assess(profile: Candidate, job: Vacancy) {
  const clauses = job.description.split(/\n|(?<=[.!?])\s+/).map(line => line.trim()).filter(Boolean);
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
    for (const [level, value] of [[10, profile.class10], [12, profile.class12]] as const) {
      const requirement = evidence.match(new RegExp(`(?:minimum|required)\\s+(\\d{1,3}(?:\\.\\d+)?)\\s*%[\\s\\w]{0,20}class\\s*${level}\\b`, 'i'));
      const minimum = Number(requirement?.[1]);
      if (!requirement || minimum > 100) continue;
      checks.push({ evidence, explanation: `Class ${level} minimum ${minimum}%. Candidate result ${value ?? 'unprovided'}.`,
        result: value === undefined ? 'unknown' : value >= minimum ? 'pass' : 'fail' });
    }
    const years = evidence.match(/\b(?:minimum of |minimum |at least |requires )?(\d+(?:\.\d+)?)\+?\s+years? (?:of )?(?:professional |work )?experience\s+required\b/i);
    if (years) {
      const minimum = Number(years[1]);
      checks.push({ evidence, explanation: `Required experience ${minimum} years. Candidate experience ${profile.experienceYears ?? 'unprovided'}.`,
        result: profile.experienceYears === undefined ? 'unknown' : profile.experienceYears >= minimum ? 'pass' : 'fail' });
    }
    const batch = evidence.match(/\b(?:only\s+(?:the\s+)?)?(?:class of|batch of|graduation year)\s*[:=]?\s*(20\d\d)\b/i);
    if (batch && /\b(?:only|required|mandatory)\b/i.test(evidence) && !/\b20\d\d\s*(?:[-–,/]|to|or|and)\s*20\d\d\b/i.test(evidence)) {
      checks.push({ evidence, explanation: `Required graduation year ${batch[1]}. Candidate year ${profile.graduationYear ?? 'unprovided'}.`,
        result: profile.graduationYear === undefined ? 'unknown' : profile.graduationYear === Number(batch[1]) ? 'pass' : 'fail' });
    }
  }

  const payment = clauses.find(line => /\b(?:registration|application|assessment|processing)\s+fee\b|\bpayment required\b/i.test(line)
    && !/\b(?:no|without|zero)\s+(?:(?:registration|application|assessment|processing)\s+)?fees?\b/i.test(line));
  const unpaid = clauses.find(line => /\bunpaid (?:internship|role|position)\b/i.test(line) && !/\bnot unpaid\b/i.test(line));
  const caution = clauses.find(line => /\b(?:unpaid internship|commission[- ]only|performance[- ]only)\b/i.test(line));
  const excluded = profile.exclusions.some(company => company.toLowerCase() === job.company.toLowerCase());
  const location = profile.locations.some(item => item.toLowerCase() === job.location.toLowerCase());
  const interest = profile.roles?.split(/[,;]/).some(role => role.trim().length >= 3 && 'title' in job && String(job.title).toLowerCase().includes(role.trim().toLowerCase()));
  const points = (interest ? 5 : 0) + Math.min(35, skills.length * 10) + (checks.length && checks.every(check => check.result === 'pass') ? 20 : 0) + (location ? 10 : 0);
  const failed = checks.some(check => check.result === 'fail');
  return {
    score: failed ? 0 : points,
    classification: failed ? 'ineligible' : skills.length || checks.some(check => check.result === 'pass') ? 'potentially_eligible' : 'insufficient_information',
    skills,
    checks,
    explanations: [...checks.map(check => check.explanation),
      ...skills.map(item => `${item.skill} appears in a qualifications clause.`),
      location ? 'Location matches a stated preference.' : 'Location preference match is unconfirmed.',
      ...(interest ? ['Listing title matches a stated role interest.'] : []),
      'Unverified requirements earn zero points. Review requirements in the original listing.'],
    risk: {
      level: payment ? 'high_risk' : caution ? 'caution' : 'unverified',
      evidence: payment ?? caution ?? 'Independent company verification is unavailable.',
      blocked: Boolean(payment || excluded || (unpaid && profile.rejectUnpaid)),
      excluded,
    },
  };
}
