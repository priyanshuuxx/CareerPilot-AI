import { z } from 'zod';

export const EMBEDDING_DIMENSIONS = 384;
export const embeddingModelSchema = z.string().trim().min(1).max(160);
export const embeddingSchema = z.array(z.number().finite()).length(EMBEDDING_DIMENSIONS);

export type EmbeddingProvider = {
  model: string;
  embed: (text: string) => Promise<readonly number[]>;
};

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
