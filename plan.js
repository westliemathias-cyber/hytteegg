// Ren tidslogikk, uten skjerm og lyd. Testes i tests/plan.test.js.
const Plan = {
  // Alle egg skal opp samtidig: det som koker lengst går i ved 0,
  // resten venter (lengste koketid - egen koketid).
  build(guests, levels) {
    const eggs = guests
      .filter((g) => g.on)
      .map((g) => ({ name: g.name, level: levels.find((l) => l.id === g.level) }));
    if (!eggs.length) return { total: 0, steps: [] };

    const total = Math.max(...eggs.map((e) => e.level.seconds));
    const byTime = new Map();
    for (const e of eggs) {
      const at = total - e.level.seconds;
      if (!byTime.has(at)) byTime.set(at, []);
      byTime.get(at).push({ name: e.name, levelId: e.level.id, label: e.level.label });
    }
    const steps = [...byTime].map(([at, list]) => ({ at, eggs: list })).sort((a, b) => a.at - b.at);
    return { total, steps };
  },

  // Hvor er vi i planen etter `elapsed` sekunder?
  stateAt(plan, elapsed) {
    const started = plan.steps.filter((s) => s.at <= elapsed).length;
    return {
      done: elapsed >= plan.total,
      current: started - 1,
      next: started < plan.steps.length ? started : null,
      remaining: Math.max(0, plan.total - elapsed),
    };
  },

  clock(seconds) {
    const s = Math.max(0, Math.round(seconds));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  },

  names(eggs) {
    const n = eggs.map((e) => e.name);
    return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} og ${n[n.length - 1]}`;
  },
};
