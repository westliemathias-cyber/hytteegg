// Hele kokingen lages som ett lydspor: stillhet, høneklukk og plupp når egg skal i, hanegal til slutt.
// Et vanlig lydspor kan fortsette når skjermen låses, i motsetning til tidsur i JavaScript.
const Sound = {
  RATE: 16000,
  CLUCK_SECONDS: 5, // høna begynner så lenge før egget skal i
  CROWS: 3,
  CROW_EVERY: 2.8,
  FIRST_PLOP: 0.6, // lyden trenger et øyeblikk på å komme i gang når man trykker start

  // Legger `samples` (-1 til 1) oppå det som allerede ligger i sporet, fra og med `skip` sekunder.
  mix(out, at, samples, volume, skip = 0) {
    const drop = Math.round(skip * Sound.RATE);
    const from = Math.round(at * Sound.RATE);
    const count = Math.min(samples.length, out.length - from);
    for (let i = drop; i < count; i++) {
      const fadeIn = Math.min(1, (i - drop + 1) / 160); // unngår et knepp når starten er kuttet
      const v = out[from + i] + samples[i] * fadeIn * volume * 32767;
      out[from + i] = Math.max(-32768, Math.min(32767, v));
    }
  },

  // Opptakene i samples.js, gjort om til tall første gang de trengs.
  recordings: {},
  recording(name) {
    if (!Sound.recordings[name]) {
      const text = atob(SAMPLES[name]);
      const samples = new Float32Array(text.length / 2);
      for (let i = 0; i < samples.length; i++) {
        const v = text.charCodeAt(2 * i) | (text.charCodeAt(2 * i + 1) << 8);
        samples[i] = (v > 32767 ? v - 65536 : v) / 32768;
      }
      Sound.recordings[name] = samples;
    }
    return Sound.recordings[name];
  },

  // Høna klukker de siste sekundene før `at`. Er det kortere tid til forrige egg, kuttes starten.
  hen(out, at, quietUntil) {
    const start = at - Sound.CLUCK_SECONDS;
    const skip = Math.max(0, quietUntil - start);
    if (skip < Sound.CLUCK_SECONDS) Sound.mix(out, start, Sound.recording('hen'), 0.8, skip);
  },

  // Et egg som slippes i vann: smellet mot vannflaten, en stor boble og en håndfull små.
  plopSound() {
    if (Sound.recordings.plop) return Sound.recordings.plop;
    const { RATE } = Sound;
    let seed = 183; // samme tilfeldige tall hver gang, så lyden alltid blir lik
    const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const out = new Float32Array(Math.round(1.3 * RATE));

    let low = 0;
    let lower = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / RATE;
      low += (random() * 2 - 1 - low) * 0.87;
      lower += (low - lower) * 0.08;
      const spray = 0.1 * Math.min(1, t / 0.05) * Math.exp(-t / 0.185);
      out[i] = (low - lower) * 1.31 * (Math.exp(-t / 0.012) + spray) * Math.min(1, t / 0.002);
    }
    // En boble i vann synger en kort tone som stiger mens den lukker seg.
    const bubble = (at, freq, rise, decay, volume) => {
      let phase = 0;
      const from = Math.round(at * RATE);
      for (let i = 0; i < 0.35 * RATE && from + i < out.length; i++) {
        const t = i / RATE;
        phase += (2 * Math.PI * freq * (1 + rise * Math.min(1, t / (3 * decay)))) / RATE;
        out[from + i] += Math.sin(phase) * Math.min(1, t / 0.002) * Math.exp(-t / decay) * volume;
      }
    };
    bubble(0.06, 335, 0.715, 0.037, 1);
    for (let i = 0; i < 22; i++) {
      const at = 0.08 + random() ** 1.6 * 0.75;
      bubble(at, 335 * (1.2 + random() * 3), 0.1 + random() * 0.5, 0.006 + random() * 0.02,
        (0.15 + random() * 0.35) * 0.66 * Math.exp(-1.5 * at));
    }

    const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    const fade = 0.1 * RATE;
    Sound.recordings.plop = out.map((v, i) => (v / peak) * Math.min(1, (out.length - i) / fade));
    return Sound.recordings.plop;
  },

  // eggs: sekunder ut i sporet når egg skal i. end: når hanen galer, eller null for ingen hane.
  track(eggs, end) {
    const last = end === null ? Math.max(...eggs) + 1 : end + Sound.CROW_EVERY * Sound.CROWS;
    const count = Math.ceil((last + 1) * Sound.RATE);
    const buffer = new ArrayBuffer(44 + count * 2);
    const head = new DataView(buffer);
    const text = (pos, s) => [...s].forEach((c, i) => head.setUint8(pos + i, c.charCodeAt(0)));
    text(0, 'RIFF'); head.setUint32(4, 36 + count * 2, true); text(8, 'WAVEfmt ');
    head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true);
    head.setUint32(24, Sound.RATE, true); head.setUint32(28, Sound.RATE * 2, true);
    head.setUint16(32, 2, true); head.setUint16(34, 16, true);
    text(36, 'data'); head.setUint32(40, count * 2, true);

    const out = new Int16Array(buffer, 44);
    let quietUntil = 0;
    for (const at of eggs) {
      if (at > 0) Sound.hen(out, at, quietUntil);
      const plopAt = Math.max(at, Sound.FIRST_PLOP);
      Sound.mix(out, plopAt, Sound.plopSound(), 0.95);
      quietUntil = plopAt + 1;
    }
    if (end !== null) {
      for (let i = 0; i < Sound.CROWS; i++) Sound.mix(out, end + i * Sound.CROW_EVERY, Sound.recording('rooster'), 0.95);
    }
    return buffer;
  },
};
