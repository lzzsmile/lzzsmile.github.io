import test from 'node:test';
import assert from 'node:assert/strict';
import { VoiceEngine } from '../src/engine/audio.ts';

class Parameter {
  value = 0;
  setTargetAtTime(value) { this.value = value; return this; }
  setValueAtTime(value) { this.value = value; return this; }
  cancelScheduledValues() { return this; }
}
class Track { kind = 'audio'; readyState = 'live'; stopped = false; stop() { this.stopped = true; this.readyState = 'ended'; } }
class Stream {
  constructor(tracks = [new Track()]) { this.tracks = tracks; }
  getAudioTracks() { return this.tracks.filter(t => t.kind === 'audio'); }
  getTracks() { return this.tracks; }
}
class Node {
  connections = [];
  gain = new Parameter(); frequency = new Parameter(); Q = new Parameter(); delayTime = new Parameter();
  threshold = new Parameter(); knee = new Parameter(); ratio = new Parameter(); attack = new Parameter(); release = new Parameter();
  constructor(context, kind) { this.context = context; this.kind = kind; context.nodes.push(this); }
  connect(destination) { this.connections.push(destination); return destination; }
  disconnect() { this.connections = []; }
}
class Processor extends Node {
  constructor(context) {
    super(context, 'processor');
    this.port = { onmessage: null, messages: [], postMessage(data) { this.messages.push(data); }, close() {} };
  }
}
class Context {
  static instances = [];
  nodes = []; state = 'suspended'; currentTime = 0; baseLatency = 0.01; resumeCount = 0;
  constructor() {
    Context.instances.push(this);
    this.destination = new Node(this, 'speaker');
    this.modules = [];
    this.audioWorklet = { addModule: async url => { this.modules.push(url); } };
  }
  async resume() { this.resumeCount++; this.state = 'running'; this.onstatechange?.(); }
  async close() { this.state = 'closed'; this.onstatechange?.(); }
  createMediaStreamSource(stream) { const n = new Node(this, 'source'); n.input = stream; return n; }
  createBiquadFilter() { return new Node(this, 'filter'); }
  createDynamicsCompressor() { return new Node(this, 'compressor'); }
  createWaveShaper() { return new Node(this, 'safety'); }
  createDelay() { return new Node(this, 'delay'); }
  createGain() { return new Node(this, 'monitor'); }
  createMediaStreamDestination() { const n = new Node(this, 'output'); n.stream = new Stream(); return n; }
}

function install() {
  const previous = {};
  for (const [key, value] of Object.entries({ window: { AudioContext: Context }, document: { baseURI: 'https://example.com/my-app/' }, MediaStream: Stream, AudioWorkletNode: Processor })) {
    previous[key] = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  }
  Context.instances = [];
  return () => {
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  };
}
const settings = { preset: 'deep', intensity: 0.75, monitor: false, syncOffsetMs: 40 };

test('gesture priming survives asynchronous mic permission and returns the processed output', async () => {
  const restore = install();
  const engine = new VoiceEngine();
  try {
    engine.prime();
    const context = Context.instances[0];
    await Promise.resolve(); // Camera permission returned after the click callback.
    const mic = new Stream();
    const output = await engine.start(mic, settings);
    assert.equal(Context.instances.length, 1, 'start must reuse the user-gesture-unlocked context');
    assert.notEqual(output, mic);
    assert.equal(context.modules[0], 'https://example.com/my-app/worklets/voice-processor.js');
    assert.equal(engine.contextState, 'running');
    assert.equal(context.nodes.find(n => n.kind === 'delay').delayTime.value, 0.04);
    assert.equal(context.nodes.find(n => n.kind === 'monitor').connections.length, 0);
    const processor = context.nodes.find(n => n.kind === 'processor');
    assert.equal(processor.port.messages.at(-1).semitones, -3.5 * 0.75);
    engine.stop();
    assert.equal(mic.getAudioTracks()[0].stopped, false, 'mic lifetime belongs to the caller');
    assert.equal(output.getAudioTracks()[0].stopped, true);
    assert.equal(context.state, 'closed');
  } finally { engine.stop(); restore(); }
});

test('monitor routing is explicit and processor failures are observable', async () => {
  const restore = install();
  const engine = new VoiceEngine();
  try {
    let failure;
    engine.onError = error => { failure = error; };
    await engine.start(new Stream(), settings);
    const context = Context.instances[0];
    const monitor = context.nodes.find(n => n.kind === 'monitor');
    engine.setSettings({ ...settings, monitor: true });
    assert.deepEqual(monitor.connections, [context.destination]);
    engine.setSettings({ ...settings, monitor: false });
    assert.equal(monitor.connections.length, 0);
    assert.equal(monitor.gain.value, 0);
    context.nodes.find(n => n.kind === 'processor').onprocessorerror();
    assert.equal(engine.contextState, 'error');
    assert.ok(failure instanceof Error);
    await assert.rejects(engine.resume(), /重新开启相机/);
  } finally { engine.stop(); restore(); }
});
