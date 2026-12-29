// Hele kokingen lages som ett lydspor: stillhet, pling når egg skal i, melodi til slutt.
// Et vanlig lydspor kan fortsette når skjermen låses, i motsetning til tidsur i JavaScript.
const Sound = {
  RATE: 16000,
  MELODY_REPEATS: 4,

  // Én klokketone, lagt oppå det som allerede ligger i sporet.
  bell(out, at, freq, length, volume) {
    const from = Math.round(at * Sound.RATE);
    const count = Math.min(Math.round(length * Sound.RATE), out.length - from);
    for (let i = 0; i < count; i++) {
      const t = i / Sound.RATE;
      const w = 2 * Math.PI * freq * t;
      const tone =
        Math.sin(w) * Math.exp((-3.2 * t) / length) +
        0.35 * Math.sin(2 * w) * Math.exp((-6 * t) / length) +
        0.12 * Math.sin(3 * w) * Math.exp((-10 * t) / length);
      const attack = Math.min(1, t / 0.006);
      const release = Math.min(1, (count - i) / (0.03 * Sound.RATE));
      const v = out[from + i] + tone * attack * release * volume * 32767;
      out[from + i] = Math.max(-32768, Math.min(32767, v));
    }
  },

  // Kjapt pling: tre lyse toner, spilt to ganger.
  pling(out, at) {
    for (const start of [0, 0.75]) {
      [1318.5, 1568, 2093].forEach((f, i) => Sound.bell(out, at + start + i * 0.11, f, 0.7, 0.3));
    }
  },

  // Åpningen av «Morgenstemning» (Grieg, 1875).
  melody(out, at) {
    const hz = { C: 523.25, D: 587.33, E: 659.25, G: 783.99, A: 880 };
    const eighth = 0.32;
    const tune = 'G E D C D E G E D C D/ E/ D/ E/ G E G A E A G E D C';
    let t = at;
    for (const note of tune.split(' ')) {
      const long = note.endsWith('/') ? 0.5 : 1;
      Sound.bell(out, t, hz[note[0]], 1.5, 0.28);
      Sound.bell(out, t, hz[note[0]] / 2, 1.5, 0.1);
      t += eighth * long;
    }
    return t - at + 1.6;
  },

  // plings: sekunder ut i sporet. end: når melodien starter.
  track(plings, end) {
    const melodyLength = 9;
    const seconds = end + melodyLength * Sound.MELODY_REPEATS + 2;
    const count = Math.ceil(seconds * Sound.RATE);
    const buffer = new ArrayBuffer(44 + count * 2);
    const head = new DataView(buffer);
    const text = (pos, s) => [...s].forEach((c, i) => head.setUint8(pos + i, c.charCodeAt(0)));
    text(0, 'RIFF'); head.setUint32(4, 36 + count * 2, true); text(8, 'WAVEfmt ');
    head.setUint32(16, 16, true); head.setUint16(20, 1, true); head.setUint16(22, 1, true);
    head.setUint32(24, Sound.RATE, true); head.setUint32(28, Sound.RATE * 2, true);
    head.setUint16(32, 2, true); head.setUint16(34, 16, true);
    text(36, 'data'); head.setUint32(40, count * 2, true);

    const out = new Int16Array(buffer, 44);
    plings.forEach((at) => Sound.pling(out, at));
    for (let i = 0; i < Sound.MELODY_REPEATS; i++) Sound.melody(out, end + i * melodyLength);
    return buffer;
  },
};
