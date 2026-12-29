// Hele kokingen lages som ett lydspor: stillhet, høneklukk når egg skal i, hanegal til slutt.
// Et vanlig lydspor kan fortsette når skjermen låses, i motsetning til tidsur i JavaScript.
const Sound = {
  RATE: 24000, // halvparten av telefonens egne 48000, som er enkelt å spille av
  CROWS: 3,
  CROW_EVERY: 2.8,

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

  // Lydene i samples.js, gjort om til tall første gang de trengs.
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

  // Høna klukker de siste sekundene før `at` og er ferdig når egget skal i.
  // Er det kortere tid siden forrige egg, kuttes starten.
  hen(out, at, previous) {
    const samples = Sound.recording('hen');
    const start = at - samples.length / Sound.RATE;
    Sound.mix(out, start, samples, 0.95, Math.max(0, previous - start));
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
    // Eggene som skal i med en gang man trykker start, får ingen lyd.
    eggs.forEach((at, i) => { if (at > 0) Sound.hen(out, at, i ? eggs[i - 1] : 0); });
    if (end !== null) {
      for (let i = 0; i < Sound.CROWS; i++) Sound.mix(out, end + i * Sound.CROW_EVERY, Sound.recording('rooster'), 0.95);
    }
    return buffer;
  },
};
