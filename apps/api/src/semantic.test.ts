import { describe, expect, it } from 'vitest';
import { EMBEDDING_DIMENSIONS, cosineDistanceSql, createEmbedding, evaluateSemanticRanking, ollamaEmbeddingProvider, openAiEmbeddingProvider, similaritySearchSql, vectorLiteral } from './semantic.js';

describe('semantic embedding boundary', () => {
  it('validates provider output and serializes a pgvector literal', async () => {
    const values = Array.from({ length: EMBEDDING_DIMENSIONS }, (_, index) => index / 1000);
    const result = await createEmbedding({ model: 'approved-test-model', embed: async () => values }, 'synthetic text');
    expect(result.dimensions).toBe(EMBEDDING_DIMENSIONS);
    expect(result.literal.startsWith('[0,0.001')).toBe(true);
    expect(vectorLiteral(values)).toContain('0.383');
  });

  it('rejects wrong dimensions and unsafe SQL identifiers', () => {
    expect(() => vectorLiteral([1, 2])).toThrow();
    expect(() => cosineDistanceSql('embedding;drop table', '$1')).toThrow();
  });

  it('builds owner-scoped similarity SQL and evaluates supplied rankings', () => {
    expect(similaritySearchSql()).toContain('WHERE "userId" = $1');
    expect(similaritySearchSql()).toContain('ORDER BY "embedding" <=> $2::vector');
    expect(evaluateSemanticRanking([{ expected: 'job-a', ranked: ['job-a', 'job-b'] }, { expected: 'job-b', ranked: ['job-c', 'job-b'] }])).toEqual({ cases: 2, hits: 2, recallAtK: 1 });
  });

  it('calls an OpenAI-compatible embedding endpoint with validated dimensions', async () => {
    const values = Array.from({ length: EMBEDDING_DIMENSIONS }, (_, index) => index / EMBEDDING_DIMENSIONS);
    let request: Request | undefined; let requestBody = '';
    const provider = openAiEmbeddingProvider({ apiKey: 'synthetic-key', endpoint: 'https://provider.example.test/v1/embeddings', fetcher: async (input, init) => { request = new Request(input, init); requestBody = String(init?.body ?? ''); return new Response(JSON.stringify({ data: [{ embedding: values }] }), { status: 200 }); } });
    const result = await createEmbedding(provider, 'React evidence');
    expect(result.dimensions).toBe(EMBEDDING_DIMENSIONS);
    expect(request?.headers.get('authorization')).toBe('Bearer synthetic-key');
    expect(JSON.parse(requestBody)).toMatchObject({ model: 'text-embedding-3-small', dimensions: EMBEDDING_DIMENSIONS });
  });

  it('projects a real Ollama-shaped embedding response into the pgvector dimension', async () => {
    const provider = ollamaEmbeddingProvider({ model: 'nomic-embed-text:latest', endpoint: 'http://ollama.test/api/embed', fetcher: async () => new Response(JSON.stringify({ embeddings: [Array.from({ length: 768 }, (_, index) => index + 1)] })) });
    const result = await createEmbedding(provider, 'React evidence');
    expect(provider.model).toContain('ollama:nomic-embed-text:latest');
    expect(result.dimensions).toBe(EMBEDDING_DIMENSIONS);
    expect(Math.hypot(...result.value)).toBeCloseTo(1, 6);
  });
});
