import { env, pipeline } from './assets/transformers.min.js';

// All resources come from the VitalCare origin. Audio and transcripts never
// enter a fetch request. Single-threaded WASM also works without isolation headers.
env.allowLocalModels = true;
env.allowRemoteModels = false;
env.localModelPath = new URL('./assets/models/', import.meta.url).href;
env.backends.onnx.wasm.wasmPaths = new URL('./assets/', import.meta.url).href;
env.backends.onnx.wasm.numThreads = 1;

let recognizer;

self.addEventListener('message', async ({ data: { id, audio, language } }) => {
  try {
    recognizer ??= pipeline('automatic-speech-recognition', 'whisper-tiny', {
      device: 'wasm',
      dtype: 'q8'
    });
    const transcribe = await recognizer;
    if (!audio) {
      self.postMessage({ id });
      return;
    }
    const result = await transcribe(audio, {
      language,
      task: 'transcribe',
      max_new_tokens: 80
    });
    self.postMessage({ id, text: result.text.trim() });
  } catch {
    recognizer = undefined;
    self.postMessage({ id, error: 'localVoiceUnavailable' });
  }
});
