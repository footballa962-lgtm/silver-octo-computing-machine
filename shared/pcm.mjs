/**
 * @param {Float32Array | number[]} input
 * @param {number} fromRate
 * @param {number} toRate
 */
export function resampleLinear(input, fromRate, toRate) {
  if (fromRate === toRate) return input instanceof Float32Array ? input : Float32Array.from(input);
  const source = input instanceof Float32Array ? input : Float32Array.from(input);
  if (source.length === 0 || fromRate <= 0 || toRate <= 0) return new Float32Array();
  const ratio = fromRate / toRate;
  const outLength = Math.max(1, Math.floor(source.length / ratio));
  const out = new Float32Array(outLength);
  for (let i = 0; i < outLength; i += 1) {
    const position = i * ratio;
    const left = Math.floor(position);
    const right = Math.min(left + 1, source.length - 1);
    const mix = position - left;
    out[i] = source[left] * (1 - mix) + source[right] * mix;
  }
  return out;
}

/**
 * @param {Float32Array | number[]} float32
 * @param {(value: string) => string} [btoaFn]
 */
export function floatToPcm16Base64(float32, btoaFn = globalThis.btoa) {
  const pcm = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i += 1) {
    const sample = Number.isFinite(float32[i]) ? Math.max(-1, Math.min(1, float32[i])) : 0;
    pcm[i] = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
  }
  const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let binary = '';
  const stride = 0x2000;
  for (let i = 0; i < bytes.length; i += stride) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + stride, bytes.length)));
  }
  return btoaFn(binary);
}

/**
 * @param {string} b64
 * @param {(value: string) => string} [atobFn]
 */
export function pcm16Base64ToFloat32(b64, atobFn = globalThis.atob) {
  const binary = atobFn(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i += 1) out[i] = pcm[i] / 32768;
  return out;
}
