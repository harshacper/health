const languages = { en: 'english', hi: 'hindi', kn: 'kannada' };
let worker;
let nextRequest = 0;
const pending = new Map();
const microphoneSettings = { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } };

function requestWorker(payload, signal) {
  signal.throwIfAborted();
  if (!worker) {
    worker = new Worker(new URL('./transcribe.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, text, error } }) => {
      const request = pending.get(id);
      if (error) request?.finish(new Error(error));
      else request?.finish(null, text);
    };
    worker.onerror = () => {
      worker.terminate();
      worker = undefined;
      for (const request of pending.values()) request.finish(new Error('localVoiceUnavailable'));
    };
  }
  return new Promise((resolve, reject) => {
    const id = ++nextRequest;
    const abort = () => finish(signal.reason);
    const finish = (error, value) => {
      pending.delete(id);
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      if (error) reject(error);
      else resolve(value);
    };
    const timeout = setTimeout(() => finish(new Error('localVoiceUnavailable')), 90000);
    pending.set(id, { finish });
    signal.addEventListener('abort', abort, { once: true });
    try {
      worker.postMessage({ id, ...payload }, payload.audio ? [payload.audio.buffer] : []);
    } catch (error) {
      finish(error);
    }
  });
}

function capture(stream, context, signal, onStatus) {
  const input = context.createMediaStreamSource(stream);
  const meter = context.createAnalyser();
  meter.fftSize = 1024;
  input.connect(meter);
  const samples = new Float32Array(meter.fftSize);
  const recorder = new MediaRecorder(stream);
  return new Promise((resolve, reject) => {
    const chunks = [];
    const started = performance.now();
    let framesWithVoice = 0;
    let lastVoice = started;
    let timer;
    let stopped = false;
    const finish = (error, value) => {
      clearInterval(timer);
      signal.removeEventListener('abort', abort);
      input.disconnect();
      meter.disconnect();
      if (error) reject(error);
      else resolve(value);
    };
    const stop = () => {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      if (recorder.state !== 'inactive') recorder.stop();
    };
    const abort = () => stop();
    signal.addEventListener('abort', abort, { once: true });
    recorder.ondataavailable = ({ data }) => { if (data.size && !signal.aborted) chunks.push(data); };
    recorder.onerror = () => {
      stop();
      finish(new Error('localVoiceUnavailable'));
    };
    recorder.onstop = () => {
      if (signal.aborted) finish(signal.reason);
      else if (framesWithVoice < 3 || !chunks.length) finish(new Error('speechNoInput'));
      else finish(null, new Blob(chunks, { type: recorder.mimeType }));
    };
    try {
      recorder.start();
      onStatus('listen');
      timer = setInterval(() => {
        meter.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((power, sample) => power + sample * sample, 0) / samples.length);
        const now = performance.now();
        if (rms > 0.012) {
          framesWithVoice++;
          lastVoice = now;
        }
        const finishedSpeaking = framesWithVoice >= 3 && now - lastVoice >= 900;
        const timedOut = now - started >= (framesWithVoice >= 3 ? 16000 : 7000);
        if (finishedSpeaking || timedOut) stop();
      }, 35);
    } catch (error) {
      finish(error);
    }
  });
}

export async function recordLocalSpeech({ lang, signal, onStatus }) {
  onStatus('localVoicePreparing');
  await requestWorker({}, signal);
  signal.throwIfAborted();
  const context = new AudioContext();
  let stream;
  const releaseMicrophone = () => stream?.getTracks().forEach(track => track.stop());
  signal.addEventListener('abort', releaseMicrophone, { once: true });
  try {
    stream = await navigator.mediaDevices.getUserMedia(microphoneSettings);
    signal.throwIfAborted();
    await context.resume();
    signal.throwIfAborted();
    const recording = await capture(stream, context, signal, onStatus);
    releaseMicrophone();
    signal.throwIfAborted();
    onStatus('localVoiceProcessing');
    const decoded = await context.decodeAudioData(await recording.arrayBuffer());
    // Whisper expects 16 kHz mono. OfflineAudioContext resamples and downmixes.
    const resampler = new OfflineAudioContext(1, Math.ceil(decoded.duration * 16000), 16000);
    const buffer = resampler.createBufferSource();
    buffer.buffer = decoded;
    buffer.connect(resampler.destination);
    buffer.start();
    const audio = (await resampler.startRendering()).getChannelData(0);
    signal.throwIfAborted();
    const text = await requestWorker({ audio, language: languages[lang] }, signal);
    if (!text) throw new Error('speechNoInput');
    return text;
  } finally {
    signal.removeEventListener('abort', releaseMicrophone);
    releaseMicrophone();
    await context.close();
  }
}

// Warm the model and resolve the browser permission prompt before the first
// question plays. The permission check never feeds audio into the recognizer.
export async function prepareLocalSpeech(signal) {
  await requestWorker({}, signal);
  signal.throwIfAborted();
  const stream = await navigator.mediaDevices.getUserMedia(microphoneSettings);
  stream.getTracks().forEach(track => track.stop());
  signal.throwIfAborted();
}
