import { z } from 'zod';

export const EMBEDDING_DIMENSIONS = 384;
export const embeddingModelSchema = z.string().trim().min(1).max(160);
export const embeddingSchema = z.array(z.number().finite()).length(EMBEDDING_DIMENSIONS);

export type EmbeddingProvider = {
  model: string;
  embed: (text: string) => Promise<readonly number[]>;
};

type EmbeddingsResponse = { data?: Array<{ embedding?: unknown }> };
type OllamaEmbeddingResponse = { embeddings?: unknown };

export function openAiEmbeddingProvider(options: { apiKey: string; model?: string; endpoint?: string; fetcher?: typeof fetch }): EmbeddingProvider {
  const apiKey = z.string().trim().min(1).parse(options.apiKey);
  const model = embeddingModelSchema.parse(options.model ?? 'text-embedding-3-small');
  const endpoint = z.url().parse(options.endpoint ?? 'https://api.openai.com/v1/embeddings');
  const fetcher = options.fetcher ?? fetch;
  return { model, embed: async text => {
    const input = z.string().trim().min(1).max(100_000).parse(text);
    const response = await fetcher(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, input, dimensions: EMBEDDING_DIMENSIONS, encoding_format: 'float' }) });
    if (!response.ok) throw new Error(`Embedding provider returned ${response.status}`);
    const payload = (await response.json()) as EmbeddingsResponse;
    return validateEmbedding(z.array(z.number().finite()).parse(payload.data?.[0]?.embedding));
  } };
}

/** Zero-cost local Ollama embeddings. Models such as nomic-embed-text emit
 * 768 dimensions; CareerPilot's pgvector schema is 384-dimensional, so the
 * provider applies a deterministic pairwise projection and L2 normalization.
 * This is explicit and benchmarkable rather than pretending the vectors came
 * from OpenAI. */
export function ollamaEmbeddingProvider(options: { model?: string; endpoint?: string; fetcher?: typeof fetch }): EmbeddingProvider {
  const model = embeddingModelSchema.parse(options.model ?? 'nomic-embed-text');
  const endpoint = z.url().parse(options.endpoint ?? 'http://127.0.0.1:11434/api/embed');
  const fetcher = options.fetcher ?? fetch;
  return { model: `ollama:${model}:projected-384`, embed: async text => {
    const input = z.string().trim().min(1).max(100_000).parse(text);
    const response = await fetcher(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model, input: [input] }) });
    if (!response.ok) throw new Error(`Ollama embedding provider returned ${response.status}`);
    const payload = (await response.json()) as OllamaEmbeddingResponse;
    const values = z.array(z.array(z.number().finite()).min(384)).parse(payload.embeddings)?.[0];
    if (!values) throw new Error('Ollama returned no embedding');
    const projected = values.length === EMBEDDING_DIMENSIONS ? values : Array.from({ length: EMBEDDING_DIMENSIONS }, (_, index) => {
      const left = values[index * 2] ?? values[index];
      const right = values[index * 2 + 1];
      return right === undefined ? left : (left + right) / 2;
    });
    const norm = Math.hypot(...projected) || 1;
    return validateEmbedding(projected.map(value => value / norm));
  } };
}

export function vectorLiteral(values: readonly number[]) {
  const embedding = embeddingSchema.parse(values);
  return `[${embedding.join(',')}]`;
}

export function validateEmbedding(values: readonly number[]) {
  return embeddingSchema.parse(values);
}

/**
 * Provider-neutral embedding hook. No provider is selected by default: callers
 * must inject an authorized implementation and may persist only validated vectors.
 */
export async function createEmbedding(provider: EmbeddingProvider, text: string) {
  const model = embeddingModelSchema.parse(provider.model);
  const value = validateEmbedding(await provider.embed(text));
  return { model, dimensions: value.length, value, literal: vectorLiteral(value) };
}

export function cosineDistanceSql(column = 'embedding', parameter = '$1') {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(column) || !/^\$\d+$/.test(parameter)) throw new Error('Unsafe vector query identifier');
  return `"${column}" <=> ${parameter}`;
}

export function similaritySearchSql(limit = '$3') {
  if (!/^\$\d+$/.test(limit)) throw new Error('Unsafe vector query parameter');
  return `SELECT "jobId", "model", "dimensions", 1 - ("embedding" <=> $2::vector) AS score\nFROM "JobEmbedding"\nWHERE "userId" = $1\nORDER BY "embedding" <=> $2::vector\nLIMIT ${limit}`;
}

export type SemanticEvaluationCase = { expected: string; ranked: string[] };
export function evaluateSemanticRanking(cases: readonly SemanticEvaluationCase[], k = 3) {
  if (!Number.isInteger(k) || k < 1) throw new Error('k must be a positive integer');
  const hits = cases.filter(item => item.ranked.slice(0, k).includes(item.expected)).length;
  return { cases: cases.length, hits, recallAtK: cases.length ? hits / cases.length : 0 };
}
