import { floatToPcm16Base64, pcm16Base64ToFloat32, resampleLinear } from '../../../shared/pcm.mjs';
import { REALTIME_URL, buildSessionUpdate, readEphemeralToken } from '../../../shared/voice-protocol.mjs';

const SAMPLE_RATE = 24000;

export async function fetchVoiceToken(runnerUrl: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(`${runnerUrl.replace(/\/$/, '')}/api/voice/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return readEphemeralToken(await response.json());
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

type Phase = 'connecting' | 'listening' | 'thinking' | 'speaking';

export async function startGrokCall(options: {
  token: string;
  stream: MediaStream;
  onPhase: (phase: Phase) => void;
  onUserText: (text: string) => void;
  onAssistantText: (text: string) => void;
  onCommand: (command: string) => Promise<string>;
  isActive: () => boolean;
}): Promise<{ stop: () => void; sendText: (text: string) => void } | null> {
  const audio = new AudioContext({ sampleRate: SAMPLE_RATE });
  if (audio.state === 'suspended') await audio.resume();
  const ws = new WebSocket(REALTIME_URL, [`xai-client-secret.${options.token}`]);
  const early: string[] = [];
  let opened = false;
  let playTime = 0;
  const sources = new Set<AudioBufferSourceNode>();
  let assistant = '';
  let stopped = false;
  let detach = () => {};

  const sendAudio = (b64: string) => {
    if (!opened) {
      early.push(b64);
      return;
    }
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: b64 }));
    }
  };

  const stopPlayback = () => {
    for (const source of sources) {
      try {
        source.stop();
      } catch {
        /* already ended */
      }
    }
    sources.clear();
    playTime = 0;
  };

  const play = (samples: Float32Array) => {
    if (!samples.length || stopped) return;
    const buffer = audio.createBuffer(1, samples.length, SAMPLE_RATE);
    buffer.copyToChannel(new Float32Array(samples), 0);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    const startAt = Math.max(audio.currentTime + 0.15, playTime);
    source.start(startAt);
    playTime = startAt + buffer.duration;
    sources.add(source);
    source.onended = () => sources.delete(source);
    options.onPhase('speaking');
  };

  try {
    detach = await attachMic(audio, options.stream, sendAudio);
  } catch {
    options.stream.getTracks().forEach((track) => track.stop());
    await audio.close().catch(() => undefined);
    ws.close();
    return null;
  }

  const stop = () => {
    if (stopped) return;
    stopped = true;
    detach();
    options.stream.getTracks().forEach((track) => track.stop());
    stopPlayback();
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.close();
    void audio.close().catch(() => undefined);
  };

  ws.addEventListener('open', () => {
    opened = true;
    ws.send(JSON.stringify(buildSessionUpdate()));
    for (const chunk of early) sendAudio(chunk);
    early.length = 0;
    options.onPhase('listening');
  });

  ws.addEventListener('message', (event) => {
    if (typeof event.data !== 'string') return;
    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(event.data) as Record<string, unknown>;
    } catch {
      return;
    }
    void handleEvent(payload);
  });

  ws.addEventListener('error', () => {
    if (!stopped) options.onPhase('listening');
  });

  ws.addEventListener('close', () => {
    if (!stopped && options.isActive()) options.onPhase('listening');
  });

  async function handleEvent(event: Record<string, unknown>) {
    const type = String(event.type || '');
    if (type === 'input_audio_buffer.speech_started') {
      stopPlayback();
      options.onPhase('listening');
      return;
    }
    if (type === 'conversation.item.input_audio_transcription.updated') {
      const transcript = String(event.transcript || '');
      if (transcript) options.onUserText(transcript);
      return;
    }
    if (type === 'response.output_audio.delta' || type === 'response.audio.delta') {
      const delta = String(event.delta || '');
      if (!delta) return;
      play(pcm16Base64ToFloat32(delta));
      return;
    }
    if (type === 'response.output_audio_transcript.delta') {
      assistant += String(event.delta || '');
      if (assistant) options.onAssistantText(assistant);
      return;
    }
    if (type === 'response.output_audio_transcript.done') {
      const transcript = String(event.transcript || assistant);
      if (transcript) options.onAssistantText(transcript);
      assistant = '';
      return;
    }
    if (type === 'response.done') {
      options.onPhase('listening');
      return;
    }
    if (type === 'response.function_call_arguments.done' && event.name === 'run_desktop_command') {
      let command = '';
      try {
        command = String((JSON.parse(String(event.arguments || '{}')) as { command?: string }).command || '');
      } catch {
        command = '';
      }
      options.onPhase('thinking');
      const result = await options.onCommand(command);
      if (ws.readyState !== WebSocket.OPEN || stopped) return;
      ws.send(JSON.stringify({
        type: 'conversation.item.create',
        item: {
          type: 'function_call_output',
          call_id: event.call_id,
          output: JSON.stringify({ result }),
        },
      }));
      const waitMs = Math.max(0, (playTime - audio.currentTime) * 1000);
      await new Promise((resolve) => window.setTimeout(resolve, waitMs));
      if (ws.readyState === WebSocket.OPEN && !stopped) {
        ws.send(JSON.stringify({ type: 'response.create' }));
      }
    }
  }

  return {
    stop,
    sendText(text: string) {
      if (ws.readyState !== WebSocket.OPEN) return;
      ws.send(JSON.stringify({
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'user',
          content: [{ type: 'input_text', text }],
        },
      }));
      ws.send(JSON.stringify({ type: 'response.create' }));
      options.onPhase('thinking');
    },
  };
}

async function attachMic(audio: AudioContext, stream: MediaStream, onChunk: (b64: string) => void) {
  const source = audio.createMediaStreamSource(stream);
  const rate = audio.sampleRate;
  let pending = new Float32Array(0);

  const take = (chunk: Float32Array) => {
    const samples = rate === SAMPLE_RATE ? chunk : resampleLinear(chunk, rate, SAMPLE_RATE);
    const merged = new Float32Array(pending.length + samples.length);
    merged.set(pending, 0);
    merged.set(samples, pending.length);
    const frame = Math.round(SAMPLE_RATE * 0.1);
    let offset = 0;
    while (merged.length - offset >= frame) {
      onChunk(floatToPcm16Base64(merged.subarray(offset, offset + frame)));
      offset += frame;
    }
    pending = merged.slice(offset);
  };

  const url = workletUrl();
  try {
    await audio.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    const node = new AudioWorkletNode(audio, 'deckhand-capture');
    node.port.onmessage = (event) => take(event.data as Float32Array);
    source.connect(node);
    return () => {
      source.disconnect();
      node.disconnect();
    };
  } catch {
    URL.revokeObjectURL(url);
    const processor = audio.createScriptProcessor(4096, 1, 1);
    const mute = audio.createGain();
    mute.gain.value = 0;
    processor.onaudioprocess = (event) => take(event.inputBuffer.getChannelData(0).slice());
    source.connect(processor);
    processor.connect(mute);
    mute.connect(audio.destination);
    return () => {
      source.disconnect();
      processor.disconnect();
      mute.disconnect();
    };
  }
}

function workletUrl() {
  const code = `
    class DeckhandCapture extends AudioWorkletProcessor {
      process(inputs) {
        const channel = inputs[0] && inputs[0][0];
        if (channel) this.port.postMessage(channel.slice(0));
        return true;
      }
    }
    registerProcessor('deckhand-capture', DeckhandCapture);
  `;
  return URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));
}
