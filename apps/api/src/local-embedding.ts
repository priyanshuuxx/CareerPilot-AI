import { isAbsolute } from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ollamaEmbeddingProvider, validateEmbedding, type EmbeddingProvider } from './semantic.js';

export const localEmbeddingModel = 'Xenova/all-MiniLM-L6-v2@751bff37182d3f1213fa05d7196b954e230abad9:quantized';
type FeatureExtractor = (text: string, options: { pooling: 'mean'; normalize: true }) => Promise<{ data: Float32Array }>;
type TransformersRuntime = {
  env: { allowRemoteModels: boolean };
  pipeline: (task: 'feature-extraction', path: string,
    options: { device: 'cpu'; dtype: 'q8'; local_files_only: true }) => Promise<FeatureExtractor>;
};
const runtimePackage = '@huggingface/transformers';

export async function embedWithPython(directory: string, python: string, texts: string[]): Promise<number[][]> {
  if (!isAbsolute(directory) || !isAbsolute(python)) throw Error('Use absolute paths for the model directory and Python interpreter');
  if (texts.length === 0 || texts.length > 64 || texts.some(text => !text.trim())) throw Error('Invalid embedding batch');
  const script = fileURLToPath(new URL('../src/embed-minilm.py', import.meta.url));
  const output = await new Promise<string>((resolve, reject) => {
    const process = execFile(python, [script, directory], { timeout: 15_000, maxBuffer: 1_000_000 },
      (error, stdout) => error ? reject(Error('Local ONNX inference failed')) : resolve(stdout));
    process.stdin?.on('error', () => { /* The process callback handles failures. */ });
    process.stdin?.end(JSON.stringify(texts.map(text => text.slice(0, 12_000))));
  });
  const data: unknown = JSON.parse(output);
  if (!Array.isArray(data) || data.length !== texts.length) throw Error('Invalid local embedding response');
  return data.map(validateEmbedding);
}

/** Loads a pre-provisioned model directory and performs inference locally. */
export function localEmbeddingProvider(directory: string, python = process.env.LOCAL_EMBEDDING_PYTHON): EmbeddingProvider {
  if (!isAbsolute(directory)) throw new Error('Local embedding model path must be absolute');
  if (python) return { model: localEmbeddingModel, embed: async text => (await embedWithPython(directory, python, [text]))[0] };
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
  if (process.env.LOCAL_EMBEDDING_PROVIDER === 'ollama') {
    return ollamaEmbeddingProvider({ model: process.env.OLLAMA_EMBEDDING_MODEL, endpoint: process.env.OLLAMA_EMBEDDING_ENDPOINT });
  }
  if (!directory || !isAbsolute(directory)) return undefined;
  if (configured?.directory !== directory) configured = { directory, provider: localEmbeddingProvider(directory) };
  return configured.provider;
}
