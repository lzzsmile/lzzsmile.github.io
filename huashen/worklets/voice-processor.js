/*
 * Morph Studio voice DSP — original implementation, MIT.
 * A two-head, raised-cosine granular delay shifter. Moving read heads change
 * pitch while one output sample is emitted for every input sample.
 * This is a playful pitch/tone effect, not AI conversion or an independent
 * vocal-tract/formant shifter. Every preset has a matching nominal dry delay.
 */
class MorphVoiceProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.windowSamples = Math.max(512, Math.round(sampleRate * 0.09));
    this.baseDelay = Math.max(32, Math.round(sampleRate * 0.008));
    this.nominalDelay = this.baseDelay + this.windowSamples / 2;
    let capacity = 1;
    while (capacity < this.windowSamples + this.baseDelay + 1024) capacity <<= 1;
    this.ring = new Float32Array(capacity);
    this.mask = capacity - 1;
    this.writeIndex = 0;
    this.phase = 0.5;
    this.ratio = 1;
    this.targetRatio = 1;
    this.robotMix = 0;
    this.targetRobotMix = 0;
    this.carrierHz = 65;
    this.targetCarrierHz = 65;
    this.carrierPhase = 0;
    this.drive = 0;
    this.targetDrive = 0;
    this.power = 0;
    this.meterSamples = 0;
    this.smoothing = 1 - Math.exp(-1 / (sampleRate * 0.012));
    this.port.onmessage = ({ data }) => {
      if (!data || data.type !== 'configure') return;
      const finite = (n, fallback) => Number.isFinite(n) ? n : fallback;
      const semitones = Math.max(-12, Math.min(12, finite(data.semitones, 0)));
      this.targetRatio = Math.pow(2, semitones / 12);
      this.targetRobotMix = Math.max(0, Math.min(0.85, finite(data.robotMix, 0)));
      this.targetCarrierHz = Math.max(20, Math.min(180, finite(data.carrierHz, 65)));
      this.targetDrive = Math.max(0, Math.min(0.5, finite(data.drive, 0)));
    };
  }

  read(delay) {
    const position = this.writeIndex - delay;
    const integer = Math.floor(position);
    const fraction = position - integer;
    return this.ring[integer & this.mask] * (1 - fraction)
      + this.ring[(integer + 1) & this.mask] * fraction;
  }

  process(inputs, outputs) {
    const output = outputs[0];
    if (!output || !output[0]) return true;
    const channel = inputs[0] && inputs[0][0];
    const destination = output[0];
    const smooth = this.smoothing;
    for (let i = 0; i < destination.length; i++) {
      const raw = channel ? channel[i] || 0 : 0;
      const input = Number.isFinite(raw) ? raw : 0;
      this.ring[this.writeIndex] = input;
      this.ratio += (this.targetRatio - this.ratio) * smooth;
      this.robotMix += (this.targetRobotMix - this.robotMix) * smooth;
      this.carrierHz += (this.targetCarrierHz - this.carrierHz) * smooth;
      this.drive += (this.targetDrive - this.drive) * smooth;

      this.phase += (1 - this.ratio) / this.windowSamples;
      if (this.phase >= 1) this.phase -= 1;
      else if (this.phase < 0) this.phase += 1;
      const second = this.phase < 0.5 ? this.phase + 0.5 : this.phase - 0.5;
      const weight = 0.5 - 0.5 * Math.cos(2 * Math.PI * this.phase);
      const shifted = this.read(this.baseDelay + this.phase * this.windowSamples) * weight
        + this.read(this.baseDelay + second * this.windowSamples) * (1 - weight);
      const dry = this.read(this.nominalDelay);
      // Exact unity pitch is a single delayed tap, avoiding static comb filtering.
      const pitchWet = Math.min(1, Math.abs(this.ratio - 1) * 70);
      let value = dry + (shifted - dry) * pitchWet;

      this.carrierPhase += this.carrierHz / sampleRate;
      if (this.carrierPhase >= 1) this.carrierPhase -= 1;
      const carrier = Math.sin(this.carrierPhase * Math.PI * 2);
      value *= 1 - this.robotMix + this.robotMix * carrier;
      if (this.drive > 0.001) {
        const gain = 1 + this.drive * 5;
        const saturated = Math.tanh(value * gain) / gain;
        value += (saturated - value) * Math.min(1, this.drive * 2);
      }
      value = Math.max(-0.98, Math.min(0.98, value));
      destination[i] = value;
      this.power += input * input;
      this.meterSamples++;
      this.writeIndex = (this.writeIndex + 1) & this.mask;
    }
    // Channel copying only if a host requests more than mono; no new block arrays.
    for (let c = 1; c < output.length; c++) output[c].set(destination);
    if (this.meterSamples >= sampleRate / 15) {
      this.port.postMessage({ type: 'level', rms: Math.sqrt(this.power / this.meterSamples) });
      this.power = 0;
      this.meterSamples = 0;
    }
    return true;
  }
}

registerProcessor('morph-voice', MorphVoiceProcessor);
