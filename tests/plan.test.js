// Kjør fra prosjektmappen:
// /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc plan.js sound.js tests/plan.test.js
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
const peak = (from, to) => { let m = 0; for (let i = from * Sound.RATE; i < to * Sound.RATE; i++) m = Math.max(m, Math.abs(pcm[i])); return m; };
eq('pling ved 0, 180 og 300', [peak(0, 1), peak(180, 181), peak(300, 301)].every((v) => v > 8000), true);
eq('stille mellom', [peak(3, 180), peak(183, 300), peak(303, 600)], [0, 0, 0]);
eq('melodi ved 600', peak(600, 608) > 8000, true);
let clipped = 0; for (const v of pcm) if (Math.abs(v) >= 32767) clipped++;
eq('ingen forvrengning', clipped, 0);
print(failed ? `${failed} feilet` : 'Alt i orden');
if (failed) quit(1);
