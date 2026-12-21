import { describe, expect, it } from 'vitest';
import { EMBEDDING_DIMENSIONS, cosineDistanceSql, createEmbedding, evaluateSemanticRanking, similaritySearchSql, vectorLiteral } from './semantic.js';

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
});
