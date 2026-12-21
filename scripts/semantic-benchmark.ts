import { PrismaClient } from '@prisma/client';
import { configuredLocalEmbeddingProvider, localEmbeddingProvider } from '../apps/api/src/local-embedding.js';
import { createEmbedding } from '../apps/api/src/semantic.js';
import { rankSemanticListings } from '../apps/api/src/semantic-ranking.js';

const scenarios = [
  { query: 'Automated accessibility checks for keyboard and screen reader users', jobs: [
    'Interface inclusion engineer. Validate websites against WCAG with assistive technology and ensure controls can be operated without a pointer.',
    'QA automation engineer. Maintain Selenium integration tests and verify transaction accuracy for nightly payment batches.',
    'Report writer. Review documentation for spelling and consistency.', ] },
  { query: 'Maintain Kubernetes clusters and investigate outages using observability tools', jobs: [
    'Cloud reliability specialist. Operate container orchestration and diagnose production incidents with metrics, traces and logs.',
    'Cloud visual designer. Lead production of graphics for cloud platform launch campaigns.',
    'Hardware technician. Repair printers and track inventory.', ] },
  { query: 'Build fraud classifiers with imbalanced tabular data and model monitoring', jobs: [
    'Applied machine learning scientist. Predict suspicious transactions from structured records with rare positive examples and track drift after deployment.',
    'Fraud investigator. Investigate complaints manually and present transaction reports to external partners.',
    'Web programmer. Build tabular reports for library books.', ] },
  { query: 'Optimize query plans and preserve database availability during schema changes', jobs: [
    'Database performance engineer. Tune indexes and SQL execution plans, and ship zero-downtime migrations for relational data.',
    'Data entry assistant. Add content to a database and check schedule availability.',
    'Product designer. Optimize visual layout for tablets.', ] },
  { query: 'Develop Android apps with offline synchronization and accessible navigation', jobs: [
    'Mobile developer. Implement native features in Kotlin, queue changes without connectivity, and design TalkBack-friendly interaction.',
    'Android phone technician. Repair devices and provide customer assistance.',
    'Network engineer. Configure remote office connectivity and deploy switches.', ] },
  { query: 'Manage latency and memory allocation for real-time game graphics', jobs: [
    'Rendering engineer. Optimize frame pacing, GPU resources and C++ memory use for interactive 3D titles.',
    'Real estate graphics designer. Create campaign artwork for property brochures.',
    'Capacity planner. Manage cloud memory allocation for scheduled backups.', ] },
];

async function main() {
const modelDirectory = process.env.LOCAL_EMBEDDING_MODEL_PATH;
const databaseUrl = process.env.TEST_DATABASE_URL;
if ((!modelDirectory && process.env.LOCAL_EMBEDDING_PROVIDER !== 'ollama') || !databaseUrl) throw new Error('Set LOCAL_EMBEDDING_MODEL_PATH (or LOCAL_EMBEDDING_PROVIDER=ollama) and TEST_DATABASE_URL for the benchmark');
const db = new PrismaClient({ datasourceUrl: databaseUrl });
const provider = configuredLocalEmbeddingProvider(modelDirectory) ?? (modelDirectory ? localEmbeddingProvider(modelDirectory) : undefined);
if (!provider) throw new Error('No local embedding provider configured');
const key = crypto.randomUUID();
const tokenize = (text: string) => new Set(text.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);
const results: { semantic: number[]; deterministic: number[]; ids: string[]; ranked: string[]; lexical: string[]; inferenceMs: number; sqlAndQueryMs: number }[] = [];
try {
  await createEmbedding(provider, 'Warm up local model');
  for (const [index, scenario] of scenarios.entries()) {
    const owner = await db.user.create({ data: { email: `semantic-fixture-${key}-${index}@example.test`, passwordHash: 'synthetic' } });
    const listings = await Promise.all(scenario.jobs.map((description, offset) => db.job.create({
      data: { userId: owner.id, title: 'Synthetic benchmark role', location: 'Remote', company: 'Benchmark Fixture',
        description, fingerprint: String(offset), source: 'synthetic_benchmark' },
    })));
    const start = performance.now();
    await rankSemanticListings(db, owner.id, provider, scenario.query, listings);
    const inferred = performance.now();
    const ranked = await rankSemanticListings(db, owner.id, provider, scenario.query, listings);
    const tokens = tokenize(scenario.query);
    const deterministic = listings.map(job => [...tokenize(job.description)].filter(token => tokens.has(token)).length / tokens.size);
    results.push({
      semantic: listings.map(job => ranked.find(item => item.jobId === job.id)?.score ?? -1),
      deterministic, ids: listings.map(job => job.id), ranked: ranked.map(job => job.jobId),
      lexical: listings.map((job, i) => ({ id: job.id, score: deterministic[i] })).sort((a, b) => b.score - a.score || b.id.localeCompare(a.id)).map(job => job.id),
      inferenceMs: inferred - start, sqlAndQueryMs: performance.now() - inferred,
    });
  }
  const measure = (cases: typeof results, method: 'semantic' | 'deterministic', threshold: number) => {
    const positives = cases.filter(item => item[method][0] >= threshold).length;
    const falsePositives = cases.reduce((sum, item) => sum + item[method].slice(1).filter(score => score >= threshold).length, 0);
    const top1 = cases.filter(item => (method === 'semantic' ? item.ranked : item.lexical)[0] === item.ids[0]).length;
    return { top1, positives, falsePositives, falseNegatives: cases.length - positives,
      falsePositiveRate: falsePositives / (2 * cases.length), falseNegativeRate: 1 - positives / cases.length };
  };
  const thresholds = {
    semantic: [0.3, 0.35, 0.4, 0.45, 0.5, 0.55],
    deterministic: [0.1, 0.15, 0.2, 0.25, 0.3],
  };
  const calibrated = (method: keyof typeof thresholds) => thresholds[method].map(threshold => {
    const metrics = measure(results.slice(0, 3), method, threshold);
    return { threshold, errors: metrics.falsePositiveRate + metrics.falseNegativeRate };
  }).sort((a, b) => a.errors - b.errors || b.threshold - a.threshold)[0].threshold;
  const semanticThreshold = calibrated('semantic');
  const deterministicThreshold = calibrated('deterministic');
  console.log(JSON.stringify({
    model: provider.model, calibrationCases: 3, evaluationCases: 3, lexicalBaseline: 'Fraction of query tokens also found in listing',
    semanticThreshold, deterministicThreshold,
    semantic: measure(results.slice(3), 'semantic', semanticThreshold),
    deterministic: measure(results.slice(3), 'deterministic', deterministicThreshold),
    scores: results.map(({ semantic, deterministic, inferenceMs, sqlAndQueryMs }) => ({ semantic, deterministic, inferenceMs, sqlAndQueryMs })),
  }, null, 2));
} finally {
  await db.user.deleteMany({ where: { email: { startsWith: `semantic-fixture-${key}-` } } });
  await db.$disconnect();
}
}

main().catch(error => { console.error(error); process.exitCode = 1; });
