const $ = (id) => document.getElementById(id);

// ---------- Data ----------
const PEOPLE = ['Trond', 'Tone', 'Marie', 'Mathias', 'Christian', 'Kristine'];
const VISITORS = [1, 2, 3, 4].map((n) => `Gjest\u00a0${n}`); // hardt mellomrom, så navnet ikke deles
const LEVELS = [ // sekundene er standard for Large
  { id: 'soft', label: 'Bløtt', seconds: 405 },
  { id: 'medium-soft', label: 'Medium bløtt', seconds: 470 },
  { id: 'medium', label: 'Medium', seconds: 530 },
  { id: 'medium-hard', label: 'Medium hardt', seconds: 600 },
  { id: 'hard', label: 'Hardt', seconds: 660 },
];
const SIZES = [
  { id: 'small', label: 'Small', icon: 0.72, shorter: 60 },
  { id: 'medium', label: 'Medium', icon: 0.86, shorter: 30 },
  { id: 'large', label: 'Large', icon: 1, shorter: 0 },
];
const VERSION = 17; // vises nederst under Koketider, samme tall som i sw.js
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
// Standardtidene ble endret i versjon 16 og 17. Størrelser som ligger lagret med forrige standard, får den nye. Egne tider beholdes.
if (store.read('standard') !== 17) {
  const old = store.read('standard') === 16 ? [405, 450, 510, 555, 600] : [300, 360, 420, 510, 600];
  SIZES.forEach(({ id, shorter }) => {
    if (savedTimes[id] && LEVELS.every((l, i) => savedTimes[id][l.id] === old[i] - shorter)) delete savedTimes[id];
  });
  store.write('koketider', savedTimes);
  store.write('standard', 17);
}
const times = Object.fromEntries(SIZES.map((s) => [s.id, { ...defaultTimes(s), ...savedTimes[s.id] }]));
const levelsFor = (sizeId) => LEVELS.map((l) => ({ ...l, seconds: times[sizeId][l.id] }));
const guests = [
  ...PEOPLE.map((name) => ({ id: name, name, on: true, level: 'medium', ...savedGuests[name] })),
  // Navn og eggvalg huskes, men gjester er alltid av til noen slår dem på.
  ...VISITORS.map((name) => ({ id: name, name, level: 'medium', ...savedGuests[name], on: false, visitor: true })),
];
let size = SIZES.some((s) => s.id === store.read('size')) ? store.read('size') : 'large';
const prefs = { notify: true, awake: true, ...store.read('prefs') };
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
        <img class="bird" src="birds/${g.id.toLowerCase()}.png" alt="">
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
$('version').textContent = `Versjon ${VERSION}`;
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

function loadTrack(eggs, end) {
  if (playerUrl) URL.revokeObjectURL(playerUrl);
  playerUrl = URL.createObjectURL(new Blob([Sound.track(eggs, end)], { type: 'audio/wav' }));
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
// Hvert hopp i lyden tar tid på en telefon. Derfor hopper vi sjelden, og aldri for småting mens høna eller hanen høres.
let lastJump = 0;
function soundNear(at) {
  const { plan, speed } = session;
  return at > plan.total / speed - 7 || plan.steps.some((s) => s.at > 0 && at > s.at / speed - 7 && at < s.at / speed + 1);
}
function syncSound() {
  if (!session || player.ended || !playerUrl || player.readyState < 1 || player.seeking) return;
  const target = realElapsed();
  const off = Math.abs(player.currentTime - target);
  if (target >= player.duration || off <= (soundNear(target) ? 3 : 0.5) || Date.now() - lastJump < 10000) return;
  lastJump = Date.now();
  player.currentTime = target;
}
function playSessionSound() {
  if (!playerUrl) loadSessionTrack();
  lastJump = 0;
  player.play().then(syncSound).catch(() => {}).finally(renderSoundOff);
}
function renderSoundOff() {
  $('sound-off').hidden = !session || !player.paused || player.ended;
}
$('sound-off').addEventListener('click', playSessionSound);
// I bakgrunnen kan telefonen bremse setInterval, men lyden som spilles, holder appen i gang.
player.addEventListener('timeupdate', () => { if (session) tick(); });
['play', 'playing', 'pause', 'ended'].forEach((e) => player.addEventListener(e, renderSoundOff));
$('test-egg').addEventListener('click', () => { loadTrack([5], null); playOnly(5.3); });
$('test-done').addEventListener('click', () => { loadTrack([], 0); playOnly(Sound.CROWS * Sound.CROW_EVERY); });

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

// Holder skjermen på så lenge appen er framme og bryteren øverst på forsiden er på.
// Telefonen slipper låsen selv når appen legges bort, så den må hentes på nytt etterpå.
let wakeLock = null;
let askingAwake = false;
async function updateAwake() {
  if (!prefs.awake) {
    wakeLock?.release().catch(() => {});
    wakeLock = null;
    return;
  }
  if (askingAwake || document.hidden || !('wakeLock' in navigator) || (wakeLock && !wakeLock.released)) return;
  askingAwake = true;
  try { wakeLock = await navigator.wakeLock.request('screen'); } catch { /* strømsparing e.l., prøver igjen ved neste trykk */ }
  askingAwake = false;
  if (!prefs.awake) updateAwake(); // slått av mens vi ventet på svar
}
$('awake-row').hidden = !('wakeLock' in navigator);
$('awake').checked = prefs.awake;
$('awake').addEventListener('change', (e) => {
  prefs.awake = e.target.checked;
  store.write('prefs', prefs);
  updateAwake();
});
document.addEventListener('visibilitychange', updateAwake);
document.addEventListener('pointerup', updateAwake);
updateAwake();

// ---------- Dagens visdomsord ----------
// Trekker et tilfeldig sitat, og tar ingen om igjen før alle er brukt.
function drawQuote() {
  const seen = (store.read('quotes') || []).filter((q) => QUOTES.includes(q));
  let left = QUOTES.filter((q) => !seen.includes(q));
  const fresh = left.length === 0;
  if (fresh) left = QUOTES.filter((q) => q !== seen.at(-1));
  const quote = left[Math.floor(Math.random() * left.length)];
  store.write('quotes', fresh ? [quote] : [...seen, quote]);
  return quote;
}
const quoteLine = (quote) => {
  const [text, by] = quote.split('|');
  return by ? `«${text}» – ${by}` : text;
};
function showQuote() {
  if (session.quoteClosed || $('quote-box').open) return;
  [$('quote').textContent, $('quote-by').textContent = ''] = session.quote.split('|');
  $('quote-box').showModal();
}
$('close-quote').addEventListener('click', () => $('quote-box').close());
$('quote-box').addEventListener('close', () => {
  if (!session) return;
  session.quoteClosed = true;
  store.write('session', session);
});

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
  drawPot();
  $('fast-badge').hidden = session.speed === 1;
  show('cook');
  tick();
  clearInterval(ticker);
  ticker = setInterval(tick, 200);
  startMoving();
}

function leaveCooking() {
  clearInterval(ticker);
  cancelAnimationFrame(frame);
  if (shownDone) { // måltidet er ferdig, så neste gang starter uten gjester
    guests.forEach((g) => { if (g.visitor) g.on = false; });
    saveGuests();
    renderGuests();
  }
  session = null;
  store.write('session', null);
  $('quote-box').close();
  stopSound();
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

// Bobler som stiger fra bunnen av plommen så lenge vannet koker.
function bubbles() {
  return Array.from({ length: 22 }, (_, i) => {
    const x = (((i * 0.618) % 1) * 2 - 1) * (YOLK.r - 14);
    const depth = Math.sqrt((YOLK.r - 6) ** 2 - x * x);
    const time = 1.5 + ((i * 0.37) % 1) * 1.6;
    return `<circle cx="${YOLK.x + x}" cy="${YOLK.y + depth}" r="${2.5 + ((i * 0.73) % 1) * 4.5}"
      style="--rise:${-1.85 * depth}px;animation-duration:${time}s;animation-delay:${-i * 0.41}s"/>`;
  }).join('');
}

function drawPot() {
  const { plan } = session;
  floating = [];
  $('pot').innerHTML = `
    <path id="track" d="${TRACK}" fill="none" stroke="#40290a" stroke-opacity=".22" stroke-width="7"/>
    <path id="ring" d="${TRACK}" pathLength="1" fill="none" stroke="#d98a00" stroke-width="7" stroke-dasharray="0 2"/>
    <path d="${SHELL}" fill="#fff" stroke="#e6cf93" stroke-width="2"/>
    <circle cx="${YOLK.x}" cy="${YOLK.y}" r="${YOLK.r}" fill="#f9b928"/>
    <path d="M96 186A99 99 0 0 1 128 162" fill="none" stroke="#fdd976" stroke-width="9" stroke-linecap="round"/>
    <g id="bubbles">${bubbles()}</g><g id="marks"></g><g id="eggs"></g><text id="chick">🐣</text>`;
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

// Eggene som er i vannet. hw og hh er halve bredden og høyden av egg med navn.
let floating = [];
const BOIL = { x: YOLK.x, y: YOLK.y, r: YOLK.r }; // koker inne i plommen
const DANCE = { x: 170, y: 246, r: 131 }; // danser i hele den runde delen av egget
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const either = (size) => (Math.random() * 2 - 1) * size; // tilfeldig mellom -size og size

function drawEggs(upTo) {
  const eggs = session.plan.steps.flatMap((s, i) => s.eggs.map((e) => ({ ...e, step: i })));
  const spots = yolkSpots(eggs.length);
  eggs.forEach((e, i) => {
    if (e.step > upTo || floating.some((f) => f.i === i)) return;
    const { x, y, scale } = spots[i];
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    node.innerHTML = `<g class="${e.step === upTo ? 'in-water' : ''}"><g class="body"><g transform="translate(-12 -25) scale(.86)">${eggShape(e.levelId)}</g></g></g>
      <text y="19" style="font-size:${Math.min(15, 135 / e.name.length)}px">${esc(e.name)}</text>`;
    $('eggs').append(node);
    const hw = Math.max(15, node.querySelector('text').getComputedTextLength() / 2 + 1) * scale;
    floating.push({ i, node, body: node.querySelector('.body'), x, y, scale, hw, hh: 24 * scale,
      vx: either(20), vy: 0, angle: 0, spin: 0, squash: 0, phase: i * 2.4 });
  });
  floating.forEach((f) => placeEgg(f, 0));
}

function placeEgg(f, shake) {
  f.node.setAttribute('transform', `translate(${YOLK.x + f.x} ${YOLK.y + f.y}) scale(${f.scale})`);
  // Egget vrir og klemmer seg sammen om sitt eget midtpunkt. Navnet holdes rett så det kan leses.
  f.body.setAttribute('transform', `translate(${1.3 * shake} ${-10 + 5 * f.squash}) rotate(${f.angle + 5 * shake}) scale(${1 + 0.22 * f.squash} ${1 - 0.28 * f.squash}) translate(0 10)`);
}

// Kokende vann: rolig strøm rundt i gryta, og bobler som dytter til eggene i ny og ne.
function boil(f, t, dt) {
  const turn = Math.sin(t * 0.23) > 0 ? 1 : -1;
  f.vx += (-f.y * 0.5 * turn + 38 * Math.sin(t * 1.1 + f.phase)) * dt;
  f.vy += (f.x * 0.5 * turn + 38 * Math.cos(t * 0.9 + f.phase * 1.7)) * dt;
  f.spin += -f.angle * 9 * dt;
  if (Math.random() < 1.6 * dt) {
    f.vx += either(45);
    f.vy -= 20 + Math.random() * 45;
    f.spin += either(190);
  }
  f.vx *= 1 - 0.9 * dt;
  f.vy *= 1 - 0.9 * dt;
  f.spin *= 1 - 1.2 * dt;
}

function dance(f, dt) {
  f.vy += 560 * dt;
  f.squash *= Math.exp(-9 * dt);
}

// Holder egget inne i egget: demper mot kanten i kokende vann, hopper videre i dansen.
function keepInside(f, room, dancing) {
  const cx = room.x - YOLK.x;
  const cy = room.y - YOLK.y;
  const rx = room.r - f.hw;
  const ry = room.r - f.hh;
  const nx = (f.x - cx) / rx;
  const ny = (f.y - cy) / ry;
  const far = Math.hypot(nx, ny);
  if (far <= 1) return;
  f.x = cx + (nx / far) * rx;
  f.y = cy + (ny / far) * ry;
  const out = (f.vx * nx + f.vy * ny) / far;
  if (dancing && ny / far > 0.25) { // gulvet: nytt hopp, av og til med salto
    f.vy = -(270 + Math.random() * 130);
    f.vx = -f.x * 0.8 + either(130);
    f.spin = Math.random() < 0.5 ? Math.sign(either(1)) * 420 : either(160);
    f.squash = 1;
  } else if (out > 0) {
    const bounce = dancing ? 1.9 : 1.4;
    f.vx -= (bounce * out * nx) / far;
    f.vy -= (bounce * out * ny) / far;
  }
}

// Egg som er for nær hverandre, skyves fra hverandre og dytter hverandre videre.
function bump(a, b, dancing, dt) {
  // I kokende vann holder de litt ekstra avstand, så navnene kan leses.
  const space = dancing ? 1 : floating.length > 6 ? 1.1 : 1.3;
  const w = (a.hw + b.hw) * space;
  const h = (a.hh + b.hh) * space;
  const dx = (b.x - a.x) / w || 0.01;
  const dy = (b.y - a.y) / h;
  const near = Math.hypot(dx, dy);
  if (near >= 1) return;
  const move = ((1 - near) / near) * 0.5 * Math.min(1, dt * (dancing ? 10 : 18));
  const px = dx * w * move;
  const py = dy * h * move;
  a.x -= px; a.y -= py; b.x += px; b.y += py;
  const kick = dancing ? 5 : 1.5;
  a.vx -= px * kick; a.vy -= py * kick; b.vx += px * kick; b.vy += py * kick;
}

let lastFrame = 0;
let frame = 0;
function moveEggs(now) {
  frame = requestAnimationFrame(moveEggs);
  const dt = Math.min(0.033, (now - lastFrame) / 1000); // hopper ikke etter en pause
  lastFrame = now;
  const t = now / 1000;
  floating.forEach((f) => (shownDone ? dance(f, dt) : boil(f, t, dt)));
  floating.forEach((a, i) => floating.slice(i + 1).forEach((b) => bump(a, b, shownDone, dt)));
  floating.forEach((f) => {
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.angle += f.spin * dt;
    keepInside(f, shownDone ? DANCE : BOIL, shownDone);
    placeEgg(f, shownDone ? 0 : Math.sin(t * 34 + f.phase) * (0.6 + 0.4 * Math.sin(t * 2.3 + f.phase)));
  });
}
function startMoving() {
  cancelAnimationFrame(frame);
  if (calm.matches) return; // «Reduser bevegelse» er slått på i telefonen
  lastFrame = performance.now();
  frame = requestAnimationFrame(moveEggs);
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
    if (!session.quote) { // samme sitat hvis appen åpnes på nytt etterpå
      session.quote = drawQuote();
      store.write('session', session);
    }
    notify('Ta opp alle eggene nå', quoteLine(session.quote));
    showQuote();
    navigator.vibrate?.([400, 150, 400, 150, 800]);
  }

  moveChick(elapsed / plan.total);
  const step = plan.steps[state.current];
  const calling = !state.done && elapsed - step.at < CALL_SECONDS * (speed > 1 ? 2 : 1);
  document.body.className = state.done ? 'finished' : calling ? 'calling' : 'cooking';

  setText('time', state.done ? `+${Plan.clock(Math.floor(elapsed - plan.total))}` : Plan.clock(Math.ceil(state.remaining)));
  setText('time-label', state.done ? 'siden ferdig' : 'til alt er klart');
  setText('stop', state.done ? 'Ferdig' : 'Avbryt');

  let title;
  let detail;
  if (state.done) {
    title = 'Ta opp alle eggene nå';
    detail = quoteLine(session.quote);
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
  const hadVersion = Boolean(navigator.serviceWorker.controller);
  let inUse = false; // har noen trykket på noe siden appen kom fram?
  document.addEventListener('pointerdown', () => { inUse = true; });
  const registered = navigator.serviceWorker.register('sw.js');
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    inUse = false;
    registered.then((r) => r.update()).catch(() => {});
  });
  // Ny versjon er klar: vis den med en gang, men aldri midt i en koking eller mens noen velger egg.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadVersion && !inUse && !session) location.reload();
  });
}
