const $ = (id) => document.getElementById(id);

// ---------- Data ----------
const PEOPLE = ['Trond', 'Tone', 'Marie', 'Mathias', 'Christian', 'Kristine'];
const VISITORS = [1, 2, 3, 4].map((n) => `Gjest\u00a0${n}`); // hardt mellomrom, så navnet ikke deles
const LEVELS = [ // sekundene er standard for Large
  { id: 'soft', label: 'Bløtt', seconds: 300 },
  { id: 'medium-soft', label: 'Medium bløtt', seconds: 360 },
  { id: 'medium', label: 'Medium', seconds: 420 },
  { id: 'medium-hard', label: 'Medium hardt', seconds: 510 },
  { id: 'hard', label: 'Hardt', seconds: 600 },
];
const SIZES = [
  { id: 'small', label: 'Small', icon: 0.72, shorter: 60 },
  { id: 'medium', label: 'Medium', icon: 0.86, shorter: 30 },
  { id: 'large', label: 'Large', icon: 1, shorter: 0 },
];
const FAST = 20;
const CALL_SECONDS = 20; // hvor lenge «legg i nå» står på skjermen

const store = {
  read(key) {
    try { return JSON.parse(localStorage.getItem(`hytteegg.${key}`)); } catch { return null; }
  },
  write(key, value) {
    try { localStorage.setItem(`hytteegg.${key}`, JSON.stringify(value)); } catch { /* privat modus */ }
  },
};

const savedTimes = store.read('koketider') || {};
const savedGuests = store.read('guests') || {};
// Hver eggstørrelse har sine egne koketider: times.small.soft osv.
const defaultTimes = ({ shorter }) => Object.fromEntries(LEVELS.map((l) => [l.id, l.seconds - shorter]));
const times = Object.fromEntries(SIZES.map((s) => [s.id, { ...defaultTimes(s), ...savedTimes[s.id] }]));
const levelsFor = (sizeId) => LEVELS.map((l) => ({ ...l, seconds: times[sizeId][l.id] }));
const guests = [
  ...PEOPLE.map((name) => ({ id: name, name, on: true, level: 'medium', ...savedGuests[name] })),
  // Navn og eggvalg huskes, men gjester er alltid av til noen slår dem på.
  ...VISITORS.map((name) => ({ id: name, name, level: 'medium', ...savedGuests[name], on: false, visitor: true })),
];
let size = SIZES.some((s) => s.id === store.read('size')) ? store.read('size') : 'large';
const prefs = { notify: true, ...store.read('prefs') };
let fast = false;
let session = null; // { plan, startedAt, speed }

const saveGuests = () =>
  store.write('guests', Object.fromEntries(guests.map((g) => [g.id, { on: g.on, level: g.level, name: g.name }])));
const saveTimes = () => store.write('koketider', times);

// Gjestenavn skrives inn fritt og må gjøres trygge før de settes inn i siden.
const esc = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// ---------- Tegninger ----------
const EGG = 'M14 1C20 1 26 11 26 20a12 13 0 0 1-24 0C2 11 8 1 14 1Z';
const YOLKS = {
  soft: '<path d="M14 12c5 0 7 3 7 7 0 3-1 4-2 6-1 3-3 3-3 1 0-1-1-1-2-1-4 0-7-2-7-6s3-7 7-7Z" fill="#ee7d00"/>',
  'medium-soft': '<circle cx="14" cy="19" r="7" fill="#f39200"/><circle cx="14" cy="19" r="4.6" fill="#ee7d00"/>',
  medium: '<circle cx="14" cy="19" r="7" fill="#f9b21a"/><circle cx="14" cy="19" r="4" fill="#f39200"/>',
  'medium-hard': '<circle cx="14" cy="19" r="7" fill="#fbc94b"/><circle cx="14" cy="19" r="2.6" fill="#f9b21a"/>',
  hard: '<circle cx="14" cy="19" r="7" fill="#f8dc85"/>',
};
const eggShape = (level) => `<path d="${EGG}" fill="#fff" stroke="#c9a65a" stroke-width="1.2"/>${YOLKS[level]}`;
const eggIcon = (level) => `<svg class="egg" viewBox="0 0 28 34" aria-hidden="true">${eggShape(level)}</svg>`;

// ---------- Oppsett ----------
const currentPlan = () => Plan.build(guests, levelsFor(size));
const eggWord = (eggs) => (eggs.length > 1 ? 'eggene' : 'egget');

function describe(eggs) {
  const groups = new Map();
  eggs.forEach((e) => groups.set(e.label, [...(groups.get(e.label) || []), e]));
  if (groups.size === 1) return eggs[0].label;
  return [...groups].map(([label, list]) => `${label}: ${Plan.names(list)}`).join('. ');
}

// Samme størrelsesvalg på forsiden og under Koketider.
function renderSizePicker(id, selected) {
  $(id).innerHTML = SIZES.map((s) => `
    <label>
      <input type="radio" name="${id}" value="${s.id}" ${s.id === selected ? 'checked' : ''}>
      <span><svg viewBox="0 0 28 34" style="height:${s.icon * 1.75}rem" aria-hidden="true"><path d="${EGG}" fill="#fff" stroke="#40290a" stroke-width="1.6"/></svg>${s.label}</span>
    </label>`).join('');
}
$('size').addEventListener('change', (e) => {
  size = e.target.value;
  store.write('size', size);
  renderOrder();
});

function renderVisitorsNote() {
  const here = guests.filter((g) => g.visitor && g.on);
  $('visitors-note').textContent = here.length ? `${Plan.names(here)} er med` : 'Trykk på egget for å legge til';
}
function openVisitors(open) {
  $('visitors').hidden = !open;
  $('visitors-toggle').setAttribute('aria-expanded', open);
}
$('visitors-toggle').addEventListener('click', () => openVisitors($('visitors').hidden));

function renderGuests() {
  const rows = guests.map((g, i) => `
    <li class="${g.on ? '' : 'off'}" data-i="${i}">
      ${g.visitor ? `
      <input type="checkbox" role="switch" class="switch" aria-label="${g.id} er her" ${g.on ? 'checked' : ''}>
      <input type="text" class="name-field" aria-label="Navn på ${g.id}" placeholder="${g.id}" value="${g.name === g.id ? '' : esc(g.name)}"
        maxlength="14" autocomplete="off" autocapitalize="words" spellcheck="false" enterkeyhint="done">` : `
      <label class="who">
        <input type="checkbox" role="switch" class="switch" ${g.on ? 'checked' : ''}>
        <span class="name">${g.name}</span>
      </label>
      ${eggIcon(g.level)}`}
      <select aria-label="Hvordan ${g.id} vil ha egget" ${g.on ? '' : 'disabled'}>
        ${LEVELS.map((l) => `<option value="${l.id}" ${l.id === g.level ? 'selected' : ''}>${l.label}</option>`).join('')}
      </select>
    </li>`);
  $('family').innerHTML = rows.filter((_, i) => !guests[i].visitor).join('');
  $('visitors').innerHTML = rows.filter((_, i) => guests[i].visitor).join('');
  renderVisitorsNote();
}

function renderOrder() {
  const plan = currentPlan();
  const any = plan.steps.length > 0;
  $('order-section').hidden = !any;
  $('start').disabled = !any;
  $('start-hint').textContent = any ? '' : 'Slå på minst én person for å starte';
  $('order').innerHTML = any
    ? plan.steps.map((s) => `
        <li><time>${Plan.clock(s.at)}</time><span>${esc(Plan.names(s.eggs))}<small>${esc(describe(s.eggs))}</small></span></li>`).join('') +
      `<li><time>${Plan.clock(plan.total)}</time><span>Alle eggene opp samtidig</span></li>`
    : '';
}

function guestChanged(e) {
  const row = e.target.closest('li');
  const guest = guests[row.dataset.i];
  if (e.target.type === 'text') {
    guest.name = e.target.value.trim() || guest.id; // tomt felt gir «Gjest 1» tilbake
  } else if (e.target.type === 'checkbox') {
    guest.on = e.target.checked;
    row.classList.toggle('off', !guest.on);
    row.querySelector('select').disabled = !guest.on;
  } else {
    guest.level = e.target.value;
    if (!guest.visitor) row.querySelector('.egg').outerHTML = eggIcon(guest.level);
  }
  saveGuests();
  renderVisitorsNote();
  renderOrder();
}
['family', 'visitors'].forEach((id) => $(id).addEventListener('change', guestChanged));
// Navnet følger med mens man skriver, også om man trykker rett på start etterpå.
$('visitors').addEventListener('input', (e) => { if (e.target.type === 'text') guestChanged(e); });
$('visitors').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });

// ---------- Innstillinger ----------
const options = (from, to, step, selected, unit) => {
  let html = '';
  for (let v = from; v <= to; v += step) html += `<option value="${v}" ${v === selected ? 'selected' : ''}>${v} ${unit}</option>`;
  return html;
};

let editing = 'large'; // størrelsen som vises under Koketider
const sizeLabel = (id) => SIZES.find((s) => s.id === id).label;

function renderLevels() {
  $('levels-intro').textContent = `Tiden et ${sizeLabel(editing)} egg ligger i kokende vann. Endringer lagres med en gang.`;
  $('reset-levels').textContent = `Tilbake til standard for ${sizeLabel(editing)}`;
  $('levels').innerHTML = levelsFor(editing).map((l) => `
    <li data-level="${l.id}">
      ${eggIcon(l.id)}
      <span class="name">${l.label}</span>
      <select data-unit="min" aria-label="${l.label}, minutter">${options(1, 20, 1, Math.floor(l.seconds / 60), 'min')}</select>
      <select data-unit="sec" aria-label="${l.label}, sekunder">${options(0, 55, 5, l.seconds % 60, 'sek')}</select>
    </li>`).join('');
}
$('settings-size').addEventListener('change', (e) => {
  editing = e.target.value;
  renderLevels();
});
$('levels').addEventListener('change', (e) => {
  const row = e.target.closest('li');
  const value = (unit) => Number(row.querySelector(`[data-unit=${unit}]`).value);
  times[editing][row.dataset.level] = value('min') * 60 + value('sec');
  saveTimes();
});
$('reset-levels').addEventListener('click', () => {
  times[editing] = defaultTimes(SIZES.find((s) => s.id === editing));
  saveTimes();
  renderLevels();
});
$('fast').addEventListener('change', (e) => { fast = e.target.checked; });

const canNotify = 'Notification' in window;
function renderNotify() {
  $('notify').checked = canNotify && prefs.notify && Notification.permission === 'granted';
  $('notify').disabled = !canNotify;
  $('notify-note').textContent = !canNotify
    ? 'Legg appen til på hjemskjermen for å bruke dette'
    : Notification.permission === 'denied' ? 'Varsler er blokkert i telefonens innstillinger' : '';
}
$('notify').addEventListener('change', async (e) => {
  prefs.notify = e.target.checked && (await Notification.requestPermission()) === 'granted';
  store.write('prefs', prefs);
  renderNotify();
});

async function notify(title, body) {
  if (!document.hidden || !canNotify || !prefs.notify || Notification.permission !== 'granted') return;
  const settings = { body, icon: 'icons/icon-192.png', tag: 'hytteegg', renotify: true };
  const worker = await navigator.serviceWorker?.getRegistration();
  if (worker) worker.showNotification(title, settings);
  else new Notification(title, settings);
}

// ---------- Lyd ----------
const player = new Audio();
player.preload = 'auto';
let playerUrl = null;

function loadTrack(plings, end) {
  if (playerUrl) URL.revokeObjectURL(playerUrl);
  playerUrl = URL.createObjectURL(new Blob([Sound.track(plings, end)], { type: 'audio/wav' }));
  player.src = playerUrl;
}
function stopSound() {
  player.pause();
  player.removeAttribute('src');
  player.load();
  if (playerUrl) URL.revokeObjectURL(playerUrl);
  playerUrl = null;
}
function loadSessionTrack() {
  const { plan, speed } = session;
  loadTrack(plan.steps.map((s) => s.at / speed), plan.total / speed);
}
const realElapsed = () => (Date.now() - session.startedAt) / 1000;

// Holder lydsporet på samme tid som klokken, også etter dvale eller telefonsamtale.
function syncSound() {
  if (player.ended || !playerUrl || player.readyState < 1) return;
  const target = realElapsed();
  if (target < player.duration && Math.abs(player.currentTime - target) > 0.35) player.currentTime = target;
}
function playSessionSound() {
  if (!playerUrl) loadSessionTrack();
  player.play().then(syncSound).catch(() => {}).finally(renderSoundOff);
}
function renderSoundOff() {
  $('sound-off').hidden = !session || !player.paused || player.ended;
}
$('sound-off').addEventListener('click', playSessionSound);
// I bakgrunnen kan telefonen bremse setInterval, men lyden som spilles, holder appen i gang.
player.addEventListener('timeupdate', () => { if (session) tick(); });
['play', 'playing', 'pause', 'ended'].forEach((e) => player.addEventListener(e, renderSoundOff));
$('test-pling').addEventListener('click', () => { loadTrack([0], 2); playOnly(1.7); });
$('test-melody').addEventListener('click', () => { loadTrack([], 0); playOnly(8.8); });

let previewTimer;
function playOnly(seconds) {
  clearTimeout(previewTimer);
  player.play().catch(() => {});
  previewTimer = setTimeout(stopSound, seconds * 1000);
}

function lockScreenText(title) {
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'Hytteegg', artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
  }
}

let wakeLock = null;
async function keepAwake() {
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* lav strøm e.l. */ }
}

// ---------- Koking ----------
let ticker;
let shownStep;
let shownDone;

$('start').addEventListener('click', () => {
  clearTimeout(previewTimer);
  session = { plan: currentPlan(), startedAt: Date.now(), speed: fast ? FAST : 1 };
  store.write('session', session);
  loadSessionTrack();
  playSessionSound();
  enterCooking();
  // Telefonen spør om lov første gang. Etterpå styres varslene under Koketider.
  if (canNotify && prefs.notify && Notification.permission === 'default') Notification.requestPermission();
});

function enterCooking() {
  shownStep = null;
  shownDone = false;
  keepAwake();
  drawPot();
  $('fast-badge').hidden = session.speed === 1;
  show('cook');
  tick();
  clearInterval(ticker);
  ticker = setInterval(tick, 200);
}

function leaveCooking() {
  clearInterval(ticker);
  if (shownDone) { // måltidet er ferdig, så neste gang starter uten gjester
    guests.forEach((g) => { if (g.visitor) g.on = false; });
    saveGuests();
    renderGuests();
  }
  session = null;
  store.write('session', null);
  stopSound();
  wakeLock?.release().catch(() => {});
  wakeLock = null;
  document.body.className = '';
  show('setup');
}

// Selve egget, og banen kyllingen går utenfor skallet. Begge starter på toppen.
const SHELL = 'M170 30C245 30 305 150 305 245A135 140 0 0 1 35 245C35 150 95 30 170 30Z';
const TRACK = 'M170 14C253 14 321 142 321 245A151 156 0 0 1 19 245C19 142 87 14 170 14Z';
const YOLK = { x: 170, y: 252, r: 113 };

function pointOnTrack(part) {
  const track = $('track');
  return track.getPointAtLength(track.getTotalLength() * Math.min(1, part));
}

function drawPot() {
  const { plan } = session;
  $('pot').innerHTML = `
    <path id="track" d="${TRACK}" fill="none" stroke="#40290a" stroke-opacity=".22" stroke-width="7"/>
    <path id="ring" d="${TRACK}" pathLength="1" fill="none" stroke="#d98a00" stroke-width="7" stroke-dasharray="0 2"/>
    <path d="${SHELL}" fill="#fff" stroke="#e6cf93" stroke-width="2"/>
    <circle cx="${YOLK.x}" cy="${YOLK.y}" r="${YOLK.r}" fill="#f9b928"/>
    <path d="M96 186A99 99 0 0 1 128 162" fill="none" stroke="#fdd976" stroke-width="9" stroke-linecap="round"/>
    <g id="marks"></g><g id="eggs"></g><text id="chick">🐣</text>`;
  $('marks').innerHTML = plan.steps.slice(1).map((s) => {
    const p = pointOnTrack(s.at / plan.total);
    return `<circle cx="${p.x}" cy="${p.y}" r="6.5" fill="#fff" stroke="#40290a" stroke-width="3"/>`;
  }).join('');
}

function moveChick(part) {
  const p = pointOnTrack(part);
  $('chick').setAttribute('x', p.x);
  $('chick').setAttribute('y', p.y);
  $('ring').setAttribute('stroke-dasharray', `${Math.min(1, part)} 2`);
}

// Inntil seks navn står i en ring inne i plommen, flere står i rader med mindre skrift.
const ROWS = { 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3], 10: [2, 3, 3, 2] };
function yolkSpots(count) {
  if (!ROWS[count]) {
    const radius = [0, 0, 46, 54, 62, 66, 68][count];
    const turn = count === 2 ? Math.PI : -Math.PI / 2;
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * 2 * Math.PI + turn;
      return { x: radius * Math.cos(a), y: radius * Math.sin(a), scale: 1 };
    });
  }
  const rows = ROWS[count];
  const gap = rows.length === 4 ? 44 : 54;
  return rows.flatMap((n, row) => Array.from({ length: n }, (_, i) => ({
    x: (i - (n - 1) / 2) * 62, y: (row - (rows.length - 1) / 2) * gap, scale: 0.82,
  })));
}

function drawEggs(upTo) {
  const eggs = session.plan.steps.flatMap((s, i) => s.eggs.map((e) => ({ ...e, step: i })));
  const spots = yolkSpots(eggs.length);
  $('eggs').innerHTML = eggs.map((e, i) => {
    if (e.step > upTo) return '';
    const { x, y, scale } = spots[i];
    return `<g transform="translate(${YOLK.x + x} ${YOLK.y + y}) scale(${scale})"><g class="${e.step === upTo ? 'in-water' : ''}">
      <g transform="translate(-12 -25) scale(.86)">${eggShape(e.levelId)}</g></g>
      <text y="19" style="font-size:${Math.min(15, 135 / e.name.length)}px">${esc(e.name)}</text></g>`;
  }).join('');
}

function tick() {
  const { plan, speed } = session;
  const elapsed = realElapsed() * speed;
  const state = Plan.stateAt(plan, elapsed);

  if (state.current !== shownStep) {
    const first = shownStep === null;
    shownStep = state.current;
    drawEggs(shownStep);
    if (!first && !state.done) {
      const { eggs } = plan.steps[shownStep];
      notify(`Legg i ${eggWord(eggs)} til ${Plan.names(eggs)}`, describe(eggs));
      navigator.vibrate?.([200, 100, 200]);
    }
  }
  if (state.done && !shownDone) {
    shownDone = true;
    $('confirm-stop').close(); // skal ikke dekke beskjeden om å ta opp eggene
    notify('Eggene er ferdige', 'Alle skal opp av vannet nå');
    navigator.vibrate?.([400, 150, 400, 150, 800]);
  }

  moveChick(elapsed / plan.total);
  const step = plan.steps[state.current];
  const calling = !state.done && elapsed - step.at < CALL_SECONDS * (speed > 1 ? 2 : 1);
  document.body.className = state.done ? 'finished' : calling ? 'calling' : 'cooking';

  setText('time', state.done ? `+${Plan.clock(Math.floor(elapsed - plan.total))}` : Plan.clock(Math.ceil(state.remaining)));
  setText('time-label', state.done ? 'siden ferdig' : 'til alt er klart');
  setText('stop', state.done ? 'Ferdig, stopp musikken' : 'Avbryt');

  let title;
  let detail;
  if (state.done) {
    title = 'Ta opp alle eggene nå';
    detail = 'God frokost!';
  } else if (calling) {
    title = `Legg i ${eggWord(step.eggs)} til ${Plan.names(step.eggs)}`;
    detail = describe(step.eggs);
  } else if (state.next !== null) {
    const next = plan.steps[state.next];
    title = `${Plan.names(next.eggs)} om ${Plan.clock(Math.ceil(next.at - elapsed))}`;
    detail = `Neste i vannet: ${describe(next.eggs)}`;
  } else {
    title = 'Alle eggene er i';
    detail = 'Du får beskjed når de skal opp.';
  }
  setText('call-title', title);
  $('call-title').classList.toggle('long', title.length > 55);
  setText('call-detail', detail);
  // Skjermleser skal lese opp beskjeder, ikke hvert sekund av nedtellingen.
  $('call').setAttribute('aria-live', calling || state.done ? 'assertive' : 'off');

  const lock = state.done || calling ? title
    : state.next !== null ? `Neste: ${Plan.names(plan.steps[state.next].eggs)}` : 'Alle eggene er i';
  if (lock !== tick.lock) { tick.lock = lock; lockScreenText(lock); }

  const key = `${state.current}|${state.done}|${session.startedAt}`;
  if (key !== tick.key) {
    tick.key = key;
    $('cook-steps').innerHTML = plan.steps.map((s, i) => `
      <li class="${i === state.current && !state.done ? 'now' : ''}"><time>${Plan.clock(s.at)}</time>
      <span>${esc(Plan.names(s.eggs))}<small>${esc(describe(s.eggs))}</small></span>
      <span>${state.done ? 'Ferdig' : i <= state.current ? 'I vannet' : 'Venter'}</span></li>`).join('');
  }
  if (!player.paused) syncSound();
}
function setText(id, text) {
  if ($(id).textContent !== text) $(id).textContent = text;
}

$('stop').addEventListener('click', () => {
  if (shownDone) leaveCooking();
  else $('confirm-stop').showModal();
});
$('keep').addEventListener('click', () => $('confirm-stop').close());
$('really-stop').addEventListener('click', () => { $('confirm-stop').close(); leaveCooking(); });

document.addEventListener('visibilitychange', () => {
  if (document.hidden || !session) return;
  keepAwake();
  if (player.paused && !player.ended) playSessionSound();
  tick();
});

// ---------- Et egg spretter opp og klekkes ved hvert trykk ----------
function popEgg(e) {
  const egg = document.createElement('span');
  egg.className = 'pop';
  egg.innerHTML = '<span class="pop-egg">🥚</span><span class="pop-chick">🐣</span>';
  egg.setAttribute('aria-hidden', 'true');
  egg.style.left = `${e.clientX}px`;
  egg.style.top = `${e.clientY}px`;
  // En åpen dialog ligger over alt annet, så egget må inn i den for å synes.
  (document.querySelector('dialog[open]') || document.body).append(egg);
  setTimeout(() => egg.remove(), 1500);
}
// Mus: med en gang. Finger: når den slippes, så rulling ikke gir egg.
document.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') popEgg(e); });
document.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') popEgg(e); });

// ---------- Navigasjon og oppstart ----------
function show(id) {
  ['setup', 'settings', 'cook'].forEach((s) => { $(s).hidden = s !== id; });
  if (id === 'setup') { openVisitors(false); renderOrder(); }
  window.scrollTo(0, 0);
}
$('open-settings').addEventListener('click', () => {
  editing = 'large';
  renderSizePicker('settings-size', editing);
  renderLevels();
  renderNotify();
  show('settings');
});
$('close-settings').addEventListener('click', () => show('setup'));

// iPhone: spill lyd selv om telefonen står på lydløs.
if ('audioSession' in navigator) navigator.audioSession.type = 'playback';

renderSizePicker('size', size);
renderGuests();
renderOrder();

// Fortsett en pågående koking hvis appen ble lukket.
const saved = store.read('session');
if (saved && (Date.now() - saved.startedAt) / 1000 < saved.plan.total / saved.speed + 600) {
  session = saved;
  loadSessionTrack();
  enterCooking();
  playSessionSound();
}

// Gjør at appen virker uten nett. Av under utvikling, så endringer vises med en gang.
const isLocal = ['localhost', '127.0.0.1'].includes(location.hostname);
if ('serviceWorker' in navigator && (!isLocal || location.search.includes('sw'))) {
  navigator.serviceWorker.register('sw.js');
}
