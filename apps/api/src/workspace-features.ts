import { Router, type Request, type Response, type NextFunction, type RequestHandler } from 'express';
import type { Prisma, PrismaClient } from '@prisma/client';
import { z } from 'zod';
import { assess, explicitSkillTerms, skillPattern, type Candidate } from './assessment.js';
import { checkCompany, companyDomain, listingRecruiters, recruitmentChannelEvidence } from './company.js';
import { aiAvailable, scoreInterviewAnswer, scoreMockInterview } from './interview-ai.js';
import { estimateCost } from './openai-transport.js';
import { aiTasks, runGroundedAi } from './grounded-ai.js';
import { learningRoadmap, marketSignals, simulationStatus, stageCounts } from './impact.js';
import { reviewPdf } from './resume-document.js';
import { qualityReview } from './quality.js';
import { recipientSchema } from './gmail.js';
import { renderCareerIcs } from './calendar.js';
import { budgetExceeded, type AgentName } from './agent-budget.js';
import { claimAgentExecution, normalizeToolTrace, runtimeMetadata, withAgentTimeout } from './agent-runtime.js';

const wrap = (handler: (req: Request, res: Response) => Promise<unknown>): RequestHandler =>
  (req: Request, res: Response, next: NextFunction) => { void handler(req, res).catch(next); };
const httpsUrl = z.url({ protocol: /^https$/ }).max(2000);
const contactInput = z.object({
  name: z.string().trim().max(120).default(''), company: z.string().trim().min(1).max(160),
  role: z.string().trim().max(120).default(''), email: recipientSchema.transform(value => value.toLowerCase()),
  sourceUrl: httpsUrl.optional(), evidence: z.string().trim().min(3).max(500),
  notes: z.string().trim().max(2000).default(''),
});

const tracked = ['applied', 'recruiter_replied', 'simulated', 'simulated_reply', 'external_reported',
  'assessment', 'shortlisted', 'interview_scheduled', 'offer_received', 'rejected'] as const;
const outcomes = ['assessment', 'shortlisted', 'interview_scheduled', 'offer_received', 'rejected', 'withdrawn'] as const;

export function extractProfileSuggestions(text: string, confirmedSkills: string[] = []) {
  const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
  const first = lines[0] ?? '';
  const name = /^(?:[\p{L}][\p{L}'’-]*\s+){1,3}[\p{L}][\p{L}'’-]*$/u.test(first) && !/resume|profile|curriculum vitae|developer|engineer/i.test(first) ? first : null;
  const email = lines.flatMap(line => line.match(/[a-z0-9._+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi) ?? []).find(value => z.email().safeParse(value).success) ?? null;
  const listedSkills = new Set(confirmedSkills.map(skill => skill.toLowerCase()));
  const skills = lines.flatMap(line => line.match(/^skills\s*:\s*(.+)/i)?.[1]?.split(/[,;|]/) ?? []).map(skill => skill.trim())
    .filter(skill => skill.length >= 2 && skill.length <= 60 && !listedSkills.has(skill.toLowerCase()));
  const degree = lines.find(line => /\b(?:B\.?Tech|M\.?Tech|B\.?E\.?|M\.?E\.?|B\.?Sc|M\.?Sc|MBA|Bachelor|Master)\b/i.test(line))?.slice(0, 160) ?? null;
  const graduationYear = Number(lines.join(' ').match(/\b(?:graduat(?:ed|ion)|class of|batch)\D{0,30}(20\d{2})\b/i)?.[1]) || null;
  const cgpa = Number(lines.join(' ').match(/\b(?:CGPA|GPA)\s*(?:of|:)?\s*(\d(?:\.\d{1,2})?)\s*(?:\/\s*10)?\b/i)?.[1]) || null;
  const projectStart = lines.findIndex(line => /^projects?\s*:?$/i.test(line));
  const projectLines = projectStart >= 0 ? lines.slice(projectStart + 1) : [];
  const nextSection = projectLines.findIndex(line => /^(?:experience|education|skills|certifications?)\s*:?$/i.test(line));
  const projects = projectLines.slice(0, nextSection >= 0 ? nextSection : projectLines.length).join('\n').slice(0, 4000) || null;
  const section = (pattern: RegExp) => {
    const start = lines.findIndex(line => pattern.test(line));
    if (start < 0) return null;
    const remainder = lines.slice(start + 1);
    const end = remainder.findIndex(line => /^(?:experience|internships?|projects?|education|skills|certifications?)\s*:?$/i.test(line));
    return remainder.slice(0, end >= 0 ? end : remainder.length).join('\n').slice(0, 4000) || null;
  };
  return { name, email, skills: [...new Set(skills)].slice(0, 15), degree, graduationYear, cgpa, projects,
    experience: section(/^experience\s*:?$/i), internships: section(/^internships?\s*:?$/i) };
}

export function semanticResumeMatch(resumeText: string, listingText: string) {
  const lines = resumeText.split(/\n|(?<=[.!?])\s+/).map(line => line.trim()).filter(Boolean);
  return explicitSkillTerms(listingText, true).slice(0, 25).map(term => {
    const exact = lines.find(line => skillPattern(term).test(line));
    if (exact) return { term, evidence: exact.slice(0, 200), confidence: 1 };
    const tokens = term.toLowerCase().split(/[^a-z0-9+#]+/).filter(token => token.length > 2);
    const candidate = lines.map(line => ({ line, score: tokens.filter(token => line.toLowerCase().includes(token)).length / Math.max(1, tokens.length) }))
      .sort((left, right) => right.score - left.score)[0];
    return candidate && candidate.score >= 0.5 ? { term, evidence: candidate.line.slice(0, 200), confidence: Number(candidate.score.toFixed(2)) } : { term, evidence: undefined, confidence: 0 };
  });
}

export function workspaceFeatures(db: PrismaClient, getProfile: (id: string) => Promise<Candidate>, limit: RequestHandler) {
  const router = Router();
  const owner = (res: Response): { id: string; demo: boolean } => res.locals.user;
  const getJob = (req: Request, res: Response) => db.job.findFirstOrThrow({ where: { id: String(req.params.id), userId: owner(res).id } });
  const getApplication = (req: Request, res: Response) => db.application.findFirstOrThrow({
    where: { id: String(req.params.id), job: { userId: owner(res).id } }, include: { job: true },
  });

  router.get('/jobs/:id/company', wrap(async (req, res) => {
    const job = await getJob(req, res);
    res.json(await db.companyCheck.findMany({ where: { jobId: job.id }, take: 20, orderBy: { createdAt: 'desc' } }));
  }));
  router.post('/jobs/:id/company', limit, wrap(async (req, res) => {
    const job = await getJob(req, res);
    const { legalName, lei } = z.object({
      legalName: z.string().trim().min(2).max(160),
      lei: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{20}$/).optional(),
    }).parse(req.body);
    const started = Date.now();
    const report = owner(res).demo
      ? { source: 'Synthetic fixture', sourceUrl: null, status: job.company === 'Tern Systems' ? 'entity_name_matched' : 'unverified',
          evidence: { searchedName: legalName, limitation: 'Simulated registry result. This company is synthetic.', candidates: [] } }
      : await checkCompany(job.company, legalName, fetch, lei).catch(() => null);
    if (!report) {
      await db.decisionEvent.create({ data: { jobId: job.id, step: 'company_verification', outcome: 'provider_unavailable', durationMs: Date.now() - started, detail: {} } });
      return res.status(502).json({ error: 'Company registry unavailable. Existing evidence has been retained.' });
    }
    const channel = recruitmentChannelEvidence(job.url ?? undefined, listingRecruiters(job.description)[0]?.email ?? undefined, job.url ? [companyDomain(job.url)] : []);
    const result = await db.$transaction(async tx => {
      const check = await tx.companyCheck.create({ data: { ...report, evidence: { ...(report.evidence as object), channel }, jobId: job.id } });
      await tx.decisionEvent.create({ data: { jobId: job.id, step: 'company_verification', outcome: report.status,
        durationMs: Date.now() - started, detail: { companyCheckId: check.id, source: report.source } } });
      return check;
    });
    return res.status(201).json(result);
  }));

  router.get('/recruiters', wrap(async (_req, res) => res.json(await db.recruiterContact.findMany({
    where: { userId: owner(res).id }, orderBy: { updatedAt: 'desc' }, take: 250,
  }))));
  router.post('/recruiters', wrap(async (req, res) => {
    const input = contactInput.parse(req.body);
    res.status(201).json(await db.recruiterContact.create({ data: { ...input, userId: owner(res).id, source: 'candidate_provided' } }));
  }));
  router.patch('/recruiters/:id', wrap(async (req, res) => {
    const input = contactInput.pick({ name: true, role: true, notes: true }).parse(req.body);
    res.json(await db.recruiterContact.update({ where: { id: String(req.params.id), userId: owner(res).id }, data: input }));
  }));
  router.delete('/recruiters/:id', wrap(async (req, res) => {
    await db.recruiterContact.delete({ where: { id: String(req.params.id), userId: owner(res).id } });
    res.status(204).end();
  }));
  router.post('/jobs/:id/recruiters', wrap(async (req, res) => {
    const job = await getJob(req, res);
    const account = owner(res);
    const sourceUrl = httpsUrl.safeParse(job.url);
    const matches = listingRecruiters(job.description);
    const execution = await claimAgentExecution(db, account.id, 'recruiter', 'discover_recruiters', { jobId: job.id, source: 'listing_text' });
    if (!execution) return res.status(409).json({ error: 'The recruiter agent is already running for your workspace' });
    const started = Date.now();
    const records = matches.map(match => ({ ...match, jobId: job.id, userId: account.id, company: job.company,
      name: '', role: 'Recruitment contact', source: job.source === 'synthetic_demo' ? 'synthetic_listing' : 'listing_text',
      sourceUrl: sourceUrl.success ? sourceUrl.data : undefined }));
    const created = await db.$transaction(async tx => {
      const result = await tx.recruiterContact.createMany({ data: records, skipDuplicates: true });
      await tx.decisionEvent.create({ data: { jobId: job.id, step: 'recruiter_discovery', outcome: 'completed', detail: { found: matches.length, added: result.count } } });
      return result.count;
    });
    await db.agentExecution.update({ where: { id: execution.id }, data: { status: 'completed', finishedAt: new Date(), durationMs: Date.now() - started,
      metadata: { jobId: job.id, source: 'listing_text', toolTrace: [{ tool: 'extract_published_recruitment_contacts', input: { source: 'listing_text' }, outputIds: records.map(record => record.email), outputCount: records.length, durationMs: Date.now() - started }] } as Prisma.InputJsonValue } });
    res.json({ found: matches.length, created });
  }));

  router.get('/impact', wrap(async (_req, res) => {
    const { id, demo } = owner(res);
    const [candidate, jobs, applications, decisionGroups, eligibilityJobs] = await Promise.all([
      getProfile(id),
      db.job.findMany({ where: { userId: id }, orderBy: { createdAt: 'desc' }, take: 500 }),
      db.application.findMany({
        where: { job: { userId: id } }, select: { job: { select: { source: true } }, createdAt: true, status: true,
          events: { select: { status: true, createdAt: true, source: true } } },
      }),
      db.decisionEvent.groupBy({ by: ['step'], where: { job: { userId: id } }, _count: { _all: true } }),
      db.decisionEvent.findMany({ where: { job: { userId: id }, step: 'eligibility_and_risk' }, select: { jobId: true }, distinct: ['jobId'] }),
    ]);
    const sources = [...new Set(applications.map(item => item.job.source))].map(source => {
      const items = applications.filter(item => item.job.source === source);
      const attempts = items.filter(item => item.events.some(event => demo ? simulationStatus(event.status) : event.status === 'applied' && event.source === 'workflow'));
      const replies = attempts.filter(item => item.events.some(event => demo ? event.status === 'simulated_reply' : event.status === 'recruiter_replied'));
      return { source, attempts: attempts.length, replies: replies.length, rate: attempts.length ? replies.length / attempts.length : null };
    });
    const byDay = new Map<string, number>();
    const outcomes: Record<string, number> = {};
    for (const application of applications) {
      const day = application.createdAt.toISOString().slice(0, 10);
      byDay.set(day, (byDay.get(day) ?? 0) + 1);
      outcomes[application.status] = (outcomes[application.status] ?? 0) + 1;
    }
    const skills = marketSignals(jobs, candidate);
    const roadmap = learningRoadmap(skills);
    const evaluated = eligibilityJobs.length;
    const drafts = decisionGroups.find(group => group.step === 'draft_preparation')?._count._all ?? 0;
    res.json({
      demo, sampleJobs: jobs.length, sources, outcomes, stageCounts: stageCounts(applications), skills, roadmap,
      activity: [...byDay].sort(([left], [right]) => left.localeCompare(right)).map(([day, count]) => ({ day, count })),
      evaluated, drafts, estimatedMinutes: evaluated * 2 + drafts * 4,
      estimateBasis: 'Illustrative estimate of two minutes per fit check and four minutes per prepared draft. No time study has been conducted.',
    });
  }));
  router.get('/activity', wrap(async (_req, res) => res.json(await db.decisionEvent.findMany({
    where: { job: { userId: owner(res).id } }, include: { job: { select: { title: true, company: true } } },
    take: 100, orderBy: { createdAt: 'desc' },
  }))));
  router.get('/jobs/:id/timeline', wrap(async (req, res) => {
    const job = await getJob(req, res);
    const [decisions, application] = await Promise.all([
      db.decisionEvent.findMany({ where: { jobId: job.id }, take: 100, orderBy: { createdAt: 'desc' } }),
      db.application.findUnique({ where: { jobId: job.id }, include: { events: { take: 100, orderBy: { createdAt: 'desc' } } } }),
    ]);
    res.json({
      imported: { source: job.source, createdAt: job.createdAt, url: job.url },
      decisions, applicationEvents: application?.events ?? [],
    });
  }));

  router.post('/jobs/:id/insights', limit, wrap(async (req, res) => {
    const job = await getJob(req, res);
    const account = owner(res);
    const { task, resumeId } = z.object({ task: aiTasks, resumeId: z.uuid().optional() }).parse(req.body);
    if (task === 'resume' && !resumeId) return res.status(400).json({ error: 'Choose a resume version for this review' });
    const resume = task === 'resume' && resumeId
      ? await db.resume.findFirstOrThrow({ where: { id: resumeId, userId: account.id }, select: { text: true } })
      : null;
    const candidate = await getProfile(account.id);
    const report = assess(candidate, job);
    const started = Date.now();
    const criteria = job.description.split(/\n|(?<=[.!?])\s+/).map(value => value.trim()).filter(Boolean).slice(0, 18);
    const facts = [
      candidate.skills.length ? `Candidate confirmed skills: ${candidate.skills.join(', ')}` : '',
      candidate.degree ? `Candidate confirmed degree: ${candidate.degree}` : '',
      candidate.roles ? `Candidate preferred roles: ${candidate.roles}` : '',
      ...(resume ? report.skills.filter(entry => skillPattern(entry.skill).test(resume.text)).map(entry =>
        `Candidate-confirmed skill also present in selected resume: ${entry.skill}`) : []),
      candidate.locations.length ? `Candidate preferred locations: ${candidate.locations.join(', ')}` : '',
    ];
    const history = task === 'recommendations' ? await db.application.groupBy({
      by: ['status'], where: { job: { userId: account.id } }, _count: { _all: true },
    }) : [];
    const evidence = [`Role: ${job.title} at ${job.company}`, ...criteria, ...facts.filter(Boolean),
      `Deterministic assessment: ${report.classification}, ${report.score}/100`,
      ...history.map(row => `Recorded application status ${row.status}: ${row._count._all}`),
    ].map((text, index) => ({ id: `E${index + 1}`, text: text.slice(0, 500) }));
    if (!account.demo && !aiAvailable()) return res.status(503).json({ error: 'Configure the OpenAI provider to generate model-assisted insights' });
    const agent = task === 'application' ? 'application' : task === 'resume' ? 'resume' : task === 'recommendations' ? 'analytics' : 'eligibility' as AgentName;
    const runtime = runtimeMetadata(account.id, agent);
    const execution = await claimAgentExecution(db, account.id, agent, task, {
      jobId: job.id, resumeId: resumeId ?? null, source: account.demo ? 'synthetic' : 'openai',
    });
    if (!execution) return res.status(409).json({ error: 'This agent is already running for your workspace' });
    try {
      const result = account.demo ? {
        items: [{
          title: task === 'eligibility' ? 'Synthetic eligibility explanation' : task === 'application' ? 'Synthetic application suggestion' : task === 'resume' ? 'Synthetic resume review' : 'Synthetic learning recommendation',
          text: task === 'eligibility' ? report.explanations.join(' ') :
            task === 'application' ? `Express interest in the ${job.title} role and mention only the skills you can demonstrate.` :
              task === 'resume' ? 'Highlight only profile skills with evidence in the selected resume.' : 'Prioritize one recurring job requirement and build a small project that demonstrates it.',
          evidence: [evidence[0], evidence.at(-1)!],
        }], inputTokens: undefined, outputTokens: undefined,
        // Synthetic demonstrations still expose a replayable, low-level
        // deterministic step; this keeps the trace honest without pretending
        // that a model or external provider ran.
        toolTrace: [{ tool: 'deterministic_career_analysis', input: { task, jobId: job.id },
          outputIds: evidence.map(item => item.id), outputCount: evidence.length, durationMs: Date.now() - started }],
      } : await withAgentTimeout(runGroundedAi(task, evidence), runtime.timeoutMs);
      const source = account.demo ? 'synthetic' : 'openai';
      const estimatedCostUsd = account.demo ? undefined : (estimateCost(result.inputTokens, result.outputTokens) ?? undefined);
      if (!account.demo && budgetExceeded(agent, { inputTokens: result.inputTokens, outputTokens: result.outputTokens, estimatedCostUsd })) {
        await db.agentExecution.update({ where: { id: execution.id }, data: { status: 'budget_exceeded', error: 'Configured agent token or cost budget exceeded.', finishedAt: new Date(), durationMs: Date.now() - started } });
        return res.status(429).json({ error: 'Configured AI budget exceeded. Adjust the agent budget or try again later.' });
      }
      await db.decisionEvent.create({ data: { jobId: job.id, step: task, outcome: source,
        durationMs: Date.now() - started, model: account.demo ? null : process.env.OPENAI_MODEL,
        inputTokens: result.inputTokens, outputTokens: result.outputTokens,
        detail: { source, estimatedCostUsd: estimatedCostUsd ?? null,
          items: result.items.map(item => ({ title: item.title, text: item.text.slice(0, 600), evidence: item.evidence })), toolTrace: JSON.parse(JSON.stringify('toolTrace' in result ? result.toolTrace : [])) },
      } });
      const toolTrace = normalizeToolTrace('toolTrace' in result ? result.toolTrace : []);
      await db.agentExecution.update({ where: { id: execution.id }, data: { status: 'completed', finishedAt: new Date(), durationMs: Date.now() - started,
        metadata: { jobId: job.id, resumeId: resumeId ?? null, source, inputTokens: result.inputTokens ?? null, outputTokens: result.outputTokens ?? null, estimatedCostUsd: estimatedCostUsd ?? null, budget: agent, runtime, toolTrace } as Prisma.InputJsonValue } });
      return res.json({ ...result, source });
    } catch {
      await db.agentExecution.update({ where: { id: execution.id }, data: { status: 'failed', error: 'Model output was unavailable or could not be grounded.', finishedAt: new Date(), durationMs: Date.now() - started } });
      await db.decisionEvent.create({ data: { jobId: job.id, step: task, outcome: 'provider_unavailable', durationMs: Date.now() - started, detail: {} } });
      return res.status(502).json({ error: 'Model output was unavailable or could not be grounded. Your draft and eligibility status were not changed.' });
    }
  }));

  router.post('/jobs/:id/practice-feedback', wrap(async (req, res) => {
    const job = await getJob(req, res);
    const input = z.object({ answer: z.string().trim().min(15).max(2500).optional(), answers: z.array(z.string().trim().min(15).max(2500)).min(1).max(5).optional() }).refine(value => Boolean(value.answer) !== Boolean(value.answers), 'Provide answer or answers').parse(req.body);
    const mock = input.answers ? scoreMockInterview(input.answers) : undefined;
    const single = input.answer ? scoreInterviewAnswer(input.answer) : undefined;
    const criteria = mock ? mock.answers.flatMap(item => item.criteria) : single!.criteria;
    const score = mock?.score ?? single!.score;
    const account = owner(res);
    const started = Date.now();
    const execution = await claimAgentExecution(db, account.id, 'interview', 'practice_feedback', { jobId: job.id, source: 'deterministic' });
    if (!execution) return res.status(409).json({ error: 'The interview agent is already running for your workspace' });
    await db.decisionEvent.create({ data: { jobId: job.id, step: 'mock_interview', outcome: 'feedback_ready',
      detail: { criteria, score, questionCount: input.answers?.length ?? 1, words: input.answers?.join(' ').split(/\s+/).length ?? input.answer!.split(/\s+/).length } } });
    await db.agentExecution.update({ where: { id: execution.id }, data: { status: 'completed', finishedAt: new Date(), durationMs: Date.now() - started,
      metadata: { jobId: job.id, source: 'deterministic', toolTrace: [{ tool: 'score_interview_answer', input: { questionCount: input.answers?.length ?? 1 }, outputIds: [job.id], outputCount: 1, durationMs: Date.now() - started }] } as Prisma.InputJsonValue } });
    res.json({ criteria, score, questionCount: input.answers?.length ?? 1, limitation: 'This local score measures answer-structure cues. It does not assess ability or hiring probability.' });
  }));

  router.get('/resumes/:id/profile-suggestions', wrap(async (req, res) => {
    const { id } = owner(res);
    const [resume, candidate] = await Promise.all([
      db.resume.findFirstOrThrow({ where: { id: String(req.params.id), userId: id }, select: { text: true } }),
      getProfile(id),
    ]);
    const suggestions = extractProfileSuggestions(resume.text, candidate.skills);
    res.json({ ...suggestions,
      limitation: 'These fields are suggestions from PDF text. Verify them against the original before importing.' });
  }));
  router.get('/resumes/:id/reviews', wrap(async (req, res) => res.json(await db.resumeReview.findMany({
    where: { resumeId: String(req.params.id), resume: { userId: owner(res).id } },
    include: { job: { select: { title: true, company: true } } }, orderBy: { createdAt: 'desc' }, take: 40,
  }))));
  router.post('/resumes/:id/reviews', wrap(async (req, res) => {
    const { id } = owner(res);
    const { jobId } = z.object({ jobId: z.uuid() }).parse(req.body);
    const [job, resume, candidate] = await Promise.all([
      db.job.findFirstOrThrow({ where: { id: jobId, userId: id } }),
      db.resume.findFirstOrThrow({ where: { id: String(req.params.id), userId: id } }),
      getProfile(id),
    ]);
    const report = assess(candidate, job);
    const keywords = explicitSkillTerms(job.description, true).slice(0, 25);
    const semantic = semanticResumeMatch(resume.text, job.description);
    const comparisons = keywords.map(term => {
      const match = semantic.find(item => item.term.toLowerCase() === term.toLowerCase());
      return { term, quote: match?.evidence ?? null, confidence: match?.confidence ?? 0 };
    });
    const verified = report.skills.map(skill => skill.skill);
    const artifact = {
      comparisons,
      suggestions: comparisons.filter(item => !item.quote).map(item => `Add evidence for ${item.term} only if you can demonstrate it.`),
      introduction: `I’m interested in the ${job.title} role.${verified.length ? ` My profile lists ${verified.join(', ')}.` : ''} I would be glad to discuss work that is relevant to the role.`,
      coverLetter: `Dear ${job.company} hiring team,\n\nI’m applying for the ${job.title} position.${verified.length ? ` I have listed ${verified.join(', ')} in my profile.` : ''}\n\nThank you for your consideration.`,
      formAnswers: [{ question: 'Why are you interested in this role?', suggestion: `Name one responsibility from the ${job.title} listing and relate it to a verified project or experience. Do not add a claim not present in your profile or resume.`, evidence: comparisons.filter(item => item.quote).slice(0, 2) }],
    };
    const review = await db.$transaction(async tx => {
      const saved = await tx.resumeReview.create({ data: { jobId, resumeId: resume.id, artifact } });
      await tx.decisionEvent.create({ data: { jobId, step: 'resume_review', outcome: 'awaiting_candidate_review', detail: { matched: comparisons.filter(item => item.quote).length, total: comparisons.length } } });
      return saved;
    });
    res.status(201).json(review);
  }));
  router.patch('/resumes/:id/reviews/:reviewId', wrap(async (req, res) => {
    const input = z.object({ approve: z.literal(true) }).parse(req.body);
    const updated = await db.resumeReview.updateMany({
      where: { id: String(req.params.reviewId), resumeId: String(req.params.id), resume: { userId: owner(res).id }, approvedAt: null },
      data: { approvedAt: input.approve ? new Date() : null },
    });
    if (!updated.count) return res.status(404).json({ error: 'Review is unavailable or already approved' });
    return res.status(204).end();
  }));

  router.get('/resumes/:id/reviews/:reviewId/pdf', wrap(async (req, res) => {
    const review = await db.resumeReview.findFirstOrThrow({
      where: { id: String(req.params.reviewId), resumeId: String(req.params.id), resume: { userId: owner(res).id }, approvedAt: { not: null } },
    });
    const { coverLetter } = z.object({ coverLetter: z.string().max(5000) }).parse(review.artifact);
    res.attachment('careerpilot-cover-letter.pdf').type('application/pdf').send(reviewPdf(coverLetter));
  }));

  router.get('/mailbox', wrap(async (_req, res) => {
    const { id, demo } = owner(res);
    const entries = await db.application.findMany({
      where: { job: { userId: id }, OR: [
        { gmailThreadId: { not: null } },
        ...(demo ? [{ events: { some: { status: 'simulated_reply' as const } } }] : []),
      ] },
      select: { id: true, status: true, recipient: true, gmailThreadId: true, gmailReplyId: true, gmailMailbox: true,
        followUpAt: true, gmailCheckedAt: true, job: { select: { title: true, company: true } },
        emailThread: { select: { messages: { where: { direction: 'inbound' }, orderBy: { createdAt: 'desc' },
          take: 1, select: { category: true } } } } },
      orderBy: { createdAt: 'desc' }, take: 100,
    });
    res.json({ demo, entries });
  }));

  router.get('/applications/:id/follow-up', wrap(async (req, res) => {
    const item = await getApplication(req, res);
    const account = owner(res);
    const candidate = await getProfile(account.id);
    if (!tracked.some(status => status === item.status)) return res.status(409).json({ error: 'A recorded submission is required before preparing a follow-up' });
    const started = Date.now();
    const execution = await claimAgentExecution(db, account.id, 'follow_up', 'prepare_follow_up', { applicationId: item.id, source: 'deterministic' });
    if (!execution) return res.status(409).json({ error: 'The follow-up agent is already running for your workspace' });
    const subject = `Follow-up on ${item.job.title} at ${item.job.company}`;
    const body = `Hello ${item.job.company} hiring team,\n\nI am following up on my application for ${item.job.title}. Please let me know if there is anything further I can provide. Thank you for your time.\n\n${candidate.name}`;
    await db.agentExecution.update({ where: { id: execution.id }, data: { status: 'completed', finishedAt: new Date(), durationMs: Date.now() - started,
      metadata: { applicationId: item.id, source: 'deterministic', toolTrace: [{ tool: 'prepare_follow_up_message', input: { applicationId: item.id }, outputIds: [item.id], outputCount: 1, durationMs: Date.now() - started }] } as Prisma.InputJsonValue } });
    res.json({
      subject, body,
    });
  }));
  router.get('/follow-ups/due', wrap(async (_req, res) => {
    const items = await db.application.findMany({
      where: { job: { userId: owner(res).id }, followUpAt: { lte: new Date() }, status: { in: ['applied', 'recruiter_replied', 'external_reported'] } },
      orderBy: { followUpAt: 'asc' }, take: 50, select: { id: true, followUpAt: true, subject: true, status: true, job: { select: { title: true, company: true } } },
    });
    return res.json(items);
  }));
  router.get('/calendar.ics', wrap(async (_req, res) => {
    const items = await db.application.findMany({
      where: { job: { userId: owner(res).id }, status: 'interview_scheduled', followUpAt: { not: null } },
      select: { id: true, followUpAt: true, job: { select: { title: true, company: true, url: true } } }, orderBy: { followUpAt: 'asc' }, take: 100,
    });
    const ics = renderCareerIcs(items.flatMap(item => item.followUpAt ? [{ id: item.id, startsAt: item.followUpAt, title: item.job.title, company: item.job.company, url: item.job.url }] : []));
    res.type('text/calendar').set('Content-Disposition', 'attachment; filename="careerpilot.ics"').send(ics);
  }));

  router.post('/applications/:id/quality', wrap(async (req, res) => {
    const item = await getApplication(req, res);
    const { recipient, resumeId } = z.object({ recipient: recipientSchema.optional(), resumeId: z.uuid().optional() }).parse(req.body);
    const account = owner(res);
    const [candidate, contact, resume] = await Promise.all([
      getProfile(account.id),
      recipient ? db.recruiterContact.findFirst({ where: { userId: account.id, company: item.job.company, email: recipient.toLowerCase(), source: 'listing_text' } }) : null,
      resumeId ? db.resume.findFirstOrThrow({ where: { id: resumeId, userId: account.id } }) : null,
    ]);
    const review = qualityReview(candidate, item.job, item, recipient, Boolean(contact), Boolean(resume));
    await db.decisionEvent.create({ data: { jobId: item.jobId, step: 'quality_review', outcome: review.blocked ? 'blocked' : 'reviewed', detail: { checks: review.checks } } });
    res.json(review);
  }));
  router.post('/applications/:id/handoff', wrap(async (req, res) => {
    const item = await getApplication(req, res);
    const candidate = await getProfile(owner(res).id);
    const review = qualityReview(candidate, item.job, item);
    const url = httpsUrl.safeParse(item.job.url);
    if (item.status !== 'approved' || review.report.risk.blocked || review.report.classification === 'ineligible' || !url.success) {
      return res.status(422).json({ error: 'An approved, eligible draft and HTTPS listing are required for browser handoff' });
    }
    await db.application.update({ where: { id: item.id }, data: { actionEvidence: { action: 'browser_handoff', authorization: 'candidate_approved', destination: url.data, fields: ['name', 'email', 'message'], generatedAt: new Date().toISOString() } } });
    await db.decisionEvent.create({ data: { jobId: item.jobId, step: 'browser_handoff', outcome: 'previewed',
      detail: { destination: companyDomain(url.data), fields: ['name', 'email', 'message'] } } });
    await db.auditLog.create({ data: { userId: owner(res).id, action: 'external_action.previewed', entity: 'application', entityId: item.id,
      detail: { action: 'browser_handoff', authorization: 'candidate_approved', destination: url.data, writesPerformed: false } } });
    return res.json({ url: url.data, fields: { name: candidate.name, email: candidate.email, message: item.body }, formAnswers: item.formAnswers ?? {}, steps: [
      'Confirm the destination and that form assistance is permitted.', 'Paste only into fields you recognize.',
      'Stop for CAPTCHAs, sensitive questions, legal declarations, and unexpected commitments.', 'Review and submit the application yourself.',
    ] });
  }));
  router.patch('/applications/:id/tracking', wrap(async (req, res) => {
    const item = await getApplication(req, res);
    const data = z.object({
      notes: z.string().trim().max(4000).optional(),
      followUpAt: z.iso.datetime().nullable().optional(),
      status: z.enum([...outcomes, 'external_reported', 'recruiter_replied']).optional(),
      submissionReference: z.string().trim().min(4).max(240).optional(),
    }).parse(req.body);
    const { status, submissionReference } = data;
    if (status && !(status === 'external_reported'
      ? item.status === 'approved' && submissionReference && !owner(res).demo
      : tracked.some(state => state === item.status))) {
      return res.status(409).json({ error: 'This outcome requires an existing submission or an external confirmation reference' });
    }
    if (!status && submissionReference) return res.status(400).json({ error: 'Choose a reported external submission to record a confirmation' });
    if (status && status === item.status) return res.status(409).json({ error: 'The application is already in this status' });
    const { followUpAt, notes } = data;
    const updated = await db.application.update({
      where: { id: item.id, status: item.status },
      data: { notes, followUpAt, status, ...(status === 'external_reported' ? { submissionReference, channel: 'manual' } : {}),
        ...(status && status !== item.status ? { events: { create: { status, source: 'candidate', note: submissionReference } } } : {}),
      },
    });
    if (followUpAt) {
      await db.notification.create({ data: { userId: owner(res).id, kind: 'follow_up_scheduled', message: `Follow-up scheduled for ${new Date(followUpAt).toISOString()}: ${item.job.title}` } });
    }
    if (String(status) === 'recruiter_replied') {
      await db.notification.create({ data: { userId: owner(res).id, kind: 'recruiter_reply', message: `Recruiter reply recorded for ${item.job.title}` } });
    }
    if (status) await db.auditLog.create({ data: { userId: owner(res).id, action: 'application.status_changed', entity: 'application', entityId: item.id,
      detail: { previous: item.status, next: status, source: 'candidate', submissionReference: submissionReference ?? null } } });
    return res.json(updated);
  }));
  return router;
}
