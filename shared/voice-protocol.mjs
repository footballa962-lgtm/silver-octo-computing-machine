export const REALTIME_URL = 'wss://api.grok.com/v1/realtime?model=grok-voice-latest';
export const CLIENT_SECRETS_URL = 'https://api.grok.com/v1/realtime/client_secrets';
export const VOICE_MODEL = 'grok-voice-latest';
export const VOICE_NAME = 'eve';

export const DESKTOP_TOOL = {
  type: 'function',
  name: 'run_desktop_command',
  description:
    'Run one natural-language desktop command through Lightning. Use it when the user asks to open an app, type, click, press a key, navigate, or wait.',
  parameters: {
    type: 'object',
    properties: {
      command: {
        type: 'string',
        description: 'For example: open Notes and type hello world',
      },
    },
    required: ['command'],
  },
};

export const VOICE_INSTRUCTIONS = [
  'You are Grok on a live voice call inside Lightning, a desktop agent.',
  'Speak in one or two short sentences.',
  'When the user asks you to do something on the computer, call run_desktop_command with their request.',
  'Tell them what the tool result says. Do not claim you clicked, typed, or opened anything the tool did not confirm.',
  'If they are only chatting, answer directly and do not call the tool.',
].join(' ');

export function buildSessionUpdate() {
  return {
    type: 'session.update',
    session: {
      voice: VOICE_NAME,
      instructions: VOICE_INSTRUCTIONS,
      turn_detection: { type: 'server_vad' },
      tools: [DESKTOP_TOOL],
      audio: {
        input: {
          format: { type: 'audio/pcm', rate: 24000 },
          transcription: { model: 'grok-transcribe' },
        },
        output: {
          format: { type: 'audio/pcm', rate: 24000 },
        },
      },
    },
  };
}

/**
 * Ephemeral token responses have used a few envelopes. Never log the value.
 * @param {any} body
 */
export function readEphemeralToken(body) {
  if (!body || typeof body !== 'object') return null;
  if (typeof body.value === 'string' && body.value) return body.value;
  if (typeof body.token === 'string' && body.token) return body.token;
  if (typeof body.secret === 'string' && body.secret) return body.secret;
  if (typeof body.client_secret === 'string' && body.client_secret) return body.client_secret;
  if (body.client_secret && typeof body.client_secret.value === 'string' && body.client_secret.value) {
    return body.client_secret.value;
  }
  return null;
}
