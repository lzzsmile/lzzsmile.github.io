import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../worklets/voice-processor.js', import.meta.url), 'utf8');

function create(sampleRate = 48000, settings = {}) {
  let Processor;
  const context = vm.createContext({
    Math, Number, Float32Array, sampleRate,
    AudioWorkletProcessor: class { constructor() { this.port = { onmessage: null, postMessage() {} }; } },
    registerProcessor(name, ctor) { assert.equal(name, 'morph-voice'); Processor = ctor; },
  });
  vm.runInContext(source, context);
  const processor = new Processor();
  processor.port.onmessage({ data: { type: 'configure', ...settings } });
  return processor;
}

function render(processor, count = 192000, sampleRate = 48000, frequency = 220, amplitude = 0.4) {
  const input = new Float32Array(128);
  const output = new Float32Array(128);
  const result = new Float32Array(count);
  for (let offset = 0; offset < count; offset += 128) {
    for (let i = 0; i < 128; i++) input[i] = amplitude * Math.sin(2 * Math.PI * frequency * (offset + i) / sampleRate);
    assert.equal(processor.process([[input]], [[output]]), true);
    result.set(output.subarray(0, Math.min(128, count - offset)), offset);
  }
  return result;
}

function dominantFrequency(samples, sampleRate = 48000) {
  const n = 65536;
  const real = new Float64Array(n);
  const imag = new Float64Array(n);
  const start = samples.length - n;
  for (let i = 0; i < n; i++) real[i] = samples[start + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const x = real[i]; real[i] = real[j]; real[j] = x; }
  }
  for (let length = 2; length <= n; length <<= 1) {
    const angle = -2 * Math.PI / length;
    const stepR = Math.cos(angle), stepI = Math.sin(angle);
    for (let base = 0; base < n; base += length) {
      let wr = 1, wi = 0;
      for (let j = 0; j < length / 2; j++) {
        const a = base + j, b = a + length / 2;
        const tr = real[b] * wr - imag[b] * wi;
        const ti = real[b] * wi + imag[b] * wr;
        real[b] = real[a] - tr; imag[b] = imag[a] - ti;
        real[a] += tr; imag[a] += ti;
        const next = wr * stepR - wi * stepI;
        wi = wr * stepI + wi * stepR; wr = next;
      }
    }
  }
  let peak = 1, power = 0;
  for (let i = 1; i < n / 2; i++) {
    const p = real[i] * real[i] + imag[i] * imag[i];
    if (p > power) { power = p; peak = i; }
  }
  return peak * sampleRate / n;
}

for (const semitones of [0, 4, -4, 6.5, -6]) {
  test(`pitch ${semitones} semitones changes frequency while preserving sample count`, () => {
    const samples = render(create(48000, { semitones }));
    assert.equal(samples.length, 192000);
    const measured = dominantFrequency(samples);
    const expected = 220 * Math.pow(2, semitones / 12);
    assert.ok(Math.abs(measured - expected) / expected < 0.025, `${measured} Hz vs ${expected} Hz`);
    const tail = samples.subarray(48000);
    const rms = Math.sqrt(tail.reduce((sum, x) => sum + x * x, 0) / tail.length);
    assert.ok(rms > 0.03 && rms < 0.5, `RMS ${rms}`);
    assert.ok(tail.every(x => Number.isFinite(x) && Math.abs(x) <= 0.980001));
  });
}

test('unity pitch equals source with a nominal 53 ms delay', () => {
  const processor = create();
  const result = render(processor, 48000);
  const delay = processor.nominalDelay;
  assert.ok(Math.abs(delay / 48000 * 1000 - 53) < 0.01);
  for (let i = delay + 1; i < result.length; i++) {
    const expected = 0.4 * Math.sin(2 * Math.PI * 220 * (i - delay) / 48000);
    assert.ok(Math.abs(result[i] - expected) < 1e-6);
  }
});

test('robot ring modulation creates audible sidebands without length changes', () => {
  const samples = render(create(48000, { semitones: 0, robotMix: 0.8, carrierHz: 65 }));
  assert.equal(samples.length, 192000);
  const frequency = dominantFrequency(samples);
  assert.ok(Math.abs(frequency - 155) < 2 || Math.abs(frequency - 285) < 2, `peak ${frequency}`);
});

test('silent and disconnected inputs stay silent at every voice setting', () => {
  for (const settings of [{}, { semitones: 6.5 }, { semitones: -6, drive: 0.28 }, { robotMix: 0.65 }]) {
    const processor = create(44100, settings);
    const output = new Float32Array(128);
    for (let i = 0; i < 500; i++) processor.process([[]], [[output]]);
    assert.ok(output.every(x => x === 0));
  }
});

test('loud input, malformed messages and effect changes cannot emit NaN or clip beyond limiter', () => {
  const processor = create(48000, { semitones: -6, robotMix: 0.2, drive: 0.3 });
  const input = new Float32Array(128), output = new Float32Array(128);
  for (let block = 0; block < 3000; block++) {
    if (block === 500) processor.port.onmessage({ data: { type: 'configure', semitones: NaN, robotMix: Infinity } });
    if (block === 1500) processor.port.onmessage({ data: { type: 'configure', semitones: 12, drive: 0.5 } });
    for (let i = 0; i < 128; i++) input[i] = 2 * Math.sin((block * 128 + i) * 0.07);
    processor.process([[input]], [[output]]);
    assert.ok(output.every(x => Number.isFinite(x) && Math.abs(x) <= 0.980001));
  }
});
