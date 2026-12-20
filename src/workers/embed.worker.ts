import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
import ortModule from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url';
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { EMBEDDING_DTYPE, EMBEDDING_MODEL } from '../lib/embedding';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
env.useBrowserCache = false;
env.useWasmCache = false;

const onnx = env.backends.onnx;
if (onnx?.wasm) {
  onnx.wasm.wasmPaths = {
    mjs: new URL(ortModule, self.location.href).href,
    wasm: new URL(ortWasm, self.location.href).href,
  };
  onnx.wasm.numThreads = 1;
}

let extractor: Promise<FeatureExtractionPipeline> | null = null;

function load() {
  extractor ??= pipeline('feature-extraction', EMBEDDING_MODEL, { dtype: EMBEDDING_DTYPE });
  return extractor;
}

self.onmessage = async (event: MessageEvent<{ id: number; text: string }>) => {
  const { id, text } = event.data;
  try {
    const model = await load();
    const output = await model(text, { pooling: 'mean', normalize: true });
    const vector = new Float32Array(output.data as Float32Array);
    self.postMessage({ id, vector }, { transfer: [vector.buffer] });
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
