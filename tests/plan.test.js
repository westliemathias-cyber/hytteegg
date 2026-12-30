// Kjør fra prosjektmappen:
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc plan.js quotes.js samples.js sound.js tests/plan.test.js
if (typeof atob === 'undefined') { // finnes i nettlesere, men ikke her
  const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  globalThis.atob = (text) => {
    let bits = 0; let held = 0; let result = '';
    for (const c of text.replace(/=/g, '')) {
      held = ((held << 6) | digits.indexOf(c)) & 0xffff; bits += 6;
      if (bits >= 8) { bits -= 8; result += String.fromCharCode((held >> bits) & 255); }
    }
    return result;
  };
}
let failed = 0;
const eq = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) failed++;
  print(`${ok ? 'ok  ' : 'FEIL'} ${name}${ok ? '' : `\n     fikk ${JSON.stringify(got)}\n     ventet ${JSON.stringify(want)}`}`);
};
const levels = [
  { id: 'soft', label: 'Bløtt', seconds: 300 },
  { id: 'medium', label: 'Medium', seconds: 420 },
  { id: 'hard', label: 'Hardt', seconds: 600 },
];
const g = (name, level, on = true) => ({ name, level, on });

const plan = Plan.build([g('Trond', 'soft'), g('Tone', 'hard'), g('Marie', 'medium'), g('Mathias', 'soft'), g('Christian', 'hard', false)], levels);
eq('lengste egg styrer totaltiden', plan.total, 600);
eq('rekkefølge og tidspunkt', plan.steps.map((s) => [s.at, Plan.names(s.eggs)]), [[0, 'Tone'], [180, 'Marie'], [300, 'Trond og Mathias']]);
eq('alle er ferdige samtidig', plan.steps.every((s) => s.eggs.every((e) => s.at + levels.find((l) => l.id === e.levelId).seconds === plan.total)), true);

const same = Plan.build([g('Trond', 'medium'), g('Tone', 'medium')], levels);
eq('like egg gir ett steg', [same.total, same.steps.length], [420, 1]);
eq('ingen til stede', Plan.build([g('Trond', 'soft', false)], levels), { total: 0, steps: [] });
eq('lik tid på to typer slås sammen', Plan.build([g('A', 'soft'), g('B', 'medium')], levels.map((l) => ({ ...l, seconds: 300 }))).steps.length, 1);

eq('ved start', Plan.stateAt(plan, 0), { done: false, current: 0, next: 1, remaining: 600 });
eq('rett før neste', Plan.stateAt(plan, 179.9).current, 0);
eq('akkurat på neste', Plan.stateAt(plan, 180).current, 1);
eq('siste er i', Plan.stateAt(plan, 400).next, null);
eq('ferdig', Plan.stateAt(plan, 600).done, true);
eq('klokke', [Plan.clock(0), Plan.clock(65), Plan.clock(600)], ['0:00', '1:05', '10:00']);
eq('navn', Plan.names([{ name: 'A' }, { name: 'B' }, { name: 'C' }]), 'A, B og C');

// Lydsporet skal ha lyd på riktige steder og være stille ellers.
const pcm = new Int16Array(Sound.track([0, 180, 300], 600), 44);
const loudest = (track, from, to) => { let m = 0; for (let i = Math.round(from * Sound.RATE); i < to * Sound.RATE; i++) m = Math.max(m, Math.abs(track[i])); return m; };
const peak = (from, to) => loudest(pcm, from, to);
eq('ingen lyd når man trykker start', peak(0, 175 - 0.1), 0);
eq('høna klukker de siste 5 sekundene før egget', [175, 176, 177, 178, 179, 295, 299].every((t) => peak(t, t + 1) > 8000), true);
eq('stille så snart egget skal i', [peak(180, 294.9), peak(300, 600)], [0, 0]);
eq('hanen galer tre ganger', [0, 1, 2].map((i) => peak(600 + i * Sound.CROW_EVERY, 602 + i * Sound.CROW_EVERY) > 8000), [true, true, true]);
eq('stille mellom og etter hanegal', [peak(602.5, 602.8), peak(605.3, 605.6), peak(608.1, pcm.length / Sound.RATE)], [0, 0, 0]);
const tight = new Int16Array(Sound.track([0, 3, 4], null), 44);
eq('kort tid mellom egg: høna kuttes, men høres', [loudest(tight, 0, 3) > 8000, loudest(tight, 3, 4) > 8000, loudest(tight, 4, 5)], [true, true, 0]);
const alone = new Int16Array(Sound.track([0], 300), 44);
eq('alle egg i samtidig: stille til hanen galer', [loudest(alone, 0, 300), loudest(alone, 300, 302) > 8000], [0, true]);
let clipped = 0; for (const v of pcm) if (Math.abs(v) >= 32767) clipped++;
eq('ingen forvrengning', clipped, 0);

eq('minst 150 forskjellige visdomsord', new Set(QUOTES).size >= 150 && new Set(QUOTES).size === QUOTES.length, true);
eq('alle visdomsord har et navn', QUOTES.every((q) => q.split('|').length === 2 && q.split('|').every((part) => part.trim().length > 3)), true);
eq('visdomsordene får plass', QUOTES.every((q) => q.split('|')[0].length <= 130), true);
print(failed ? `${failed} feilet` : 'Alt i orden');
if (failed) quit(1);
