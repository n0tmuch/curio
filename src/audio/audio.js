// All sound is synthesized: Tone.js music layers + Web Audio foley. Each box
// owns a seeded music-box tune; every solved mechanism unmutes one more
// instrument layer; the finished box plays the full song as it opens.
import * as Tone from 'tone';

const mulberry32 = (seed) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const PENTA = ['C', 'D', 'E', 'G', 'A'];
const note = (deg, oct) => `${PENTA[deg % 5]}${oct + Math.floor(deg / 5)}`;

export class AudioEngine {
  constructor() {
    this.started = false;
    this._layers = [];
    this._layerGains = [];
    this._seqs = [];
    this._muted = false;
  }

  async start() {
    if (this.started) return;
    await Tone.start();
    this.started = true;

    this.master = new Tone.Gain(0.9).toDestination();
    this.verb = new Tone.Reverb({ decay: 2.8, wet: 0.3 });
    this.verb.connect(this.master);

    // --- foley voices ---
    this.thump = new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 3,
      envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.08 },
      volume: -16,
    }).connect(this.verb);

    this.metal = new Tone.MetalSynth({
      envelope: { attack: 0.001, decay: 0.07, release: 0.03 },
      harmonicity: 4.1,
      modulationIndex: 18,
      resonance: 3200,
      volume: -28,
    }).connect(this.verb);

    this.noise = new Tone.NoiseSynth({
      noise: { type: 'brown' },
      envelope: { attack: 0.02, decay: 0.18, sustain: 0.08, release: 0.1 },
      volume: -26,
    });
    this.noiseFilter = new Tone.Filter(900, 'lowpass');
    this.noise.connect(this.noiseFilter);
    this.noiseFilter.connect(this.verb);

    this.bell = new Tone.FMSynth({
      harmonicity: 3.01,
      modulationIndex: 9,
      envelope: { attack: 0.001, decay: 1.6, sustain: 0, release: 2.2 },
      modulationEnvelope: { attack: 0.001, decay: 0.4, sustain: 0, release: 1 },
      volume: -14,
    }).connect(this.verb);

    // --- room tone: quiet clock tick ---
    this.tickGain = new Tone.Gain(0.05).connect(this.master);
    this.tickSynth = new Tone.MembraneSynth({
      pitchDecay: 0.002,
      octaves: 1.2,
      envelope: { attack: 0.0005, decay: 0.025, sustain: 0, release: 0.01 },
      volume: -20,
    }).connect(this.tickGain);
    this.tickLoop = new Tone.Loop((time) => {
      this.tickSynth.triggerAttackRelease(this._tock ? 'G5' : 'C6', 0.03, time, this._tock ? 0.5 : 0.8);
      this._tock = !this._tock;
    }, 1).start(0);

    Tone.getTransport().bpm.value = 66;
    Tone.getTransport().start();
  }

  set muted(v) {
    this._muted = v;
    Tone.getDestination().mute = v;
  }

  get muted() {
    return this._muted;
  }

  setRoomTone(level) {
    if (this.tickGain) this.tickGain.gain.rampTo(level, 0.4);
  }

  // ---------------- music ----------------

  /** Build the seeded tune for a box; layers start muted except none. */
  startTune(seed, unlockedLayers = 0) {
    if (!this.started) return;
    this.stopTune();
    const rand = mulberry32(seed);
    const steps = 16;
    const melody = Array.from({ length: steps }, (_, i) =>
      rand() < 0.18 && i % 4 !== 0 ? null : note(Math.floor(rand() * 9), 4)
    );
    const counter = Array.from({ length: steps }, () => (rand() < 0.6 ? null : note(Math.floor(rand() * 7) + 3, 5)));
    const bassPattern = Array.from({ length: 4 }, () => note(Math.floor(rand() * 4), 2));
    const chord = [note(0, 3), note(2, 3), note(4, 3)];

    const mk = (synth, vol) => {
      const gain = new Tone.Gain(0).connect(this.verb);
      synth.connect(gain);
      synth.volume.value = vol;
      this._layers.push(synth);
      this._layerGains.push(gain);
      return gain;
    };

    // L0 music-box pluck — the heart of the tune
    const pluck = new Tone.Synth({
      oscillator: { type: 'triangle8' },
      envelope: { attack: 0.001, decay: 0.5, sustain: 0, release: 0.4 },
    });
    mk(pluck, -10);
    this._seqs.push(
      new Tone.Sequence((t, n) => n && pluck.triggerAttackRelease(n, '8n', t, 0.7 + Math.sin(t) * 0.05), melody, '8n').start(0)
    );

    // L1 high counter-bells
    const bells = new Tone.FMSynth({
      harmonicity: 5,
      modulationIndex: 7,
      envelope: { attack: 0.001, decay: 1.1, sustain: 0, release: 1.4 },
    });
    mk(bells, -20);
    this._seqs.push(new Tone.Sequence((t, n) => n && bells.triggerAttackRelease(n, '8n', t, 0.5), counter, '8n').start('8n'));

    // L2 soft bass heartbeat
    const bass = new Tone.Synth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.04, decay: 0.5, sustain: 0.2, release: 0.6 },
    });
    mk(bass, -16);
    this._seqs.push(new Tone.Sequence((t, n) => bass.triggerAttackRelease(n, '2n', t, 0.8), bassPattern, '1n').start(0));

    // L3 sparkle arpeggio
    const sparkle = new Tone.Synth({
      oscillator: { type: 'sine4' },
      envelope: { attack: 0.001, decay: 0.25, sustain: 0, release: 0.3 },
    });
    mk(sparkle, -24);
    this._seqs.push(
      new Tone.Sequence(
        (t, i) => i % 2 === 0 && sparkle.triggerAttackRelease(note(i % 10, 6), '16n', t, 0.4),
        Array.from({ length: 8 }, (_, i) => i),
        '16n'
      ).start('4n')
    );

    // L4 breathing pad
    const pad = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'sine' },
      envelope: { attack: 2.4, decay: 1, sustain: 0.5, release: 3 },
    });
    mk(pad, -26);
    this._seqs.push(new Tone.Loop((t) => pad.triggerAttackRelease(chord, '1m', t, 0.5), '2m').start(0));

    this.setLayers(unlockedLayers);
  }

  /** Unmute the first n instrument layers (n = solved mechanisms). */
  setLayers(n) {
    this._layerGains.forEach((g, i) => g.gain.rampTo(i < n ? 1 : 0, 1.2));
  }

  /** The completed box plays its whole song, brighter. */
  playFullSong() {
    this.setLayers(this._layerGains.length);
    if (this.master) this.master.gain.rampTo(1.0, 0.5);
    Tone.getTransport().bpm.rampTo(78, 2);
  }

  stopTune() {
    for (const s of this._seqs) {
      s.stop();
      s.dispose();
    }
    for (const s of this._layers) s.dispose();
    for (const g of this._layerGains) g.dispose();
    this._seqs = [];
    this._layers = [];
    this._layerGains = [];
    if (Tone.getTransport().bpm) Tone.getTransport().bpm.value = 66;
  }

  // ---------------- foley ----------------
  // Per-voice strictly-increasing trigger times: Tone throws if the same synth
  // is started twice at an identical timestamp (e.g. two solves in one frame).
  _at(voice, offset = 0) {
    this._lastT ??= new Map();
    const t = Math.max(Tone.now() + offset, (this._lastT.get(voice) ?? 0) + 0.012);
    this._lastT.set(voice, t);
    return t;
  }

  _safe(fn) {
    if (!this.started) return;
    try {
      fn();
    } catch {
      // a dropped foley tick is better than a crash mid-solve
    }
  }

  clunk() {
    this._safe(() => this.thump.triggerAttackRelease('G1', 0.18, this._at('thump'), 0.9));
  }

  click() {
    this._safe(() => this.metal.triggerAttackRelease('C6', 0.04, this._at('metal'), 0.5));
  }

  ratchet() {
    this._safe(() => {
      for (let i = 0; i < 3; i++) this.metal.triggerAttackRelease('E6', 0.02, this._at('metal', i * 0.035), 0.32 - i * 0.07);
    });
  }

  slide() {
    this._safe(() => {
      const t = this._at('noise');
      this.noiseFilter.frequency.setValueAtTime(400, t);
      this.noiseFilter.frequency.linearRampToValueAtTime(1400, t + 0.22);
      this.noise.triggerAttackRelease(0.24, t, 0.7);
    });
  }

  pickup() {
    this._safe(() => {
      this.metal.triggerAttackRelease('G6', 0.03, this._at('metal'), 0.4);
      this.bell.triggerAttackRelease('E6', 0.4, this._at('bell', 0.04), 0.18);
    });
  }

  combineSnap() {
    this._safe(() => {
      this.click();
      this.thump.triggerAttackRelease('C3', 0.1, this._at('thump', 0.03), 0.5);
      this.bell.triggerAttackRelease('G5', 0.7, this._at('bell', 0.06), 0.3);
    });
  }

  chime() {
    this._safe(() => {
      this.bell.triggerAttackRelease('E6', 1.8, this._at('bell'), 0.55);
      this.bell.triggerAttackRelease('B6', 2.2, this._at('bell', 0.12), 0.4);
    });
  }

  thud() {
    this._safe(() => this.thump.triggerAttackRelease('C2', 0.08, this._at('thump'), 0.35));
  }
}
