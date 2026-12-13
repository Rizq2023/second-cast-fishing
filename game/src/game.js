// SECOND CAST — The Lake Remembers.
// A fishing game where the important decision is not the cast, it is the
// release: every fish you let go keeps its name, its scar and its weight,
// grows while you sleep, and comes back bigger. Contracts pay best for
// meeting a fish you once spared. Keep for coins today, or release for a
// legend tomorrow — that choice is the whole game.

import { WATERS, SPECIES, RARITY_NAMES, RARITY_COLORS, CONTRACTS, UPGRADES, ELDER_NAMES, WEATHERS } from './data.js';

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const W = 1280, H = 720, SCENE_W = 872, WATER_Y = 318;
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = parseInt(params.get('seed') || '7', 10);

// Deterministic RNG so screenshots and ambient life are stable.
let rngState = SEED * 2654435761 >>> 0;
function rnd() { rngState ^= rngState << 13; rngState ^= rngState >> 17; rngState ^= rngState << 5; rngState >>>= 0; return rngState / 4294967296; }
function rr(a, b) { return a + rnd() * (b - a); }
function pick(arr) { return arr[Math.floor(rnd() * arr.length)]; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- state
const G = {
  mode: 'aim',            // aim | cast | wait | hook | fight | caught | dayend
  overlay: null,          // shop | journal | map | contracts | help
  day: 1, coins: 40, castsLeft: 12, castsMax: 12,
  water: 0, unlocked: [true, true, false, false, false, false, false, false],
  weather: WEATHERS[0],
  caught: 0, kept: 0, released: 0, combo: 0, bestCombo: 0, perfects: 0,
  dayKept: 0, dayReleased: 0, dayEarned: 0, dayCaught: 0, noSnapStreak: 0,
  journal: {},            // species index -> best kg
  watersFished: {},
  elders: [],             // released fish still alive: {name, sp, kg, scars, water, releasedDay, returnsDay}
  log: [],                // newest first {text, coins}
  upgrades: {},           // id -> level
  contracts: [],          // active {idx, done}
  contractsDone: 0,
  power: 0, powerDir: 1, charging: false,
  bobber: { x: 560, y: WATER_Y }, castT: 0, castFrom: null, castTo: null,
  biteIn: 0, nibbles: 0, hookWindow: 0, hookQuality: '',
  fish: null,             // hooked fish {sp, kg, elder, dist, stamina, tension, runT, jumpT, jumps, x, y, vx}
  lastCatch: null,
  message: 'Hold SPACE or mouse to cast. Release to throw.',
  messageT: 0, shake: 0, flash: 0, time: 0,
  particles: [], ripples: [], floaters: [],
  ambient: [],
};
for (const u of UPGRADES) G.upgrades[u.id] = 0;

function up(id) { return G.upgrades[id] || 0; }
function water() { return WATERS[G.water]; }
function logAdd(text, coins) {
  G.log.unshift({ text, coins: coins || 0 });
  if (G.log.length > 30) G.log.pop();
}
function floater(x, y, text, color, size) {
  G.floaters.push({ x, y, text, color: color || '#fff', size: size || 26, t: 0 });
}
function splash(x, y, n, color) {
  for (let i = 0; i < (n || 22); i++) {
    G.particles.push({ x, y, vx: rr(-150, 150), vy: rr(-260, -60), t: 0, life: rr(0.4, 0.9), color: color || '#eafcff', r: rr(2, 5) });
  }
  G.ripples.push({ x, y, r: 6, t: 0 });
}

function seedAmbient() {
  G.ambient = [];
  for (let i = 0; i < 26; i++) {
    const sp = Math.floor(rr(0, SPECIES.length));
    G.ambient.push({
      sp, x: rr(60, SCENE_W - 40), y: rr(WATER_Y + 46, H - 70),
      dir: rnd() < 0.5 ? 1 : -1, speed: rr(9, 30), size: rr(15, 38),
      phase: rr(0, 6.28), depth: rr(0.35, 1),
    });
  }
}
seedAmbient();

function newContracts() {
  const pool = CONTRACTS.map((c, i) => i).filter(i => !G.contracts.some(a => a.idx === i && !a.done));
  while (G.contracts.filter(a => !a.done).length < 3 && pool.length) {
    const idx = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    G.contracts.push({ idx, done: false });
  }
}
newContracts();

function contractProgress(c) {
  switch (c.kind) {
    case 'release_day': return G.dayReleased;
    case 'keep_day': return G.dayKept;
    case 'perfect': return G.perfects;
    case 'combo': return G.bestCombo;
    case 'earn_day': return G.dayEarned;
    case 'species': return Object.keys(G.journal).length;
    case 'release_total': return G.released;
    case 'elders_alive': return G.elders.length;
    case 'waters': return Object.keys(G.watersFished).length;
    case 'no_snap': return G.noSnapStreak;
    default: return 0;
  }
}
function completeContract(kind, value) {
  for (const a of G.contracts) {
    if (a.done) continue;
    const c = CONTRACTS[a.idx];
    let hit = false;
    if (c.kind === kind) hit = (value === undefined || value >= c.target);
    else if (['release_day','keep_day','perfect','combo','earn_day','species','release_total','elders_alive','waters','no_snap'].includes(c.kind)) {
      hit = contractProgress(c) >= c.target;
    }
    if (hit) {
      a.done = true; G.contractsDone++;
      G.coins += c.reward; G.dayEarned += c.reward;
      logAdd('CONTRACT ' + c.title, c.reward);
      floater(SCENE_W / 2, 150, 'CONTRACT DONE  +' + c.reward, '#ffd166', 34);
      chime(880, 0.18); setTimeout(() => chime(1320, 0.22), 120);
    }
  }
  newContracts();
}

// ---------------------------------------------------------------- audio
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type, vol, slide) {
  const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ac.currentTime + dur);
  g.gain.setValueAtTime(vol || 0.08, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
}
function chime(f, d) { tone(f, d, 'triangle', 0.07); }
function pluck() { tone(rr(500, 700), 0.12, 'triangle', 0.05, -200); }
let musicT = 0;
const SCALE = [262, 294, 330, 392, 440, 523, 587, 659];
function music(dt) {
  if (SHOT) return;
  musicT -= dt;
  if (musicT <= 0) { musicT = rr(0.55, 1.1); tone(pick(SCALE), 0.5, 'sine', 0.018); }
}

// ---------------------------------------------------------------- fishing logic
function chooseFish() {
  // A returned elder in this water is the most likely bite of all: the lake
  // remembers, and it wants you to know.
  const due = G.elders.filter(e => e.water === G.water && G.day >= e.returnsDay);
  if (due.length && rnd() < 0.55) {
    const e = pick(due);
    return { sp: e.sp, kg: e.kg, elder: e };
  }
  const lureBonus = up('lure') * 0.35;
  let pool = SPECIES.map((s, i) => ({ s, i })).filter(o => Math.abs(o.s.home - G.water) <= 1 || rnd() < 0.06);
  let total = 0;
  const weights = pool.map(o => {
    let w = [10, 4.5, 1.5, 0.4][o.s.rarity];
    if (o.s.home === G.water) w *= 2.2;
    if (o.s.rarity >= 2) w *= (1 + lureBonus) * G.weather.rare;
    total += w; return w;
  });
  let roll = rnd() * total, chosen = pool[0];
  for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll <= 0) { chosen = pool[i]; break; } }
  const kg = Math.max(0.1, chosen.s.kg * rr(0.55, 1.7));
  return { sp: chosen.i, kg, elder: null };
}

function startCast() {
  if (G.mode !== 'aim' || G.overlay) return;
  G.charging = true; G.power = 0; G.powerDir = 1;
}
function releaseCast() {
  if (!G.charging) return;
  G.charging = false;
  if (G.castsLeft <= 0) { endDay(); return; }
  G.castsLeft--;
  const dist = 180 + G.power * 480;
  G.castFrom = { x: rodTip().x, y: rodTip().y };
  G.castTo = { x: clamp(215 + dist, 260, SCENE_W - 50), y: WATER_Y };
  G.castT = 0; G.mode = 'cast';
  G.message = 'The lure lands. Watch the bobber…';
  tone(600, 0.25, 'sine', 0.04, 500);
}
function landLure() {
  G.bobber = { x: G.castTo.x, y: WATER_Y };
  splash(G.bobber.x, WATER_Y, 16);
  pluck();
  G.mode = 'wait';
  G.nibbles = 0;
  G.biteIn = rr(1.2, 3.4) / G.weather.bite;
  G.pendingFish = chooseFish();
}
function rodTip() { return { x: 332, y: 148 + Math.sin(G.time * 1.3) * 3 }; }

function hookAttempt() {
  if (G.mode === 'wait') {
    G.message = 'Too soon! The fish was only tasting it.';
    G.combo = 0; splash(G.bobber.x, WATER_Y, 10);
    G.mode = 'aim'; G.pendingFish = null;
    return;
  }
  if (G.mode !== 'hook') return;
  const win = 0.55 + up('hat') * 0.12;
  const frac = 1 - G.hookWindow / win;
  G.hookQuality = frac < 0.38 ? 'PERFECT' : frac < 0.75 ? 'GOOD' : 'LATE';
  if (G.hookQuality === 'PERFECT') { G.perfects++; floater(G.bobber.x, WATER_Y - 70, 'PERFECT HOOK!', '#ffd166', 32); completeContract('perfect'); }
  const pf = G.pendingFish || chooseFish();
  const sp = SPECIES[pf.sp];
  G.fish = {
    sp: pf.sp, kg: pf.kg, elder: pf.elder || null,
    dist: clamp((G.bobber.x - 215) / 9, 18, 62),
    stamina: 34 + sp.fight * 9 + pf.kg * 2.2,
    maxStamina: 34 + sp.fight * 9 + pf.kg * 2.2,
    tension: 32, runT: rr(1.2, 2.6), jumpT: rr(2, 5), jumps: 0,
    x: G.bobber.x, y: WATER_Y + 90, phase: rr(0, 6),
  };
  G.mode = 'fight';
  G.message = (pf.elder ? pf.elder.name + ' is back! ' : sp.name + '! ') + 'Hold to reel. Ease off when it runs.';
  splash(G.bobber.x, WATER_Y, 30);
  tone(300, 0.3, 'triangle', 0.09, 400);
}

function snapLine() {
  const f = G.fish;
  G.message = 'SNAP! ' + (f.elder ? f.elder.name + ' keeps the lure and the grudge.' : 'The line gave up before the fish did.');
  logAdd('Line snapped — ' + SPECIES[f.sp].name, 0);
  if (!up('tea')) G.combo = 0;
  G.noSnapStreak = 0;
  splash(f.x, WATER_Y, 34, '#ffd6d6');
  G.shake = 8; G.fish = null; G.mode = 'aim';
  tone(900, 0.2, 'sawtooth', 0.05, -700);
  afterCast();
}
function landFish() {
  const f = G.fish, sp = SPECIES[f.sp];
  G.caught++; G.dayCaught++; G.noSnapStreak++;
  G.combo++; G.bestCombo = Math.max(G.bestCombo, G.combo);
  const isNew = !(f.sp in G.journal);
  if (isNew || G.journal[f.sp] < f.kg) G.journal[f.sp] = f.kg;
  G.watersFished[G.water] = true;
  const value = Math.round(f.kg * sp.value * (f.elder ? 2.2 : 1) * (1 + up('scale') * 0.12) * (1 + up('book') * 0.1));
  G.lastCatch = { sp: f.sp, kg: f.kg, elder: f.elder, value, isNew, jumps: f.jumps };
  G.mode = 'caught';
  splash(300, WATER_Y, 40);
  chime(660, 0.15); setTimeout(() => chime(990, 0.2), 110);
  completeContract('weight', f.kg);
  completeContract('combo'); completeContract('species'); completeContract('waters'); completeContract('no_snap');
  if (sp.rarity >= 2) completeContract('rare', 2);
  if (sp.rarity === 3) completeContract('legendary', 1);
  if (f.jumps >= 3) completeContract('jumps', f.jumps);
  if (f.elder) {
    completeContract('recatch', 1);
    if (f.kg >= 5) completeContract('recatch_big', f.kg);
    if (f.elder.scars >= 2) completeContract('recatch_scars', f.elder.scars);
    if (sp.rarity === 3) completeContract('legend_return', 1);
  }
}
function decideCatch(keep) {
  if (G.mode !== 'caught' || !G.lastCatch) return;
  const c = G.lastCatch, sp = SPECIES[c.sp];
  if (keep) {
    let v = c.value;
    if (c.elder && up('name')) v *= 2;
    G.coins += v; G.dayEarned += v; G.kept++; G.dayKept++;
    if (c.elder) G.elders = G.elders.filter(e => e !== c.elder);
    logAdd('Kept ' + (c.elder ? c.elder.name + ' (' + sp.name + ')' : sp.name) + ' ' + c.kg.toFixed(1) + 'kg', v);
    floater(320, 240, '+' + v + ' coins', '#ffd166', 34);
    G.message = c.elder ? c.elder.name + ' will not be coming back. The lake notes that.' : 'Sold at the dock. ' + v + ' coins.';
    chime(1180, 0.16);
    completeContract('keep_day'); completeContract('earn_day');
  } else {
    G.released++; G.dayReleased++;
    if (c.elder) {
      c.elder.kg = c.kg; c.elder.scars++; c.elder.releasedDay = G.day;
      c.elder.returnsDay = G.day + Math.max(1, 2 - up('bell'));
      G.message = c.elder.name + ' swims off bigger, scar #' + c.elder.scars + '. See you again.';
      logAdd('Released ' + c.elder.name + ' again — scar ' + c.elder.scars, 0);
    } else {
      const used = new Set(G.elders.map(e => e.name));
      const name = ELDER_NAMES.find(n => !used.has(n)) || ('Elder No. ' + (G.released));
      G.elders.push({ name, sp: c.sp, kg: c.kg, scars: 1, water: G.water, releasedDay: G.day, returnsDay: G.day + Math.max(1, 2 - up('bell')) });
      G.message = 'You name it ' + name + ' and let it go. It will grow. It will remember.';
      logAdd('Released ' + name + ' (' + sp.name + ')', 0);
    }
    floater(320, 240, 'RELEASED — IT WILL GROW', '#7ee2a8', 28);
    splash(330, WATER_Y, 26, '#c8ffe0');
    tone(520, 0.35, 'sine', 0.06, 260);
    completeContract('release_day'); completeContract('release_total'); completeContract('elders_alive');
  }
  G.fish = null; G.lastCatch = null; G.mode = 'aim';
  saveGame();
  afterCast();
}
function afterCast() {
  if (G.castsLeft <= 0 && G.mode === 'aim') endDay();
}
function endDay() {
  G.mode = 'dayend'; G.overlay = null;
  logAdd('— Day ' + G.day + ' worth ' + G.dayEarned + ' coins —', 0);
}
function nextDay() {
  // The lake works overnight: every released fish grows, scars and all.
  const growth = 1.16 + up('net') * 0.06;
  for (const e of G.elders) e.kg = Math.min(30, e.kg * growth * rr(0.97, 1.08));
  G.day++;
  G.weather = pick(WEATHERS);
  G.castsMax = 12 + up('boots') * 2; G.castsLeft = G.castsMax;
  G.dayKept = 0; G.dayReleased = 0; G.dayEarned = 0; G.dayCaught = 0;
  G.mode = 'aim';
  const due = G.elders.filter(e => G.day >= e.returnsDay);
  G.message = due.length
    ? 'Day ' + G.day + '. ' + due.map(e => e.name).join(', ') + ' ha' + (due.length > 1 ? 've' : 's') + ' returned, bigger.'
    : 'Day ' + G.day + ' — ' + G.weather.name + '. The lake kept your secrets.';
  seedAmbient();
  saveGame();
}

// ---------------------------------------------------------------- shop / travel
function buyUpgrade(u) {
  const lvl = up(u.id);
  if (lvl >= u.max) { G.message = u.name + ' is already the best the dock sells.'; return; }
  const cost = Math.round(u.cost * (1 + lvl * 0.8));
  if (G.coins < cost) { G.message = 'Not enough coins for ' + u.name + ' (' + cost + '). Keep a fish or two.'; tone(220, 0.15, 'square', 0.04); return; }
  G.coins -= cost; G.upgrades[u.id]++;
  logAdd('Bought ' + u.name + ' Lv' + G.upgrades[u.id], -cost);
  G.message = u.name + ' Lv' + G.upgrades[u.id] + '. ' + u.text + '.';
  chime(990, 0.15);
  saveGame();
}
function travelTo(i) {
  if (G.unlocked[i]) {
    G.water = i; G.overlay = null; G.mode = 'aim'; G.fish = null;
    seedAmbient();
    G.message = WATERS[i].name + ' — ' + WATERS[i].sub + '.';
    return;
  }
  const cost = Math.round(WATERS[i].unlock * (up('boat') ? 0.5 : 1));
  if (G.coins < cost) { G.message = WATERS[i].name + ' needs a ' + cost + '-coin permit. You have ' + G.coins + '.'; return; }
  G.coins -= cost; G.unlocked[i] = true;
  logAdd('Permit: ' + WATERS[i].name, -cost);
  travelTo(i);
  saveGame();
}

// ---------------------------------------------------------------- persistence
function saveGame() {
  if (SHOT) return;
  try {
    localStorage.setItem('second-cast-save', JSON.stringify({
      day: G.day, coins: G.coins, water: G.water, unlocked: G.unlocked,
      caught: G.caught, kept: G.kept, released: G.released, bestCombo: G.bestCombo,
      journal: G.journal, watersFished: G.watersFished, elders: G.elders,
      upgrades: G.upgrades, contractsDone: G.contractsDone,
    }));
  } catch (e) { /* private mode: the lake forgets, the game goes on */ }
}
function loadGame() {
  if (SHOT) return;
  try {
    const s = JSON.parse(localStorage.getItem('second-cast-save') || 'null');
    if (!s) return;
    Object.assign(G, {
      day: s.day, coins: s.coins, water: s.water, unlocked: s.unlocked,
      caught: s.caught, kept: s.kept, released: s.released, bestCombo: s.bestCombo,
      journal: s.journal || {}, watersFished: s.watersFished || {},
      elders: s.elders || [], upgrades: Object.assign(G.upgrades, s.upgrades),
      contractsDone: s.contractsDone || 0,
    });
    G.castsMax = 12 + up('boots') * 2; G.castsLeft = G.castsMax;
    G.message = 'Welcome back. Day ' + G.day + ' — your released fish grew while you were gone.';
  } catch (e) { /* fresh lake */ }
}

// ---------------------------------------------------------------- update
let reeling = false;
function update(dt) {
  G.time += dt;
  music(dt);
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 22);
  if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 2.4);
  for (const p of G.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 620 * dt; }
  G.particles = G.particles.filter(p => p.t < p.life);
  for (const r of G.ripples) { r.t += dt; r.r += dt * 90; }
  G.ripples = G.ripples.filter(r => r.t < 1.1);
  for (const f of G.floaters) { f.t += dt; f.y -= dt * 42; }
  G.floaters = G.floaters.filter(f => f.t < 1.9);
  for (const a of G.ambient) {
    a.x += a.dir * a.speed * dt;
    if (a.x > SCENE_W - 30) a.dir = -1;
    if (a.x < 40) a.dir = 1;
  }
  if (G.overlay || SHOT) return;

  if (G.charging && G.mode === 'aim') {
    G.power += G.powerDir * dt * 1.15;
    if (G.power > 1) { G.power = 1; G.powerDir = -1; }
    if (G.power < 0) { G.power = 0; G.powerDir = 1; }
  }
  if (G.mode === 'cast') {
    G.castT += dt * 1.5;
    const t = Math.min(1, G.castT);
    G.bobber.x = lerp(G.castFrom.x, G.castTo.x, t);
    G.bobber.y = lerp(G.castFrom.y, G.castTo.y, t) - Math.sin(t * Math.PI) * 150;
    if (t >= 1) landLure();
  }
  if (G.mode === 'wait') {
    G.biteIn -= dt;
    if (G.biteIn < 0.9 && G.nibbles === 0) { G.nibbles = 1; G.ripples.push({ x: G.bobber.x, y: WATER_Y, r: 4, t: 0 }); G.message = 'Nibble… wait for the real bite.'; }
    if (G.biteIn <= 0) {
      G.mode = 'hook';
      G.hookWindow = 0.55 + up('hat') * 0.12;
      G.message = 'BITE! Press SPACE / click NOW!';
      splash(G.bobber.x, WATER_Y, 18);
      tone(760, 0.12, 'square', 0.05);
    }
  }
  if (G.mode === 'hook') {
    G.hookWindow -= dt;
    if (G.hookWindow <= 0) {
      G.message = 'It spat the lure and told the others.';
      G.combo = 0; G.mode = 'aim'; G.pendingFish = null; afterCast();
    }
  }
  if (G.mode === 'fight' && G.fish) {
    const f = G.fish, sp = SPECIES[f.sp];
    f.phase += dt * (2 + sp.fight * 0.35);
    f.runT -= dt; f.jumpT -= dt;
    const running = f.runT < 0.85 && f.runT > 0;
    if (f.runT <= 0) f.runT = rr(1.6, 3.2) - sp.fight * 0.08;
    if (f.jumpT <= 0 && f.dist < 46) {
      f.jumpT = rr(2.4, 5); f.jumps++;
      splash(f.x, WATER_Y, 30);
      floater(f.x, WATER_Y - 96, 'IT JUMPS! x' + f.jumps, '#a5ecff', 24);
      tone(420, 0.25, 'sine', 0.05, 380);
    }
    const reelPower = 7.5 * (1 + up('rod') * 0.18);
    const lineStrength = 100 * (1 + up('line') * 0.22);
    if (reeling) {
      f.tension += dt * (running ? 46 : 24) * (0.7 + sp.fight * 0.07);
      f.dist -= dt * reelPower * (running ? 0.25 : 1);
      f.stamina -= dt * (running ? 3 : 8.5);
    } else {
      f.tension -= dt * 34;
      f.dist += dt * (running ? 6.5 : 1.6) * (0.6 + sp.fight * 0.09);
      f.stamina += dt * 2.2;
    }
    f.tension = clamp(f.tension, 0, 130);
    f.stamina = clamp(f.stamina, 0, f.maxStamina);
    if (f.stamina <= 0) f.dist -= dt * 14;             // tired fish comes in
    f.dist = clamp(f.dist, 0, 78);
    const targetX = 250 + f.dist * 8.2;
    f.x = lerp(f.x, targetX, dt * 3.2);
    f.y = WATER_Y + 78 + Math.sin(f.phase) * 34 + clamp(f.dist, 0, 60);
    if (f.tension >= lineStrength) { snapLine(); return; }
    if (f.dist <= 1.2) { landFish(); return; }
    if (running && reeling) G.message = 'IT RUNS! Ease off or the line snaps!';
    else if (f.tension > lineStrength * 0.78) G.message = 'Line singing… ease off!';
    else G.message = 'Reel… reel… ' + Math.ceil(f.dist) + 'm to the dock.';
  }
}

// ---------------------------------------------------------------- drawing helpers
function rrPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(x, y, w, h, fill, stroke) {
  rrPath(x, y, w, h, 14);
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}
function text(str, x, y, size, color, align, weight) {
  ctx.font = (weight || 800) + ' ' + size + 'px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function textShadow(str, x, y, size, color, align) {
  text(str, x + 2, y + 3, size, 'rgba(4,40,54,.55)', align, 900);
  text(str, x, y, size, color, align, 900);
}

// A fish drawn from its species colours: body, belly, tail, fins, stripes,
// eye — and for elders, a pale scar slash for every time you let it go.
function drawFish(x, y, size, spIdx, dir, opts) {
  const sp = SPECIES[spIdx];
  const o = opts || {};
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir || 1, 1);
  ctx.rotate(o.rot || 0);
  ctx.globalAlpha = o.alpha === undefined ? 1 : o.alpha;
  const L = size, Hh = size * 0.42;
  const wag = Math.sin(G.time * 7 + (o.phase || 0)) * (o.still ? 0 : size * 0.1);
  // tail
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.42, 0);
  ctx.lineTo(-L * 0.78, -Hh * 0.85 + wag);
  ctx.lineTo(-L * 0.68, 0);
  ctx.lineTo(-L * 0.78, Hh * 0.85 + wag);
  ctx.closePath(); ctx.fill();
  // body
  const grad = ctx.createLinearGradient(0, -Hh, 0, Hh);
  grad.addColorStop(0, sp.body); grad.addColorStop(0.62, sp.body); grad.addColorStop(1, sp.belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(L * 0.55, 0);
  ctx.quadraticCurveTo(L * 0.18, -Hh, -L * 0.42, -Hh * 0.32);
  ctx.quadraticCurveTo(-L * 0.52, 0, -L * 0.42, Hh * 0.32);
  ctx.quadraticCurveTo(L * 0.18, Hh, L * 0.55, 0);
  ctx.fill();
  // stripes by species index, so each of the 36 reads differently
  ctx.save();
  ctx.clip();
  ctx.fillStyle = sp.fin; ctx.globalAlpha *= 0.32;
  const stripes = 2 + (spIdx % 4);
  for (let i = 0; i < stripes; i++) {
    const sx = L * (0.28 - i * 0.17);
    ctx.beginPath();
    ctx.ellipse(sx, 0, L * 0.032, Hh * 0.95, 0.25, 0, 6.29);
    ctx.fill();
  }
  ctx.restore();
  // dorsal + pectoral fins (same transform as the body)
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-L * 0.05, -Hh * 0.82);
  ctx.quadraticCurveTo(L * 0.12, -Hh * 1.28, L * 0.3, -Hh * 0.7);
  ctx.quadraticCurveTo(L * 0.1, -Hh * 0.55, -L * 0.05, -Hh * 0.82);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(L * 0.08, Hh * 0.42, L * 0.16, Hh * 0.34, 0.7 + wag * 0.01, 0, 6.29);
  ctx.fill();
  // gill + eye + mouth
  ctx.strokeStyle = 'rgba(10,50,66,.35)'; ctx.lineWidth = Math.max(1.5, size * 0.03);
  ctx.beginPath(); ctx.arc(L * 0.3, 0, Hh * 0.62, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(L * 0.4, -Hh * 0.22, Math.max(2.5, size * 0.075), 0, 6.29); ctx.fill();
  ctx.fillStyle = '#12303e';
  ctx.beginPath(); ctx.arc(L * 0.42, -Hh * 0.22, Math.max(1.4, size * 0.04), 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(10,50,66,.6)';
  ctx.beginPath(); ctx.arc(L * 0.52, Hh * 0.12, size * 0.07, 0.4, 2.2); ctx.stroke();
  // elder scars: one pale slash per release
  if (o.scars) {
    ctx.strokeStyle = 'rgba(255,255,255,.92)';
    ctx.lineWidth = Math.max(2, size * 0.045);
    for (let i = 0; i < Math.min(4, o.scars); i++) {
      const sx = -L * 0.05 - i * L * 0.11;
      ctx.beginPath(); ctx.moveTo(sx, -Hh * 0.55); ctx.lineTo(sx + L * 0.08, Hh * 0.4); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawAngler() {
  const tip = rodTip();
  ctx.save();
  // legs + boots on the dock
  ctx.fillStyle = '#2e5e4e';
  ctx.fillRect(196, 252, 15, 52); ctx.fillRect(222, 252, 15, 52);
  ctx.fillStyle = '#5c3a21';
  ctx.fillRect(190, 300, 26, 11); ctx.fillRect(216, 300, 26, 11);
  // coat
  ctx.fillStyle = '#ff7a59';
  rrPath(188, 182, 58, 80, 16); ctx.fill();
  ctx.fillStyle = '#e85d3d'; rrPath(188, 228, 58, 34, 12); ctx.fill();
  // head + hat
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(217, 158, 24, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.ellipse(217, 140, 38, 10, 0, 0, 6.29); ctx.fill();
  rrPath(193, 112, 48, 30, 10); ctx.fill();
  ctx.fillStyle = '#e85d3d'; ctx.fillRect(193, 132, 48, 8);
  ctx.fillStyle = '#12303e';
  ctx.beginPath(); ctx.arc(228, 158, 3.2, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#a86a42'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(226, 166, 7, 0.2, 1.7); ctx.stroke();
  // arm to rod handle
  ctx.strokeStyle = '#e85d3d'; ctx.lineWidth = 15; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(238, 200); ctx.lineTo(278, 182); ctx.stroke();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(280, 181, 9, 0, 6.29); ctx.fill();
  // rod: bends with tension
  const bend = G.fish ? clamp(G.fish.tension, 0, 110) * 0.55 : (G.charging ? G.power * 26 : 6);
  ctx.strokeStyle = '#7a4a26'; ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(252, 196);
  ctx.quadraticCurveTo(300, 150 - bend * 0.2, tip.x, tip.y + bend * 0.35);
  ctx.stroke();
  ctx.strokeStyle = '#a86a42'; ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(252, 196);
  ctx.quadraticCurveTo(300, 150 - bend * 0.2, tip.x, tip.y + bend * 0.35);
  ctx.stroke();
  // reel
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(266, 196, 10, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#8a6d12'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(266, 196, 10, 0, 6.29); ctx.stroke();
  ctx.restore();
  return { x: tip.x, y: tip.y + bend * 0.35 };
}

function drawScene() {
  const w = water();
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, w.sky); sky.addColorStop(1, '#eafcff');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, SCENE_W, WATER_Y);
  // sun + clouds
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(770, 74, 42, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,243,176,.4)';
  ctx.beginPath(); ctx.arc(770, 74, 62, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  for (const [cx, cy, s] of [[140, 62, 1], [430, 44, 0.8], [620, 96, 0.65]]) {
    const drift = SHOT ? 0 : (G.time * 4 * s) % 60;
    for (const [ox, oy, r] of [[0, 0, 30], [34, 6, 24], [-34, 8, 22], [8, -14, 24]]) {
      ctx.beginPath(); ctx.arc(cx + ox * s + drift, cy + oy * s, r * s, 0, 6.29); ctx.fill();
    }
  }
  if (G.weather.icon === 'rain') {
    ctx.strokeStyle = 'rgba(90,150,190,.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 60; i++) {
      const x = (i * 149 + (SHOT ? 0 : G.time * 260)) % SCENE_W;
      const y = (i * 83 + (SHOT ? 0 : G.time * 420)) % WATER_Y;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 16); ctx.stroke();
    }
  }
  // far shore hills + trees
  ctx.fillStyle = '#5cb87a';
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y);
  for (let x = 0; x <= SCENE_W; x += 40) ctx.lineTo(x, WATER_Y - 34 - Math.sin(x * 0.011 + G.water) * 26);
  ctx.lineTo(SCENE_W, WATER_Y); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 14; i++) {
    const x = 30 + i * 62 + ((i * 37) % 23);
    const y = WATER_Y - 40 - Math.sin(x * 0.011 + G.water) * 26;
    ctx.fillStyle = '#6f4e2e'; ctx.fillRect(x - 3, y - 16, 6, 18);
    ctx.fillStyle = i % 3 ? '#2e8b57' : '#3aa655';
    ctx.beginPath(); ctx.arc(x, y - 30, 19, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x - 14, y - 18, 13, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 14, y - 18, 13, 0, 6.29); ctx.fill();
  }
  // water body (side cutaway)
  const sea = ctx.createLinearGradient(0, WATER_Y, 0, H);
  sea.addColorStop(0, w.shallow); sea.addColorStop(0.45, w.deep); sea.addColorStop(1, '#06344d');
  ctx.fillStyle = sea; ctx.fillRect(0, WATER_Y, SCENE_W, H - WATER_Y);
  // light rays
  ctx.fillStyle = 'rgba(255,255,255,.07)';
  for (let i = 0; i < 6; i++) {
    const x = 90 + i * 140;
    ctx.beginPath();
    ctx.moveTo(x, WATER_Y); ctx.lineTo(x + 44, WATER_Y); ctx.lineTo(x + 130, H); ctx.lineTo(x + 40, H);
    ctx.closePath(); ctx.fill();
  }
  // sandy floor, rocks, weeds
  ctx.fillStyle = w.sand;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let x = 0; x <= SCENE_W; x += 36) ctx.lineTo(x, H - 34 - Math.sin(x * 0.02 + 2) * 12);
  ctx.lineTo(SCENE_W, H); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 9; i++) {
    const x = 60 + i * 98 + ((i * 53) % 31);
    ctx.fillStyle = i % 2 ? '#7d8ca3' : '#93a5b8';
    ctx.beginPath(); ctx.ellipse(x, H - 40, 30 + (i % 3) * 9, 17, 0, Math.PI, 6.29); ctx.fill();
  }
  ctx.strokeStyle = '#1e9e6a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const x = 24 + i * 40 + ((i * 29) % 17);
    const sway = Math.sin(G.time * 1.4 + i) * 7;
    ctx.beginPath();
    ctx.moveTo(x, H - 36);
    ctx.quadraticCurveTo(x + sway, H - 90, x + sway * 1.8, H - 118 - (i % 4) * 16);
    ctx.stroke();
  }
  // ambient fish (depth-faded)
  for (const a of G.ambient) {
    drawFish(a.x, a.y + Math.sin(G.time * 1.6 + a.phase) * 6, a.size, a.sp, a.dir,
      { alpha: 0.28 + a.depth * 0.5, phase: a.phase });
  }
  // bubbles
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  for (let i = 0; i < 26; i++) {
    const x = (i * 173) % SCENE_W;
    const y = WATER_Y + 30 + ((i * 97 + (SHOT ? 0 : G.time * 26)) % (H - WATER_Y - 90));
    ctx.beginPath(); ctx.arc(x, H - (y - WATER_Y), 2 + (i % 3), 0, 6.29); ctx.fill();
  }
  // dock
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(0, 300, 268, 16);
  ctx.fillStyle = '#a86f42';
  for (let x = 4; x < 268; x += 34) ctx.fillRect(x, 300, 28, 16);
  ctx.fillStyle = '#6f4525';
  ctx.fillRect(28, 316, 14, 120); ctx.fillRect(150, 316, 14, 150); ctx.fillRect(238, 316, 14, 104);
  // bucket of kept fish + sign
  ctx.fillStyle = '#e85d3d';
  ctx.beginPath(); ctx.moveTo(96, 262); ctx.lineTo(140, 262); ctx.lineTo(134, 300); ctx.lineTo(102, 300); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c94f2e'; ctx.fillRect(94, 256, 48, 9);
  if (G.dayKept > 0) drawFish(118, 250, 44, (G.day * 3) % 36, 1, { rot: -0.5, still: true });
  panel(18, 186, 118, 52, 'rgba(255,248,230,.95)', '#8a5a33');
  text(w.name.toUpperCase(), 77, 204, w.name.length > 11 ? 12 : 15, '#5c3a21', 'center', 900);
  text(G.weather.name, 77, 224, 13, '#8a5a33', 'center', 700);

  const tip = drawAngler();

  // line + bobber / hooked fish
  let lineEnd = null;
  if (G.mode === 'cast' || G.mode === 'wait' || G.mode === 'hook') {
    lineEnd = { x: G.bobber.x, y: G.bobber.y + (G.mode === 'hook' ? 8 : Math.sin(G.time * 3) * 3) };
  } else if (G.mode === 'fight' && G.fish) {
    const f = G.fish;
    const jumpArc = f.jumpT > 2.2 && f.jumps > 0 ? 0 : 0;
    lineEnd = { x: f.x - clamp(64 + f.kg * 9, 70, 190) * 0.52, y: f.y - 4 };
    drawFish(f.x, f.y, clamp(64 + f.kg * 9, 70, 190), f.sp, -1,
      { scars: f.elder ? f.elder.scars : 0, rot: Math.sin(f.phase) * 0.22, phase: f.phase });
    if (f.elder) nameTag(f.x, f.y - 74, f.elder.name + '  ' + f.kg.toFixed(1) + 'kg');
  } else if (G.mode === 'caught' && G.lastCatch) {
    const c = G.lastCatch;
    lineEnd = { x: 330, y: 238 };
    drawFish(318, 262, clamp(84 + c.kg * 10, 96, 210), c.sp, 1,
      { scars: c.elder ? c.elder.scars : 0, rot: -0.28, still: true });
  }
  if (lineEnd) {
    const tension = G.fish ? G.fish.tension : 20;
    ctx.strokeStyle = tension > 82 ? 'rgba(255,90,90,.95)' : 'rgba(255,255,255,.92)';
    ctx.lineWidth = tension > 82 ? 3 : 2;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    const sag = G.mode === 'fight' ? clamp(60 - tension, 2, 46) : 34;
    ctx.quadraticCurveTo((tip.x + lineEnd.x) / 2, Math.max(tip.y, lineEnd.y) + sag, lineEnd.x, lineEnd.y);
    ctx.stroke();
  }
  if (G.mode === 'cast' || G.mode === 'wait' || G.mode === 'hook') {
    ctx.fillStyle = '#ff4757';
    ctx.beginPath(); ctx.arc(G.bobber.x, G.bobber.y - 4, 9, Math.PI, 6.29); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(G.bobber.x, G.bobber.y - 4, 9, 0, Math.PI); ctx.fill();
    ctx.strokeStyle = '#12303e'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(G.bobber.x, G.bobber.y - 4, 9, 0, 6.29); ctx.stroke();
    if (G.mode === 'hook') {
      textShadow('BITE!', G.bobber.x, WATER_Y - 58, 46, '#ffd166', 'center');
    }
  }
  // water surface line + ripples
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= SCENE_W; x += 16) {
    const y = WATER_Y + Math.sin(x * 0.05 + G.time * 2.4) * 2.4;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
  for (const r of G.ripples) {
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.65 * (1 - r.t / 1.1)) + ')';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(r.x, WATER_Y + 3, r.r, r.r * 0.24, 0, 0, 6.29); ctx.stroke();
  }
  for (const p of G.particles) {
    ctx.globalAlpha = 1 - p.t / p.life;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function nameTag(x, y, label) {
  ctx.font = '900 21px "Segoe UI", system-ui, sans-serif';
  const wdt = ctx.measureText(label).width + 30;
  panel(x - wdt / 2, y - 19, wdt, 38, 'rgba(6,52,77,.92)', '#ffd166');
  text(label, x, y + 1, 21, '#ffe9a8', 'center', 900);
}

// ---------------------------------------------------------------- HUD / sidebar
function activeContract() {
  const a = G.contracts.find(c => !c.done);
  return a ? CONTRACTS[a.idx] : null;
}
function drawBanner() {
  const c = activeContract();
  panel(16, 14, SCENE_W - 32, 64, 'rgba(6,52,77,.93)', '#ffd166');
  text('SECOND CAST', 36, 36, 27, '#ffffff', 'left', 900);
  text('The Lake Remembers', 36, 60, 16, '#a5ecff', 'left', 700);
  if (c) {
    const prog = contractProgress(c);
    const label = 'CONTRACT: ' + c.text + '   +' + c.reward;
    text(label, SCENE_W - 36, 36, label.length > 52 ? 19 : 22, '#ffd166', 'right', 900);
    if (prog > 0) text('progress ' + Math.min(prog, c.target) + ' / ' + c.target, SCENE_W - 36, 60, 16, '#c8ffe0', 'right', 700);
    else text('release it. meet it again bigger.', SCENE_W - 36, 60, 16, '#c8ffe0', 'right', 700);
  }
}
function meter(x, y, w, frac, color, label, danger) {
  panel(x, y, w, 26, 'rgba(255,255,255,.14)', 'rgba(255,255,255,.35)');
  const fw = clamp(frac, 0, 1) * (w - 6);
  if (fw > 2) { rrPath(x + 3, y + 3, fw, 20, 8); ctx.fillStyle = color; ctx.fill(); }
  if (danger) { ctx.fillStyle = 'rgba(255,71,87,.5)'; ctx.fillRect(x + w * 0.8, y + 3, w * 0.2 - 3, 20); }
  text(label, x + w / 2, y + 14, 16, '#ffffff', 'center', 900);
}
function drawSidebar() {
  const x = SCENE_W;
  const grad = ctx.createLinearGradient(x, 0, W, H);
  grad.addColorStop(0, '#07405e'); grad.addColorStop(1, '#052a40');
  ctx.fillStyle = grad; ctx.fillRect(x, 0, W - x, H);
  ctx.fillStyle = '#ffd166'; ctx.fillRect(x, 0, 5, H);
  const cx = x + 24, cw = W - x - 48;

  text('DAY ' + G.day, cx, 36, 38, '#ffffff', 'left', 900);
  text(G.coins + ' coins', W - 24, 36, 30, '#ffd166', 'right', 900);
  text('casts left ' + G.castsLeft + ' / ' + G.castsMax + '   ·   ' + water().name, cx, 70, 17, '#a5ecff', 'left', 700);

  // The counted catch, huge: this is the number the whole day hangs on.
  panel(cx, 88, cw, 104, 'rgba(255,255,255,.09)', 'rgba(255,209,102,.65)');
  text('CAUGHT', cx + 18, 116, 20, '#a5ecff', 'left', 900);
  text(String(G.caught), cx + 18, 158, 58, '#ffffff', 'left', 900);
  text('kept ' + G.kept, cx + 126, 128, 20, '#ffd166', 'left', 800);
  text('released ' + G.released, cx + 126, 158, 20, '#7ee2a8', 'left', 800);
  text('combo x' + G.combo, W - 42, 128, 21, G.combo >= 3 ? '#ff8fa3' : '#cfe8f5', 'right', 900);
  text('elders ' + G.elders.length, W - 42, 158, 18, '#c8ffe0', 'right', 800);

  // tension / power / stamina
  let my = 206;
  if (G.mode === 'fight' && G.fish) {
    const lineMax = 100 * (1 + up('line') * 0.22);
    text('LINE TENSION', cx, my, 17, '#a5ecff', 'left', 900);
    meter(cx, my + 14, cw, G.fish.tension / lineMax,
      G.fish.tension / lineMax > 0.8 ? '#ff4757' : G.fish.tension / lineMax > 0.55 ? '#ffb703' : '#2ed573',
      Math.round(G.fish.tension / lineMax * 100) + '%', true);
    text('FISH STAMINA — ' + SPECIES[G.fish.sp].name + ' ' + G.fish.kg.toFixed(1) + 'kg', cx, my + 58, 17, '#a5ecff', 'left', 900);
    meter(cx, my + 72, cw, G.fish.stamina / G.fish.maxStamina, '#35c4d8',
      Math.ceil(G.fish.dist) + 'm to dock', false);
    my += 112;
  } else if (G.charging || G.mode === 'aim') {
    text('CAST POWER — hold, release to throw', cx, my, 16, '#a5ecff', 'left', 900);
    meter(cx, my + 14, cw, G.power, '#ffb703', Math.round(G.power * 100) + '%', false);
    my += 56;
  } else {
    text('THE LAKE IS THINKING…', cx, my + 16, 18, '#a5ecff', 'left', 900);
    my += 44;
  }

  // message / prompt
  panel(cx, my, cw, 76, 'rgba(255,209,102,.16)', 'rgba(255,209,102,.55)');
  wrapText(G.message, cx + 14, my + 17, cw - 28, 18, '#fff6d6', 22);
  my += 88;

  // day's worth + log (the ledger, always on screen)
  text('TODAY  ' + G.dayEarned + ' coins', cx, my + 8, 21, '#ffd166', 'left', 900);
  text('journal ' + Object.keys(G.journal).length + '/36', W - 24, my + 8, 18, '#a5ecff', 'right', 800);
  my += 26;
  const logRows = Math.max(3, Math.floor((H - my - 64) / 27));
  for (let i = 0; i < Math.min(logRows, G.log.length); i++) {
    const e = G.log[i];
    if (i % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(cx - 6, my + i * 27 - 12, cw + 12, 26); }
    const label = e.text.length > 38 ? e.text.slice(0, 37) + '…' : e.text;
    text(label, cx, my + i * 27 + 2, 16.5, '#e8f6fb', 'left', 650);
    if (e.coins) text((e.coins > 0 ? '+' : '') + e.coins, W - 24, my + i * 27 + 2, 16.5, e.coins > 0 ? '#7ee2a8' : '#ff8fa3', 'right', 800);
  }
  // controls footer
  text('B shop · J journal · M waters · C contracts · H help', x + (W - x) / 2, H - 22, 15.5, '#8fc7dd', 'center', 700);
}
function wrapText(str, x, y, maxW, size, color, lineH) {
  ctx.font = '700 ' + size + 'px "Segoe UI", system-ui, sans-serif';
  const words = str.split(' ');
  let line = '', ly = y;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      text(line, x, ly, size, color, 'left', 700);
      line = word; ly += lineH;
      if (ly > y + lineH * 2) break;
    } else line = test;
  }
  if (line) text(line, x, ly, size, color, 'left', 700);
}

// ---------------------------------------------------------------- overlays
function overlayShell(title, sub) {
  ctx.fillStyle = 'rgba(4,32,46,.72)';
  ctx.fillRect(0, 0, SCENE_W, H);
  panel(36, 96, SCENE_W - 72, H - 140, 'rgba(7,64,94,.97)', '#ffd166');
  text(title, 64, 132, 36, '#ffffff', 'left', 900);
  text(sub, 64, 164, 18, '#a5ecff', 'left', 700);
  text('ESC / click outside to close', SCENE_W - 64, 132, 16, '#8fc7dd', 'right', 700);
}
function drawShop() {
  overlayShell('DOCKSIDE SHOP', 'Coins: ' + G.coins + '  ·  click an item or press its number');
  UPGRADES.forEach((u, i) => {
    const col = i % 2, row = Math.floor(i / 2);
    const x = 64 + col * 392, y = 192 + row * 76, w = 372, h = 64;
    const lvl = up(u.id), maxed = lvl >= u.max;
    const cost = Math.round(u.cost * (1 + lvl * 0.8));
    panel(x, y, w, h, maxed ? 'rgba(255,255,255,.06)' : 'rgba(255,255,255,.11)',
      !maxed && G.coins >= cost ? '#7ee2a8' : 'rgba(255,255,255,.25)');
    text((i + 1) + '. ' + u.name, x + 16, y + 20, 21, '#ffffff', 'left', 900);
    text(u.text, x + 16, y + 45, 15.5, '#bfe3ea', 'left', 650);
    text(maxed ? 'MAX' : cost + 'c', x + w - 16, y + 20, 21, maxed ? '#8fc7dd' : '#ffd166', 'right', 900);
    for (let p = 0; p < u.max; p++) {
      ctx.fillStyle = p < lvl ? '#ffd166' : 'rgba(255,255,255,.25)';
      ctx.beginPath(); ctx.arc(x + w - 18 - (u.max - 1 - p) * 18, y + 45, 6, 0, 6.29); ctx.fill();
    }
    u._box = { x, y, w, h };
  });
}
function drawJournal() {
  overlayShell('FISH JOURNAL', Object.keys(G.journal).length + ' of 36 species recorded  ·  released fish are marked with a scar');
  SPECIES.forEach((s, i) => {
    const col = i % 6, row = Math.floor(i / 6);
    const x = 58 + col * 130, y = 196 + row * 78, w = 120, h = 68;
    const seen = i in G.journal;
    panel(x, y, w, h, seen ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.04)',
      seen ? RARITY_COLORS[s.rarity] : 'rgba(255,255,255,.14)');
    drawFish(x + w / 2, y + 24, 62, i, 1, { alpha: seen ? 1 : 0.16, still: true });
    text(seen ? s.name : '???', x + w / 2, y + 52, s.name.length > 15 ? 11.5 : 13, seen ? '#ffffff' : '#6d93a8', 'center', 800);
    if (seen) text(G.journal[i].toFixed(1) + 'kg', x + w - 8, y + 12, 12, '#ffd166', 'right', 800);
  });
}
function drawMap() {
  overlayShell('EIGHT WATERS', 'Click a water to travel. Permits are paid once, forever.');
  WATERS.forEach((w, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const x = 58 + col * 196, y = 198 + row * 196, wd = 184, h = 180;
    const open = G.unlocked[i];
    const cost = Math.round(w.unlock * (up('boat') ? 0.5 : 1));
    panel(x, y, wd, h, 'rgba(255,255,255,.1)', i === G.water ? '#ffd166' : 'rgba(255,255,255,.3)');
    const grad = ctx.createLinearGradient(x, y, x, y + 92);
    grad.addColorStop(0, w.sky); grad.addColorStop(0.55, w.shallow); grad.addColorStop(1, w.deep);
    rrPath(x + 8, y + 8, wd - 16, 88, 10); ctx.fillStyle = grad; ctx.fill();
    const home = SPECIES.map((s, si) => si).filter(si => SPECIES[si].home === i);
    home.slice(0, 3).forEach((si, k) => {
      drawFish(x + 44 + k * 48, y + 58 + (k % 2) * 16, 52, si, k % 2 ? -1 : 1, { alpha: open ? 1 : 0.35, still: true });
    });
    text(w.name, x + wd / 2, y + 116, 19, '#ffffff', 'center', 900);
    text(w.sub, x + wd / 2, y + 140, 12.5, '#bfe3ea', 'center', 650);
    const eldersHere = G.elders.filter(e => e.water === i).length;
    text(open ? (i === G.water ? 'YOU ARE HERE' : 'travel free') + (eldersHere ? ' · ' + eldersHere + ' elder' + (eldersHere > 1 ? 's' : '') : '')
              : 'permit ' + cost + ' coins',
      x + wd / 2, y + 163, 15, open ? '#7ee2a8' : '#ffd166', 'center', 800);
    w._box = { x, y, w: wd, h };
  });
  // journal strip: how much of the 36-species lake is known so far
  const known = Object.keys(G.journal).length;
  text('FISH JOURNAL  ' + known + ' / 36 species', 58, 606, 20, '#ffd166', 'left', 900);
  for (let i = 0; i < 36; i++) {
    const x = 58 + i * 21.4;
    ctx.fillStyle = i in G.journal ? RARITY_COLORS[SPECIES[i].rarity] : 'rgba(255,255,255,.16)';
    rrPath(x, 624, 17, 26, 5); ctx.fill();
  }
  text('elders alive: ' + G.elders.map(e => e.name + ' ' + e.kg.toFixed(1) + 'kg').join('  ·  ') || 'none',
    58, 668, 16.5, '#c8ffe0', 'left', 700);
}
function drawContracts() {
  overlayShell('CONTRACTS', 'The dock pays best for fish you once let go.  Done so far: ' + G.contractsDone);
  let y = 204;
  for (const a of G.contracts.filter(c => !c.done)) {
    const c = CONTRACTS[a.idx];
    panel(64, y, SCENE_W - 128, 74, 'rgba(255,255,255,.11)', '#ffd166');
    text(c.title, 88, y + 24, 25, '#ffffff', 'left', 900);
    text(c.text, 88, y + 52, 19, '#bfe3ea', 'left', 700);
    const prog = contractProgress(c);
    text('+' + c.reward + ' coins', SCENE_W - 88, y + 24, 24, '#ffd166', 'right', 900);
    if (prog > 0) text(Math.min(prog, c.target) + ' / ' + c.target, SCENE_W - 88, y + 52, 18, '#7ee2a8', 'right', 800);
    y += 90;
  }
  text('Finish one and the dock pins up another. 24 contracts in the book.', 64, y + 16, 17, '#8fc7dd', 'left', 700);
  // elders ledger
  y += 52;
  text('YOUR RELEASED FISH, STILL OUT THERE', 64, y, 19, '#7ee2a8', 'left', 900);
  y += 30;
  if (!G.elders.length) text('None yet. Release a fish and give the lake something to remember.', 64, y, 17, '#e8f6fb', 'left', 650);
  for (const e of G.elders.slice(0, 5)) {
    text(e.name + ' — ' + SPECIES[e.sp].name + ', ' + e.kg.toFixed(1) + 'kg, ' + e.scars + ' scar' + (e.scars > 1 ? 's' : '') +
      ', ' + WATERS[e.water].name + (G.day >= e.returnsDay ? '  ·  RETURNED' : '  ·  back day ' + e.returnsDay),
      64, y, 17.5, '#e8f6fb', 'left', 700);
    y += 26;
  }
}
function drawHelp() {
  overlayShell('HOW TO PLAY', 'Keep for coins today. Release for a legend tomorrow.');
  const lines = [
    ['CAST', 'Hold SPACE or mouse to charge power, release to throw.'],
    ['HOOK', 'Wait through the nibble. On BITE, press fast — early is PERFECT.'],
    ['FIGHT', 'Hold to reel, ease off when the fish runs or tension nears red.'],
    ['DECIDE', 'K keeps and sells. R releases: named, scarred, growing.'],
    ['RETURN', 'Released fish come back bigger in the same water, days later.'],
    ['CONTRACTS', 'Re-catching your own released fish pays the most. C to view.'],
    ['TRAVEL', 'M for 8 waters. B for the shop. J for the 36-species journal.'],
    ['DAY', 'Casts run out, the day is priced, elders grow overnight.'],
  ];
  lines.forEach(([k, v], i) => {
    const y = 216 + i * 52;
    text(k, 88, y, 22, '#ffd166', 'left', 900);
    text(v, 268, y, 20, '#e8f6fb', 'left', 650);
  });
}
function drawCaughtCard() {
  const c = G.lastCatch; if (!c) return;
  const sp = SPECIES[c.sp];
  panel(196, 392, 560, 196, 'rgba(6,52,77,.96)', RARITY_COLORS[sp.rarity]);
  text(c.elder ? c.elder.name.toUpperCase() + ' — IT CAME BACK' : (c.isNew ? 'NEW SPECIES!' : 'CAUGHT!'),
    476, 424, 30, '#ffd166', 'center', 900);
  text(sp.name + '  ·  ' + c.kg.toFixed(1) + ' kg  ·  ' + RARITY_NAMES[sp.rarity] + '  ·  ' + sp.trait,
    476, 460, 21, '#ffffff', 'center', 800);
  panel(228, 486, 248, 76, 'rgba(255,209,102,.18)', '#ffd166');
  text('K — KEEP', 352, 510, 26, '#ffd166', 'center', 900);
  text('sell for ' + c.value + ' coins', 352, 540, 18, '#fff6d6', 'center', 700);
  panel(492, 486, 248, 76, 'rgba(126,226,168,.18)', '#7ee2a8');
  text('R — RELEASE', 616, 510, 26, '#7ee2a8', 'center', 900);
  text(c.elder ? 'grows again, scar #' + (c.elder.scars + 1) : 'named, scarred, grows, returns', 616, 540, 18, '#dcffe9', 'center', 700);
}
function drawDayEnd() {
  ctx.fillStyle = 'rgba(4,32,46,.66)';
  ctx.fillRect(0, 0, SCENE_W, H);
  panel(156, 150, 560, 400, 'rgba(7,64,94,.97)', '#ffd166');
  text('DAY ' + G.day + ' — WHAT IT WAS WORTH', 436, 198, 32, '#ffffff', 'center', 900);
  const rows = [
    ['Fish caught', G.dayCaught], ['Kept & sold', G.dayKept],
    ['Released to grow', G.dayReleased], ['Coins earned', G.dayEarned],
    ['Elders out there', G.elders.length], ['Journal', Object.keys(G.journal).length + ' / 36'],
  ];
  rows.forEach(([k, v], i) => {
    text(k, 216, 252 + i * 42, 22, '#bfe3ea', 'left', 700);
    text(String(v), 656, 252 + i * 42, 26, '#ffffff', 'right', 900);
  });
  panel(256, 470, 360, 58, '#ffd166', null);
  text('SLEEP — ELDERS GROW (ENTER)', 436, 500, 22, '#5c3a21', 'center', 900);
}
function drawFloaters() {
  for (const f of G.floaters) {
    ctx.globalAlpha = clamp(1.9 - f.t, 0, 1);
    textShadow(f.text, f.x, f.y, f.size, f.color, 'center');
  }
  ctx.globalAlpha = 1;
}
function draw() {
  ctx.save();
  if (G.shake > 0) ctx.translate(rr(-G.shake, G.shake), rr(-G.shake, G.shake));
  drawScene();
  drawBanner();
  drawSidebar();
  if (G.mode === 'caught') drawCaughtCard();
  if (G.mode === 'dayend') drawDayEnd();
  if (G.overlay === 'shop') drawShop();
  if (G.overlay === 'journal') drawJournal();
  if (G.overlay === 'map') drawMap();
  if (G.overlay === 'contracts') drawContracts();
  if (G.overlay === 'help') drawHelp();
  drawFloaters();
  ctx.restore();
}

// ---------------------------------------------------------------- input
function pressAction() {
  audio();
  if (G.overlay) return;
  if (G.mode === 'aim') startCast();
  else if (G.mode === 'hook' || G.mode === 'wait') hookAttempt();
  else if (G.mode === 'fight') reeling = true;
  else if (G.mode === 'dayend') nextDay();
}
function releaseAction() {
  if (G.mode === 'aim') releaseCast();
  reeling = false;
}
function toggleOverlay(name) {
  G.overlay = G.overlay === name ? null : name;
  if (G.overlay) { G.charging = false; reeling = false; }
}
window.addEventListener('keydown', e => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === ' ' || k === 'enter') { e.preventDefault(); pressAction(); return; }
  if (k === 'escape') { G.overlay = null; return; }
  if (G.overlay === 'shop' && /^[0-9]$/.test(k)) {
    const i = k === '0' ? 9 : parseInt(k, 10) - 1;
    if (UPGRADES[i]) buyUpgrade(UPGRADES[i]);
    return;
  }
  if (k === 'k') decideCatch(true);
  else if (k === 'r') decideCatch(false);
  else if (k === 'b') toggleOverlay('shop');
  else if (k === 'j') toggleOverlay('journal');
  else if (k === 'm') toggleOverlay('map');
  else if (k === 'c') toggleOverlay('contracts');
  else if (k === 'h') toggleOverlay('help');
});
window.addEventListener('keyup', e => {
  if (e.key === ' ') { e.preventDefault(); releaseAction(); }
});
function canvasPos(e) {
  const r = cv.getBoundingClientRect();
  return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
}
cv.addEventListener('mousedown', e => {
  const p = canvasPos(e);
  audio();
  if (G.overlay === 'shop') {
    const u = UPGRADES.find(u => u._box && p.x >= u._box.x && p.x <= u._box.x + u._box.w && p.y >= u._box.y && p.y <= u._box.y + u._box.h);
    if (u) { buyUpgrade(u); return; }
    G.overlay = null; return;
  }
  if (G.overlay === 'map') {
    const i = WATERS.findIndex(w => w._box && p.x >= w._box.x && p.x <= w._box.x + w._box.w && p.y >= w._box.y && p.y <= w._box.y + w._box.h);
    if (i >= 0) { travelTo(i); return; }
    G.overlay = null; return;
  }
  if (G.overlay) { G.overlay = null; return; }
  if (G.mode === 'caught') {
    if (p.x >= 228 && p.x <= 476 && p.y >= 486 && p.y <= 562) decideCatch(true);
    else if (p.x >= 492 && p.x <= 740 && p.y >= 486 && p.y <= 562) decideCatch(false);
    return;
  }
  pressAction();
});
window.addEventListener('mouseup', () => releaseAction());
cv.addEventListener('touchstart', e => { e.preventDefault(); pressAction(); }, { passive: false });
cv.addEventListener('touchend', e => { e.preventDefault(); releaseAction(); }, { passive: false });

// ---------------------------------------------------------------- screenshot scenes
// ?shot=cover|fight|log|map renders a real, frozen moment of the game —
// the same draw code a player sees, with a rich mid-game state.
function shotState() {
  G.day = 4; G.coins = 486; G.castsLeft = 7; G.castsMax = 12;
  G.caught = 17; G.kept = 9; G.released = 8; G.combo = 4; G.bestCombo = 6;
  G.dayEarned = 214; G.dayKept = 3; G.dayReleased = 2; G.dayCaught = 5;
  G.unlocked = [true, true, true, true, true, false, false, false];
  G.elders = [
    { name: 'Old Button', sp: 2, kg: 8.4, scars: 2, water: 0, releasedDay: 2, returnsDay: 4 },
    { name: 'Mrs. Ledger', sp: 8, kg: 4.1, scars: 1, water: 1, releasedDay: 3, returnsDay: 5 },
    { name: 'Captain Socks', sp: 12, kg: 3.3, scars: 3, water: 2, releasedDay: 1, returnsDay: 4 },
  ];
  for (let i = 0; i < 23; i++) G.journal[i] = 0.4 + (i % 7) * 0.9;
  G.watersFished = { 0: true, 1: true, 2: true, 3: true };
  G.upgrades.rod = 2; G.upgrades.line = 2; G.upgrades.lure = 1; G.upgrades.net = 1;
  G.contracts = [{ idx: 0, done: false }, { idx: 4, done: false }, { idx: 10, done: false }];
  G.log = [
    { text: 'Released Old Button again — scar 2', coins: 0 },
    { text: 'CONTRACT Catch and Release', coins: 70 },
    { text: 'Kept Terrace Trout 2.4kg', coins: 52 },
    { text: 'Released Mrs. Ledger (Terrace Trout)', coins: 0 },
    { text: 'Kept Coral Kite 0.9kg', coins: 18 },
    { text: 'Bought Braided Line Lv2', coins: -99 },
    { text: 'Kept Socks the Carp 2.1kg', coins: 24 },
    { text: '— Day 3 worth 186 coins —', coins: 0 },
  ];
  G.time = 2.4;
  if (SHOT === 'cover') {
    G.mode = 'fight'; G.water = 0;
    G.fish = { sp: 2, kg: 8.4, elder: G.elders[0], dist: 15, stamina: 38, maxStamina: 92,
      tension: 88, runT: 2, jumpT: 3, jumps: 2, x: 590, y: 232, phase: -1.35 };
    G.message = 'Old Button is back — 8.4kg, scarred twice. Hold to reel, ease off when it runs.';
    for (let i = 0; i < 46; i++) G.particles.push({
      x: 575 + rr(-90, 90), y: WATER_Y - rr(0, 60), vx: rr(-60, 60), vy: rr(-160, -30),
      t: rr(0, 0.3), life: 0.9, color: '#eafcff', r: rr(2, 5.5) });
    G.ripples.push({ x: 575, y: WATER_Y, r: 74, t: 0.25 }, { x: 575, y: WATER_Y, r: 40, t: 0.1 });
    G.floaters.push({ x: 590, y: 116, text: 'IT CAME BACK BIGGER!', color: '#ffd166', size: 34, t: 0.2 });
  } else if (SHOT === 'fight') {
    G.mode = 'fight'; G.water = 4; G.combo = 5;
    G.fish = { sp: 16, kg: 5.8, elder: null, dist: 34, stamina: 58, maxStamina: 110,
      tension: 126, runT: 0.5, jumpT: 3, jumps: 1, x: 628, y: 478, phase: 3.4 };
    G.message = 'IT RUNS! Ease off or the line snaps! Glaze Pike, 5.8kg.';
    G.ripples.push({ x: 628, y: WATER_Y, r: 58, t: 0.2 });
    G.floaters.push({ x: 628, y: 392, text: 'LINE SCREAMING — EASE OFF!', color: '#ff8fa3', size: 30, t: 0.15 });
  } else if (SHOT === 'log') {
    G.mode = 'aim'; G.water = 1; G.power = 0.62; G.overlay = 'shop';
    G.message = 'Day 4 worth 214 coins so far. The shop sells tomorrow\'s legends.';
  } else if (SHOT === 'map') {
    G.mode = 'aim'; G.water = 0; G.overlay = 'map';
    G.message = 'Eight waters. Three elders out there, growing.';
  } else if (SHOT === 'journal') {
    G.mode = 'aim'; G.overlay = 'journal';
    G.message = '23 of 36 species recorded.';
  }
}

// ---------------------------------------------------------------- boot + loop
loadGame();
if (SHOT) shotState();
function fit() {
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  cv.style.width = Math.floor(W * s) + 'px';
  cv.style.height = Math.floor(H * s) + 'px';
}
window.addEventListener('resize', fit);
fit();
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!SHOT) update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
