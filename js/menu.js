// Setup screen (plain DOM form). Remembers the last settings in localStorage.

import { PLAYER_COLORS, DEFAULT_SETTINGS, THEMES, TERRAIN_STYLES, WEAPONS, VERSION } from './config.js';
import { drawText, textWidth } from './font.js';

const KEY = 'artilleryDuel.settings.v1';

const CONTROL_OPTIONS = [
  ['human', 'Human'], ['easy', 'CPU Easy'], ['normal', 'CPU Normal'], ['hard', 'CPU Hard'],
];

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const c of children) if (c != null) e.append(c);
  return e;
}

function select(name, options, value) {
  const s = el('select', { name });
  for (const [v, label] of options) {
    const o = el('option', { value: String(v), text: label });
    if (String(v) === String(value)) o.selected = true;
    s.append(o);
  }
  return s;
}

function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && Array.isArray(s.players) && s.players.length === 4) return { ...structuredClone(DEFAULT_SETTINGS), ...s };
  } catch { /* ignore */ }
  return structuredClone(DEFAULT_SETTINGS);
}

export class Menu {
  constructor(root, onStart, sfx, opts = {}) {
    this.root = root;
    this.onStart = onStart;
    this.sfx = sfx;
    this.style = opts.style || 'pixel';
    this.onStyle = opts.onStyle || (() => {});
    this.settings = loadSettings();
    this.build();
  }

  show() { this.root.hidden = false; }
  hide() { this.root.hidden = true; }
  get visible() { return !this.root.hidden; }

  build() {
    const s = this.settings;
    this.root.textContent = '';
    const form = el('form', { class: 'panel menu', autocomplete: 'off' });

    this.logo = el('canvas', { class: 'logo', 'aria-label': 'Artillery Duel' });
    this.drawLogo();
    form.append(this.logo);
    form.append(el('div', { class: 'sub', text: `Turn-based artillery for 2-4 players · v${VERSION} · playtest build` }));

    // Players table: players 1-2 always, 3-4 added with "Add player".
    const table = el('table', { class: 'players' });
    table.append(el('thead', {}, el('tr', {},
      ...['#', 'Name', 'Control', 'Colour', 'Units', 'Rovers', ''].map(t => el('th', { text: t })))));
    const tbody = el('tbody');
    this.rows = s.players.map((p, i) => {
      const ctrlVal = p.control === 'ai' ? p.level : p.control === 'off' ? 'normal' : p.control;
      const name = el('input', { name: 'name', maxlength: '12', value: p.name, 'aria-label': `Player ${i + 1} name` });
      const color = select('color', PLAYER_COLORS.map(c => [c.hex, c.name]), p.color);
      const control = select('control', CONTROL_OPTIONS, ctrlVal);
      const units = select('units', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], p.units);
      const mobile = select('mobile', [], 0);
      const swatch = el('span', { class: 'swatch' });
      const remove = i < 2 ? null : el('button', { type: 'button', class: 'remove', text: '✕', 'aria-label': `Remove player ${i + 1}` });
      const tr = el('tr', {},
        el('td', { text: String(i + 1) }),
        el('td', {}, name),
        el('td', {}, control),
        el('td', {}, swatch, color),
        el('td', {}, units),
        el('td', {}, mobile),
        el('td', {}, remove));
      const row = { tr, name, color, control, units, mobile, swatch, prevColor: p.color, shown: i < 2 || p.control !== 'off' };
      const fillMobile = keep => {
        const n = Number(units.value);
        const cur = Math.min(n, Number(keep));
        mobile.textContent = '';
        for (let k = 0; k <= n; k++) {
          const o = el('option', { value: String(k), text: k === 0 ? '0 (all forts)' : k === n ? `${k} (all rovers)` : String(k) });
          if (k === cur) o.selected = true;
          mobile.append(o);
        }
      };
      fillMobile(p.mobile);
      units.addEventListener('change', () => fillMobile(mobile.value));
      const paint = () => {
        swatch.style.background = color.value;
        tr.hidden = !row.shown;
        this.paintAdd?.();
      };
      color.addEventListener('change', () => {
        // Keep colours unique: swap with whoever had the new colour.
        const other = this.rows.find(r => r !== row && r.color.value === color.value);
        if (other) { other.color.value = row.prevColor; other.prevColor = row.prevColor; other.paint(); }
        row.prevColor = color.value;
        paint();
      });
      remove?.addEventListener('click', () => { row.shown = false; paint(); });
      row.paint = paint;
      tbody.append(tr);
      return row;
    });
    table.append(tbody);
    form.append(el('div', { class: 'table-wrap' }, table));

    const add = el('button', { type: 'button', class: 'add', text: '+ Add player' });
    add.addEventListener('click', () => {
      const row = this.rows.find(r => !r.shown);
      if (!row) return;
      row.shown = true;
      row.paint();
      row.name.focus();
    });
    this.paintAdd = () => { add.hidden = this.rows.every(r => r.shown); };
    this.rows.forEach(r => r.paint());
    form.append(add);
    form.append(el('p', { class: 'hint', text: 'Rovers can drive but have 100 HP. Forts cannot move but have 120 HP and armour.' }));

    // Graphics: two-way switch, always visible.
    const gfx = el('div', { class: 'switch', role: 'radiogroup', 'aria-label': 'Graphics' });
    this.styleRadios = {};
    for (const [v, label] of [['pixel', 'Pixel art'], ['crt', 'War Games']]) {
      const r = el('input', { type: 'radio', name: 'style', value: v, id: `style-${v}` });
      r.checked = this.style === v;
      r.addEventListener('change', () => { if (r.checked) this.onStyle(v); });
      this.styleRadios[v] = r;
      gfx.append(r, el('label', { for: `style-${v}`, text: label }));
    }
    form.append(el('div', { class: 'gfx' }, el('span', { class: 'gfx-label', text: 'Graphics' }), gfx));

    // Everything else folds away under "Settings".
    const opts = el('div', { class: 'opts' });
    const opt = (label, node) => opts.append(el('label', {}, el('span', { text: label }), node));
    this.f = {
      rounds: select('rounds', [1, 3, 5, 7, 10].map(n => [n, String(n)]), s.rounds),
      wind: select('wind', [['none', 'None'], ['light', 'Light'], ['normal', 'Normal'], ['strong', 'Strong'], ['wild', 'Wild (changes)']], s.wind),
      walls: select('walls', [['open', 'Open'], ['bounce', 'Bounce'], ['wrap', 'Wrap around']], s.walls),
      terrain: select('terrain', [['random', 'Random'], ...TERRAIN_STYLES.map(t => [t, t[0].toUpperCase() + t.slice(1)])], s.terrain),
      theme: select('theme', [['random', 'Random'], ...Object.entries(THEMES).map(([k, v]) => [k, v.name])], s.theme),
      ammo: select('ammo', [['normal', 'Normal'], ['plenty', 'Plenty'], ['shells', 'Shells only']], s.ammo),
      turnTime: select('turnTime', [[0, 'Off'], [20, '20 s'], [30, '30 s'], [45, '45 s'], [60, '60 s']], s.turnTime),
      seedText: el('input', { name: 'seed', value: s.seedText || '', placeholder: 'random', maxlength: '20' }),
    };
    opt('Rounds', this.f.rounds);
    opt('Wind', this.f.wind);
    opt('Walls', this.f.walls);
    opt('Terrain', this.f.terrain);
    opt('Scenery', this.f.theme);
    opt('Ammo', this.f.ammo);
    opt('Turn timer', this.f.turnTime);
    opt('Map seed', this.f.seedText);
    form.append(el('details', { class: 'settings' }, el('summary', { text: 'Settings' }), opts));

    this.error = el('p', { class: 'error', role: 'alert' });
    form.append(this.error);
    form.append(el('button', { type: 'submit', class: 'big', text: 'Start battle' }));

    const how = el('details', {}, el('summary', { text: 'How to play' }));
    how.append(el('p', { text: 'Take turns aiming and firing. Destroy every enemy unit to win the round. Wind pushes shells sideways; dirt falls when the ground under it is blown away; long falls hurt.' }));
    const keys = [
      ['← / →', 'Aim (hold Shift for fine adjust)'], ['↑ / ↓', 'Power'], ['Space / Enter', 'Fire'],
      ['A / D', 'Drive a rover (uses fuel)'], ['Tab', 'Switch to your next unit'], ['Q / E or 1–9', 'Choose weapon'],
      ['P / Esc', 'Pause, bug report, quit'], ['M', 'Sound on / off'], ['G', 'Graphics: Pixel art / War Games'], ['H', 'Help overlay'],
    ];
    const kt = el('table', { class: 'keys' });
    for (const [k, v] of keys) kt.append(el('tr', {}, el('td', {}, el('kbd', { text: k })), el('td', { text: v })));
    how.append(kt);
    how.append(el('p', { text: 'On a phone or tablet: drag on the game screen to aim (direction = angle, distance from your unit = power), then tap FIRE. The buttons below the screen fine-tune angle and power, drive, switch unit and weapon. Tap one of your units to select it. Pinch with two fingers to zoom in and out and to move around the map.' }));
    const wl = el('table', { class: 'keys' });
    WEAPONS.forEach((w, i) => wl.append(el('tr', {}, el('td', { text: `${i + 1}. ${w.name}` }), el('td', { text: w.desc }))));
    how.append(el('h3', { text: 'Weapons' }), wl);
    form.append(how);

    form.append(el('p', { class: 'foot', text: 'Playtesters: if something breaks, press P (or the II button on phones) → "Bug report" and send the text. Add ?debug=1 to the address for debug tools.' }));

    form.addEventListener('submit', e => {
      e.preventDefault();
      this.start();
    });
    form.addEventListener('click', e => { if (e.target.tagName === 'BUTTON') this.sfx?.ensure(); });
    this.root.append(form);
  }

  drawLogo() {
    const title = 'ARTILLERY DUEL', sc = 4, logo = this.logo;
    logo.width = textWidth(title, sc) + 8;
    logo.height = 7 * sc + 8;
    const lctx = logo.getContext('2d');
    lctx.imageSmoothingEnabled = false;
    const crt = this.style === 'crt';
    drawText(lctx, title, 4, 6, crt ? '#0f4a1c' : '#7a1e14', sc);
    drawText(lctx, title, 2, 2, crt ? '#6dff8f' : '#ffd24a', sc);
  }

  // Called when the style changes from anywhere (menu, G key, pause menu).
  setStyle(style) {
    this.style = style;
    if (this.styleRadios?.[style]) this.styleRadios[style].checked = true;
    if (this.logo) this.drawLogo();
  }

  read() {
    const players = this.rows.map(r => {
      const c = r.shown ? r.control.value : 'off';
      return {
        name: r.name.value.trim() || 'Player',
        color: r.color.value,
        control: c === 'human' || c === 'off' ? c : 'ai',
        level: ['easy', 'normal', 'hard'].includes(c) ? c : 'normal',
        units: Number(r.units.value),
        mobile: Number(r.mobile.value),
      };
    });
    return {
      players,
      rounds: Number(this.f.rounds.value),
      wind: this.f.wind.value,
      walls: this.f.walls.value,
      terrain: this.f.terrain.value,
      theme: this.f.theme.value,
      ammo: this.f.ammo.value,
      turnTime: Number(this.f.turnTime.value),
      seedText: this.f.seedText.value.trim(),
    };
  }

  start() {
    const s = this.read();
    if (s.players.filter(p => p.control !== 'off').length < 2) {
      this.error.textContent = 'At least two players are needed.';
      return;
    }
    this.error.textContent = '';
    this.settings = s;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
    this.onStart(s);
  }

  quick(id) {
    // Preset line-ups (used by ?demo=1).
    const set = (i, control, name) => {
      const r = this.rows[i];
      r.shown = control !== 'off';
      if (r.shown) r.control.value = control;
      if (name) r.name.value = name;
      r.paint();
    };
    const human0 = this.rows[0].control.value === 'human' ? this.rows[0].name.value : 'Player 1';
    if (id === 'ai1') { set(0, 'human', human0); set(1, 'normal', 'CPU Blue'); set(2, 'off'); set(3, 'off'); }
    if (id === 'ai3') { set(0, 'human', human0); set(1, 'easy', 'CPU Blue'); set(2, 'normal', 'CPU Green'); set(3, 'hard', 'CPU Yellow'); }
    if (id === 'hot2') { set(0, 'human', human0); set(1, 'human', 'Player 2'); set(2, 'off'); set(3, 'off'); }
    if (id === 'hot4') { set(0, 'human', human0); set(1, 'human', 'Player 2'); set(2, 'human', 'Player 3'); set(3, 'human', 'Player 4'); }
    if (id === 'watch') { set(0, 'easy', 'CPU Red'); set(1, 'normal', 'CPU Blue'); set(2, 'hard', 'CPU Green'); set(3, 'normal', 'CPU Yellow'); }
    this.start();
  }
}
