import { Prisma, PrismaClient } from '@prisma/client';

type LegacyProfile = {
  degree?: unknown;
  specialization?: unknown;
  graduationYear?: unknown;
  cgpa?: unknown;
  skills?: unknown;
  experience?: unknown;
  internships?: unknown;
  projects?: unknown;
  jobSources?: unknown;
};

type DbClient = PrismaClient | Prisma.TransactionClient;

const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : undefined;
const lines = (value: unknown) => text(value)?.split(/\r?\n|\s*;\s*/).map(item => item.trim()).filter(Boolean) ?? [];

/**
 * Idempotently materializes legacy JSON profile data into normalized tables.
 * Existing normalized rows are preserved; this is safe to run on every deploy.
 */
export async function backfillNormalizedProfileEntities(db: DbClient): Promise<{ profiles: number; education: number; skills: number; experiences: number; projects: number; companies: number; jobSources: number }> {
  const counters = { profiles: 0, education: 0, skills: 0, experiences: 0, projects: 0, companies: 0, jobSources: 0 };
  const profiles = await db.profile.findMany({ select: { userId: true, data: true } });
  for (const profile of profiles) {
    try {
    const data = (profile.data && typeof profile.data === 'object' ? profile.data : {}) as LegacyProfile;
    counters.profiles += 1;
    const degree = text(data.degree);
    const field = text(data.specialization);
    const year = typeof data.graduationYear === 'number' && Number.isInteger(data.graduationYear) ? data.graduationYear : undefined;
    if (degree || field || year) {
      const existing = await db.education.findFirst({ where: { userId: profile.userId, degree: degree ?? null, field: field ?? null, graduationYear: year ?? null } });
      if (!existing) { await db.education.create({ data: { userId: profile.userId, institution: 'Profile history', degree, field, graduationYear: year, grade: typeof data.cgpa === 'number' ? String(data.cgpa) : undefined } }); counters.education += 1; }
    }
    const skills = Array.isArray(data.skills) ? data.skills.map(text).filter((item): item is string => Boolean(item)) : [];
    for (const name of [...new Set(skills.map(item => item.trim()))]) {
      const normalizedName = name.toLowerCase();
      const existing = await db.skill.findUnique({ where: { userId_normalizedName: { userId: profile.userId, normalizedName } } });
      if (!existing) { await db.skill.create({ data: { userId: profile.userId, name, normalizedName, source: 'profile_backfill' } }); counters.skills += 1; }
    }
    const experienceLines = [...lines(data.experience), ...lines(data.internships)];
    for (const line of experienceLines) {
      const [companyPart, titlePart] = line.split(/\s+(?:at|@|[-–—|])\s+/i).map(item => item.trim());
      const company = titlePart ? companyPart : 'Profile history';
      const title = titlePart || line;
      const existing = await db.experience.findFirst({ where: { userId: profile.userId, company, title } });
      if (!existing) { await db.experience.create({ data: { userId: profile.userId, company, title, description: line } }); counters.experiences += 1; }
      if (company !== 'Profile history') {
        const normalizedName = company.toLowerCase();
        const existingCompany = await db.company.findUnique({ where: { userId_normalizedName: { userId: profile.userId, normalizedName } } });
        if (!existingCompany) { await db.company.create({ data: { userId: profile.userId, name: company, normalizedName, verificationState: 'unverified' } }); counters.companies += 1; }
      }
    }
    for (const line of lines(data.projects)) {
      const existing = await db.project.findFirst({ where: { userId: profile.userId, name: line } });
      if (!existing) { await db.project.create({ data: { userId: profile.userId, name: line, description: line } }); counters.projects += 1; }
    }
    if (Array.isArray(data.jobSources)) for (const source of data.jobSources) {
      if (!source || typeof source !== 'object') continue;
      const item = source as Record<string, unknown>;
      const provider = text(item.provider); const board = text(item.board);
      if (!provider || !board) continue;
      const existing = await db.jobSource.findUnique({ where: { userId_provider_board: { userId: profile.userId, provider, board } } });
      if (!existing) { await db.jobSource.create({ data: { userId: profile.userId, provider, board, feedUrl: text(item.feedUrl), authorized: item.authorized === true } }); counters.jobSources += 1; }
    }
    } catch (error) {
      // A profile may be deleted concurrently during shutdown or test teardown.
      // Treat that race as a no-op rather than leaving startup in a failed state.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') continue;
      throw error;
    }
  }
  return counters;
}
