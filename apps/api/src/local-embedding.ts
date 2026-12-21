import { isAbsolute } from 'node:path';
import { validateEmbedding, type EmbeddingProvider } from './semantic.js';

export const localEmbeddingModel = 'Xenova/all-MiniLM-L6-v2@751bff37182d3f1213fa05d7196b954e230abad9:quantized';
type FeatureExtractor = (text: string, options: { pooling: 'mean'; normalize: true }) => Promise<{ data: Float32Array }>;
type TransformersRuntime = {
  env: { allowRemoteModels: boolean };
  pipeline: (task: 'feature-extraction', path: string,
    options: { device: 'cpu'; dtype: 'q8'; local_files_only: true }) => Promise<FeatureExtractor>;
};
const runtimePackage = '@huggingface/transformers';

/** Loads a pre-provisioned model directory and performs inference locally. */
export function localEmbeddingProvider(directory: string): EmbeddingProvider {
  if (!isAbsolute(directory)) throw new Error('Local embedding model path must be absolute');
  let extractor: Promise<FeatureExtractor> | undefined;
  const load = () => extractor ??= import(runtimePackage).then(async (runtime: TransformersRuntime) => {
    const { env, pipeline } = runtime;
    env.allowRemoteModels = false;
    return pipeline('feature-extraction', directory, { device: 'cpu', dtype: 'q8', local_files_only: true });
  }).catch(error => { extractor = undefined; throw error; });
  return {
    model: localEmbeddingModel,
    async embed(text) {
      if (!text.trim()) throw new Error('Embedding input is empty');
      const model = await load();
      const result = await model(text.slice(0, 12_000), { pooling: 'mean', normalize: true });
      return validateEmbedding(Array.from(result.data));
    },
  };
}

let configured: { directory: string; provider: EmbeddingProvider } | undefined;
export function configuredLocalEmbeddingProvider(directory = process.env.LOCAL_EMBEDDING_MODEL_PATH) {
  if (!directory || !isAbsolute(directory)) return undefined;
  if (configured?.directory !== directory) configured = { directory, provider: localEmbeddingProvider(directory) };
  return configured.provider;
}
