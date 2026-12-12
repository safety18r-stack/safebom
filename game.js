'use strict';
/* ==========================================================
   BOMBERMAN 2D — NEON FANTASY
   game.js  : เกมเพลย์เต็มรูปแบบ แยกเป็นระบบ ๆ ดังนี้
     [1] ค่าคงที่ / ฟังก์ชันช่วย
     [2] ธีมฉาก & ด่าน
     [3] ระบบเสียง (Web Audio สังเคราะห์เองทั้งหมด)
     [4] ระบบอินพุต (คีย์บอร์ด + สัมผัส)
     [5] UI / หน้าจอ / HUD
     [6] การสร้างแผนที่
     [7] ผู้เล่น / ศัตรู / ระเบิด / เปลวไฟ / ไอเทม
     [8] ระเบิด & ระเบิดลูกโซ่
     [9] ระบบเกมหลัก (Update)
    [10] ระบบวาดภาพ (Render)
    [11] Game Loop & เริ่มต้นโปรแกรม
   ========================================================== */

/* ==========================================================
   [1] ค่าคงที่ & ฟังก์ชันช่วย
   ========================================================== */
const TILE = 48;
const COLS = 15;
const ROWS = 13;
const VIEW_W = COLS * TILE;   // 720 px
const VIEW_H = ROWS * TILE;   // 624 px

const T_FLOOR = 0;
const T_HARD  = 1;   // กำแพงแข็ง ทำลายไม่ได้
const T_BOX   = 2;   // กล่องไม้ ทำลายได้

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const STATES = {
  MENU: 'menu', HOWTO: 'howto', PLAYING: 'playing', PAUSED: 'paused',
  LEVELCLEAR: 'levelclear', GAMEOVER: 'gameover', VICTORY: 'victory'
};

const SPAWN = { c: 1, r: 1 };              // จุดเกิดผู้เล่น (มุมซ้ายบน)
const START_LIVES = 3;

/* ---- ฟังก์ชันช่วย ---- */
const rand  = (a, b) => a + Math.random() * (b - a);
const randi = (a, b) => Math.floor(rand(a, b + 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const tileC = x => Math.floor(x / TILE);
const tileR = y => Math.floor(y / TILE);
const cxOf  = c => c * TILE + TILE / 2;
const cyOf  = r => r * TILE + TILE / 2;
const key2  = (c, r) => c + ',' + r;
const pick  = a => a[Math.floor(Math.random() * a.length)];
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = randi(0, i); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
/* วาดสี่เหลี่ยมมุมมน */
function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/* ==========================================================
   [2] ธีมฉาก & ด่าน (5 ด่าน สีสันต่างกัน)
   ========================================================== */
const THEMES = [
  { name: 'Emerald Meadow',
    grass: ['#37b55c', '#2fa252'], grassDark: '#1f7f41', blade: '#63dd85',
    wallTop: '#93acc9', wallSide: '#5d7ca4', wallEdge: '#7ef7ff',
    boxLight: '#d29454', boxDark: '#8d5c2c', boxBand: '#ffd98a', accent: '#7ef7ff' },
  { name: 'Candy Dream',
    grass: ['#f284c0', '#e76fae'], grassDark: '#c94d8f', blade: '#ffc2e4',
    wallTop: '#ffe3f3', wallSide: '#e6a3cd', wallEdge: '#ffe066',
    boxLight: '#eeb871', boxDark: '#b57a35', boxBand: '#fff3cf', accent: '#ffe066' },
  { name: 'Lava Forge',
    grass: ['#7d4b3b', '#6f4335'], grassDark: '#5b3529', blade: '#c97a4e',
    wallTop: '#7b6a74', wallSide: '#4b3f49', wallEdge: '#ff9a3c',
    boxLight: '#a06c3f', boxDark: '#6d4626', boxBand: '#ffc98a', accent: '#ff9a3c' },
  { name: 'Frost Peaks',
    grass: ['#93dbff', '#7ecdf5'], grassDark: '#5cb4e0', blade: '#e2f6ff',
    wallTop: '#e6f6ff', wallSide: '#9dc2e4', wallEdge: '#ffffff',
    boxLight: '#b3cede', boxDark: '#7a99ad', boxBand: '#eaf8ff', accent: '#bdf0ff' },
  { name: 'Neon Void',
    grass: ['#6f4ede', '#6141cd'], grassDark: '#4b31ad', blade: '#ab93ff',
    wallTop: '#413473', wallSide: '#2a2050', wallEdge: '#ff4ff2',
    boxLight: '#6a56ad', boxDark: '#413575', boxBand: '#ff9df6', accent: '#ff4ff2' }
];

/* กำหนดศัตรูต่อว่า ตัวไหนกี่ตัว */
const LEVELS = [
  { theme: 0, density: 0.42, time: 175, enemies: [['walker', 3]] },
  { theme: 1, density: 0.46, time: 170, enemies: [['walker', 4], ['chaser', 1]] },
  { theme: 2, density: 0.50, time: 165, enemies: [['walker', 3], ['chaser', 2], ['coward', 1]] },
  { theme: 3, density: 0.52, time: 160, enemies: [['walker', 3], ['chaser', 3], ['coward', 2]] },
  { theme: 4, density: 0.55, time: 155, enemies: [['walker', 4], ['chaser', 4], ['coward', 3]] }
];

const ENEMY_INFO = {
  walker:  { score: 100, speed: 74,  color: '#69e07a', name: 'Blob' },
  chaser:  { score: 200, speed: 92,  color: '#ff6ad5', name: 'Wisp' },
  coward:  { score: 300, speed: 84,  color: '#ffd24d', name: 'Bot' }
};

const ITEM_TYPES = ['fire', 'bomb', 'speed', 'shield', 'life', 'power'];
const ITEM_INFO = {
  fire:   { label: 'FIRE UP',    color: '#ff9b3d' },
  bomb:   { label: 'BOMB UP',    color: '#9aa7ff' },
  speed:  { label: 'SPEED UP',   color: '#5ef0c0' },
  shield: { label: 'SHIELD',     color: '#66d9ff' },
  life:   { label: 'EXTRA LIFE', color: '#ff6b9d' },
  power:  { label: 'POWER BOMB', color: '#ffd84d' }
};

/* ==========================================================
   [3] ระบบเสียง — สังเคราะห์ทุกเสียงด้วย Web Audio API
   ========================================================== */
const AudioSys = {
  ctx: null, master: null, musicGain: null, sfxGain: null,
  enabled: true, timerId: null, step: 0, nextTime: 0,

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.85 : 0;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.26;
      this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.9;
      this.sfxGain.connect(this.master);
      this.nextTime = this.ctx.currentTime + 0.15;
      this.timerId = setInterval(() => this.schedule(), 90);
    } catch (e) { this.ctx = null; }
  },
  resume() {
    if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
  },
  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.85 : 0;
    if (on) { this.init(); this.resume(); }
    refreshSoundButtons();
  },

  /* --- คลื่นเสียงพื้นฐาน --- */
  tone(o) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (o.delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t0);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t0 + o.dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(o.vol || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(g);
    g.connect(o.dest || this.sfxGain);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.06);
  },
  noise(o) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + (o.delay || 0);
    const dur = o.dur;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = o.filter || 'lowpass';
    filt.frequency.setValueAtTime(o.f0 || 1400, t0);
    if (o.f1) filt.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t0 + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(o.vol || 0.3, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(o.dest || this.sfxGain);
    src.start(t0); src.stop(t0 + dur + 0.03);
  },

  /* --- เอฟเฟกต์เกม --- */
  sfxPlace()   { this.tone({ f0: 200, f1: 70, dur: 0.16, type: 'triangle', vol: 0.35 });
                 this.tone({ f0: 760, f1: 320, dur: 0.06, type: 'square', vol: 0.07 }); },
  sfxExplode(p) {
    this.noise({ dur: 0.55, vol: 0.5, f0: 2800, f1: 110, filter: 'lowpass' });
    this.tone({ f0: 130, f1: 34, dur: 0.5, type: 'sine', vol: 0.5 });
    this.tone({ f0: 430, f1: 60, dur: 0.22, type: 'sawtooth', vol: 0.11 });
    if (p) this.tone({ f0: 900, f1: 90, dur: 0.4, type: 'square', vol: 0.1, delay: 0.03 });
  },
  sfxPickup()  { [660, 880, 1320].forEach((f, i) => this.tone({ f0: f, dur: 0.12, type: 'square', vol: 0.15, delay: i * 0.06 })); },
  sfxKill()    { this.tone({ f0: 640, f1: 90, dur: 0.3, type: 'square', vol: 0.2 });
                 this.noise({ dur: 0.22, vol: 0.2, f0: 2000, f1: 180 }); },
  sfxDeath()   { [440, 330, 262, 196].forEach((f, i) => this.tone({ f0: f, dur: 0.26, type: 'sawtooth', vol: 0.2, delay: i * 0.12 }));
                 this.noise({ dur: 0.7, vol: 0.22, f0: 900, f1: 70 }); },
  sfxWin()     { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone({ f0: f, dur: 0.3, type: 'triangle', vol: 0.24, delay: i * 0.1 })); },
  sfxLose()    { [392, 330, 262, 196, 147].forEach((f, i) => this.tone({ f0: f, dur: 0.42, type: 'sawtooth', vol: 0.18, delay: i * 0.15 })); },
  sfxSelect()  { this.tone({ f0: 520, f1: 780, dur: 0.09, type: 'square', vol: 0.13 }); },
  sfxStep()    { this.noise({ dur: 0.05, vol: 0.05, f0: 2400, f1: 900, filter: 'highpass' }); },
  sfxReady()   { this.tone({ f0: 660, dur: 0.13, type: 'square', vol: 0.18 });
                 this.tone({ f0: 990, dur: 0.2, type: 'square', vol: 0.18, delay: 0.14 }); },
  sfxClear()   { [523, 659, 784, 1047].forEach((f, i) => this.tone({ f0: f, dur: 0.26, type: 'square', vol: 0.18, delay: i * 0.11 })); },

  /* --- เพลงประกอบ: .sequence ย่อย ๆ วนลูป --- */
  BASS: [45, 0, 45, 0, 52, 0, 45, 0, 43, 0, 43, 0, 50, 0, 43, 0,
         41, 0, 41, 0, 48, 0, 41, 0, 43, 0, 45, 0, 47, 0, 48, 0],
  LEAD: [69, 72, 76, 72, 69, 0, 67, 0, 71, 74, 78, 74, 71, 0, 0, 0,
         65, 69, 72, 69, 65, 0, 64, 0, 67, 71, 74, 71, 67, 0, 0, 0],
  schedule() {
    if (!this.ctx || !this.enabled) return;
    const st = gameState();
    if (st === STATES.PAUSED || document.hidden) { this.nextTime = this.ctx.currentTime + 0.15; return; }
    const stepDur = 0.145;
    while (this.nextTime < this.ctx.currentTime + 0.25) {
      const i = this.step % this.BASS.length;
      const b = this.BASS[i], l = this.LEAD[i];
      if (b) this.tone({ f0: midi(b), dur: 0.16, type: 'triangle', vol: 0.30, delay: this.nextTime - this.ctx.currentTime, dest: this.musicGain });
      if (l) this.tone({ f0: midi(l), dur: 0.13, type: 'square', vol: 0.10, delay: this.nextTime - this.ctx.currentTime, dest: this.musicGain });
      this.nextTime += stepDur;
      this.step++;
    }
  }
};
function midi(m) { return 440 * Math.pow(2, (m - 69) / 12); }

/* ==========================================================
   [4] ระบบอินพุต
   ========================================================== */
const input = {
  keys: new Set(),        // ปุ่มที่ค้างอยู่
  pressed: new Set(),     // ปุ่มที่เพิ่งกดในเฟรมนี้ (edge)
  touch: { up: false, down: false, left: false, right: false },
  touchBomb: false
};
const GAME_CODES = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Escape', 'KeyP', 'Enter'
]);

function setupInput() {
  window.addEventListener('keydown', e => {
    if (GAME_CODES.has(e.code)) e.preventDefault();
    AudioSys.init(); AudioSys.resume();
    if (!input.keys.has(e.code)) input.pressed.add(e.code);
    input.keys.add(e.code);

    if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
    if (e.code === 'Enter') {
      if (gameState() === STATES.MENU) startGame();
      else if (gameState() === STATES.GAMEOVER || gameState() === STATES.VICTORY) startGame();
      else if (gameState() === STATES.PAUSED) resumeGame();
    }
  });
  window.addEventListener('keyup', e => input.keys.delete(e.code));
  window.addEventListener('blur', () => {
    input.keys.clear();
    if (gameState() === STATES.PLAYING) pauseGame();
  });

  /* ปุ่มสัมผัส: D-Pad + ปุ่มระเบิด */
  document.querySelectorAll('.dpad-btn').forEach(btn => {
    const dir = btn.dataset.dir;
    btn.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      input.touch[dir] = true;
      btn.classList.add('active');
      AudioSys.init(); AudioSys.resume();
    });
    const off = () => { input.touch[dir] = false; btn.classList.remove('active'); };
    btn.addEventListener('pointerup', off);
    btn.addEventListener('pointercancel', off);
    btn.addEventListener('lostpointercapture', off);
    btn.addEventListener('contextmenu', e => e.preventDefault());
  });
  const bombBtn = document.getElementById('touch-bomb');
  if (bombBtn) {
    bombBtn.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { bombBtn.setPointerCapture(e.pointerId); } catch (err) {}
      input.touchBomb = true;
      bombBtn.classList.add('active');
      AudioSys.init(); AudioSys.resume();
    });
    const off = () => bombBtn.classList.remove('active');
    bombBtn.addEventListener('pointerup', off);
    bombBtn.addEventListener('pointercancel', off);
    bombBtn.addEventListener('lostpointercapture', off);
    bombBtn.addEventListener('contextmenu', e => e.preventDefault());
  }
}
const down = (...codes) => codes.some(c => input.keys.has(c));

/* ==========================================================
   [5] UI / หน้าจอ / HUD
   ========================================================== */
const $ = id => document.getElementById(id);
const el = {};
let state = STATES.MENU;
const gameState = () => state;

let bannerToken = 0;

function cacheDom() {
  ['hud-score', 'hud-level', 'hud-time', 'hud-lives', 'hud-bombs', 'hud-fire',
   'btn-pause', 'btn-sound-hud', 'banner', 'menu-best',
   'scr-menu', 'scr-howto', 'scr-pause', 'scr-over', 'scr-win',
   'btn-start', 'btn-howto', 'btn-sound', 'btn-howto-back',
   'btn-resume', 'btn-restart', 'btn-sound2', 'btn-menu',
   'over-reason', 'over-score', 'over-best', 'over-level', 'btn-restart2', 'btn-menu2',
   'win-score', 'win-best', 'win-level', 'btn-again', 'btn-menu3',
   'touch', 'hint'].forEach(id => { el[id] = $(id); });
  el.screens = ['scr-menu', 'scr-howto', 'scr-pause', 'scr-over', 'scr-win'].map(id => el[id]);
}

/* แสดง/ซ่อนหน้าจอ (overlay) */
function showScreen(id) {
  el.screens.forEach(s => { if (s) s.classList.add('hidden'); });
  if (id && el[id]) el[id].classList.remove('hidden');
}

/* แบนเนอร์ประกาศ (LEVEL 1 / LEVEL CLEAR ...) */
function showBanner(title, sub) {
  const b = el.banner;
  if (!b) return;
  const token = ++bannerToken;
  b.innerHTML = '<div class="banner-card"><h2>' + title + '</h2>' +
                (sub ? '<p>' + sub + '</p>' : '') + '</div>';
  setTimeout(() => { if (token === bannerToken) b.innerHTML = ''; }, 2300);
}

/* อัปเดตปุ่มเสียงทุกจุด */
function refreshSoundButtons() {
  const txt = '🔊 Sound: ' + (AudioSys.enabled ? 'ON' : 'OFF');
  const ico = AudioSys.enabled ? '🔊' : '🔇';
  if (el['btn-sound'])  el['btn-sound'].textContent = txt;
  if (el['btn-sound2']) el['btn-sound2'].textContent = txt;
  if (el['btn-sound-hud']) el['btn-sound-hud'].textContent = ico;
}

const hudCache = {};
function updateHUD() {
  if (!el['hud-score']) return;
  const set = (k, v) => { if (hudCache[k] !== v) { hudCache[k] = v; el[k].textContent = v; } };
  set('hud-score', String(score).padStart(6, '0'));
  set('hud-level', String(levelIndex + 1));
  const t = Math.max(0, Math.ceil(timeLeft));
  set('hud-time', String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'));
  set('hud-lives', lives > 0 ? '♥'.repeat(lives) : '—');
  set('hud-bombs', String(Math.max(0, player ? player.maxBombs - player.bombsActive : 0)));
  set('hud-fire', String(player ? player.range : 1));
  const tm = el['hud-time'];
  if (tm) tm.classList.toggle('time-low', t <= 20);
}

function getBest() {
  try { return parseInt(localStorage.getItem('bm2d_best') || '0', 10) || 0; } catch (e) { return 0; }
}
function setBest(v) {
  try { localStorage.setItem('bm2d_best', String(v)); } catch (e) {}
}

function refreshSoundButtonsInit() { refreshSoundButtons(); }

/* ==========================================================
   [6] การสร้างแผนที่
   ========================================================== */
let map = [];                 // 2 มิติ: T_FLOOR / T_HARD / T_BOX
let hiddenItems = new Map();  // "c,r" -> ชนิดไอเทมที่ซ่อนในกล่อง
let theme = THEMES[0];
let levelIndex = 0;

/* ตำแหน่งปลอดภัยรอบจุดเกิดผู้เล่น (ไม่วางกล่อง) */
function safeSet() {
  const s = new Set();
  [[1, 1], [2, 1], [1, 2], [3, 1], [1, 3], [2, 3], [3, 2]].forEach(([c, r]) => s.add(key2(c, r)));
  return s;
}

function generateMap(cfg) {
  map = [];
  hiddenItems = new Map();
  const safe = safeSet();

  /* โครงสร้างพื้นฐาน: ขอบ + กำแพงแข็งที่ช่องคู่-คู่ */
  for (let r = 0; r < ROWS; r++) {
    const row = [];
    for (let c = 0; c < COLS; c++) {
      const border = c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1;
      row.push(border || (c % 2 === 0 && r % 2 === 0) ? T_HARD : T_FLOOR);
    }
    map.push(row);
  }

  /* เลือกตำแหน่งเกิดศัตรูก่อน (ไกลจากผู้เล่น) */
  const cand = [];
  for (let r = 1; r < ROWS - 1; r++)
    for (let c = 1; c < COLS - 1; c++)
      if (map[r][c] === T_FLOOR && (Math.abs(c - SPAWN.c) + Math.abs(r - SPAWN.r)) >= 6) cand.push({ c, r });
  shuffle(cand);

  const need = cfg.enemies.reduce((n, e) => n + e[1], 0);
  const spots = [];
  for (const t of cand) {                       // เว้นระยะห่างกันพอสมควร
    if (spots.every(o => Math.abs(o.c - t.c) + Math.abs(o.r - t.r) >= 4)) spots.push(t);
    if (spots.length >= need) break;
  }
  for (const t of cand) { if (spots.length >= need) break; if (!spots.includes(t)) spots.push(t); }

  /* วางกล่องแบบสุ่มตามความหนาแน่น */
  for (let r = 1; r < ROWS - 1; r++) {
    for (let c = 1; c < COLS - 1; c++) {
      if (map[r][c] !== T_FLOOR) continue;
      if (safe.has(key2(c, r))) continue;
      if (spots.some(s => s.c === c && s.r === r)) continue;
      if (Math.random() < cfg.density) map[r][c] = T_BOX;
    }
  }

  /* เปิดทางรอบจุดเกิดศัตรู + สุ่มไอเทมซ่อนในกล่อง */
  spots.forEach(s => {
    [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr]) => {
      const c = s.c + dc, r = s.r + dr;
      if (c > 0 && r > 0 && c < COLS - 1 && r < ROWS - 1 && map[r][c] === T_BOX) map[r][c] = T_FLOOR;
    });
  });

  const boxes = [];
  for (let r = 1; r < ROWS - 1; r++)
    for (let c = 1; c < COLS - 1; c++) if (map[r][c] === T_BOX) boxes.push({ c, r });
  shuffle(boxes);
  const itemRate = Math.min(0.4, 0.16 + levelIndex * 0.03);
  const weights = ['fire', 'fire', 'fire', 'bomb', 'bomb', 'speed', 'speed',
                   'shield', 'shield', 'power', 'life'];
  boxes.slice(0, Math.max(6, Math.floor(boxes.length * itemRate)))
       .forEach(b => hiddenItems.set(key2(b.c, b.r), pick(weights)));

  return spots;
}

/* ==========================================================
   [7] สถานะเกมหลัก & ตัวแปรระบบทั้งหมด
   ========================================================== */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const bgCanvas = document.createElement('canvas');   // ฉากพื้นหลัง (วาดครั้งเดียว/ด่าน)
bgCanvas.width = VIEW_W; bgCanvas.height = VIEW_H;
const bg = bgCanvas.getContext('2d');
const vignette = document.createElement('canvas');   // มุมจอดำเข้ม (วาดครั้งเดียว)
vignette.width = VIEW_W; vignette.height = VIEW_H;

let score = 0;
let lives = START_LIVES;
let timeLeft = 175;
let readyTimer = 0;          // นับถอยหลังก่อนเริ่มด่าน
let levelClearTimer = 0;
let flashA = 0;              // แสงวาบตอนระเบิด
let shakeT = 0, shakeDur = 0, shakeMag = 0;
let time = 0;                // เวลาสะสมสำหรับแอนิเมชัน

let player = null;
let enemies = [];
let bombs = [];
let flames = [];
let flameSet = new Set();
let items = [];
let particles = [];
let floatTexts = [];
let dangerSet = new Set();   // ตำแหน่งที่จะโดนระเบิด (ใช้โดยศัตรูฉลาด)

/* ---------- ผู้เล่น ---------- */
function createPlayer() {
  return {
    x: cxOf(SPAWN.c), y: cyOf(SPAWN.r),
    c: SPAWN.c, r: SPAWN.r,                 // ช่องตรรกะ (ตำแหน่งที่ยืนอยู่)
    targetC: SPAWN.c, targetR: SPAWN.r,     // ช่องปลายทางขณะเดิน
    dirX: 0, dirY: 1,
    hw: 16, hh: 17,
    speed: 150, range: 1, maxBombs: 1,
    bombsActive: 0, power: false,
    shield: 0, invuln: 0,
    dead: false, deathT: 0,
    moving: false, animPhase: 0, stepT: 0,
    faceX: 0, faceY: 1
  };
}
function resetPlayerForLevel() {
  player.x = cxOf(SPAWN.c); player.y = cyOf(SPAWN.r);
  player.c = SPAWN.c; player.r = SPAWN.r;
  player.targetC = SPAWN.c; player.targetR = SPAWN.r;
  player.dirX = 0; player.dirY = 1;
  player.dead = false; player.deathT = 0;
  player.bombsActive = 0; player.invuln = 1.2;
  player.moving = false; player.faceX = 0; player.faceY = 1;
}

/* ---------- ศัตรู ---------- */
function createEnemy(type, c, r) {
  const info = ENEMY_INFO[type];
  return {
    type, c, r,
    x: cxOf(c), y: cyOf(r),
    targetC: c, targetR: r,
    hw: 15, hh: 15,
    speed: info.speed + levelIndex * 4,
    color: info.color, score: info.score,
    dir: null, seed: rand(0, 10),
    axis: 'h', faceX: 1, faceY: 0,
    dying: false, deathT: 0,
    thinkT: rand(0, 0.4), frightened: false
  };
}

/* ---------- ระเบิด / เปลวไฟ / ไอเทม ---------- */
function bombAt(c, r) { return bombs.find(b => b.c === c && b.r === r) || null; }

function placeBomb() {
  if (state !== STATES.PLAYING || !player || player.dead) return;
  if (player.bombsActive >= player.maxBombs) return;
  /* วางที่ "ช่องตรรกะ" ที่ตัวละครยืนอยู่เสมอ
     -> แม้จะเดินค้างกลางช่องก็ไม่มีทางติดระเบิดของตัวเอง */
  const c = player.c, r = player.r;
  if (bombAt(c, r)) return;
  bombs.push({
    c, r, timer: 1.9, age: 0, sparkT: 0,
    range: player.range, power: player.power, owner: player
  });
  player.bombsActive++;
  AudioSys.sfxPlace();
}

function addItem(c, r, type) {
  items.push({ c, r, type, life: 22, bob: rand(0, 6.3) });
}

/* ==========================================================
   [8] ระเบิด & ระเบิดลูกโซ่
   ========================================================== */
function destroyBox(c, r) {
  if (map[r][c] !== T_BOX) return;
  map[r][c] = T_FLOOR;
  score += 10;
  const k = key2(c, r);
  const it = hiddenItems.get(k);
  if (it) { hiddenItems.delete(k); addItem(c, r, it); sparkle(centerX(c), centerY(r), ITEM_INFO[it].color); }
  /* เศษไม้กระจาย */
  const th = theme;
  for (let i = 0; i < 9; i++) {
    spawnParticle({
      x: cxOf(c) + rand(-14, 14), y: cyOf(r) + rand(-14, 14),
      vx: rand(-120, 120), vy: rand(-170, -30), grav: 420,
      life: rand(0.5, 0.9), size: rand(4, 8),
      color: Math.random() < 0.5 ? th.boxLight : th.boxDark,
      type: 'debris', rot: rand(0, 6.3), vr: rand(-9, 9), add: false
    });
  }
  /* พื้นใต้กล่องถูกวาดไว้แล้วใน bgCanvas จึงไม่ต้องวาดซ้ำ */
}
const centerX = cxOf, centerY = cyOf;

function sparkle(x, y, color) {
  for (let i = 0; i < 10; i++) {
    const a = rand(0, Math.PI * 2), s = rand(40, 150);
    spawnParticle({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.3, 0.6),
                    size: rand(2, 4), color, type: 'spark', add: true, drag: 0.92 });
  }
}

/* ระเบิด! สร้างเปลวไฟ 4 ทิศ + ทำลายกล่อง + จุดชนวนลูกโซ่ */
function explode(b) {
  const cells = [{ c: b.c, r: b.r, dir: 'c' }];
  for (const [dc, dr] of DIRS) {
    for (let i = 1; i <= b.range; i++) {
      const c = b.c + dc * i, r = b.r + dr * i;
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) break;
      const t = map[r][c];
      if (t === T_HARD) break;                    // กำแพงแข็ง: ไฟหยุด ไม่โดน
      if (t === T_BOX) {                          // กล่องไม้: ไหม้แล้วหยุด
        destroyBox(c, r);
        cells.push({ c, r, dir: dr !== 0 ? 'v' : 'h' });
        break;
      }
      const other = bombAt(c, r);
      if (other && other !== b) other.timer = Math.min(other.timer, 0.05); // Chain reaction
      cells.push({ c, r, dir: dr !== 0 ? 'v' : 'h' });
    }
  }

  /* สร้างเปลวไฟ (ไม่ซ้ำตำแหน่งกัน) */
  for (const cell of cells) {
    const exist = flames.find(f => f.c === cell.c && f.r === cell.r);
    if (exist) { exist.life = exist.max; exist.dir = cell.dir; }
    else flames.push({ c: cell.c, r: cell.r, dir: cell.dir, life: 0.55, max: 0.55, seed: rand(0, 10) });
  }
  rebuildFlameSet();

  /* เอฟเฟกต์จอ */
  shake(b.power ? 13 : 9, 0.36);
  flashA = Math.max(flashA, b.power ? 0.45 : 0.26);
  AudioSys.sfxExplode(b.power);

  for (const cell of cells) spawnExplosionFX(cxOf(cell.c), cyOf(cell.r), cell.dir, b.power);
}

function spawnExplosionFX(x, y, dir, power) {
  /* ห่วงคลื่นกระแทก */
  spawnParticle({ x, y, life: 0.4, size: power ? 74 : 50, color: '#ffd93d', type: 'ring', add: true });
  const n = power ? 12 : 8;
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), s = rand(70, 240);
    spawnParticle({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(0.28, 0.6),
                    size: rand(2, 5), color: pick(['#fff7c2', '#ffd93d', '#ff9b3d', '#ff5722']),
                    type: 'spark', add: true, drag: 0.9 });
  }
  for (let i = 0; i < 4; i++) {
    spawnParticle({ x: x + rand(-12, 12), y: y + rand(-12, 12),
                    vx: rand(-25, 25), vy: rand(-60, -18), life: rand(0.7, 1.2),
                    size: rand(9, 16), color: 'rgba(120,120,140,1)', type: 'smoke', add: false });
  }
  for (let i = 0; i < 3; i++) {
    spawnParticle({ x: x + rand(-10, 10), y: y + rand(-10, 10),
                    vx: rand(-40, 40), vy: rand(-90, -30), life: rand(0.4, 0.8),
                    size: rand(2, 4), color: '#ffb03a', type: 'ember', add: true });
  }
}

function rebuildFlameSet() {
  flameSet = new Set(flames.map(f => key2(f.c, f.r)));
}

/* ----------------------------------------------------------
   การชนแบบ "ทีละช่อง" (Grid Movement)
   ตัวละครมีตำแหน่งตรรกะ (ent.c, ent.r) = ช่องที่ยืน/เพิ่งออกมา
   เคลื่อนที่จากกึ่งกลางช่องหนึ่ง ไปกึ่งกลางช่องถัดไปเสมอ
   -> ไม่มีทางชนกำแพงแบบครึ่ง ๆ กลาง ๆ และไม่มีทาง "ติดระเบิด"
---------------------------------------------------------- */
function isWalkable(c, r, ent) {
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return false;
  const t = map[r][c];
  if (t === T_HARD || t === T_BOX) return false;
  if (bombAt(c, r)) {
    /* เดินเข้าไปในช่องที่มีระเบิดได้เฉพาะช่องที่ตัวละคร
       เพิ่งจากมา (ent.c, ent.r) เท่านั้น -> วางระเบิดแล้วไม่มีทางติด */
    return !!ent && ent.c === c && ent.r === r;
  }
  return true;
}

/* ==========================================================
   [7b] อนุภาค / ข้อความลอย
   ========================================================== */
function spawnParticle(o) {
  particles.push(Object.assign({
    x: 0, y: 0, vx: 0, vy: 0, life: 0.6, max: 0.6, size: 4,
    color: '#fff', type: 'spark', rot: 0, vr: 0, grav: 0, drag: 1, add: true
  }, o, { max: o.life || 0.6 }));
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vy += p.grav * dt;
    p.vx *= Math.pow(p.drag, dt * 60);
    p.vy *= Math.pow(p.drag, dt * 60);
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.rot += p.vr * dt;
  }
}
function addFloatText(x, y, text, color) {
  floatTexts.push({ x, y, text, color: color || '#ffd84d', life: 1 });
}
function updateFloatTexts(dt) {
  for (let i = floatTexts.length - 1; i >= 0; i--) {
    const f = floatTexts[i];
    f.life -= dt; f.y -= 34 * dt;
    if (f.life <= 0) floatTexts.splice(i, 1);
  }
}
function shake(mag, dur) {
  shakeMag = Math.max(shakeMag, mag); shakeDur = Math.max(shakeDur, dur); shakeT = shakeDur;
}
function decayShake(dt) {
  if (shakeT > 0) shakeT = Math.max(0, shakeT - dt);
  flashA = Math.max(0, flashA - dt * 3.2);
}

/* ==========================================================
   [7c] การเคลื่อนที่ผู้เล่น
   ========================================================== */
function updatePlayer(dt) {
  const p = player;
  if (!p) return;
  if (p.dead) {
    p.deathT -= dt;
    if (p.deathT <= 0) {
      if (lives <= 0) endGame('GAME OVER');
      else respawnPlayer();
    }
    return;
  }
  p.invuln = Math.max(0, p.invuln - dt);
  p.shield = Math.max(0, p.shield - dt);

  /* อ่านทิศจากคีย์บอร์ด / ปุ่มสัมผัส */
  let ix = 0, iy = 0;
  if (down('ArrowLeft', 'KeyA') || input.touch.left)  ix -= 1;
  if (down('ArrowRight', 'KeyD') || input.touch.right) ix += 1;
  if (down('ArrowUp', 'KeyW') || input.touch.up)      iy -= 1;
  if (down('ArrowDown', 'KeyS') || input.touch.down)  iy += 1;

  updatePlayerMovement(dt, ix, iy);

  if (p.moving) {
    p.animPhase += dt * p.speed * 0.055;
    p.stepT -= dt;
    if (p.stepT <= 0) { AudioSys.sfxStep(); p.stepT = 0.3; }
    if (p.dirX !== 0) { p.faceX = p.dirX; p.faceY = 0; }
    else if (p.dirY !== 0) { p.faceX = 0; p.faceY = p.dirY; }
  }

  /* วางระเบิด (edge trigger) */
  if (input.pressed.has('Space') || input.touchBomb) {
    input.touchBomb = false;
    placeBomb();
  }
}

/* เริ่มเดินไปช่องถัดไปถ้าทางเดินว่าง (ให้แนวนอนมาก่อนเมื่อกดพร้อมกัน) */
function tryStartMove(p, ix, iy) {
  const tries = [];
  if (ix !== 0) tries.push([Math.sign(ix), 0]);
  if (iy !== 0) tries.push([0, Math.sign(iy)]);
  for (const [dc, dr] of tries) {
    if (!isWalkable(p.c + dc, p.r + dr, p)) continue;
    p.targetC = p.c + dc;
    p.targetR = p.r + dr;
    p.dirX = dc; p.dirY = dr;
    p.moving = true;
    /* จัดแนวให้ตรงกลางช่องเสมอ เพื่อให้การเดินเป็นเส้นตรง */
    if (dc !== 0) p.y = cyOf(p.r); else p.x = cxOf(p.c);
    return true;
  }
  return false;
}

/* เคลื่อนที่ทีละช่อง: ใช้ "งบระยะทาง" ต่อเฟรม เพื่อให้ข้ามหลายช่องในเฟรมเดียวได้ */
function updatePlayerMovement(dt, ix, iy) {
  const p = player;
  let dist = p.speed * dt;
  let guard = 0;
  while (dist > 0 && guard++ < 5) {
    if (p.moving) {
      /* กดสวนทางระหว่างเดิน = กลับทันที
         ช่องต้นทางเดินผ่านได้เสมอ (รวมระเบิดที่เพิ่งวาง) จึงไม่มีทางติด */
      const backX = p.dirX !== 0 && ix !== 0 && Math.sign(ix) === -p.dirX;
      const backY = p.dirY !== 0 && iy !== 0 && Math.sign(iy) === -p.dirY;
      if (backX || backY) {
        p.targetC = p.c; p.targetR = p.r;
        p.dirX = -p.dirX; p.dirY = -p.dirY;
      }
    } else if (!tryStartMove(p, ix, iy)) {
      break;   // ไม่มีทางไป / ไม่ได้กดปุ่ม -> ยืนนิ่งที่กึ่งกลางช่อง
    }

    const tx = cxOf(p.targetC), ty = cyOf(p.targetR);
    const dx = tx - p.x, dy = ty - p.y;
    const need = Math.abs(dx) + Math.abs(dy);
    if (need <= dist) {
      p.x = tx; p.y = ty;
      p.c = p.targetC; p.r = p.targetR;
      p.moving = false;
      dist -= need;
    } else {
      p.x += Math.sign(dx) * dist;
      p.y += Math.sign(dy) * dist;
      dist = 0;
    }
  }
}

function respawnPlayer() {
  resetPlayerForLevel();
  AudioSys.sfxReady();
  addFloatText(player.x, player.y - 20, 'READY!', '#7ef7ff');
}

function killPlayer() {
  const p = player;
  if (!p || p.dead || p.invuln > 0 || p.shield > 0 || state !== STATES.PLAYING) return;
  p.dead = true; p.deathT = 1.35;
  lives--;
  AudioSys.sfxDeath();
  shake(11, 0.45);
  flashA = Math.max(flashA, 0.3);
  for (let i = 0; i < 22; i++) {
    const a = rand(0, Math.PI * 2), s = rand(50, 220);
    spawnParticle({ x: p.x, y: p.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, grav: 300,
                    life: rand(0.5, 1), size: rand(3, 6),
                    color: pick(['#ffffff', '#7ef7ff', '#ff6b9d']), type: 'spark', add: true, drag: 0.93 });
  }
  updateHUD();
}

/* ==========================================================
   [7d] ศัตรู — การเดิน / ปัญญาประดิษฐ์
   ========================================================== */
function isEnemyWalkable(c, r, e) {
  return isWalkable(c, r, e) && !flameSet.has(key2(c, r));
}

/* BFS: หาทิศทางก้าวแรกจาก (sx,sy) ไปยังช่องที่เข้าเงื่อนไข isGoal */
function bfsFirstStep(sx, sy, isGoal, ent) {
  const N = COLS * ROWS, start = sy * COLS + sx;
  const prev = new Array(N).fill(-1);
  prev[start] = -2;
  const q = [start];
  let head = 0;
  while (head < q.length) {
    const idx = q[head++];
    const c = idx % COLS, r = (idx / COLS) | 0;
    if (idx !== start && isGoal(c, r)) {
      let cur = idx;
      while (prev[cur] !== start && prev[cur] >= 0) cur = prev[cur];
      if (prev[cur] === start) return [(cur % COLS) - sx, ((cur / COLS) | 0) - sy];
      return null;
    }
    for (const [dc, dr] of DIRS) {
      const nc = c + dc, nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const ni = nr * COLS + nc;
      if (prev[ni] !== -1) continue;
      if (!isWalkable(nc, nr, ent)) continue;
      prev[ni] = idx;
      q.push(ni);
    }
  }
  return null;
}

/* เลือกช่องถัดไปของศัตรูตามนิสัย */
function chooseEnemyNext(e) {
  const c = e.c, r = e.r;
  let opts = shuffle(DIRS.slice()).filter(([dc, dr]) => isEnemyWalkable(c + dc, r + dr, e));
  if (!opts.length) { e.targetC = c; e.targetR = r; e.dir = null; return false; }

  /* ศัตรูนักล่า: หาทางไปหาผู้เล่นด้วย BFS */
  if (e.type === 'chaser' && Math.random() < 0.94) {
    const step = bfsFirstStep(c, r, (cc, rr) => cc === tileC(player.x) && rr === tileR(player.y), e);
    if (step) { e.targetC = c + step[0]; e.targetR = r + step[1]; e.dir = step; return true; }
  }

  /* ศัตรูขี้ข้า: หนีจากเขตอันตราย (ระเบิด/เปลวไฟ) */
  if (e.type === 'coward') {
    const hereDanger = dangerSet.has(key2(c, r));
    e.frightened = hereDanger;
    if (hereDanger) {
      const step = bfsFirstStep(c, r, (cc, rr) => !dangerSet.has(key2(cc, rr)), e);
      if (step) { e.targetC = c + step[0]; e.targetR = r + step[1]; e.dir = step; return true; }
    }
    const safeOpts = opts.filter(([dc, dr]) => !dangerSet.has(key2(c + dc, r + dr)));
    if (safeOpts.length) opts = safeOpts;
  }

  /* ศัตรูเดินสุ่ม: มีโอกาสเดินต่อเนื่องทางเดิม */
  if (e.type === 'walker' && e.dir &&
      opts.some(o => o[0] === e.dir[0] && o[1] === e.dir[1]) && Math.random() < 0.68) {
    e.targetC = c + e.dir[0]; e.targetR = r + e.dir[1];
    return true;
  }

  const d = pick(opts);
  e.dir = d;
  e.targetC = c + d[0]; e.targetR = r + d[1];
  return true;
}

function updateEnemies(dt) {
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e.dying) {
      e.deathT -= dt;
      if (e.deathT <= 0) enemies.splice(i, 1);
      continue;
    }
    /* เดินไปยังกลางช่องเป้าหมาย */
    let budget = 2;
    while (budget-- > 0) {
      const tx = cxOf(e.targetC), ty = cyOf(e.targetR);
      const dx = tx - e.x, dy = ty - e.y;
      if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
        e.x = tx; e.y = ty;
        e.c = e.targetC; e.r = e.targetR;   // ถึงช่องปลายทางแล้ว อัปเดตตำแหน่งตรรกะ
        if (!chooseEnemyNext(e)) break;
        continue;
      }
      const step = e.speed * dt;
      if (Math.abs(dx) > 0.001) {
        e.x += Math.sign(dx) * Math.min(step, Math.abs(dx));
        e.axis = 'h'; e.faceX = Math.sign(dx);
      } else {
        e.y += Math.sign(dy) * Math.min(step, Math.abs(dy));
        e.axis = 'v'; e.faceY = Math.sign(dy);
      }
      break;
    }
    /* โดนเปลวไฟ -> ตาย */
    if (flameSet.has(key2(tileC(e.x), tileR(e.y)))) killEnemy(e);
  }
}

function killEnemy(e) {
  if (e.dying) return;
  e.dying = true; e.deathT = 0.55;
  score += e.score;
  AudioSys.sfxKill();
  addFloatText(e.x, e.y - 18, '+' + e.score, '#ffd84d');
  for (let i = 0; i < 16; i++) {
    const a = rand(0, Math.PI * 2), s = rand(40, 190);
    spawnParticle({ x: e.x, y: e.y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, grav: 260,
                    life: rand(0.4, 0.8), size: rand(3, 6), color: e.color,
                    type: 'spark', add: true, drag: 0.92 });
  }
  spawnParticle({ x: e.x, y: e.y, life: 0.4, size: 46, color: e.color, type: 'ring', add: true });
  updateHUD();
}

/* ==========================================================
   [7e] ไอเทม & ความเสียหายจากอันตราย
   ========================================================== */
function applyItem(type) {
  const p = player;
  let extra = 50;
  switch (type) {
    case 'fire':   p.range = Math.min(14, p.range + 1); break;
    case 'bomb':   p.maxBombs = Math.min(8, p.maxBombs + 1); break;
    case 'speed':  p.speed = Math.min(300, p.speed + 18); break;
    case 'shield': p.shield = Math.max(p.shield, 10); break;
    case 'life':   lives = Math.min(9, lives + 1); extra = 100; break;
    case 'power':  p.range = Math.min(16, p.range + 2); p.power = true; extra = 150; break;
  }
  score += extra;
  AudioSys.sfxPickup();
  addFloatText(cxOf(player.c), cyOf(player.r) - 22,
               ITEM_INFO[type].label, ITEM_INFO[type].color);
  sparkle(cxOf(player.c), cyOf(player.r), ITEM_INFO[type].color);
  flashA = Math.max(flashA, 0.18);
  updateHUD();
}

function updateItems(dt) {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    it.life -= dt; it.bob += dt * 3;
    if (it.life <= 0) { items.splice(i, 1); continue; }
    /* โดนเปลวไฟ -> ไอเทมไหม้หาย */
    if (flameSet.has(key2(it.c, it.r))) {
      items.splice(i, 1);
      sparkle(cxOf(it.c), cyOf(it.r), '#ff9b3d');
      continue;
    }
    /* เก็บเมื่อผู้เล่นเหยียบ */
    if (player && !player.dead &&
        tileC(player.x) === it.c && tileR(player.y) === it.r) {
      items.splice(i, 1);
      applyItem(it.type);
    }
  }
}

/* ตรวจทุกอันตราย: เปลวไฟโดนผู้เล่น/ศัตรู, ศัตรูแตะผู้เล่น */
function hazardDamage() {
  const p = player;
  if (!p || p.dead) return;
  /* ผู้เล่นกับเปลวไฟ */
  if (p.invuln <= 0 && p.shield <= 0) {
    const c0 = Math.floor((p.x - p.hw) / TILE), c1 = Math.floor((p.x + p.hw - 0.001) / TILE);
    const r0 = Math.floor((p.y - p.hh) / TILE), r1 = Math.floor((p.y + p.hh - 0.001) / TILE);
    outer:
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++)
        if (flameSet.has(key2(c, r))) { killPlayer(); break outer; }
  }
  /* ศัตรูแตะตัวผู้เล่น */
  if (!p.dead && p.invuln <= 0 && p.shield <= 0) {
    for (const e of enemies) {
      if (e.dying) continue;
      if (Math.abs(e.x - p.x) < e.hw + p.hw - 6 &&
          Math.abs(e.y - p.y) < e.hh + p.hh - 6) { killPlayer(); break; }
    }
  }
}

/* ==========================================================
   [9] อัปเดตเกมหลัก
   ========================================================== */
function updateBombs(dt) {
  for (let i = bombs.length - 1; i >= 0; i--) {
    const b = bombs[i];
    b.age += dt; b.timer -= dt;
    b.sparkT -= dt;
    if (b.sparkT <= 0) {                     // ประกายไฟที่ไส้
      b.sparkT = 0.05;
      spawnParticle({ x: cxOf(b.c) + rand(-3, 3), y: cyOf(b.r) - 17 + rand(-2, 2),
                      vx: rand(-25, 25), vy: rand(-70, -20), life: rand(0.2, 0.4),
                      size: rand(1.5, 3), color: pick(['#ffd93d', '#ff9b3d', '#fff7c2']),
                      type: 'spark', add: true, drag: 0.94 });
    }
    if (b.timer <= 0) {
      bombs.splice(i, 1);
      explode(b);
    }
  }
  /* คำนวณจำนวนระเบิดที่ยังค้างของผู้เล่นใหม่ทุกเฟรม
     -> กันบั๊ก "หมดโควตาวางระเบิดถาวร" ทุกกรณี */
  if (player) {
    let n = 0;
    for (const b of bombs) if (b.owner === player) n++;
    player.bombsActive = n;
  }
}
function updateFlames(dt) {
  let changed = false;
  for (let i = flames.length - 1; i >= 0; i--) {
    flames[i].life -= dt;
    if (flames[i].life <= 0) { flames.splice(i, 1); changed = true; }
  }
  if (changed) rebuildFlameSet();
  /* ควัน/เอ็มเบอร์จากเปลวไฟ */
  for (const f of flames) {
    if (Math.random() < dt * 14) {
      spawnParticle({ x: cxOf(f.c) + rand(-16, 16), y: cyOf(f.r) + rand(-16, 16),
                      vx: rand(-14, 14), vy: rand(-52, -22), life: rand(0.35, 0.7),
                      size: rand(2, 4), color: pick(['#ffb03a', '#ff7a3d', '#fff2a8']),
                      type: 'ember', add: true });
    }
  }
}
function computeDanger() {
  const s = new Set();
  for (const f of flames) s.add(key2(f.c, f.r));
  for (const b of bombs) {
    s.add(key2(b.c, b.r));
    for (const [dc, dr] of DIRS) {
      for (let i = 1; i <= b.range; i++) {
        const c = b.c + dc * i, r = b.r + dr * i;
        if (c < 0 || r < 0 || c >= COLS || r >= ROWS) break;
        const t = map[r][c];
        if (t === T_HARD) break;
        s.add(key2(c, r));
        if (t === T_BOX) break;
      }
    }
  }
  return s;
}

function updatePlaying(dt) {
  if (readyTimer > 0) {                 // ช่วงเริ่มด่าน: แช่แข็งทุกอย่าง
    readyTimer -= dt;
    updateParticles(dt); updateFloatTexts(dt); decayShake(dt);
    return;
  }
  timeLeft -= dt;
  if (timeLeft <= 0) { timeLeft = 0; updateHUD(); endGame('TIME UP'); return; }

  dangerSet = computeDanger();
  updatePlayer(dt);
  updateBombs(dt);
  updateFlames(dt);
  updateEnemies(dt);
  updateItems(dt);
  hazardDamage();
  updateParticles(dt);
  updateFloatTexts(dt);
  decayShake(dt);
  updateHUD();

  /* ผ่านด่านเมื่อศัตรูหมด */
  if (!player.dead && !enemies.some(e => !e.dying)) levelCleared();
}

/* ==========================================================
   [10] ระบบวาดภาพ
   ========================================================== */
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255);
  const g = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

/* ---------- วาดฉากพื้นหลัง (หญ้า + กำแพงแข็ง + เงา) ---------- */
function prerenderBackground() {
  const th = theme;
  bg.clearRect(0, 0, VIEW_W, VIEW_H);

  /* Pass 1: พื้นหญ้าพร้อมลวดลาย */
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (map[r][c] === T_HARD) continue;
      const x = c * TILE, y = r * TILE;
      bg.fillStyle = ((c + r) & 1) ? th.grass[0] : th.grass[1];
      bg.fillRect(x, y, TILE, TILE);
      /* ต้นหญ้า */
      for (let i = 0; i < 7; i++) {
        const bx = x + rand(3, TILE - 3), by = y + rand(7, TILE - 2);
        bg.strokeStyle = Math.random() < 0.5 ? th.grassDark : th.blade;
        bg.globalAlpha = 0.28 + Math.random() * 0.4;
        bg.lineWidth = 1.6;
        bg.beginPath(); bg.moveTo(bx, by); bg.lineTo(bx + rand(-3, 3), by - rand(4, 9)); bg.stroke();
      }
      bg.globalAlpha = 1;
      /* จุดด่าง / หินขนาดเล็ก */
      bg.fillStyle = 'rgba(255,255,255,0.07)';
      for (let i = 0; i < 3; i++) bg.fillRect(x + rand(4, TILE - 7), y + rand(4, TILE - 7), 2, 2);
      bg.fillStyle = 'rgba(0,0,0,0.10)';
      for (let i = 0; i < 2; i++) bg.fillRect(x + rand(4, TILE - 7), y + rand(4, TILE - 7), 3, 2);
      /* เส้นขอบช่องเบา ๆ */
      bg.strokeStyle = 'rgba(0,0,0,0.09)'; bg.lineWidth = 1;
      bg.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
    }
  }

  /* Pass 2: เงาของกำแพงแข็งทอดลงบนพื้น */
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (map[r][c] !== T_HARD) continue;
      const x = c * TILE, y = r * TILE;
      if (r + 1 < ROWS && map[r + 1][c] !== T_HARD) {
        const g = bg.createLinearGradient(0, y + TILE, 0, y + TILE + 14);
        g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        bg.fillStyle = g; bg.fillRect(x, y + TILE, TILE, 14);
      }
      if (c + 1 < COLS && map[r][c + 1] !== T_HARD) {
        const g = bg.createLinearGradient(x + TILE, 0, x + TILE + 14, 0);
        g.addColorStop(0, 'rgba(0,0,0,0.38)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        bg.fillStyle = g; bg.fillRect(x + TILE, y, 14, TILE);
      }
    }
  }

  /* Pass 3: ตัวกำแพงแข็งแบบ 3D */
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (map[r][c] === T_HARD) drawWallTile(bg, c * TILE, r * TILE, th);
}

function drawWallTile(g, x, y, th) {
  g.save();
  /* ตัวอิฐ */
  rr(g, x + 2, y + 2, TILE - 4, TILE - 7, 7);
  const grad = g.createLinearGradient(x, y, x, y + TILE);
  grad.addColorStop(0, th.wallTop);
  grad.addColorStop(1, th.wallSide);
  g.fillStyle = grad; g.fill();

  /* รอยต่ออิฐ */
  g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(x + 5, y + TILE / 2); g.lineTo(x + TILE - 5, y + TILE / 2); g.stroke();
  g.beginPath(); g.moveTo(x + TILE / 2, y + 5); g.lineTo(x + TILE / 2, y + TILE / 2 - 2); g.stroke();
  g.beginPath(); g.moveTo(x + TILE / 4, y + TILE / 2 + 3); g.lineTo(x + TILE / 4, y + TILE - 10); g.stroke();
  g.beginPath(); g.moveTo(x + 3 * TILE / 4, y + TILE / 2 + 3); g.lineTo(x + 3 * TILE / 4, y + TILE - 10); g.stroke();

  /* ไฮไลท์ขอบบน-ซ้าย / เงาขอบล่าง-ขวา */
  g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1.8;
  g.beginPath(); g.moveTo(x + 5, y + 5); g.lineTo(x + TILE - 7, y + 5); g.stroke();
  g.beginPath(); g.moveTo(x + 5, y + 5); g.lineTo(x + 5, y + TILE / 2 - 4); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.32)';
  g.beginPath(); g.moveTo(x + TILE - 5, y + TILE / 2 + 2); g.lineTo(x + TILE - 5, y + TILE - 8); g.stroke();
  g.beginPath(); g.moveTo(x + 5, y + TILE - 7); g.lineTo(x + TILE - 5, y + TILE - 7); g.stroke();

  /* ขอบเรืองแสงด้านล่าง (กลิ่นอาย Neon) */
  g.shadowColor = th.wallEdge; g.shadowBlur = 10;
  g.strokeStyle = th.wallEdge; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x + 7, y + TILE - 6); g.lineTo(x + TILE - 7, y + TILE - 6); g.stroke();
  g.restore();
}

/* ---------- กล่องไม้ (วาดสดทุกเฟรม เพราะทำลายได้) ---------- */
function drawBoxes() {
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      if (map[r][c] === T_BOX) drawBox(c, r);
}
function drawBox(c, r) {
  const th = theme, x = c * TILE, y = r * TILE;
  ctx.save();
  /* เงา */
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  rr(ctx, x + 6, y + 7, TILE - 8, TILE - 9, 7); ctx.fill();
  /* ตัวกล่อง */
  const g = ctx.createLinearGradient(x, y, x, y + TILE);
  g.addColorStop(0, th.boxLight); g.addColorStop(1, th.boxDark);
  ctx.fillStyle = g; rr(ctx, x + 3, y + 3, TILE - 7, TILE - 8, 6); ctx.fill();
  /* ลายไม้กระดาน */
  ctx.strokeStyle = 'rgba(0,0,0,0.24)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x + 3 + (TILE - 7) / 3, y + 5); ctx.lineTo(x + 3 + (TILE - 7) / 3, y + TILE - 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 3 + 2 * (TILE - 7) / 3, y + 5); ctx.lineTo(x + 3 + 2 * (TILE - 7) / 3, y + TILE - 7); ctx.stroke();
  /* แผ่นโลหะมุม */
  ctx.fillStyle = th.boxBand;
  rr(ctx, x + 4, y + 4, 9, 9, 3); ctx.fill();
  rr(ctx, x + TILE - 14, y + 4, 9, 9, 3); ctx.fill();
  rr(ctx, x + 4, y + TILE - 14, 9, 9, 3); ctx.fill();
  rr(ctx, x + TILE - 14, y + TILE - 14, 9, 9, 3); ctx.fill();
  /* ไฮไลท์ด้านบน */
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  rr(ctx, x + 7, y + 6, TILE - 17, 5, 2.5); ctx.fill();
  /* ขอบเรืองแสง */
  ctx.strokeStyle = th.accent; ctx.globalAlpha = 0.3;
  ctx.shadowColor = th.accent; ctx.shadowBlur = 7;
  ctx.lineWidth = 1.5; rr(ctx, x + 3, y + 3, TILE - 7, TILE - 8, 6); ctx.stroke();
  ctx.restore();
}

/* ---------- ไอเทม ---------- */
function drawItems() {
  for (const it of items) {
    const info = ITEM_INFO[it.type];
    const x = cxOf(it.c), y = cyOf(it.r) + Math.sin(it.bob) * 5;
    const fade = it.life < 3 ? clamp(it.life / 3, 0, 1) : 1;
    const pulse = 1 + Math.sin(it.bob * 1.6) * 0.05;
    ctx.save();
    ctx.globalAlpha = fade;
    /* เงาพื้น */
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(cxOf(it.c), cyOf(it.r) + 17, 13, 4.5, 0, 0, 6.3); ctx.fill();
    ctx.translate(x, y); ctx.scale(pulse, pulse); ctx.translate(-x, -y);
    /* ฐาน Badge */
    ctx.shadowColor = info.color; ctx.shadowBlur = 20;
    ctx.fillStyle = 'rgba(9,13,34,0.92)';
    rr(ctx, x - 15, y - 15, 30, 30, 9); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = info.color; ctx.lineWidth = 2.5;
    rr(ctx, x - 15, y - 15, 30, 30, 9); ctx.stroke();
    /* ไอคอน */
    drawItemIcon(it.type, x, y, info.color);
    /* แสงเรืองใต้ไอเทม */
    const gl = ctx.createRadialGradient(x, y + 18, 1, x, y + 18, 16);
    gl.addColorStop(0, info.color); gl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = fade * 0.5;
    ctx.fillStyle = gl;
    ctx.beginPath(); ctx.ellipse(x, y + 18, 15, 6, 0, 0, 6.3); ctx.fill();
    ctx.restore();
  }
}
function drawItemIcon(type, x, y, color) {
  ctx.save();
  ctx.shadowColor = color; ctx.shadowBlur = 8;
  ctx.fillStyle = color; ctx.strokeStyle = color;
  switch (type) {
    case 'fire':
      ctx.beginPath();
      ctx.moveTo(x, y + 10);
      ctx.bezierCurveTo(x - 11, y + 5, x - 9, y - 4, x - 2, y - 11);
      ctx.bezierCurveTo(x - 1, y - 4, x + 3, y - 5, x + 3, y - 9);
      ctx.bezierCurveTo(x + 10, y - 2, x + 11, y + 5, x, y + 10);
      ctx.fill();
      ctx.fillStyle = '#fff7c2';
      ctx.beginPath(); ctx.ellipse(x, y + 4, 3.2, 4.5, 0, 0, 6.3); ctx.fill();
      break;
    case 'bomb':
      ctx.fillStyle = '#20263c';
      ctx.beginPath(); ctx.arc(x, y + 2, 8.5, 0, 6.3); ctx.fill();
      ctx.strokeStyle = '#d9c9a0'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x + 3, y - 6); ctx.quadraticCurveTo(x + 7, y - 12, x + 10, y - 9); ctx.stroke();
      ctx.fillStyle = '#ffd93d';
      ctx.beginPath(); ctx.arc(x + 10, y - 9, 2.6, 0, 6.3); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.ellipse(x - 3, y - 1, 2.6, 2, -0.6, 0, 6.3); ctx.fill();
      break;
    case 'speed':
      ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 9, y - 7); ctx.lineTo(x - 2, y); ctx.lineTo(x - 9, y + 7);
      ctx.moveTo(x + 1, y - 7); ctx.lineTo(x + 8, y); ctx.lineTo(x + 1, y + 7);
      ctx.stroke();
      break;
    case 'shield':
      ctx.beginPath();
      ctx.moveTo(x, y - 10); ctx.lineTo(x + 9, y - 6); ctx.lineTo(x + 9, y + 1);
      ctx.quadraticCurveTo(x + 8, y + 8, x, y + 11);
      ctx.quadraticCurveTo(x - 8, y + 8, x - 9, y + 1);
      ctx.lineTo(x - 9, y - 6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.moveTo(x, y - 6); ctx.lineTo(x + 5, y - 3); ctx.lineTo(x, y + 4); ctx.closePath(); ctx.fill();
      break;
    case 'life':
      ctx.beginPath();
      ctx.moveTo(x, y + 10);
      ctx.bezierCurveTo(x - 13, y + 1, x - 8, y - 11, x, y - 4);
      ctx.bezierCurveTo(x + 8, y - 11, x + 13, y + 1, x, y + 10);
      ctx.fill();
      break;
    case 'power':
      ctx.beginPath();
      ctx.moveTo(x + 4, y - 11); ctx.lineTo(x - 6, y + 1); ctx.lineTo(x - 1, y + 1);
      ctx.lineTo(x - 4, y + 11); ctx.lineTo(x + 6, y - 1); ctx.lineTo(x + 1, y - 1);
      ctx.closePath(); ctx.fill();
      break;
  }
  ctx.restore();
}

/* ---------- ระเบิด ---------- */
function drawBombs() {
  for (const b of bombs) {
    const x = cxOf(b.c), y = cyOf(b.r);
    const t = 1 - clamp(b.timer / 1.9, 0, 1);
    const pop = Math.min(1, b.age * 6);
    const pulse = 1 + 0.07 * Math.sin(time * 13 + b.c) + t * 0.1;
    const s = pop * pulse;
    ctx.save();
    ctx.translate(x, y + 3);
    /* เงา */
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(0, 14, 14, 5, 0, 0, 6.3); ctx.fill();
    ctx.scale(s, s);
    /* เรืองรองตามอันตราย */
    ctx.shadowColor = b.power ? '#ffd84d' : '#ff5a2f';
    ctx.shadowBlur = 15 + 9 * Math.sin(time * 10);
    const g = ctx.createRadialGradient(-5, -6, 2, 0, 0, 16);
    g.addColorStop(0, '#5f688a'); g.addColorStop(0.45, '#272c42'); g.addColorStop(1, '#0c0e18');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.3); ctx.fill();
    ctx.shadowBlur = 0;
    /* ไฮไลต์ */
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(-5, -6, 4.2, 3, -0.6, 0, 6.3); ctx.fill();
    /* ไส้ระเบิด */
    ctx.strokeStyle = '#d9c9a0'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(2, -14); ctx.quadraticCurveTo(7, -21, 11, -18); ctx.stroke();
    /* ประกายไฟที่ไส้ */
    const sp = 3 + Math.sin(time * 30 + b.c) * 1.6;
    ctx.fillStyle = '#fff7c2'; ctx.shadowColor = '#ffb03a'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(11, -18, sp, 0, 6.3); ctx.fill();
    ctx.shadowBlur = 0;
    /* แถบสีสำหรับระเบิดพลังสูง */
    if (b.power) {
      ctx.strokeStyle = '#ffd84d'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, 6.3); ctx.stroke();
    }
    ctx.restore();
  }
}

/* ---------- เปลวไฟ ---------- */
function drawFlames() {
  for (const f of flames) {
    const x = cxOf(f.c), y = cyOf(f.r);
    const a = clamp(f.life / f.max, 0, 1);
    const grow = f.life / f.max > 0.78 ? 1 : (a / 1); // ค่อย ๆ หดเมื่อใกล้ดับ
    const flick = 1 + 0.07 * Math.sin(time * 26 + f.seed * 7);
    const w = (f.dir === 'v' ? 34 : f.dir === 'h' ? 48 : 46) * flick * (0.55 + 0.45 * grow);
    const h = (f.dir === 'v' ? 48 : f.dir === 'h' ? 34 : 46) * flick * (0.55 + 0.45 * grow);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    /* ชั้นนอก: แสงเรืองส้ม */
    ctx.globalAlpha = 0.42 * a;
    ctx.shadowColor = '#ff5a1f'; ctx.shadowBlur = 26;
    ctx.fillStyle = '#ff5a1f';
    rr(ctx, x - w / 2, y - h / 2, w, h, Math.min(w, h) / 2.4); ctx.fill();
    /* ชั้นกลาง: ส้มทอง */
    ctx.globalAlpha = 0.65 * a;
    ctx.shadowBlur = 14; ctx.fillStyle = '#ffab2e';
    rr(ctx, x - w * 0.34, y - h * 0.34, w * 0.68, h * 0.68, Math.min(w, h) / 3); ctx.fill();
    /* แกนกลาง: ขาวร้อน */
    ctx.globalAlpha = 0.9 * a;
    ctx.shadowColor = '#fff2a8'; ctx.shadowBlur = 18;
    ctx.fillStyle = '#fff6cf';
    rr(ctx, x - w * 0.18, y - h * 0.18, w * 0.36, h * 0.36, Math.min(w, h) / 4); ctx.fill();
    ctx.restore();
  }
}

/* ---------- ศัตรู ---------- */
function drawEnemies() {
  for (const e of enemies) {
    ctx.save();
    if (e.dying) {
      const t = 1 - clamp(e.deathT / 0.55, 0, 1);
      ctx.globalAlpha = 1 - t;
      ctx.translate(e.x, e.y); ctx.rotate(t * 5); ctx.scale(1 + t * 0.9, 1 + t * 0.9);
      ctx.translate(-e.x, -e.y);
    }
    if (e.type === 'walker') drawBlob(e);
    else if (e.type === 'chaser') drawWisp(e);
    else drawBot(e);
    ctx.restore();
  }
}
function drawShadowOf(x, y, rw) {
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath(); ctx.ellipse(x, y + 16, rw, 5, 0, 0, 6.3); ctx.fill();
}
function drawEyes(x, y, faceX, faceY, look) {
  const ex = faceX * 2.4, ey = faceY * 2;
  for (const sx of [-6, 6]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(x + sx, y, 5, 0, 6.3); ctx.fill();
    ctx.fillStyle = look || '#141a2e';
    ctx.beginPath(); ctx.arc(x + sx + ex, y + ey, 2.4, 0, 6.3); ctx.fill();
  }
}
/* Blob — ศัตรูเดินสุ่ม */
function drawBlob(e) {
  const x = e.x, y = e.y;
  const w = Math.sin(time * 7 + e.seed) * 0.12;
  const rw = 16 * (1 + w), rh = 16 * (1 - w);
  drawShadowOf(x, y, 14);
  ctx.shadowColor = e.color; ctx.shadowBlur = 14;
  const g = ctx.createRadialGradient(x - 5, y - 7, 2, x, y, rw + 4);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, e.color); g.addColorStop(1, shade(e.color, -70));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(x, y + 1, rw, rh, 0, 0, 6.3); ctx.fill();
  ctx.shadowBlur = 0;
  drawEyes(x, y - 3, e.faceX, e.faceY);
  /* ปากยิ้ม */
  ctx.strokeStyle = shade(e.color, -90); ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y + 3, 5, 0.25, Math.PI - 0.25); ctx.stroke();
  /* เท้า */
  const ph = Math.sin(time * 9 + e.seed) * 4;
  ctx.fillStyle = shade(e.color, -80);
  ctx.beginPath(); ctx.ellipse(x - 7 + ph, y + 15, 5, 3.4, 0, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 7 - ph, y + 15, 5, 3.4, 0, 0, 6.3); ctx.fill();
}
/* Wisp — ศัตรูนักล่า (ผีเรืองแสง) */
function drawWisp(e) {
  const x = e.x, y = e.y + Math.sin(time * 4 + e.seed) * 4;
  drawShadowOf(e.x, e.y, 12);
  ctx.shadowColor = e.color; ctx.shadowBlur = 18;
  const g = ctx.createLinearGradient(x, y - 20, x, y + 12);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, e.color); g.addColorStop(1, shade(e.color, -80));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - 15, y + 4);
  ctx.lineTo(x - 15, y - 3);
  ctx.quadraticCurveTo(x - 15, y - 20, x, y - 20);
  ctx.quadraticCurveTo(x + 15, y - 20, x + 15, y - 3);
  ctx.lineTo(x + 15, y + 4);
  for (let i = 0; i < 3; i++) {
    const px = x + 15 - i * 10;
    ctx.quadraticCurveTo(px - 5, y + 13, px - 10, y + 4);
  }
  ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  /* ตาโกรธ + คิ้ว */
  drawEyes(x, y - 6, e.faceX, e.faceY, '#2a0a24');
  ctx.strokeStyle = '#2a0a24'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 10, y - 14); ctx.lineTo(x - 2, y - 11); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 10, y - 14); ctx.lineTo(x + 2, y - 11); ctx.stroke();
}
/* Bot — ศัตรูขี้ข้า (หุ่นยนต์) */
function drawBot(e) {
  let x = e.x, y = e.y;
  if (e.frightened) { x += rand(-1.4, 1.4); y += rand(-1.4, 1.4); }  // สั่นกลัว
  drawShadowOf(e.x, e.y, 14);
  ctx.shadowColor = e.color; ctx.shadowBlur = 13;
  /* ตัว */
  const g = ctx.createLinearGradient(x, y - 15, x, y + 15);
  g.addColorStop(0, '#f4f7ff'); g.addColorStop(0.5, e.color); g.addColorStop(1, shade(e.color, -80));
  ctx.fillStyle = g;
  rr(ctx, x - 15, y - 14, 30, 28, 9); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.6;
  rr(ctx, x - 15, y - 14, 30, 28, 9); ctx.stroke();
  /* หน้าจอตา (ตกใจ) */
  ctx.fillStyle = 'rgba(10,14,34,0.85)';
  rr(ctx, x - 10, y - 9, 20, 12, 5); ctx.fill();
  ctx.fillStyle = '#fff';
  const pr = e.frightened ? 1.6 : 2.6;
  ctx.beginPath(); ctx.arc(x - 5, y - 3, pr, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 5, y - 3, pr, 0, 6.3); ctx.fill();
  /* ปากหวาด */
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x - 5, y + 6);
  for (let i = 0; i < 4; i++) ctx.lineTo(x - 5 + (i + 1) * 2.5, y + 6 + (i % 2 ? -2.5 : 2.5));
  ctx.stroke();
  /* เสาอากาศ */
  ctx.strokeStyle = '#dfe7ff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(x, y - 14); ctx.lineTo(x, y - 21); ctx.stroke();
  const blink = 0.55 + 0.45 * Math.sin(time * 8 + e.seed);
  ctx.fillStyle = e.frightened ? '#ff5a5a' : '#7ef7ff';
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12 * blink;
  ctx.beginPath(); ctx.arc(x, y - 23, 3.4 * blink + 1.4, 0, 6.3); ctx.fill();
  ctx.shadowBlur = 0;
  /* ล้อ */
  ctx.fillStyle = shade(e.color, -95);
  ctx.beginPath(); ctx.ellipse(x - 8, y + 15, 5, 3.2, 0, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + 8, y + 15, 5, 3.2, 0, 0, 6.3); ctx.fill();
}

/* ---------- ผู้เล่น ---------- */
function drawShieldRing(x, y, t) {
  const a = 0.4 + 0.3 * Math.sin(time * 9);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(102,217,255,' + a.toFixed(3) + ')';
  ctx.shadowColor = '#66d9ff'; ctx.shadowBlur = 16; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(x, y + 2, 25 + Math.sin(time * 6) * 2, 27 + Math.sin(time * 6) * 2, 0, 0, 6.3);
  ctx.stroke();
  /* หกเหลี่ยมหมุน */
  ctx.translate(x, y + 2); ctx.rotate(time * 1.6);
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const ang = i * Math.PI / 3;
    const px = Math.cos(ang) * 30, py = Math.sin(ang) * 30;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath(); ctx.stroke();
  ctx.restore();
}
function drawPlayerBody(x, y, p, th) {
  /* ขา (สลับก้าว) */
  const swing = p.moving ? Math.sin(p.animPhase) * 5 : 0;
  ctx.fillStyle = '#2a3350';
  rr(ctx, x - 11 + swing * 0.7, y + 11, 10, 8, 4); ctx.fill();
  rr(ctx, x + 1 - swing * 0.7, y + 11, 10, 8, 4); ctx.fill();
  /* ลำตัวชุดนักสู้ */
  const g = ctx.createLinearGradient(x - 15, y - 8, x + 15, y + 18);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#e6edfb'); g.addColorStop(1, '#b6c4e4');
  ctx.fillStyle = g; rr(ctx, x - 15, y - 6, 30, 24, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,80,0.35)'; ctx.lineWidth = 1.4;
  rr(ctx, x - 15, y - 6, 30, 24, 12); ctx.stroke();
  /* เข็มขัดเรืองแสง */
  ctx.shadowColor = th.accent; ctx.shadowBlur = 10;
  ctx.fillStyle = th.accent; rr(ctx, x - 13, y + 4, 26, 5, 2.5); ctx.fill();
  ctx.shadowBlur = 0;
  /* แขน */
  const arm = p.moving ? Math.sin(p.animPhase) * 3 : 0;
  ctx.fillStyle = '#f2f6ff';
  ctx.beginPath(); ctx.arc(x - 17, y + 2 + arm, 5.2, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 17, y + 2 - arm, 5.2, 0, 6.3); ctx.fill();
  /* หัว */
  const hy = y - 16;
  const hg = ctx.createRadialGradient(x - 5, hy - 7, 2, x, hy, 17);
  hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.7, '#e8eefc'); hg.addColorStop(1, '#b9c6e4');
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(x, hy, 15, 0, 6.3); ctx.fill();
  ctx.strokeStyle = 'rgba(30,40,80,0.3)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(x, hy, 15, 0, 6.3); ctx.stroke();
  /* หน้ากากวิสัยทัศน์ */
  ctx.shadowColor = th.accent; ctx.shadowBlur = 12;
  const vg = ctx.createLinearGradient(x - 11, hy - 6, x + 11, hy + 6);
  vg.addColorStop(0, '#0e1730'); vg.addColorStop(1, '#1d2e5c');
  ctx.fillStyle = vg; rr(ctx, x - 11, hy - 6, 22, 12, 6); ctx.fill();
  ctx.shadowBlur = 0;
  /* ดวงตาเรืองมองตามทิศ */
  const ex = p.faceX * 3, ey = p.faceY * 2;
  ctx.fillStyle = '#9ff8ff'; ctx.shadowColor = '#7ef7ff'; ctx.shadowBlur = 8;
  rr(ctx, x - 6.5 + ex, hy - 2.5 + ey, 5, 5, 2); ctx.fill();
  rr(ctx, x + 1.5 + ex, hy - 2.5 + ey, 5, 5, 2); ctx.fill();
  ctx.shadowBlur = 0;
  /* เสาสัญญาณ + หลอดไฟกะพริบ */
  ctx.strokeStyle = '#8fa2c9'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + 8, hy - 13); ctx.lineTo(x + 12, hy - 20); ctx.stroke();
  const blink = 0.6 + 0.4 * Math.sin(time * 6);
  ctx.fillStyle = '#ffd84d'; ctx.shadowColor = '#ffd84d'; ctx.shadowBlur = 13 * blink;
  ctx.beginPath(); ctx.arc(x + 12, hy - 21, 3.2 * blink + 1.6, 0, 6.3); ctx.fill();
  ctx.shadowBlur = 0;
}
function drawPlayer() {
  const p = player;
  if (!p) return;
  if (p.dead) { drawPlayerDeath(p); return; }
  if (p.invuln > 0 && Math.floor(time * 14) % 2 === 0) return;   // กะพริบตอนฟื้นคืนชีพ
  const bob = p.moving ? Math.sin(p.animPhase * 2) * 1.6 : Math.sin(time * 3) * 1.1;
  const y = p.y + bob;
  ctx.save();
  /* เงาพื้น */
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 17, 15, 5.5, 0, 0, 6.3); ctx.fill();
  drawPlayerBody(p.x, y, p, theme);
  if (p.shield > 0) drawShieldRing(p.x, p.y, p.shield);
  ctx.restore();
}
function drawPlayerDeath(p) {
  const t = 1 - clamp(p.deathT / 1.35, 0, 1);
  ctx.save();
  ctx.globalAlpha = 1 - t * 0.85;
  ctx.translate(p.x, p.y); ctx.rotate(t * 7);
  const s = Math.max(0.2, 1 - t * 0.4);
  ctx.scale(s, s); ctx.translate(-p.x, -p.y);
  drawPlayerBody(p.x, p.y, p, theme);
  ctx.restore();
  /* วิญญาณลอยขึ้น */
  ctx.save();
  ctx.globalAlpha = clamp((1 - t) * 0.9, 0, 1);
  const sy = p.y - 18 - t * 40;
  ctx.fillStyle = '#eafaff'; ctx.shadowColor = '#7ef7ff'; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.arc(p.x, sy, 9 + t * 4, 0, 6.3); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#0e1730';
  ctx.beginPath(); ctx.arc(p.x - 3.2, sy - 1.5, 1.8, 0, 6.3); ctx.fill();
  ctx.beginPath(); ctx.arc(p.x + 3.2, sy - 1.5, 1.8, 0, 6.3); ctx.fill();
  ctx.restore();
}

/* ---------- อนุภาค & ข้อความลอย ---------- */
function drawParticles() {
  ctx.save();
  for (const p of particles) {
    const a = clamp(p.life / p.max, 0, 1);
    if (p.add) ctx.globalCompositeOperation = 'lighter';
    else ctx.globalCompositeOperation = 'source-over';
    if (p.type === 'ring') {
      const r = (1 - a) * p.size + 6;
      ctx.globalAlpha = a * 0.8;
      ctx.strokeStyle = p.color; ctx.lineWidth = Math.max(1, a * 5);
      ctx.shadowColor = p.color; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 6.3); ctx.stroke();
      ctx.shadowBlur = 0;
    } else if (p.type === 'debris') {
      ctx.globalAlpha = a;
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      ctx.restore();
    } else if (p.type === 'smoke') {
      ctx.globalAlpha = a * 0.4;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, 6.3); ctx.fill();
    } else { // spark / ember
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a + 0.6, 0, 6.3); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  ctx.restore();
}
function drawFloatTexts() {
  ctx.save();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
  for (const f of floatTexts) {
    ctx.globalAlpha = clamp(f.life * 1.7, 0, 1);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.shadowColor = f.color; ctx.shadowBlur = 8;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}

function prerenderVignette() {
  const g = vignette.getContext('2d');
  g.clearRect(0, 0, VIEW_W, VIEW_H);
  const rg = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.34,
                                    VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.8);
  rg.addColorStop(0, 'rgba(0,0,0,0)');
  rg.addColorStop(1, 'rgba(0,0,0,0.45)');
  g.fillStyle = rg; g.fillRect(0, 0, VIEW_W, VIEW_H);
}

/* ---------- Render หลัก ---------- */
function render() {
  ctx.save();
  if (shakeT > 0) {
    const k = shakeT / Math.max(0.001, shakeDur);
    ctx.translate(rand(-1, 1) * shakeMag * k, rand(-1, 1) * shakeMag * k);
  }
  /* สีพื้นกันช่องว่างตอนสั่นจอ */
  ctx.fillStyle = theme.grass[1];
  ctx.fillRect(-14, -14, VIEW_W + 28, VIEW_H + 28);
  ctx.drawImage(bgCanvas, 0, 0);
  drawBoxes();
  drawItems();
  drawBombs();
  drawFlames();
  drawEnemies();
  drawPlayer();
  drawParticles();
  drawFloatTexts();
  ctx.restore();

  ctx.drawImage(vignette, 0, 0);
  if (flashA > 0) {
    ctx.fillStyle = 'rgba(255,255,255,' + clamp(flashA, 0, 1).toFixed(3) + ')';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

/* ==========================================================
   [11] การเปลี่ยนสถานะเกม / ด่าน / จบเกม
   ========================================================== */
function startGame() {
  score = 0;
  lives = START_LIVES;
  levelIndex = 0;
  player = createPlayer();
  enemies = []; bombs = []; flames = []; items = []; particles = []; floatTexts = [];
  rebuildFlameSet();
  showScreen(null);
  startLevel();
}
function startLevel() {
  const cfg = LEVELS[levelIndex];
  theme = THEMES[cfg.theme];
  const spots = generateMap(cfg);

  if (!player) player = createPlayer();
  resetPlayerForLevel();
  bombs = []; flames = []; items = []; particles = []; floatTexts = [];
  rebuildFlameSet();

  /* สร้างศัตรูตามที่ด่านกำหนด */
  const list = [];
  cfg.enemies.forEach(([type, n]) => { for (let i = 0; i < n; i++) list.push(type); });
  shuffle(list);
  enemies = list.map((type, i) => {
    const s = spots[i % Math.max(1, spots.length)] || { c: COLS - 2, r: ROWS - 2 };
    return createEnemy(type, s.c, s.r);
  });

  timeLeft = cfg.time;
  readyTimer = 1.7;
  levelClearTimer = 0;
  state = STATES.PLAYING;
  prerenderBackground();
  showBanner('LEVEL ' + (levelIndex + 1), theme.name);
  AudioSys.sfxReady();
  updateHUD();
}
function levelCleared() {
  state = STATES.LEVELCLEAR;
  const bonus = 500 + Math.ceil(timeLeft) * 10;
  score += bonus;
  levelClearTimer = 2.6;
  showBanner('LEVEL CLEAR!', 'TIME BONUS +' + bonus);
  AudioSys.sfxClear();
  updateHUD();
}
function advanceLevel() {
  levelIndex++;
  if (levelIndex >= LEVELS.length) { victory(); return; }
  startLevel();
}
function victory() {
  state = STATES.VICTORY;
  const best = Math.max(getBest(), score); setBest(best);
  el['win-score'].textContent = score;
  el['win-best'].textContent = best;
  el['win-level'].textContent = LEVELS.length;
  updateBestLabel();
  showScreen('scr-win');
  AudioSys.sfxWin();
}
function endGame(reason) {
  if (state === STATES.GAMEOVER) return;
  state = STATES.GAMEOVER;
  const best = Math.max(getBest(), score); setBest(best);
  el['over-reason'].textContent = reason;
  el['over-score'].textContent = score;
  el['over-best'].textContent = best;
  el['over-level'].textContent = levelIndex + 1;
  updateBestLabel();
  showScreen('scr-over');
  AudioSys.sfxLose();
}
function pauseGame()  { if (state !== STATES.PLAYING) return; state = STATES.PAUSED;  showScreen('scr-pause'); }
function resumeGame() { if (state !== STATES.PAUSED)  return; state = STATES.PLAYING; showScreen(null); }
function togglePause() {
  if (state === STATES.PLAYING) pauseGame();
  else if (state === STATES.PAUSED) resumeGame();
}
function goToMenu() {
  state = STATES.MENU;
  updateBestLabel();
  showScreen('scr-menu');
}
function updateBestLabel() {
  if (el['menu-best']) el['menu-best'].textContent = String(getBest()).padStart(6, '0');
}
function toggleSound() { AudioSys.setEnabled(!AudioSys.enabled); }

/* ==========================================================
   [12] Game Loop
   ========================================================== */
function update(dt) {
  if (state === STATES.PLAYING) {
    updatePlaying(dt);
  } else if (state === STATES.LEVELCLEAR) {
    levelClearTimer -= dt;
    updateParticles(dt); updateFloatTexts(dt); decayShake(dt); updateHUD();
    if (levelClearTimer <= 0) advanceLevel();
  } else {
    updateParticles(dt); updateFloatTexts(dt); decayShake(dt);
  }
}

let lastTs = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0;
  lastTs = ts;
  time += dt;
  update(dt);
  render();
  input.pressed.clear();   // ล้างปุ่มแบบ edge หลังจบเฟรม
}

/* ==========================================================
   [13] เริ่มต้นโปรแกรม
   ========================================================== */
function setupButtons() {
  const click = (id, fn) => {
    const b = el[id] || $(id);
    if (!b) return;
    b.addEventListener('click', () => {
      AudioSys.init(); AudioSys.resume(); AudioSys.sfxSelect();
      fn();
    });
  };
  click('btn-start', startGame);
  click('btn-howto', () => { state = STATES.HOWTO; showScreen('scr-howto'); });
  click('btn-howto-back', () => { state = STATES.MENU; showScreen('scr-menu'); });
  click('btn-sound', toggleSound);
  click('btn-sound2', toggleSound);
  click('btn-sound-hud', toggleSound);
  click('btn-pause', () => { if (state === STATES.PLAYING) pauseGame(); else if (state === STATES.PAUSED) resumeGame(); });
  click('btn-resume', resumeGame);
  click('btn-restart', startGame);
  click('btn-restart2', startGame);
  click('btn-menu', goToMenu);
  click('btn-menu2', goToMenu);
  click('btn-menu3', goToMenu);
  click('btn-again', startGame);
}

function init() {
  cacheDom();
  setupInput();
  setupButtons();
  refreshSoundButtons();
  prerenderVignette();

  /* ฉากสาธิตสำหรับหน้าเมนู */
  levelIndex = 0;
  theme = THEMES[LEVELS[0].theme];
  const spots = generateMap(LEVELS[0]);
  player = createPlayer();
  const demo = [];
  LEVELS[0].enemies.forEach(([t, n]) => { for (let i = 0; i < n; i++) demo.push(t); });
  shuffle(demo);
  enemies = demo.map((type, i) => {
    const s = spots[i % Math.max(1, spots.length)] || { c: COLS - 2, r: ROWS - 2 };
    return createEnemy(type, s.c, s.r);
  });
  prerenderBackground();
  updateHUD();
  updateBestLabel();
  showScreen('scr-menu');

  /* แสดงปุ่มสัมผัสบนอุปกรณ์ที่รองรับ */
  const isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window);
  if (isTouch && el.touch) el.touch.classList.remove('hidden');

  requestAnimationFrame(loop);
}

window.addEventListener('error', () => {});   // กันหน้าจอค้างจาก error ภายนอก
init();


