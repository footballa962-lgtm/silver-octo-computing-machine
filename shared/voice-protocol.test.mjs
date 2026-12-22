import assert from 'node:assert/strict';
import test from 'node:test';
import { floatToPcm16Base64, pcm16Base64ToFloat32, resampleLinear } from './pcm.mjs';
import { CLIENT_SECRETS_URL, REALTIME_URL, buildSessionUpdate, readEphemeralToken } from './voice-protocol.mjs';

test('session update matches the Grok speech-to-speech contract', () => {
  assert.equal(REALTIME_URL, 'wss://api.grok.com/v1/realtime?model=grok-voice-latest');
  assert.equal(CLIENT_SECRETS_URL, 'https://api.grok.com/v1/realtime/client_secrets');
  const update = buildSessionUpdate();
  assert.equal(update.type, 'session.update');
  assert.equal(update.session.voice, 'eve');
  assert.equal(update.session.turn_detection.type, 'server_vad');
  assert.equal(update.session.audio.input.format.rate, 24000);
  assert.equal(update.session.audio.input.transcription.model, 'grok-transcribe');
  assert.equal(update.session.tools[0].name, 'run_desktop_command');
  assert.match(update.session.instructions, /run_desktop_command/);
});

test('reads ephemeral tokens without inventing one', () => {
  assert.equal(readEphemeralToken({ value: 'sekret' }), 'sekret');
  assert.equal(readEphemeralToken({ client_secret: { value: 'nested' } }), 'nested');
  assert.equal(readEphemeralToken({ ok: true }), null);
  assert.equal(readEphemeralToken(null), null);
});

test('pcm16 round trip and resample length', () => {
  const encoded = floatToPcm16Base64(new Float32Array([0.5, -0.5, 0]));
  const decoded = pcm16Base64ToFloat32(encoded);
  assert.ok(Math.abs(decoded[0] - 0.5) < 0.001);
  assert.ok(Math.abs(decoded[1] + 0.5) < 0.001);
  const ramp = new Float32Array([0, 0.5, 1, 0.5]);
  const down = resampleLinear(ramp, 4, 2);
  assert.equal(down.length, 2);
});
