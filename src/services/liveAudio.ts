/**
 * Real-time PCM audio capture (16kHz 16-bit LE mono) and playback (24kHz 16-bit LE mono)
 * for Gemini Live API bidirectional audio streaming.
 * Zero fake timers or simulated waveforms — all levels come from live AnalyserNodes.
 */

export function downsampleFloat32ToInt16(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate = 16000
): Int16Array {
  if (inputSampleRate === targetSampleRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const s = Math.max(-1, Math.min(1, input[i]));
      out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
    }
    return out;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.max(1, Math.floor(input.length / ratio));
  const out = new Int16Array(outputLength);
  let offsetBuffer = 0;

  for (let i = 0; i < outputLength; i++) {
    const nextOffsetBuffer = Math.min(input.length, Math.round((i + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let j = offsetBuffer; j < nextOffsetBuffer; j++) {
      accum += input[j];
      count++;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[i] = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    offsetBuffer = nextOffsetBuffer;
  }

  return out;
}

export function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

export function base64ToFloat32Pcm(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLen = binary.length;
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sampleCount = Math.floor(byteLen / 2);
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true); // little-endian
    float32[i] = int16 / 32768;
  }
  return float32;
}

const WORKLET_CODE = `
class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = [];
    this._bufferSamples = 0;
    this._targetChunkSamples = Math.max(512, Math.round(sampleRate * 0.08));
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input[0] && input[0].length > 0) {
      const channel = input[0];
      const copy = new Float32Array(channel.length);
      copy.set(channel);
      this._buffer.push(copy);
      this._bufferSamples += copy.length;
      if (this._bufferSamples >= this._targetChunkSamples) {
        const merged = new Float32Array(this._bufferSamples);
        let offset = 0;
        for (const chunk of this._buffer) {
          merged.set(chunk, offset);
          offset += chunk.length;
        }
        this._buffer = [];
        this._bufferSamples = 0;
        this.port.postMessage(merged, [merged.buffer]);
      }
    }
    return true;
  }
}
registerProcessor('munshi-pcm-capture-processor', PcmCaptureProcessor);
`;

export function readAnalyserWaveform(analyser: AnalyserNode | null, barCount = 10): { level: number; bars: number[] } {
  if (!analyser) {
    return { level: 0, bars: Array(barCount).fill(8) };
  }
  const dataArray = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(dataArray);
  const step = Math.max(1, Math.floor(dataArray.length / barCount));
  const bars: number[] = [];
  let sum = 0;
  for (let i = 0; i < barCount; i++) {
    let barSum = 0;
    for (let j = 0; j < step; j++) {
      barSum += dataArray[i * step + j] || 0;
    }
    const avg = barSum / step;
    bars.push(Math.max(6, Math.min(44, Math.round((avg / 255) * 44))));
    sum += avg;
  }
  const level = Math.round((sum / (barCount * 255)) * 100);
  return { level, bars };
}

export class LiveMicStreamer {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private muteGain: GainNode | null = null;
  private workletUrl: string | null = null;
  private muted = false;
  private stopped = false;

  async start(onPcmBase64: (base64Pcm16k: string) => void): Promise<void> {
    this.stopped = false;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Is browser mein microphone support mojood nahi hai.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });
    if (this.stopped) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }

    this.stream = stream;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    const audioCtx = new AudioCtx();
    this.audioCtx = audioCtx;
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    const source = audioCtx.createMediaStreamSource(stream);
    this.sourceNode = source;

    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.7;
    source.connect(analyser);
    this.analyser = analyser;

    // Silent sink so processor stays active without echoing mic to speakers
    const muteGain = audioCtx.createGain();
    muteGain.gain.value = 0;
    muteGain.connect(audioCtx.destination);
    this.muteGain = muteGain;

    const handleFloatChunk = (floatChunk: Float32Array) => {
      if (this.muted || this.stopped) return;
      const pcm16 = downsampleFloat32ToInt16(floatChunk, audioCtx.sampleRate, 16000);
      if (pcm16.length > 0) {
        onPcmBase64(int16ToBase64(pcm16));
      }
    };

    if (audioCtx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
      try {
        const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
        this.workletUrl = URL.createObjectURL(blob);
        await audioCtx.audioWorklet.addModule(this.workletUrl);
        if (this.stopped) return;
        const worklet = new AudioWorkletNode(audioCtx, 'munshi-pcm-capture-processor');
        worklet.port.onmessage = (event: MessageEvent<Float32Array>) => {
          if (event.data instanceof Float32Array) {
            handleFloatChunk(event.data);
          }
        };
        source.connect(worklet);
        worklet.connect(muteGain);
        this.workletNode = worklet;
        return;
      } catch {
        // Fallback to ScriptProcessorNode below
      }
    }

    const scriptNode = audioCtx.createScriptProcessor(4096, 1, 1);
    scriptNode.onaudioprocess = event => {
      const channelData = event.inputBuffer.getChannelData(0);
      handleFloatChunk(new Float32Array(channelData));
    };
    source.connect(scriptNode);
    scriptNode.connect(muteGain);
    this.scriptNode = scriptNode;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  getAnalyser(): AnalyserNode | null {
    return this.muted ? null : this.analyser;
  }

  stop() {
    this.stopped = true;
    try {
      this.workletNode?.disconnect();
      this.workletNode = null;
    } catch {
      // ignore
    }
    try {
      this.scriptNode?.disconnect();
      this.scriptNode = null;
    } catch {
      // ignore
    }
    try {
      this.sourceNode?.disconnect();
      this.sourceNode = null;
    } catch {
      // ignore
    }
    try {
      this.muteGain?.disconnect();
      this.muteGain = null;
    } catch {
      // ignore
    }
    if (this.workletUrl) {
      URL.revokeObjectURL(this.workletUrl);
      this.workletUrl = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {});
    }
    this.audioCtx = null;
    this.analyser = null;
  }
}

export class LivePcmPlayer {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private gainNode: GainNode | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextStartTime = 0;
  private playing = false;
  private onPlaybackChange?: (isPlaying: boolean) => void;

  constructor(onPlaybackChange?: (isPlaying: boolean) => void) {
    this.onPlaybackChange = onPlaybackChange;
  }

  private ensureContext(): AudioContext {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      // Always construct AudioContext with native hardware sample rate (e.g. 48kHz/44.1kHz on Windows)
      // Custom sampleRate (like 24000) causes silent failure on Windows WASAPI soundcards
      this.audioCtx = new AudioCtx();

      const gain = this.audioCtx.createGain();
      gain.gain.value = 1.0;
      gain.connect(this.audioCtx.destination);
      this.gainNode = gain;

      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.7;
      gain.connect(analyser);
      this.analyser = analyser;
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  /** Must be called synchronously inside user click handler to unlock browser audio playback */
  warmup() {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    // Play 1-sample silence to unconditionally satisfy browser autoplay policies
    try {
      const silentBuffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = silentBuffer;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // ignore
    }
  }

  enqueueBase64Pcm24k(base64: string) {
    const samples = base64ToFloat32Pcm(base64);
    if (samples.length === 0) return;

    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const audioBuffer = ctx.createBuffer(1, samples.length, 24000);
    audioBuffer.getChannelData(0).set(samples);

    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;

    if (this.gainNode) {
      source.connect(this.gainNode);
    } else {
      source.connect(ctx.destination);
    }

    const startAt = Math.max(ctx.currentTime + 0.015, this.nextStartTime);
    this.nextStartTime = startAt + audioBuffer.duration;
    this.activeSources.add(source);

    if (!this.playing) {
      this.playing = true;
      this.onPlaybackChange?.(true);
    }

    source.onended = () => {
      this.activeSources.delete(source);
      if (this.activeSources.size === 0) {
        this.playing = false;
        this.nextStartTime = 0;
        this.onPlaybackChange?.(false);
      }
    };

    source.start(startAt);
  }

  stopAll() {
    for (const src of this.activeSources) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSources.clear();
    this.nextStartTime = 0;
    if (this.playing) {
      this.playing = false;
      this.onPlaybackChange?.(false);
    }
  }

  getAnalyser(): AnalyserNode | null {
    return this.playing ? this.analyser : null;
  }

  isPlaying(): boolean {
    return this.playing;
  }

  dispose() {
    this.stopAll();
    if (this.audioCtx && this.audioCtx.state !== 'closed') {
      this.audioCtx.close().catch(() => {});
    }
    this.audioCtx = null;
    this.analyser = null;
  }
}
