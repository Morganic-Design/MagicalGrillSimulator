/* Magical Grill Simulator
   Plain HTML5 canvas game. Works in browsers (portrait + landscape) and inside the Android WebView wrapper.
   Two stations you swipe between: the Grill and the Prep table (cutting board). */
'use strict';
(() => {

// ---------------------------------------------------------------- basics
const FONT = '"sofia-pro","Nunito","Varela Round","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const hyp = Math.hypot;
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const store = {
  get(k, d) { try { const v = localStorage.getItem('mgs_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('mgs_' + k, JSON.stringify(v)); } catch (e) { } }
};

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');

// ---------------------------------------------------------------- assets
const ASSETS = ['bg_spring', 'bg_summer', 'bg_fall', 'bg_winter', 'logo', 'board', 'plate', 'grill', 'grill_lid', 'grill_glow', 'grill_bloom',
  'girl_neutral', 'girl_happy', 'girl_mad', 'girl_embarrassed', 'girl_upset',
  'burger_raw', 'burger_cooking', 'burger_welldone', 'burger_burnt',
  'hotdog_raw', 'hotdog_cooking', 'hotdog_welldone', 'hotdog_burnt',
  'chicken_raw', 'chicken_cooking', 'chicken_welldone', 'chicken_burnt',
  'bun_top', 'bun_bottom', 'bun_hotdog', 'salad_greens', 'salad_tomatoes_1', 'salad_tomatoes_2',
  'salad_onions_1', 'salad_onions_2', 'salad_onions_3', 'salad_onions_4',
  'top_bacon', 'top_cheese', 'top_lettuce', 'top_onion', 'top_pickle', 'top_tomato',
  'egg', 'egg_cracked', 'egg_pan', 'egg_raw', 'egg_cooking', 'egg_overeasy', 'egg_fried', 'egg_burnt',
  'wand_flipper', 'wand_tongs', 'wand_knife', 'wand_grillbrush', 'wand_saucebrush',
  'sauce_ketchup', 'sauce_mustard', 'sauce_mayo', 'sauce_relish', 'sauce_bbq'];
const IMG = {};
// songs in order of tempo; each takes over at its level (index 0 = level 1) and the menu plays the first one
const MUSIC = {
  serenade: { url: 'assets/music_spatula_serenade.mp3', loopStart: 62.136, loopEnd: 155.806, name: 'Spatula Serenade', bpm: 82, short: 'Serenade', from: 0 },
  speedrun: { url: 'assets/music_spatula_speed_run.mp3', loopStart: 77.102, loopEnd: 141.1021, name: 'Spatula Speed Run', bpm: 120, short: 'Speed Run', from: 5 },
  triple: { url: 'assets/music_triple_patty.mp3', loopStart: 43.329, loopEnd: 136.928, name: 'Triple Patty Overload', bpm: 150, short: 'Triple Patty', from: 11 },
  cheeseburger: { url: 'assets/music_double_cheeseburger.mp3', loopStart: 53.708, loopEnd: 130.5088, name: 'Double Cheeseburger Spell', bpm: 150, short: 'Cheeseburger', from: 17 },
  souffle: { url: 'assets/music_great_souffle.mp3', loopStart: 44.907, loopEnd: 147.307, name: 'The Great Souffl\u00e9 Collapse', bpm: 150, short: 'Souffl\u00e9', from: 23 }
};
const PLAYLIST = Object.keys(MUSIC);

function loadAssets(done) {
  let n = 0;
  const fill = document.getElementById('loadfill');
  ASSETS.forEach(name => {
    const im = new Image();
    im.onload = im.onerror = () => {
      n++; if (fill) fill.style.width = (n / ASSETS.length * 100) + '%';
      if (n === ASSETS.length) done();
    };
    im.src = 'assets/' + name + '.webp';
    IMG[name] = im;
  });
}

// ---------------------------------------------------------------- game data
const SEASONS = ['spring', 'summer', 'fall', 'winter'];
const SEASON_NAME = { spring: 'Spring', summer: 'Summer', fall: 'Fall', winter: 'Winter' };
const SAUCES = {
  ketchup: { name: 'Ketchup', col: '#d42a22', dark: '#8e1410', hi: '#f26b5f' },
  mustard: { name: 'Mustard', col: '#f2b705', dark: '#a87b00', hi: '#ffe066' },
  mayo: { name: 'Mayo', col: '#fff6dc', dark: '#cdb27a', hi: '#ffffff' },
  relish: { name: 'Relish', col: '#5f9124', dark: '#355812', hi: '#b6dd5c' },
  bbq: { name: 'BBQ sauce', col: '#5c2412', dark: '#2e0f06', hi: '#9a4a28' }
};
const SAUCE_ORDER = ['ketchup', 'mustard', 'mayo', 'relish', 'bbq'];
const SHAPE_NAME = { heart: 'heart', star: 'star', smiley: 'smiley', swirl: 'swirl', zigzag: 'zigzag', circle: 'circle', wave: 'wave', loops: 'loops' };

// meats: sizes are fractions of grate radius (grill) / plate diameter (plate)
const MEAT = {
  patty: { img: 'burger', sides: 2, rate: 1 / 36, grill: 0.6, plate: 0.56, name: 'Burger patty', hitR: 0.3 },
  hotdog: { img: 'hotdog', sides: 4, quarter: true, rate: 1 / 15, grill: 0.88, plate: 0.8, name: 'Hot dog', vert: true, hitR: 0.21 },
  chicken: { img: 'chicken', sides: 2, rate: 1 / 48, grill: 0.74, plate: 0.6, name: 'Chicken breast', hitR: 0.35 },
  // buns toast on the grill (tinted golden -> dark brown -> black); a grilled cheese is two bottom buns with cheese in the middle
  tbun_bottom: { img: 'bun_bottom', bun: 'bun_bottom', sides: 1, rate: 1 / 10, grill: 0.66, plate: 0.64, name: 'Bottom bun', hitR: 0.32 },
  tbun_top: { img: 'bun_top', bun: 'bun_top', sides: 1, rate: 1 / 10, grill: 0.68, plate: 0.66, name: 'Top bun', hitR: 0.33 },
  tbun_hotdog: { img: 'bun_hotdog', bun: 'bun_hotdog', sides: 1, rate: 1 / 10, grill: 0.9, plate: 0.88, name: 'Hot dog bun', vert: true, hitR: 0.22 },
  gcheese: { img: 'bun_bottom', sandwich: true, sides: 2, rate: 1 / 16, grill: 0.66, plate: 0.62, name: 'Grilled cheese', hitR: 0.32 },
  // eggs fry in the pan; the top sets slowly on its own (over easy: no flip; fried: flip once)
  egg: { img: 'egg', egg: true, sides: 2, rate: 1 / 14, topRate: 0.45, grill: 0.64, plate: 0.62, name: 'Egg', hitR: 0.3 }
};
const isToasty = k => !!(MEAT[k] && (MEAT[k].bun || MEAT[k].sandwich));
const BUN_TOAST = { bun_bottom: 'tbun_bottom', bun_top: 'tbun_top', bun_hotdog: 'tbun_hotdog' };
// shelf ingredients
const ING = {
  patty: { img: 'burger_raw', type: 'meat', name: 'Patty' },
  hotdog: { img: 'hotdog_raw', type: 'meat', name: 'Hot dog' },
  egg: { img: 'egg', type: 'meat', name: 'Egg' },
  skillet: { img: 'egg_pan', type: 'skillet', name: 'Pan' },
  chicken: { img: 'chicken_raw', type: 'meat', name: 'Chicken' },
  plate: { img: 'plate', type: 'plate', name: 'Plate' },
  bun_bottom: { img: 'bun_bottom', type: 'base', dish: 'burger', size: 0.64, name: 'Bottom bun' },
  bun_top: { img: 'bun_top', type: 'cap', size: 0.66, name: 'Top bun' },
  bun_hotdog: { img: 'bun_hotdog', type: 'base', dish: 'hotdog', size: 0.88, vert: true, name: 'Hot dog bun' },
  greens: { img: 'salad_greens', type: 'base', dish: 'salad', size: 0.84, name: 'Salad greens' },
  gcheese: { img: 'bun_bottom', type: 'base', dish: 'grilledcheese', size: 0.62, name: 'Grilled cheese' },   // the finished sandwich is its own base
  cheese: { img: 'top_cheese', type: 'top', size: 0.56, name: 'Cheese' },
  lettuce: { img: 'top_lettuce', type: 'top', size: 0.7, name: 'Lettuce' },
  tomato: { img: 'top_tomato', type: 'top', size: 0.5, name: 'Tomato' },
  onion: { img: 'top_onion', type: 'top', size: 0.5, name: 'Onion' },
  pickle: { img: 'top_pickle', type: 'top', size: 0.52, name: 'Pickle' },
  bacon: { img: 'top_bacon', type: 'top', size: 0.66, name: 'Bacon' },
  s_tomato: { img: 'salad_tomatoes_1', imgs: ['salad_tomatoes_1', 'salad_tomatoes_2'], type: 'top', size: 0.2, name: 'Tomatoes' },
  s_onion: { img: 'salad_onions_1', imgs: ['salad_onions_1', 'salad_onions_3', 'salad_onions_4', 'salad_onions_2'], type: 'top', size: 0.19, name: 'Onions' }
};
const SCREEN_NAME = ['Grill', 'Prep'];
const COOKED = ['cooked0', 'cooked1', 'cooked2'];
const SHELVES = [[...COOKED, 'patty', 'hotdog', 'chicken', 'cheese', 'egg', 'skillet'],
  [...COOKED, 'plate', 'bun_bottom', 'bun_top', 'bun_hotdog', 'cheese', 'lettuce', 'tomato', 'onion', 'pickle', 'bacon']];
const TOOLSETS = [['flipper', 'tongs', 'knife', 'grillbrush', 'saucebrush'], ['tongs', 'flipper', 'knife', 'sauce']];
const TOOL_TIP = {
  flipper: 'Flipper: grab the handle. Rest the head on food and hold to scoop it up. While you hold it, flick up and let go to flip it!',
  tongs: 'Tongs: rest the tips on food and hold to grab it. Grab an end to swing it around, the middle to lift it.',
  knife: 'Knife: move it onto grilled food, then tap the handle to peek inside.',
  grillbrush: 'Grill brush: drag it over the grate to scrub it clean.',
  saucebrush: 'Sauce brush: drag it over food to baste it in BBQ glaze.',
  sauce: 'Draw the sauce shape with your finger. Follow the dotted guide!'
};
const TOOL_TIP_PREP = {
  tongs: 'Tongs: rest the tips on food and hold to pick up that piece (and whatever sits on it).',
  flipper: 'Flipper: rest the head on food and hold to scoop up the whole stack, sauce and all.',
  knife: 'Knife: saw the blade up and down across the chicken. Every stroke is a cut.',
  sauce: TOOL_TIP.sauce
};
const DISH_NAME = { burger: 'Burger', hotdog: 'Hot dog', salad: 'Chicken salad', chickenburger: 'Chicken burger', grilledcheese: 'Grilled cheese', eggsandwich: 'Egg sandwich' };
const DISH_MEAT = { burger: 'patty', hotdog: 'hotdog', salad: 'chicken', chickenburger: 'chicken', grilledcheese: 'gcheese', eggsandwich: 'egg' };
// the chicken burger and egg sandwich are built on the burger's bottom bun
const baseDish = d => d === 'chickenburger' || d === 'eggsandwich' ? 'burger' : d;
const EGG_NAME = { fried: 'Fried egg', overeasy: 'Egg, over easy' };
const isBurgerish = d => d === 'burger' || d === 'chickenburger';

// ---------------------------------------------------------------- state
let W = 0, H = 0, DPR = 1, S = 1, OX = 0, OY = 0, LW = 1080, LH = 1920, PORTRAIT = true;
let L = {};
let scene = 'loading';
const GIRL_NAME = 'Char';
const START_MONEY = 25;
// what each shelf item costs ($)
const COST = { patty: 4, hotdog: 3, chicken: 5, gcheese: 3, egg: 1, skillet: 0, cheese: 1, plate: 0, bun_bottom: 1, bun_top: 1, bun_hotdog: 1, greens: 2, lettuce: 1, tomato: 1, onion: 1, pickle: 1, bacon: 2, s_tomato: 1, s_onion: 1 };
let money = START_MONEY, moneyPulse = 0, starPulse = 0;   // money buys ingredients
let score = 0, best = store.get('best', 0);              // stars earned this run = score
let lives = 3, lifePulse = 0, runOrders = 0, lastFail = '';
let tipsSeen = {}, binPop = 0;
let seasonIdx = 0;
let musicOn = store.get('music', 'chill') !== 'off', musicMode = musicOn ? 'serenade' : 'off';
let screen = 0, camT = 0, pan = 0;   // 0 = grill, 1 = prep
const toolBy = [store.get('toolG', 'flipper'), store.get('toolP', 'tongs')];
let sauceSel = 'ketchup', saucePop = false;
let items = [];            // meats on grill / board
let plate = null;          // current plate
let boardStacks = [];      // food stacks built on the cutting board: shaped like the plate (layers + sauce strokes), without the plate
let order = null, orderNo = 0, ordersServed = store.get('served', 0);
let lostSet = new Set();
let grime = 0, grimeBlobs = [], grimeMarks = [];
const VERSION = 'v0.1.32';   // shown on the title screen; bump with every release (matches android versionName)
let lidOn = false, lidT = 0;
let held = null;           // dragged thing
let gesture = null;        // current pointer gesture
let pointer = { x: -999, y: -999, type: 'mouse', down: false, seen: false };
let particles = [];
let toasts = [];
let girl = { face: 'neutral', until: 0, bubble: '', bubbleUntil: 0, bounce: 0 };
let summary = null;
let time = 0, lastNow = 0, rt = 0, paused = false;
let shapeCache = null, shapeCacheT = 0;
let nextId = 1;
let seenPrepHint = false;
if (!TOOLSETS[0].includes(toolBy[0])) toolBy[0] = 'flipper';
if (!TOOLSETS[1].includes(toolBy[1]) || toolBy[1] === 'sauce') toolBy[1] = 'tongs';
const curTool = () => toolBy[screen];
const camX = () => clamp(camT * LW - pan, -LW * 0.15, LW * 1.15);
const toWorld = p => ({ x: p.x + camX(), y: p.y });

for (let i = 0; i < 16; i++) { const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 0.78; grimeBlobs.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, r: rand(0.09, 0.2) }); }

// ---------------------------------------------------------------- layout
function cellsRow(keys, x, y, w, h, widths) {
  const total = widths ? widths.reduce((a, b) => a + b, 0) : keys.length;
  let cx = x; return keys.map((k, i) => { const cw = w * (widths ? widths[i] : 1) / total; const c = { k, x: cx, y, w: cw, h }; cx += cw; return c; });
}
function gridCells(keys, x, y, w, h, cols) {
  const rows = Math.ceil(keys.length / cols), cw = w / cols, ch = h / rows;
  return keys.map((k, i) => ({ k, x: x + (i % cols) * cw, y: y + Math.floor(i / cols) * ch, w: cw, h: ch }));
}
function layout() {
  try { wandPos = [null, null]; } catch (e) { }
  W = window.innerWidth; H = window.innerHeight;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  PORTRAIT = H >= W;
  if (PORTRAIT) { LW = 1080; LH = Math.round(clamp(1080 * H / W, 1920, 2500)); } else { LH = 1080; LW = Math.round(clamp(1080 * W / H, 1920, 2600)); }
  S = Math.min(W / LW, H / LH); OX = (W - LW * S) / 2; OY = (H - LH * S) / 2;
  L = { fontS: PORTRAIT ? 1 : 0.95 };
  if (PORTRAIT) {
    L.btnMusic = { x: 14, y: 14, w: 150, h: 70 }; L.lives = { x: 176, y: 14, w: 210, h: 70 };
    L.tabs = [{ x: 394, y: 14, w: 214, h: 70, scr: 0 }, { x: 616, y: 14, w: 214, h: 70, scr: 1 }];
    L.score = { x: LW - 14, y: 49 };
    L.ticket = { x: 14, y: 98, w: LW - 28, h: 222, cols: 2 };
    L.shelf = { x: 14, y: 330, w: LW - 28, h: 238 };
    L.tools = { x: 14, y: LH - 124, w: LW - 28, h: 112 };
    L.stage = { x: 0, y: L.shelf.y + L.shelf.h + 8, w: LW, h: L.tools.y - 8 - (L.shelf.y + L.shelf.h + 8) };
    L.girl = { cx: LW - 96, bottom: L.tools.y + 110, h: 700 + Math.max(0, LH - 1920) * 0.4 };
    L.shelfCells = [cellsRow(SHELVES[0], L.shelf.x, L.shelf.y, L.shelf.w, L.shelf.h), gridCells(SHELVES[1], L.shelf.x, L.shelf.y, L.shelf.w, L.shelf.h, 8)];
    L.toolCells = [cellsRow(TOOLSETS[0], L.tools.x, L.tools.y, L.tools.w, L.tools.h),
      cellsRow([...TOOLSETS[1], 'serve'], L.tools.x, L.tools.y, L.tools.w, L.tools.h, [1, 1, 1, 1, 1.9])];
  } else {
    L.btnMusic = { x: 16, y: 12, w: 200, h: 68 }; L.lives = { x: 228, y: 12, w: 210, h: 68 };
    L.tabs = [{ x: LW / 2 - 236, y: 12, w: 228, h: 68, scr: 0 }, { x: LW / 2 + 8, y: 12, w: 228, h: 68, scr: 1 }];
    L.score = { x: LW - 16, y: 46 };
    L.ticket = { x: 16, y: 96, w: 424, h: 478, cols: 1 };
    L.tools = { x: 16, y: 586, w: 424, h: 230 };
    L.shelf = { x: 452, y: 96, w: LW - 452 - 16, h: 150 };
    L.stage = { x: 450, y: 254, w: LW - 450, h: LH - 254 - 8 };
    L.girl = { cx: LW - 128, bottom: LH + 120, h: 780 };
    L.shelfCells = [cellsRow(SHELVES[0], L.shelf.x + L.shelf.w * 0.08, L.shelf.y, L.shelf.w * 0.84, L.shelf.h), cellsRow(SHELVES[1], L.shelf.x, L.shelf.y, L.shelf.w, L.shelf.h)];
    const t = L.tools, hh = (t.h - 10) / 2;
    L.toolCells = [[...cellsRow(TOOLSETS[0].slice(0, 3), t.x, t.y, t.w, hh), ...cellsRow(TOOLSETS[0].slice(3), t.x + t.w / 6, t.y + hh + 10, t.w * 2 / 3, hh)],
      [...cellsRow(TOOLSETS[1], t.x, t.y, t.w, hh), ...cellsRow(['serve'], t.x, t.y + hh + 10, t.w, hh)]];
  }
  const st = L.stage;
  // ---- grill station (screen 0)
  let gw = PORTRAIT ? Math.min(1260, st.h * 1.02 * 900 / 771) : Math.min(st.w * 1.02, st.h * 1.1 * 900 / 771);
  L.grill = { cx: PORTRAIT ? LW / 2 : st.x + (st.w - 200) / 2, cy: st.y + st.h / 2 + (PORTRAIT ? 0 : 6), w: gw };
  { const sz = gw * 0.86, hw = sz * 0.27, hh = Math.max(56, sz * 0.07); L.lidHandle = { x: L.grill.cx - hw, y: L.grill.cy - hh, w: hw * 2, h: hh * 2, world: true }; }   // the handle in the middle of the lid art
  L.grill.R = gw * 0.385; L.grill.h = gw * 771 / 900;
  L.lidBtn = PORTRAIT ? { x: LW - 82, y: st.y + 78, r: 64 } : { x: Math.min(LW - 120, L.grill.cx + gw * 0.5 + 40), y: st.y + 90, r: 62 };
  { const r = PORTRAIT ? 70 : 64, x = PORTRAIT ? 92 : st.x + 86, y = st.y + (PORTRAIT ? 100 : 92);
    L.bins = [{ x, y, r }, { x: x + LW, y, r }]; }
  L.clearBtn = { k: 'clear', world: true, x: LW + st.x + 22, y: st.y + st.h - (PORTRAIT ? 196 : 96), w: PORTRAIT ? 190 : 170, h: PORTRAIT ? 84 : 76 };
  L.arrows = [{ x: LW - 56, y: PORTRAIT ? st.y + st.h * 0.3 : st.y + st.h * 0.3, r: 46, scr: 1, dir: 1 }, { x: LW + 56, y: PORTRAIT ? st.y + st.h * 0.3 : st.y + st.h * 0.3, r: 46, scr: 0, dir: -1 }];
  // ---- prep station (screen 1, world x offset by LW)
  // The board is turned so its handle hangs off the edge of the screen: the work surface (the art's lower 70%) fills the stage.
  const b = L.board = {}, USE = 0.68;
  let A;   // the free work area on the board (world coords)
  if (PORTRAIT) {
    b.h = Math.max((LW * 1.06) / 0.624, (st.h + 30) / USE); b.w = b.h * 0.624; b.rot = Math.PI;   // handle down, off the bottom
    b.cx = LW + LW / 2; b.cy = st.y - 14 + b.h / 2;
    A = { x0: LW + 26, x1: 2 * LW - 26, y0: st.y + 14, y1: Math.min(st.y - 14 + b.h * USE, L.tools.y) - 14 };
  } else {
    b.h = (LW - st.x + 60) / USE; b.w = b.h * 0.624; b.rot = Math.PI / 2;   // handle right, off the edge
    b.cx = LW + st.x - 30 + b.h / 2; b.cy = st.y + st.h / 2;
    A = { x0: LW + st.x + 18, x1: 2 * LW - 18, y0: st.y + 8, y1: LH - 12 };
  }
  L.prepArea = A;
  const aw = A.x1 - A.x0, ah = A.y1 - A.y0;
  L.plate = PORTRAIT ? { cx: (A.x0 + A.x1) / 2, cy: A.y1 - Math.min(aw * 0.6, ah * 0.5) * 0.56, d: Math.min(aw * 0.6, ah * 0.5) }
                     : { cx: A.x0 + aw * 0.6, cy: (A.y0 + A.y1) / 2, d: Math.min(ah * 0.8, aw * 0.42) };
  L.cutSize = L.plate.d * 0.76;
  { const hd = L.plate.d / 2; L.plateArea = { x0: A.x0 + hd, x1: A.x1 - hd, y0: A.y0 + hd, y1: A.y1 - hd }; }
  { const hc = L.cutSize * 0.42; L.boardArea = { x0: A.x0 + hc, x1: A.x1 - hc, y0: A.y0 + hc, y1: A.y1 - hc }; }
  { const hs = L.plate.d * 0.3; L.stackArea = { x0: A.x0 + hs, x1: A.x1 - hs, y0: A.y0 + hs, y1: A.y1 - hs }; }
  // sauce popup above the sauce tool
  const sc = L.toolCells[1].find(c => c.k === 'sauce');
  const pw = 5 * 128, ph = 190;
  L.saucePop = { x: clamp(sc.x + sc.w / 2 - pw / 2, 14, LW - pw - 14), y: sc.y - ph - 14, w: pw, h: ph, cells: [] };
  SAUCE_ORDER.forEach((k, i) => L.saucePop.cells.push({ k, x: L.saucePop.x + i * 128, y: L.saucePop.y, w: 128, h: ph }));
  shapeCache = null;
}

// ---------------------------------------------------------------- audio
const AC = window.AudioContext || window.webkitAudioContext;
let musicRaw = {}, musicDecoding = {};
let actx = null, master, musicGain, sfxGain, noiseBuf, sizzleGain, squeezeGain, musicSrc = null, musicBufs = {}, musicPlaying = null;
function initAudio() {
  if (actx || !AC) { if (actx && actx.state === 'suspended') actx.resume(); return; }
  try {
    actx = new AC();
    master = actx.createGain(); master.gain.value = 0.9; master.connect(actx.destination);
    musicGain = actx.createGain(); musicGain.gain.value = 0.5; musicGain.connect(master);
    sfxGain = actx.createGain(); sfxGain.gain.value = 0.8; sfxGain.connect(master);
    noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // looping sizzle + squeeze beds
    const mk = (freq, q) => {
      const s = actx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = actx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      const g = actx.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(sfxGain); s.start(); return g;
    };
    sizzleGain = mk(4200, 0.7);
    squeezeGain = mk(900, 2.5);
    // music: fetched normally; when the page is opened straight from a folder (file://) fetch is blocked,
    // so the browser build also ships js/music-data.js with the tracks embedded
    const embedded = k => { const d = window.MGS_MUSIC_DATA && window.MGS_MUSIC_DATA[k]; if (!d) return Promise.reject(); const bin = atob(d), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return Promise.resolve(a.buffer); };
    // keep every song's (small) MP3 bytes, but only decode the song that's playing and the next one, to save memory
    PLAYLIST.forEach(k => {
      const get = (window.MGS_MUSIC_DATA && window.MGS_MUSIC_DATA[k]) ? embedded(k) : fetch(MUSIC[k].url).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).catch(() => embedded(k));
      get.then(b => { musicRaw[k] = b; }).catch(() => { });
    });
  } catch (e) { actx = null; }
}
function wantTrack() {
  if (scene !== 'play' || !order) return PLAYLIST[0];
  let k = PLAYLIST[0]; for (const t of PLAYLIST) if (order.level >= MUSIC[t].from) k = t; return k;
}
// the music slowly speeds up through each song (up to +8%) before the next, faster song takes over; the last keeps creeping up to +15%
function wantRate(k) {
  if (scene !== 'play' || !order) return 1;
  const i = PLAYLIST.indexOf(k), from = MUSIC[k].from, next = PLAYLIST[i + 1];
  if (next) return 1 + 0.08 * clamp((order.level - from) / Math.max(1, MUSIC[next].from - from));
  return 1 + Math.min(0.15, (order.level - from) * 0.01);
}
function stopMusic(fade = 0) {
  if (!musicSrc) return;
  const src = musicSrc, g = src._gain; musicSrc = null; musicPlaying = null;
  if (fade && g && actx) { const t = actx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); try { src.stop(t + fade + 0.05); } catch (e) { } }
  else { try { src.stop(); } catch (e) { } }
}
function ensureMusic(k) {
  if (!k || musicBufs[k] || musicDecoding[k] || !musicRaw[k] || !actx) return;
  musicDecoding[k] = true;
  actx.decodeAudioData(musicRaw[k].slice(0)).then(buf => { musicBufs[k] = buf; musicDecoding[k] = false; }).catch(() => { musicDecoding[k] = false; });
}
function updateMusic() {
  if (!actx || !musicOn || actx.state !== 'running') return;
  const want = wantTrack(), next = PLAYLIST[PLAYLIST.indexOf(want) + 1];
  ensureMusic(want); ensureMusic(next);
  for (const k in musicBufs) if (k !== want && k !== next && k !== musicPlaying && k !== PLAYLIST[0]) delete musicBufs[k];   // free songs we're done with
  if (musicPlaying !== want && musicBufs[want]) { const was = musicPlaying; musicMode = want; playMusic(was ? 2.5 : 0); if (was && scene === 'play') toast('\u266a Now playing: ' + MUSIC[want].name, 2.6); }
  else if (musicSrc && musicPlaying === want) {
    const r = wantRate(want); if (Math.abs(musicSrc.playbackRate.value - r) > 0.002) musicSrc.playbackRate.setTargetAtTime(r, actx.currentTime, 2);
  }
}
// fade > 0 crossfades from the song that's playing into the new one
function playMusic(fade = 0) {
  if (!actx) return;
  stopMusic(fade);
  const m = MUSIC[musicMode], buf = musicBufs[musicMode];
  if (!m || !buf) return;
  const s = actx.createBufferSource(); s.buffer = buf; s.loop = true;
  s.loopStart = m.loopStart; s.loopEnd = Math.min(m.loopEnd, buf.duration);
  s.playbackRate.value = wantRate(musicMode);
  const g = actx.createGain(); s.connect(g); g.connect(musicGain); s._gain = g;
  if (fade) { const t = actx.currentTime; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + fade); }
  s.start(); musicSrc = s; musicPlaying = musicMode;
}
function tone(f, dur, type = 'sine', vol = 0.2, f2 = null, delay = 0) {
  if (!actx) return; const t0 = actx.currentTime + delay;
  const o = actx.createOscillator(), g = actx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(sfxGain); o.start(t0); o.stop(t0 + dur + 0.05);
}
function noise(dur, freq, vol = 0.2, q = 1, type = 'bandpass', freq2 = null) {
  if (!actx) return; const t0 = actx.currentTime;
  const s = actx.createBufferSource(); s.buffer = noiseBuf;
  const f = actx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
  if (freq2) f.frequency.exponentialRampToValueAtTime(freq2, t0 + dur);
  const g = actx.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(f); f.connect(g); g.connect(sfxGain); s.start(t0, rand(0, 1)); s.stop(t0 + dur + 0.05);
}
const SFX = {
  pop() { tone(520, 0.1, 'sine', 0.25, 880); },
  squish() { tone(240, 0.14, 'triangle', 0.25, 110); noise(0.1, 700, 0.15, 1); },
  flip() { noise(0.22, 600, 0.25, 1.2, 'bandpass', 2600); tone(330, 0.12, 'sine', 0.08, 660); },
  chime() { tone(1046, 0.25, 'triangle', 0.14); tone(1568, 0.35, 'triangle', 0.12, null, 0.07); },
  star() { tone(1318, 0.12, 'sine', 0.1, 1760); },
  chop() { noise(0.06, 3500, 0.35, 1, 'highpass'); tone(180, 0.06, 'square', 0.08, 90); },
  scrub() { noise(0.09, 2500, 0.12, 0.6); },
  lid() { tone(170, 0.18, 'square', 0.07, 120); noise(0.12, 1500, 0.15, 1); },
  sad() { tone(392, 0.25, 'sawtooth', 0.06); tone(330, 0.25, 'sawtooth', 0.06, null, 0.22); tone(262, 0.45, 'sawtooth', 0.06, 240, 0.44); },
  yay() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'triangle', 0.13, null, i * 0.08)); },
  fall() { tone(600, 0.4, 'sine', 0.12, 150); },
  click() { tone(900, 0.05, 'square', 0.05); },
  wand() { [1568, 2093, 2637].forEach((f, i) => tone(f, 0.15, 'sine', 0.06, null, i * 0.04)); }
};

// ---------------------------------------------------------------- helpers: drawing
function setLogical() { ctx.setTransform(DPR * S, 0, 0, DPR * S, DPR * OX, DPR * OY); }
function drawImg(img, x, y, size, rot = 0, alpha = 1, sx = 1, sy = 1) {
  if (!img || !img.width) return;
  const k = size / Math.max(img.width, img.height);
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  if (alpha !== 1) ctx.globalAlpha *= alpha;
  ctx.drawImage(img, -img.width * k / 2, -img.height * k / 2, img.width * k, img.height * k);
  ctx.restore();
}
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function font(px, w = 800) { return `${w} ${Math.round(px * (L.fontS || 1))}px ${FONT}`; }
function text(t, x, y, px, col = '#7a2349', align = 'center', w = 800, outline = null, ow = 6) {
  ctx.font = font(px, w); ctx.textAlign = align; ctx.textBaseline = 'middle';
  if (outline) { ctx.lineJoin = 'round'; ctx.lineWidth = ow; ctx.strokeStyle = outline; ctx.strokeText(t, x, y); }
  ctx.fillStyle = col; ctx.fillText(t, x, y);
}
function fitText(t, maxW, px, w = 800) { ctx.font = font(px, w); let p = px; while (p > 18 && ctx.measureText(t).width > maxW) { p -= 2; ctx.font = font(p, w); } return p; }
function coin(x, y, r) {
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fillStyle = '#ffd54a'; ctx.fill(); ctx.lineWidth = Math.max(2, r * 0.18); ctx.strokeStyle = '#c98a00'; ctx.stroke();
  ctx.font = font(r * 1.35, 900); ctx.fillStyle = '#a86a00'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', x, y + r * 0.06); ctx.restore();
}
function starPath(x, y, r, r2 = 0.45) { ctx.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * r2 : r; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); } ctx.closePath(); }
function button(r, label, opts = {}) {
  const pressed = gesture && gesture.btn === r;
  ctx.save();
  ctx.shadowColor = 'rgba(122,35,73,0.25)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = pressed ? 2 : 6;
  rr(r.x, r.y + (pressed ? 4 : 0), r.w, r.h, Math.min(28, r.h / 2));
  const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, opts.c1 || '#fff4f8'); g.addColorStop(1, opts.c2 || '#ffd1e3');
  ctx.fillStyle = g; ctx.fill(); ctx.shadowColor = 'transparent';
  ctx.lineWidth = 5; ctx.strokeStyle = opts.border || '#e7739f'; ctx.stroke();
  ctx.restore();
  if (label) { const px = fitText(label, r.w - 24, opts.px || 36); text(label, r.x + r.w / 2, r.y + r.h / 2 + (pressed ? 4 : 0) + (opts.dy || 0), px, opts.col || '#8b2c55'); }
}
const inRect = (p, r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

// tinted copy of an image (for BBQ glaze / melted cheese)
const tintCv = document.createElement('canvas'), tintCtx = tintCv.getContext('2d');
function drawTinted(img, x, y, size, rot, color, amt, alpha = 1) {
  if (!img || !img.width) return;
  const k = size / Math.max(img.width, img.height); const w = Math.ceil(img.width * k), h = Math.ceil(img.height * k);
  if (tintCv.width < w || tintCv.height < h) { tintCv.width = Math.max(w, tintCv.width); tintCv.height = Math.max(h, tintCv.height); }
  tintCtx.clearRect(0, 0, tintCv.width, tintCv.height);
  tintCtx.globalCompositeOperation = 'source-over'; tintCtx.drawImage(img, 0, 0, w, h);
  tintCtx.globalCompositeOperation = 'source-atop'; tintCtx.fillStyle = color; tintCtx.globalAlpha = amt; tintCtx.fillRect(0, 0, w, h); tintCtx.globalAlpha = 1;
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.globalAlpha *= alpha;
  ctx.drawImage(tintCv, 0, 0, w, h, -w / 2, -h / 2, w, h); ctx.restore();
}

// ---------------------------------------------------------------- cooking model
// side value: 0 raw ... ~1 perfectly cooked ... >1.4 burnt
const PERFECT_LO = 0.88, PERFECT_HI = 1.5, BURNT = 1.8;
function stageOf(v) { return v >= BURNT ? 'burnt' : v >= PERFECT_LO ? 'welldone' : v >= 0.5 ? 'cooking' : 'raw'; }
function blendStages(v) {
  // returns [baseStage, overStage, overAlpha]; lingers at well done from ~0.92 to 1.5
  if (v < 0.22) return ['raw', null, 0];
  if (v < 0.55) return ['raw', 'cooking', (v - 0.22) / 0.33];
  if (v < 0.75) return ['cooking', null, 0];
  if (v < 0.92) return ['cooking', 'welldone', (v - 0.75) / 0.17];
  if (v < PERFECT_HI) return ['welldone', null, 0];
  if (v < BURNT) return ['welldone', 'burnt', (v - PERFECT_HI) / (BURNT - PERFECT_HI)];
  return ['burnt', null, 0];
}
function upSide(it) { const n = it.sides.length; return n === 1 ? 0 : n === 4 ? (it.down + 2) % 4 : 1 - it.down; }
// hot dogs: the side on the grill is set by which way it's turned (each quarter turn = a new side)
function quarterDown(it) { return ((Math.round(it.rot / (Math.PI / 2)) % 4) + 4) % 4; }
function upVal(it) { return it.sides[upSide(it)]; }
// you see the side facing up; the side on the grill shows through steam, sparkles and smoke
function visVal(it) {
  if (MEAT[it.kind].quarter) { const avg = minSide(it), mx = maxSide(it); return mx > PERFECT_HI ? Math.max(avg, mx) : avg; }   // looks raw until it's cooked all round; chars if a side overcooks
  return it.sides[upSide(it)];
}
// hot dogs are judged on their overall doneness (the average of their 4 sides), so a missed side can be caught up
function recalcGrime() { grime = clamp(grimeMarks.reduce((a, m) => a + m.a, 0) * 0.02); }
// the grill art's 16 vertical bars (x in grill units: art px 148.5 + 40.2·i, centre 450, R = 346.5 art px)
const GRILL_BARS = Array.from({ length: 16 }, (_, i) => (148.5 + 40.2 * i - 450) / 346.5);
const nearestBar = x => GRILL_BARS.reduce((b, v) => Math.abs(v - x) < Math.abs(b - x) ? v : b, GRILL_BARS[0]);
function addGrimeMark(it, burnt) {
  const r = MEAT[it.kind].hitR * 0.75, a = rand(0, TAU), d = Math.sqrt(Math.random()) * r;
  // gunk builds up along the grill bar under the food, running down the bar
  grimeMarks.push({ x: nearestBar(it.x + Math.cos(a) * d), y: it.y + Math.sin(a) * d, a: burnt ? rand(0.8, 1) : rand(0.45, 0.8), ang: Math.PI / 2, len: rand(0.08, 0.2), bend: 0, src: it.id, t: time });
  if (grimeMarks.length > 160) grimeMarks.shift();
  recalcGrime();
}
// each gunk mark is a few lumps of charred crust stuck along its bar; shapes are made once so they don't flicker
function gunkShape(m) {
  if (m.lumps) return m.lumps;
  const bw = 0.03, n = 3 + Math.floor(m.len * 30), lumps = [], crumbs = [];
  for (let i = 0; i < n; i++) {
    const t = (i / Math.max(1, n - 1) - 0.5) * m.len + rand(-0.006, 0.006), rx = bw * rand(0.5, 0.82), ry = m.len / n * rand(0.7, 1.15);
    const pts = []; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + rand(-0.25, 0.25), j = rand(0.72, 1.15); pts.push([Math.cos(a) * rx * j, Math.sin(a) * ry * j]); }
    lumps.push({ y: t, x: rand(-0.004, 0.004), pts, char: Math.random() < 0.6, cr: rand(0.35, 0.6), hi: rand(0, 1) });
  }
  for (let i = 0; i < Math.floor(rand(1, 4)); i++) crumbs.push({ x: rand(0.022, 0.036) * (Math.random() < 0.5 ? -1 : 1), y: rand(-0.5, 0.5) * m.len, r: rand(0.003, 0.006) });
  return (m.lumps = { lumps, crumbs });
}
let gunkCache = null, gunkKey = '';
function drawGunk(g) {
  let key = grimeMarks.length + ':' + g.R.toFixed(1); for (const m of grimeMarks) key += ',' + Math.round(m.a * 50);
  const R = g.R, size = Math.ceil(R * 2.1);
  if (!gunkCache || key !== gunkKey) {
    gunkKey = key; gunkCache = gunkCache && gunkCache.width === size ? gunkCache : document.createElement('canvas'); gunkCache.width = gunkCache.height = size;
    const c = gunkCache.getContext('2d'); c.clearRect(0, 0, size, size);
    c.save(); c.translate(size / 2, size / 2); c.scale(R, R); c.beginPath(); c.arc(0, 0, 0.98, 0, TAU); c.clip();
    const poly = (L, sx, sy, k = 1) => { c.beginPath(); L.pts.forEach(([px, py], i) => (i ? c.lineTo : c.moveTo).call(c, sx + px * k, sy + py * k)); c.closePath(); };
    for (const m of grimeMarks) {
      const sh = gunkShape(m), a = clamp(m.a * 1.1);
      for (const L of sh.lumps) {   // crusty base, a touch wider than the bar
        poly(L, m.x + L.x, m.y + L.y); c.fillStyle = `rgba(44,24,12,${0.92 * a})`; c.fill();
        c.lineWidth = 0.0035; c.strokeStyle = `rgba(20,10,5,${0.9 * a})`; c.stroke();
      }
      for (const L of sh.lumps) {   // crispy amber edge catching the light (upper left)
        poly(L, m.x + L.x - 0.003, m.y + L.y - 0.003, 0.8); c.fillStyle = `rgba(150,86,38,${(0.35 + 0.3 * L.hi) * a})`; c.fill();
        poly(L, m.x + L.x + 0.0015, m.y + L.y + 0.0015, 0.75); c.fillStyle = `rgba(52,28,14,${0.95 * a})`; c.fill();
        if (L.char) { poly(L, m.x + L.x + 0.001, m.y + L.y + 0.002, L.cr); c.fillStyle = `rgba(10,5,3,${0.95 * a})`; c.fill(); }   // burnt-black char spot
      }
      for (const q of sh.crumbs) { c.beginPath(); c.arc(m.x + q.x, m.y + q.y, q.r, 0, TAU); c.fillStyle = `rgba(30,16,8,${a})`; c.fill(); }
    }
    c.restore();
  }
  ctx.drawImage(gunkCache, g.cx - size / 2, g.cy - size / 2);
}
function grimeNear(x, y, r) { let s = 0; for (const m of grimeMarks) if (hyp(m.x - x, m.y - y) < r) s += m.a; return s; }
// gunk that food sticks to: what was already under it when it was put down (its own fresh gunk doesn't count)
function stickyGunkUnder(it) {
  const r = MEAT[it.kind].hitR; let s = 0;
  for (const m of grimeMarks) if (hyp(m.x - it.x, m.y - it.y) < r && !(m.src === it.id && m.t >= (it.landed || 0))) s += m.a;
  return s;
}
const landOnGrill = it => { it.landed = time; };
let skillet = null;                        // { x, y, rot }: the pan's bowl centre on the grill (grill units) and which way its handle points
const SK = { h: 1.16, bowl: 0.39, floor: 0.364, off: 0.177 };   // the egg (0.64 grill radii, a bottom bun's size) fills the pan to its rim, like a ring mould   // art height, bowl radius, floor radius (grill radii): one egg fills the pan
function inSkillet(q, r = SK.bowl) { return !!skillet && hyp(q.x - skillet.x, q.y - skillet.y) < r; }
function panEggs() { return items.filter(i => i.inPan && i.st === 'grill'); }
function clampSkillet(q) { const d = hyp(q.x, q.y), k = d > 0.42 ? 0.42 / d : 1; return { x: q.x * k, y: q.y * k }; }
function skilletHandleHit(w) {
  if (!skillet) return false; const c = grillToL(skillet.x, skillet.y), R = L.grill.R, r = skillet.rot || 0, dx = w.x - c.x, dy = w.y - c.y;
  const lx = dx * Math.cos(r) + dy * Math.sin(r), ly = -dx * Math.sin(r) + dy * Math.cos(r);   // in the pan's own frame (handle pointing down)
  return Math.abs(lx) < R * 0.12 && ly > R * 0.3 && ly < R * 0.74;
}
function placeInPan(it) {   // the egg fills the pan
  it.x = skillet.x; it.y = skillet.y; it.inPan = true; it.ring = true; it.st = 'grill'; landOnGrill(it);
}
function drawPanAt(x, y, r, shadow = true) {   // x, y = bowl centre; the handle points along r (0 = down)
  const R = L.grill.R, h = SK.h * R;
  if (shadow) { ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x + 8, y + 14, SK.bowl * R, SK.bowl * R * 0.96, 0, 0, TAU); ctx.fill(); ctx.restore(); }
  drawImg(IMG.egg_pan, x - Math.sin(r) * h * SK.off, y + Math.cos(r) * h * SK.off, h, r);
}
function drawSkillet() { if (!skillet) return; const c = grillToL(skillet.x, skillet.y); drawPanAt(c.x, c.y, skillet.rot || 0); }
function minSide(it) { return MEAT[it.kind].quarter ? it.sides.reduce((a, b) => a + b, 0) / it.sides.length : Math.min(...it.sides); }
function maxSide(it) { return Math.max(...it.sides); }
function newMeat(kind) {
  return { id: nextId++, kind, sides: new Array(MEAT[kind].sides).fill(0), down: 0, glaze: 0, glazeStars: 0, cheese: null, x: 0, y: 0, rot: rand(-0.4, 0.4), st: 'grill', anim: null, sliced: false, cuts: [], burnt: [], stuckWarn: 0 };
}

// how toasted a bun looks: golden -> dark brown -> black
function toastTint(v) {
  if (v < PERFECT_LO) return ['#c9741e', 0.5 * v / PERFECT_LO];
  if (v <= PERFECT_HI) return ['#7a3d10', 0.5 + 0.12 * (v - PERFECT_LO) / (PERFECT_HI - PERFECT_LO)];
  return ['#1a0c04', 0.62 + 0.3 * clamp((v - PERFECT_HI) / (BURNT - PERFECT_HI))];
}
function eggVal(it) { return (it.sides[0] + it.sides[1]) / 2; }
function eggBlend(v) {
  if (v < 0.3) return ['raw', null, 0];
  if (v < 0.55) return ['raw', 'cooking', (v - 0.3) / 0.25];
  if (v < 0.65) return ['cooking', 'overeasy', (v - 0.55) / 0.1];
  if (v < 0.9) return ['overeasy', null, 0];
  if (v < 1.0) return ['overeasy', 'fried', (v - 0.9) / 0.1];
  if (v < PERFECT_HI) return ['fried', null, 0];
  if (v < BURNT) return ['fried', 'burnt', (v - PERFECT_HI) / (BURNT - PERFECT_HI)];
  return ['burnt', null, 0];
}
function itemImg(it) { const m = MEAT[it.kind]; return m.egg ? IMG['egg_' + eggBlend(Math.max(eggVal(it), maxSide(it) >= BURNT ? BURNT : 0))[0]] : isToasty(it.kind) ? IMG[m.img] : IMG[m.img + '_' + stageOf(upVal(it))]; }
function sandwichMelt(it) { return clamp((it.sides[0] + it.sides[1]) / 2 / PERFECT_LO); }
function drawToasty(it, m, size, r, alpha) {
  if (m.sandwich && !it.built) {   // still being built on the board: bun (cut side up), cheese, bacon
    drawImg(IMG.bun_bottom, 0, 0, size, r, alpha);
    if (it.cheeseIn) drawTinted(IMG.top_cheese, size * 0.02, -size * 0.02, size * (0.86 + sandwichMelt(it) * 0.08), r + 0.35, '#ff9d00', sandwichMelt(it) * 0.25, alpha);
    if (it.bacon) drawImg(IMG.top_bacon, -size * 0.03, size * 0.03, size * 0.92, r - 0.5, alpha);
    return;
  }
  if (m.sandwich) {   // cheese (and bacon) peeking out, melting as it grills
    const melt = sandwichMelt(it);
    if (it.bacon) drawImg(IMG.top_bacon, size * 0.05, size * 0.02, size * 0.9, r - 0.5, alpha);
    drawTinted(IMG.top_cheese, 0, 0, size * (0.8 + melt * 0.12), r + 0.35, '#ff9d00', melt * 0.3, alpha);
  }
  const v = m.sides === 1 ? it.sides[0] : visVal(it), [col, a] = toastTint(v);
  drawTinted(IMG[m.img], 0, 0, size, r, col, a, alpha);
}
function drawMeat(it, x, y, size, rot = 0, alpha = 1) {
  const m = MEAT[it.kind];
  let sy = 1, lift = 0;
  if (it.anim) { const t = clamp(it.anim.t / it.anim.dur); if (it.anim.type === 'flip') { sy = Math.max(0.08, Math.abs(Math.cos(t * Math.PI))); lift = -Math.sin(t * Math.PI) * size * 0.35; } else if (it.anim.type === 'roll') { sy = 1 - Math.sin(t * Math.PI) * 0.35; } }
  const r = rot + (m.vert ? Math.PI / 2 : 0);
  if (m.egg) {
    const [a, b, t] = eggBlend(Math.max(eggVal(it), maxSide(it) >= BURNT ? BURNT : 0));
    ctx.save(); ctx.translate(x, y + lift); ctx.scale(1, sy);
    const es = it.ring ? size * 1.16 : size;   // cooked in the pan: a perfect round, like a ring-mould egg
    if (it.ring) { ctx.beginPath(); ctx.arc(0, 0, size * 0.5, 0, TAU); ctx.clip(); }
    drawImg(IMG['egg_' + a], 0, 0, es, r, alpha); if (b) drawImg(IMG['egg_' + b], 0, 0, es, r, alpha * t);
    ctx.restore(); return;
  }
  if (isToasty(it.kind)) {
    ctx.save(); ctx.translate(x, y + lift); ctx.scale(1, sy);
    if (it.st !== 'held') { ctx.save(); ctx.globalAlpha = 0.18 * alpha; ctx.fillStyle = '#000'; ctx.beginPath(); if (m.vert) ctx.ellipse(4, 8, size * 0.5, size * 0.14, rot, 0, TAU); else ctx.ellipse(4, 8, size * 0.47, size * 0.44, rot, 0, TAU); ctx.fill(); ctx.restore(); }
    drawToasty(it, m, size, r, alpha); ctx.restore(); return;
  }
  const [a, b, t] = blendStages(visVal(it));
  if (it.kind === 'chicken' && (it.sliced || it.cuts.length)) { drawChickenSliced(it, x, y + lift, size, rot, alpha); return; }
  const imA = IMG[m.img + '_' + a], imB = b ? IMG[m.img + '_' + b] : null;
  ctx.save(); ctx.translate(x, y + lift); ctx.scale(1, sy);
  // soft shadow
  if (it.st !== 'held') { ctx.save(); ctx.globalAlpha = 0.18 * alpha; ctx.fillStyle = '#000'; ctx.beginPath(); if (m.vert) ctx.ellipse(4, 8, size * 0.5, size * 0.12, rot, 0, TAU); else ctx.ellipse(4, 8, size * 0.47, size * 0.44, rot, 0, TAU); ctx.fill(); ctx.restore(); }
  if (it.glaze > 0.02) {
    drawTinted(imA, 0, 0, size, r, '#5a1d08', it.glaze * 0.45, alpha);
    if (imB) drawTinted(imB, 0, 0, size, r, '#5a1d08', it.glaze * 0.45, alpha * t);
  } else {
    drawImg(imA, 0, 0, size, r, alpha);
    if (imB) drawImg(imB, 0, 0, size, r, alpha * t);
  }
  if (it.cheese) {
    const c = it.cheese, melt = c.melt;
    const cs = size * 1.0 * (1 + melt * 0.1);
    drawTinted(IMG.top_cheese, c.dx * size, c.dy * size, cs, c.rot, '#ff9d00', melt * 0.25, alpha * (0.95 - melt * 0.08));
  }
  ctx.restore();
}
function drawChickenSliced(it, x, y, size, rot, alpha = 1) {
  const img = IMG['chicken_' + blendStages(visVal(it))[0]]; if (!img || !img.width) return;
  const k = size / Math.max(img.width, img.height), w = img.width * k, h = img.height * k;
  const cuts = [-0.5, ...it.cuts.slice().sort((a, b) => a - b), 0.5];
  const gap = it.sliced ? size * 0.035 : 0;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha *= alpha;
  for (let i = 0; i < cuts.length - 1; i++) {
    const x0 = cuts[i] * w, x1 = cuts[i + 1] * w, off = (i - (cuts.length - 2) / 2) * gap;
    ctx.save(); ctx.beginPath(); ctx.rect(x0 + off - 0.5, -h, x1 - x0 + 1, h * 2); ctx.clip();
    ctx.drawImage(img, -w / 2 + off, -h / 2, w, h); ctx.restore();
  }
  if (!it.sliced) { ctx.strokeStyle = 'rgba(90,40,20,0.7)'; ctx.lineWidth = 3; it.cuts.forEach(c => { ctx.beginPath(); ctx.moveTo(c * w, -h * 0.42); ctx.lineTo(c * w, h * 0.42); ctx.stroke(); }); }
  ctx.restore();
}


// ---------------------------------------------------------------- stations: world coordinates (prep screen sits at x + LW)
// ---------------------------------------------------------------- food stacks (the plate, and stacks built on the board)
// A board stack is shaped like the plate ({ layers, strokes, ox, oy }) with stack: true, so all the plating code works on it:
// withStack() points the plating code at it for a moment.
function withStack(s, fn) { const keep = plate; plate = s; try { return fn(); } finally { plate = keep; } }
function newStack(w) { const P = L.plate; return { layers: [], strokes: [], x: 0, alpha: 1, leaving: false, placed: true, stack: true, ox: (w.x - P.cx) / P.d, oy: (w.y - P.cy) / P.d }; }
function stackFood(s) { return s.layers.filter(l => !l.garnish); }
function closedStack(s) { return stackFood(s).some(l => l.cap || l.k === 'bun_top'); }   // has its lid: locked
function isBaseLayer(l) { return !l.garnish && !l.cap && !!ING[l.k] && ING[l.k].type === 'base'; }
function layerHit(s, w, l) { const c = withStack(s, () => plateToL(l.x, l.y)); return hyp(w.x - c.x, w.y - c.y) < Math.max(0.16, l.size * 0.45) * L.plate.d; }
// the stack (a board stack, or the plate) under a point
function stackAt(w) {
  for (let i = boardStacks.length - 1; i >= 0; i--) { const s = boardStacks[i]; if (stackFood(s).some(l => layerHit(s, w, l))) return s; }
  if (plate && plate.placed && !plate.leaving && !plate.lifted && inPlate(w)) return plate;
  return null;
}
// what the Tongs or Flipper would pick up at a point on the Prep table: a piece of food in a stack, or the plate itself
function pickAt(w) {
  const list = [...boardStacks].reverse(); if (plate && plate.placed && !plate.leaving && !plate.lifted) list.push(plate);
  for (const s of list) {
    for (let i = s.layers.length - 1; i >= 0; i--) {
      const l = s.layers[i]; if (l.garnish || !layerHit(s, w, l)) continue;
      if (s === plate && isBaseLayer(l) && ING[l.k].dish === 'salad') return plate;   // grabbing the greens lifts the plate with the salad
      return l;
    }
    if (s === plate && inPlate(w) && !stackFood(plate).length) return plate;   // an empty plate
  }
  return null;
}
function stackOf(l) { return boardStacks.find(s => s.layers.includes(l)) || (plate && plate.layers.includes(l) ? plate : null); }
// lift food off a stack. The Flipper slides under and lifts the whole stack (with its sauce);
// the Tongs pick the piece they grab and whatever sits on it (the bottom piece = the whole stack). Salad toppings come off one at a time.
function liftFromStack(l, W, tool) {
  const s = stackOf(l); if (!s) return;
  const food = stackFood(s), salad = withStack(s, () => plateDish()) === 'salad';
  if (salad && tool === 'flipper') { if (s === plate) liftPlate(W); return; }   // scooping a salad lifts the plate
  let take;
  if (isBaseLayer(l) || tool === 'flipper' || closedStack(s)) take = s.layers.filter(x => !x.garnish || x.onFood);   // a closed sandwich moves as one (with garnish sitting on it)
  else if (salad) take = [l];
  else { const i = s.layers.indexOf(l); take = s.layers.slice(i).filter(x => !x.garnish && (x === l || hyp(x.x - l.x, x.y - l.y) < (x.size + l.size) * 0.5)); }
  const whole = food.every(x => take.includes(x));
  const o = { st: 'stack', s, layers: s.layers.slice(), strokes: s.strokes.slice(), wasIn: boardStacks.includes(s),
    pos: take.map(x => [x.x, x.y]), after: s.strokes.map(k => k.after), pts: whole ? s.strokes.map(k => k.pts.map(q => q.slice())) : null };
  const strokes = whole ? s.strokes.slice() : [];
  // the sauce comes too: its draw order is counted in the lifted layers
  strokes.forEach(k => { k.after = s.layers.slice(0, k.after).filter(x => take.includes(x)).length; });
  s.layers = s.layers.filter(x => !take.includes(x));
  if (whole) s.strokes = []; else s.strokes.forEach(k => { k.after = Math.min(k.after, s.layers.length); });
  if (s.stack && !s.layers.length) boardStacks = boardStacks.filter(x => x !== s);
  const ax = l.x, ay = l.y;   // carried relative to the piece you grabbed
  take.forEach(x => { x.x -= ax; x.y -= ay; });
  strokes.forEach(k => k.pts.forEach(q => { q[0] -= ax; q[1] -= ay; }));
  const sc = toScr(W);
  held = { src: 'stack', stack: { layers: take, strokes }, origin: o, tool: true, x: sc.x, y: sc.y };
  shapeCache = null; SFX.pop();
}
function restoreStack(h) {
  const o = h.origin, st = h.stack;
  st.layers.forEach((x, i) => { x.x = o.pos[i][0]; x.y = o.pos[i][1]; });
  if (o.pts) st.strokes.forEach((k, i) => { k.pts = o.pts[i]; });
  o.s.layers = o.layers; o.s.strokes = o.strokes; o.s.strokes.forEach((k, i) => { k.after = o.after[i]; });
  if (o.wasIn && !boardStacks.includes(o.s)) boardStacks.push(o.s);
  shapeCache = null;
}
function liftPlate(W) {
  const sc = toScr(W);
  held = { src: 'plate', plateHeld: true, origin: { ox: plate.ox, oy: plate.oy }, tool: true, x: sc.x, y: sc.y };
  plate.lifted = true; SFX.pop();
}
// put a carried stack (or the carried plate) back where it came from
function returnHeld() {
  if (!held) return;
  if (held.stack) restoreStack(held);
  if (held.plateHeld && plate) { plate.ox = held.origin.ox; plate.oy = held.origin.oy; plate.lifted = false; }
  held = null;
}
// put carried food onto a stack (the plate, or one on the board) at w
function mergeStack(st, tgt, w) {
  const hasBase = st.layers.some(isBaseLayer), tf = stackFood(tgt);
  if (hasBase && tf.some(isBaseLayer)) { toast(tgt === plate ? 'There’s already food on this plate.' : 'There’s already food there.', 2); return false; }
  if (!hasBase && !tf.length && tgt === plate) { toast('Put a bun or the greens on the plate first!', 2); return false; }
  if (!hasBase && closedStack(tgt)) {
    if (st.layers.some(l => l.item || BUN_TOAST[l.k] || l.cap)) { toast('That sandwich is already closed!', 1.8); return false; }
    st.layers.forEach(l => { l.garnish = true; l.onFood = true; l.size = Math.min(l.size * 0.75, 0.24); });
    popText('Garnish!', w.x, w.y - 40, '#e9ffd9', 40);
  }
  const pp = withStack(tgt, () => lToPlate(w));
  let ox = pp.x, oy = pp.y;
  if (hasBase && tgt === plate) { const r = hyp(ox, oy), k = r > 0.14 ? 0.14 / r : 1; ox *= k; oy *= k; }
  const n0 = tgt.layers.length;
  st.layers.forEach(l => { l.x += ox; l.y += oy; tgt.layers.push(l); });
  st.layers.forEach(l => { if (l.on && !st.layers.includes(l.on)) l.on = withStack(tgt, () => baseNear({ x: l.x, y: l.y })) || l.on; });
  st.strokes.forEach(k => { k.pts.forEach(q => { q[0] += ox; q[1] += oy; }); k.after += n0; tgt.strokes.push(k); });
  shapeCache = null; SFX.squish();
  if (tgt === plate && hasBase && order) { const d = withStack(tgt, () => plateDish()); if (d && d !== baseDish(order.dish) && !(order.dish === 'grilledcheese' && tgt.layers.some(l => l.k === 'gcheese'))) toast('Hmm, the order is a ' + dishTitle(order).toLowerCase() + '…', 2.2); }
  return true;
}
// carried food that can sit on the grill or a Cooked spot on its own: one meat, one bun, or a cheese sandwich
function stackToItem(st) {
  const ls = st.layers;
  if (ls.length === 1 && ls[0].item) return ls[0].item;
  if (ls.length === 1 && BUN_TOAST[ls[0].k]) { const it = Object.assign(newMeat(BUN_TOAST[ls[0].k]), { rot: ls[0].rot || 0 }); it.sides[0] = ls[0].toast || 0; return it; }
  const base = ls[0], last = ls[ls.length - 1], cap = ls.length > 1 && (last.cap || last.k === 'bun_top') ? last : null;
  const mid = ls.slice(1, cap ? -1 : undefined);
  if (base && base.k === 'bun_bottom' && mid.length && mid.every(l => l.k === 'cheese' || l.k === 'bacon') && mid.some(l => l.k === 'cheese')) {
    const it = Object.assign(newMeat('gcheese'), { rot: base.rot || 0, built: !!cap, cheeseIn: true, bacon: mid.some(l => l.k === 'bacon') });
    it.sides[0] = base.toast || 0; it.sides[1] = cap ? cap.toast || 0 : 0; it.down = 0; return it;
  }
  return null;
}
// a grill item turned back into stack layers on the board (a bun, or a sandwich still being built)
function itemToStack(it, w) {
  const pp = lToPlate(w);
  if (MEAT[it.kind].bun) return placeToastBun(it, w);
  if (it.kind === 'gcheese' && !it.built) {
    if (stackFood(plate).length) { toast('There’s already food there.', 2); return false; }
    plate.layers.push({ k: 'bun_bottom', img: 'bun_bottom', x: pp.x, y: pp.y, rot: 0, size: ING.bun_bottom.size, toast: it.sides[it.down] });
    const b = plate.layers[plate.layers.length - 1];
    if (it.cheeseIn) plate.layers.push({ k: 'cheese', img: 'top_cheese', x: pp.x, y: pp.y, rot: 0.35, size: ING.cheese.size, acc: 1, on: b, melt: sandwichMelt(it) });
    if (it.bacon) plate.layers.push({ k: 'bacon', img: 'top_bacon', x: pp.x, y: pp.y, rot: -0.5, size: ING.bacon.size, acc: 1, on: b });
    items = items.filter(i => i !== it); it.st = 'plate'; SFX.squish(); return true;
  }
  return false;
}
// drop carried food (a stack) somewhere
function dropStack(h, w, sp, overShelf, overBin) {
  const st = h.stack, back = () => restoreStack(h);
  if (overBin) {
    const bin = L.bins[screen]; st.layers.forEach(l => { if (l.item) items = items.filter(i => i !== l.item); });
    SFX.fall(); binPop = 1; popText('Binned', bin.x, bin.y - 90, '#ffe0ec', 40); shapeCache = null; return;
  }
  if (overShelf) {
    const it = stackToItem(st); if (!it) { toast('That won’t fit on a Cooked spot. Put it on the board or the plate.', 2.4); back(); return; }
    const ck = L.shelfCells[screen].find(c => COOKED.includes(c.k) && inRect(sp, c));
    if (!sendToShelf(it, false, ck ? COOKED.indexOf(ck.k) : null)) { back(); return; }
    if (!items.includes(it)) items.push(it); return;
  }
  if (screen === 0) {
    if (!inGrate(w)) { back(); return; }
    if (lidT > 0.4) { toast('Open the lid first!', 1.6); back(); return; }
    const it = stackToItem(st), q = lToGrill(w);
    if (!it) { toast(st.layers.some(l => l.k === 'greens') ? 'Salad greens don’t go on the grill!' : 'That doesn’t go on the grill.', 2); back(); return; }
    if (it.kind === 'egg') { if (!inSkillet(q) || panEggs().length) { toast(inSkillet(q) ? 'The pan is full!' : 'Eggs cook in the pan!', 1.8); back(); return; } if (!items.includes(it)) items.push(it); placeInPan(it); SFX.squish(); return; }
    if (inSkillet(q)) { toast('The pan is just for eggs!', 1.8); back(); return; }
    const d = hyp(q.x, q.y), k = d > 0.8 ? 0.8 / d : 1;
    it.st = 'grill'; it.inPan = false; it.x = q.x * k; it.y = q.y * k; landOnGrill(it); if (!items.includes(it)) items.push(it); SFX.squish(); return;
  }
  const tgt = stackAt(w);
  if (tgt) { if (!mergeStack(st, tgt, w)) back(); return; }
  if (inPrep(w)) { const s = newStack(w); boardStacks.push(s); mergeStack(st, s, w); return; }
  back();
}
function dropPlate(h, w, overBin) {
  plate.lifted = false;
  if (overBin) {
    plate.layers.forEach(l => { if (l.item) items = items.filter(i => i !== l.item); });
    plate = newPlate(); shapeCache = null; SFX.fall(); binPop = 1; toast('Plate cleared.', 1.5); return;
  }
  if (screen !== 1 || !inPrep(w)) { plate.ox = h.origin.ox; plate.oy = h.origin.oy; return; }
  plate.ox = (w.x - L.plate.cx) / L.plate.d; plate.oy = (w.y - L.plate.cy) / L.plate.d; SFX.lid();
}
// draw a stack's food and sauce (no plate): s is the plate or a board stack
function drawStackFood(s) {
  withStack(s, () => {
    const P = L.plate, drawStrokesAfter = n => s.strokes.forEach(k => { if (k.after === n) drawStroke(k); });
    if (s.stack) { const b = s.layers.find(isBaseLayer) || s.layers[0]; if (b) { const c = plateToL(b.x, b.y); ctx.save(); ctx.fillStyle = 'rgba(60,20,30,0.18)'; ctx.beginPath(); ctx.ellipse(c.x + 6, c.y + 12, b.size * P.d * 0.46, b.size * P.d * (ING[b.k] && ING[b.k].vert ? 0.14 : 0.42), ING[b.k] && ING[b.k].vert ? Math.PI / 2 + b.rot : b.rot, 0, TAU); ctx.fill(); ctx.restore(); } }
    drawStrokesAfter(0);
    s.layers.forEach((l, i) => {
      const c = plateToL(l.x, l.y);
      if (l.item) drawMeat(l.item, c.x, c.y, l.size * P.d, l.rot);
      else if (l.k === 'cheese' && l.melt) drawTinted(IMG.top_cheese, c.x, c.y, l.size * P.d, l.rot, '#ff9d00', l.melt * 0.25);
      else if (l.toast != null) { const [col, a] = toastTint(l.toast); drawTinted(IMG[l.img], c.x, c.y, l.size * P.d, l.rot, col, a); }
      else drawImg(IMG[l.img], c.x, c.y, l.size * P.d, l.rot);
      drawStrokesAfter(i + 1);
    });
  });
}
function drawHeldStack() {
  if (!held || !held.stack) return;
  const w = toWorld({ x: held.x, y: held.y }), P = L.plate;
  const t = { layers: held.stack.layers, strokes: held.stack.strokes, placed: true, stack: true, free: true, ox: (w.x - P.cx) / P.d, oy: (w.y - P.cy) / P.d };
  ctx.save(); ctx.translate(-camX(), 0); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 12; drawStackFood(t); ctx.restore();
}
function grillToL(x, y) { const g = L.grill; return { x: g.cx + x * g.R, y: g.cy + y * g.R }; }
function lToGrill(p) { const g = L.grill; return { x: (p.x - g.cx) / g.R, y: (p.y - g.cy) / g.R }; }
function plateCenter() { const p = L.plate, o = plate || { ox: 0, oy: 0 }, x = p.cx + o.ox * p.d, y = p.cy + o.oy * p.d; if (o.free) return { x, y }; const A = o.stack ? L.stackArea : L.plateArea; return { x: clamp(x, A.x0, A.x1), y: clamp(y, A.y0, A.y1) }; }
function plateToL(x, y) { const c = plateCenter(), d = L.plate.d; return { x: c.x + x * d, y: c.y + y * d }; }
function lToPlate(q) { const c = plateCenter(), d = L.plate.d; return { x: (q.x - c.x) / d, y: (q.y - c.y) / d }; }
function inGrate(w) { const q = lToGrill(w); return hyp(q.x, q.y) < 0.95; }
function inPlate(w) { if (!plate || !plate.placed) return false; const q = lToPlate(w); return hyp(q.x, q.y) < 0.5; }
function inPrep(w) { const a = L.prepArea; return w.x > a.x0 && w.x < a.x1 && w.y > a.y0 && w.y < a.y1; }
function onBoardArea(w) { return inPrep(w); }
function grillItemAt(w) {
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i]; if (it.st !== 'grill') continue;
    const c = grillToL(it.x, it.y), m = MEAT[it.kind], R = L.grill.R;
    if (m.vert) {
      const a = it.rot, dx = w.x - c.x, dy = w.y - c.y;
      const along = dx * Math.cos(a) + dy * Math.sin(a), across = -dx * Math.sin(a) + dy * Math.cos(a);
      if (Math.abs(along) < m.grill * R * 0.55 && Math.abs(across) < m.hitR * R * 0.9) return it;
    } else if (hyp(w.x - c.x, w.y - c.y) < m.hitR * R * 1.08) return it;
  }
  return null;
}
function boardItem() { return items.find(i => i.st === 'board') || null; }
function boardPos(it) { const a = L.boardArea, d = L.plate.d; return { x: clamp(L.plate.cx + it.bx * d, a.x0, a.x1), y: clamp(L.plate.cy + it.by * d, a.y0, a.y1) }; }
function boardItemAt(w) { const it = boardItem(); if (!it) return null; const c = boardPos(it); return hyp(w.x - c.x, w.y - c.y) < L.cutSize * 0.5 ? it : null; }
function onBoard(w) { return inPrep(w); }
function shelfItem(i) { return items.find(it => it.st === 'shelf' && it.slot === i) || null; }
function cookedCellItem(k) { return shelfItem(COOKED.indexOf(k)); }
function drawDonenessPips(it, x, y) {
  const n = it.sides.length, pw = L.grill.R * 0.07, ph = pw * 0.6, gap = pw * 0.35, tw = n * pw + (n - 1) * gap;
  for (let i = 0; i < n; i++) {
    const v = it.sides[i], st = stageOf(v);
    const col = st === 'burnt' ? '#3b2a26' : st === 'welldone' ? (v <= PERFECT_HI ? '#5cc46a' : '#e0912b') : st === 'cooking' ? '#f5c242' : '#f08aa2';
    const px = x - tw / 2 + i * (pw + gap);
    rr(px, y, pw, ph, ph / 2); ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = i === it.down ? 5 : 2; ctx.strokeStyle = i === it.down ? '#fff' : 'rgba(255,255,255,0.6)'; ctx.stroke();
  }
}

// ---------------------------------------------------------------- plate & accuracy
function newPlate() { return { layers: [], strokes: [], x: 0, alpha: 1, leaving: false, placed: false, ox: 0, oy: 0 }; }
function plateBases() { return plate ? plate.layers.filter(l => !l.garnish && !l.cap && ING[l.k] && ING[l.k].type === 'base') : []; }
function plateBase() { return plateBases()[0] || null; }
function baseNear(q) { let best = null, bd = 1e9; for (const b of plateBases()) { const d = hyp(q.x - b.x, q.y - b.y); if (d < bd) { bd = d; best = b; } } return best; }
function dishTitle(o) {
  if (o.dish === 'burger') return o.n === 3 ? 'Triple burger' : o.n === 2 ? 'Double burger' : 'Burger';
  if (o.dish === 'hotdog') return o.n > 1 ? 'Hot dogs \u00d7' + o.n : 'Hot dog';
  return DISH_NAME[o.dish];
}
function grillHeatFor(l) { return 1 + Math.min(0.8, l * 0.04); }
// ---- difficulty: keeps climbing every 2 orders, with no cap
// ember colours climb through hotter flames as the levels go up: orange → red → pink → purple → blue → white-hot
const EMBER_STOPS = [[255, 140, 40], [255, 70, 40], [255, 70, 150], [190, 80, 255], [80, 140, 255], [120, 230, 255], [255, 250, 230]];
function emberCol(l = heatLv()) {
  const t = Math.min(EMBER_STOPS.length - 1, l / 2), i = Math.floor(t), f = t - i, a = EMBER_STOPS[i], b = EMBER_STOPS[Math.min(EMBER_STOPS.length - 1, i + 1)];
  return a.map((v, k) => Math.round(v + (b[k] - v) * f));
}
// glow layers recoloured to the current fire colour (cached per level)
const fireCache = {};
function fireTint(name) {
  const img = IMG[name], l = heatLv(); if (!img || !img.width || l < 1) return img;
  const key = name + ':' + l; if (fireCache[key]) return fireCache[key];
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d');
  x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-atop'; const [r, g, b] = emberCol(l);
  x.globalAlpha = Math.min(0.8, 0.2 + l * 0.08); x.fillStyle = `rgb(${r},${g},${b})`; x.fillRect(0, 0, c.width, c.height);
  Object.keys(fireCache).forEach(k => { if (k.startsWith(name + ':')) delete fireCache[k]; }); fireCache[key] = c; return c;
}
function heatLv() { return order ? order.heat || 0 : 0; }   // the grill's heat step: rises every 2 orders, separate from the level
function grillHeat() { return grillHeatFor(heatLv()); }                 // the grill gets hotter
function priceOf(k) { const c = COST[k] || 0; return c + Math.floor(c * (order ? order.level : 0) * 0.0125); }   // ingredient prices creep up
function tipRate(o) { return Math.max(0.15, 0.45 - o.level * 0.005); }                 // tips shrink
function messyBelow(o) { return Math.min(0.6, 0.35 + o.level * 0.005); }              // sauces must be neater
function picky(o) { return o.level >= 36; }                                           // slips cost a heart from level 37
function topsNeed(o) { return o.qty || (o.dish === 'hotdog' ? o.n || 1 : 1); }
// what the customer pays (before tip): a little over what the ingredients cost
function menuPrice(o) {
  const n = o.n || 1, cost = COST[DISH_MEAT[o.dish]] * n + (o.dish === 'burger' ? 2 : o.dish === 'hotdog' ? n : o.dish === 'grilledcheese' ? (o.bacon ? COST.bacon : 0) : 2) + (o.egg && o.dish !== 'eggsandwich' ? COST.egg : 0) + o.tops.reduce((a, t) => a + COST[t] * topsNeed(o), 0);
  return Math.ceil(cost * 1.3) + 1 + Math.floor(o.level / 8);
}
// one Lettuce button: salad greens (the base) when a salad order's plate is still empty, otherwise lettuce leaves
function shelfKey(k) { return k === 'lettuce' && order && order.dish === 'salad' && !plateBases().length ? 'greens' : k; }
function plateDish() { const b = plateBase(); return b ? ING[b.k].dish : null; }
function circleOverlapFrac(d, r1, r2) { // fraction of circle r1 covered by circle r2, centers d apart
  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r2 - r1)) return r2 >= r1 ? 1 : (r2 * r2) / (r1 * r1);
  const a = r1 * r1 * Math.acos((d * d + r1 * r1 - r2 * r2) / (2 * d * r1)) + r2 * r2 * Math.acos((d * d + r2 * r2 - r1 * r1) / (2 * d * r2)) - 0.5 * Math.sqrt((-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2));
  return a / (Math.PI * r1 * r1);
}
// accuracy (0..1) of a piece of size `sz` (plate units) dropped at q relative to the dish base; -1 = missed the food
function placeAccuracy(q, sz, b = baseNear(q)) {
  if (!b) return -1;
  const dish = ING[b.k].dish, dx = q.x - b.x, dy = q.y - b.y;
  if (dish === 'burger') {
    const rb = b.size / 2, rt = sz / 2, d = hyp(dx, dy);
    const cov = circleOverlapFrac(d, rt, rb);
    if (cov < 0.2) return -1;
    return clamp(0.45 * cov + 0.55 * (1 - d / rb));
  }
  if (dish === 'hotdog') {
    const half = b.size * 0.5;
    if (Math.abs(dy) > 0.13 || Math.abs(dx) > half) return -1;
    return clamp(0.65 * (1 - Math.abs(dy) / 0.11) + 0.35 * (1 - Math.abs(dx) / half));
  }
  if (dish === 'salad') {
    const rg = b.size * 0.47, d = hyp(dx, dy);
    if (d > rg) return -1;
    return clamp(1 - Math.max(0, d / rg - 0.5) / 0.5);
  }
  return -1;
}
function accLabel(a) { return a >= 0.85 ? 'Perfect!' : a >= 0.6 ? 'Nice!' : 'Wobbly…'; }
function accStars(a) { return 1 + Math.round(a * 4); }

// ---------------------------------------------------------------- sauce shapes
function densify(poly, step = 0.03) {
  const out = [poly[0]];
  for (let i = 1; i < poly.length; i++) {
    const [ax, ay] = poly[i - 1], [bx, by] = poly[i]; const n = Math.max(1, Math.ceil(hyp(bx - ax, by - ay) / step));
    for (let j = 1; j <= n; j++) out.push([lerp(ax, bx, j / n), lerp(ay, by, j / n)]);
  }
  return out;
}
function shapeUnit(shape) {
  const N = 120, P = [];
  const circ = (cx, cy, r, n = 60) => { const a = []; for (let i = 0; i <= n; i++) { const t = i / n * TAU; a.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); } return a; };
  switch (shape) {
    case 'heart': { const a = []; for (let i = 0; i <= N; i++) { const t = i / N * TAU; a.push([Math.pow(Math.sin(t), 3) * 0.95, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 17 * 0.95 + 0.08]); } P.push(a); break; }
    case 'star': { const a = []; for (let i = 0; i <= 10; i++) { const ang = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.42 : 1; a.push([Math.cos(ang) * r, Math.sin(ang) * r + 0.08]); } P.push(densify(a)); break; }
    case 'circle': P.push(circ(0, 0, 0.9, N)); break;
    case 'swirl': { const a = []; for (let i = 0; i <= N; i++) { const t = i / N, ang = t * 2.4 * TAU, r = 0.12 + 0.86 * t; a.push([Math.cos(ang) * r, Math.sin(ang) * r]); } P.push(a); break; }
    case 'smiley': { P.push(circ(0, 0, 0.92)); P.push(circ(-0.34, -0.26, 0.1, 16)); P.push(circ(0.34, -0.26, 0.1, 16)); const a = []; for (let i = 0; i <= 30; i++) { const t = lerp(0.18, 0.82, i / 30) * Math.PI; a.push([Math.cos(t) * 0.52, Math.sin(t) * 0.52 + 0.02]); } P.push(a); break; }
    case 'zigzag': { const a = []; for (let i = 0; i <= 8; i++) a.push([-1 + i / 4, i % 2 ? 0.55 : -0.55]); P.push(densify(a)); break; }
    case 'wave': { const a = []; for (let i = 0; i <= N; i++) { const t = i / N; a.push([-1 + 2 * t, Math.sin(t * TAU * 2) * 0.6]); } P.push(a); break; }
    case 'loops': { const a = []; for (let i = 0; i <= N; i++) { const t = i / N; a.push([-0.95 + 1.9 * t - 0.16 * Math.sin(t * TAU * 4), -0.6 * Math.cos(t * TAU * 4) + 0.1]); } P.push(a); break; }
  }
  return P;
}
// guide polylines in plate units for a sauce request on the current plate
function guideFor(req) {
  const bases = plateBases(); if (!bases.length) return null;
  const dish = ING[bases[0].k].dish, out = [];
  (dish === 'hotdog' ? bases : [bases[0]]).forEach(b => {
    let sx, sy;
    if (dish === 'hotdog') { const k = b.size / ING.bun_hotdog.size; sx = 0.33 * k; sy = 0.075 * k; } else if (dish === 'salad') { sx = sy = 0.25; } else { sx = sy = 0.21; }
    shapeUnit(req.shape).forEach(poly => out.push(poly.map(([x, y]) => [b.x + x * sx, b.y + y * sy])));
  });
  return out;
}
function sauceAccuracy(req) {
  const g = guideFor(req); if (!g) return 0;
  const pts = []; plate.strokes.forEach(s => { if (s.sauce === req.sauce) s.pts.forEach(p => pts.push(p)); });
  if (pts.length < 3) return 0;
  const tol = 0.04, gpts = g.flat();
  let cov = 0;
  for (const [gx, gy] of gpts) { for (const [px, py] of pts) { if (Math.abs(px - gx) < tol && Math.abs(py - gy) < tol && hyp(px - gx, py - gy) < tol) { cov++; break; } } }
  let prec = 0;
  for (const [px, py] of pts) { for (const [gx, gy] of gpts) { if (Math.abs(px - gx) < tol * 1.4 && hyp(px - gx, py - gy) < tol * 1.4) { prec++; break; } } }
  return clamp((cov / gpts.length) * 0.78 + (prec / pts.length) * 0.22);
}
function drawStroke(s, alpha = 1) {
  const sc = SAUCES[s.sauce], d = L.plate.d; if (s.pts.length < 1) return;
  ctx.save(); ctx.globalAlpha *= alpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = () => { ctx.beginPath(); s.pts.forEach(([x, y], i) => { const p = plateToL(x, y); i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); }); if (s.pts.length === 1) { const p = plateToL(...s.pts[0]); ctx.lineTo(p.x + 0.1, p.y); } };
  path(); ctx.lineWidth = d * 0.034 + 4; ctx.strokeStyle = sc.dark; ctx.stroke();
  path(); ctx.lineWidth = d * 0.034; ctx.strokeStyle = sc.col; ctx.stroke();
  ctx.translate(-d * 0.006, -d * 0.006); path(); ctx.lineWidth = d * 0.009; ctx.strokeStyle = sc.hi; ctx.globalAlpha *= 0.7; ctx.stroke();
  if (s.sauce === 'relish') { ctx.fillStyle = '#c9e86a'; for (let i = 0; i < s.pts.length; i += 3) { const p = plateToL(...s.pts[i]); const o = s.spk ? s.spk[i % s.spk.length] : [0, 0]; ctx.fillRect(p.x + o[0] * d * 0.015, p.y + o[1] * d * 0.015, 4, 4); } }
  ctx.restore();
}


// ---------------------------------------------------------------- orders
const BURGER_TOPS = ['cheese', 'lettuce', 'tomato', 'onion', 'pickle', 'bacon'];
const SHAPES_ROUND = ['heart', 'star', 'smiley', 'swirl', 'zigzag', 'circle'];
const SHAPES_LONG = ['zigzag', 'wave', 'loops'];
let lastDishes = [];
function newOrder() {
  orderNo++;
  const hl = orderNo - 1, lv = Math.min(7, Math.floor(hl / 4));   // hl = difficulty level (no cap), lv = dish complexity
  seasonIdx = Math.floor((orderNo - 1) / 4) % 4;
  let dish = pick(lv < 1 ? ['burger', 'hotdog'] : ['burger', 'hotdog', 'salad', 'burger', 'chickenburger', ...(lv >= 2 ? ['grilledcheese', 'eggsandwich'] : [])]);
  if (lastDishes.length >= 2 && lastDishes.every(d => d === dish)) dish = pick(['burger', 'hotdog', 'salad', 'chickenburger', ...(lv >= 2 ? ['grilledcheese', 'eggsandwich'] : [])].filter(d => d !== dish));
  lastDishes.push(dish); if (lastDishes.length > 2) lastDishes.shift();
  const o = { dish, tops: [], sauces: [], start: time, stars: 0, spent: 0, level: hl, heat: Math.floor((orderNo - 1) / 2), garnish: lv >= 4 ? (lv >= 6 ? 3 : 2) : 0 };
  o.n = dish === 'burger' ? (lv >= 6 && Math.random() < 0.3 ? 3 : lv >= 2 && Math.random() < (lv >= 4 ? 0.5 : 0.35) ? 2 : 1)
    : dish === 'hotdog' ? (lv >= 2 && Math.random() < (lv >= 5 ? 0.6 : 0.4) ? 2 : 1) : 1;
  const nSauce = Math.min(3, 1 + (lv >= 2 ? 1 : 0) + (lv >= 5 ? 1 : 0));
  if (isBurgerish(dish)) {
    o.tops = shuffle(BURGER_TOPS.slice()).slice(0, Math.min(5, (lv === 0 ? 0 : 1) + Math.floor(lv / 1.5) + (Math.random() < 0.5 ? 1 : 0)));
    o.sauces = shuffle(['ketchup', 'mustard', 'mayo', 'bbq', 'relish']).slice(0, nSauce).map(sc => ({ sauce: sc, shape: pick(lv < 2 ? ['heart', 'circle', 'zigzag'] : SHAPES_ROUND) }));
    if (lv >= 2 && Math.random() < 0.3) o.egg = pick(['overeasy', 'fried']);   // an egg on top
  } else if (dish === 'hotdog') {
    if (lv >= 1 && Math.random() < 0.4 + lv * 0.08) o.tops = ['pickle'];
    if (lv >= 4 && Math.random() < 0.5) o.tops.push('bacon');
    const shp = shuffle(SHAPES_LONG.slice());
    o.sauces = shuffle(['ketchup', 'mustard', 'relish', 'mayo', 'bbq']).slice(0, nSauce).map((sc, i) => ({ sauce: sc, shape: shp[i % 3] }));
  } else if (dish === 'eggsandwich') {   // toasted bottom buns, an egg, maybe toppings and sauces
    o.egg = pick(['overeasy', 'fried']);
    o.tops = lv >= 3 ? shuffle(['cheese', 'bacon', 'tomato', 'lettuce']).slice(0, Math.floor(rand(0, lv >= 5 ? 3 : 2))) : [];
    o.sauces = shuffle(['ketchup', 'mayo', 'mustard']).slice(0, lv >= 5 ? 2 : 1).map(sc => ({ sauce: sc, shape: pick(lv < 3 ? ['heart', 'circle', 'zigzag'] : SHAPES_ROUND) }));
  } else if (dish === 'grilledcheese') {   // ketchup; harder orders add bacon inside and mayo
    o.bacon = lv >= 4 && Math.random() < 0.55;
    o.sauces = [{ sauce: 'ketchup', shape: pick(lv < 3 ? ['heart', 'circle', 'zigzag'] : SHAPES_ROUND) }];
    if (lv >= 4 && Math.random() < 0.6) o.sauces.push({ sauce: 'mayo', shape: pick(SHAPES_ROUND.filter(x => x !== o.sauces[0].shape)) });
  } else {
    o.tops = lv >= 3 ? ['s_tomato', 's_onion'] : [pick(['s_tomato', 's_onion'])];
    o.qty = lv >= 5 ? 3 : lv >= 3 ? 2 : 1;
    o.sauces = shuffle(['mayo', 'bbq', 'ketchup', 'mustard']).slice(0, Math.max(1, nSauce - 1)).map(sc => ({ sauce: sc, shape: pick(['swirl', 'zigzag', 'heart', 'star', 'circle']) }));
  }
  o.mult = 1 + hl * 0.1;
  o.target = Math.round((55 * 1.5 + (DISH_MEAT[dish] === 'chicken' ? 25 * 1.5 : 0) + (o.n - 1) * 20 * 1.5 + (o.egg ? 20 : 0) + (dish === 'eggsandwich' ? 15 : 0) + o.tops.length * 6 + o.sauces.length * 12 + o.garnish * 6) * Math.max(0.7, 1 - hl * 0.006) / Math.min(1.4, grillHeatFor(o.heat)));
  o.patience = Math.round(o.target * Math.max(1.3, 2.4 - hl * 0.018));   // after this the customer leaves
  order = o; lostSet = new Set(); plate = newPlate(); shapeCache = null;
  if (skillet && !panEggs().length) skillet = null;
  saveRun();   // auto save: start of the level
  if (orderNo === 1) { say('Hi! I\u2019m ' + GIRL_NAME + '!', 2.6); toast('Drag food from the shelf onto the grill to start!', 4.5); }
  else say(pick(['Order up!', 'New order!', 'Let\u2019s cook!', 'Ooh, ' + dishTitle(o).toLowerCase() + '!']), 2.2);
  if (hl > 0) { popText('Level ' + (hl + 1) + '!  Stars \u00d7' + o.mult.toFixed(2).replace(/\.?0+$/, ''), LW / 2, L.stage.y + 120, '#fff6c8', 52); if (hl % 4 === 0) toast(pick(['Customers are getting pickier!', 'Prices went up a little…', 'Customers are less patient now!']), 2.4); else if (o.heat > 0 && hl % 2 === 0) toast('The grill is getting hotter!', 2.2); }
}
function orderStatus() {
  const st = { base: false, meat: false, cap: false, tops: {}, sauces: [], garnish: 0 };
  if (!order || !plate) return st;
  const b = plateBase(), food = plate.layers.filter(l => !l.garnish), n = order.n || 1;
  st.base = !!b && ING[b.k].dish === baseDish(order.dish) && plateBases().length >= (order.dish === 'hotdog' ? n : 1);
  st.meat = food.filter(l => l.item && l.item.kind === DISH_MEAT[order.dish]).length >= n;
  st.cap = food.some(l => l.k === 'bun_top' || l.cap);
  const need = topsNeed(order);
  order.tops.forEach(t => st.tops[t] = food.filter(l => l.k === t).length >= need);
  st.garnish = plate.layers.filter(l => l.garnish).length;
  if (!shapeCache || time - shapeCacheT > 0.25) { shapeCache = order.sauces.map(r => sauceAccuracy(r)); shapeCacheT = time; }
  st.sauces = shapeCache;
  return st;
}
// ---------------------------------------------------------------- feedback (x, y are world coords unless ui = true)
function addStars(n, x, y) {
  if (n <= 0) return;
  score += n; starPulse = 1; if (order) order.stars += n;
  particles.push({ type: 'text', x, y, vx: 0, vy: -70, life: 1.3, max: 1.3, text: '+' + n, col: '#ffcf33', size: 48 });
  for (let i = 0; i < Math.min(10, 3 + n); i++) particles.push({ type: 'spark', x, y, vx: rand(-220, 220), vy: rand(-260, 60), life: rand(0.5, 0.9), max: 0.9, size: rand(10, 20), rot: rand(0, TAU), vr: rand(-6, 6), col: pick(['#ffd84d', '#ff8fbf', '#fff']) });
  SFX.star();
}
function pay(k, wx, wy) {
  const c = priceOf(k); if (!c) return;
  money = Math.max(0, money - c); moneyPulse = 1; if (order) order.spent += c;
  particles.push({ type: 'text', x: wx + 40, y: wy - 10, vx: 0, vy: -50, life: 1.1, max: 1.1, text: '-$' + c, col: '#ffd0dc', size: 34, outline: '#8b2c55' });
}
function popText(t, x, y, col = '#ffffff', size = 50) { particles.push({ type: 'text', x, y, vx: 0, vy: -55, life: 1.4, max: 1.4, text: t, col, size, outline: '#b13a6c' }); }
function toast(t, dur = 2.6) { if (!t) return; toasts = toasts.filter(q => q.t !== t); toasts.push({ t, until: time + dur, born: time }); if (toasts.length > 2) toasts.shift(); }
function setFace(f, dur = 2.4) { girl.face = f; girl.until = time + dur; girl.bounce = 1; }
function say(t, dur = 2) { girl.bubble = t; girl.bubbleUntil = time + dur; }
function goScreen(s, why) {
  if (s === screen) return;
  screen = s; saucePop = false; SFX.flip();
  if (s === 1 && !seenPrepHint) { seenPrepHint = true; toast('Prep table: build the dish on the plate. Swipe right to go back to the grill.', 3.5); }
  else if (why) toast(why, 2);
}

// ---------------------------------------------------------------- pointer
// Each station has a wand lying on the stage. Grab it by the handle to move it; its working end (the "tip") does the job.
// Flipper / Tongs: hold the head on food for a moment to pick it up; let go to drop it. A fast swipe up on the handle flips.
const WAND_HEAD = { flipper: 0.15, tongs: 0.05, knife: 0.22, grillbrush: 0.1, saucebrush: 0.08 };
const WAND_ANG = -0.33;                 // handle leans down and to the right
const GRAB_TIME = 0.8;                  // seconds the head must rest on food to grab it
let wandPos = [null, null], tongsClosed = false, wandPop = null, wandFloat = null;
function wandLen() { return PORTRAIT ? 560 : 470; }
function wandSpawn(s) {   // centre bottom of the station, clear of the screen edge and the tool buttons
  const st = L.stage, len = wandLen() * 0.85 * 0.97, dx = -Math.sin(WAND_ANG), dy = Math.cos(WAND_ANG);
  const cx = s * LW + (PORTRAIT ? LW / 2 : st.x + st.w * 0.45);
  const p = { x: cx - dx * len * 0.5, y: st.y + st.h - dy * len - 26 };
  // keep the whole wand (this tool's length) on screen
  const h = wandLen(), head = WAND_HEAD[toolBy[s]] || 0.1, hw = h * 0.32 * 0.4, px = Math.cos(WAND_ANG), py = Math.sin(WAND_ANG);
  let maxY = -1e9; for (const a of [-head * h, (1 - head) * h]) for (const b of [-hw, hw]) maxY = Math.max(maxY, p.y + dy * a + py * b);
  if (maxY > LH - 14) p.y -= maxY - (LH - 14);
  return p;
}
function wandDefault(s) { return wandSpawn(s); }
function wandAt(s) { if (!wandPos[s]) wandPos[s] = wandDefault(s); return wandPos[s]; }
function wandGeom(s) {
  const tip = wandAt(s), head = WAND_HEAD[toolBy[s]] || 0.1, h = wandLen();
  const dir = { x: -Math.sin(WAND_ANG), y: Math.cos(WAND_ANG) }, len = h * (1 - head) * 0.97;
  return { tip, head, h, dir, end: { x: tip.x + dir.x * len, y: tip.y + dir.y * len }, len };
}
// only the handle half can be grabbed
function wandHit(w, s) {
  if (toolBy[s] === 'sauce') return false;
  const g = wandGeom(s), dx = w.x - g.tip.x, dy = w.y - g.tip.y;
  const along = dx * g.dir.x + dy * g.dir.y, across = Math.abs(-dx * g.dir.y + dy * g.dir.x);
  return along > g.len * 0.4 && along < g.len + 40 && across < 62;
}
function clampWand(s) {
  const W = wandAt(s), st = L.stage, g = wandGeom(s);
  W.x = clamp(W.x, s * LW + st.x + 50, s * LW + st.x + st.w - 50); W.y = clamp(W.y, st.y + 40, st.y + st.h - Math.max(70, g.len * g.dir.y * 0.38));
}
// is any part of the wand (its full drawn length and most of its width) off the screen?
function wandOffScreen(s) {
  const g = wandGeom(s), hw = g.h * 0.32 * 0.4, px = Math.cos(WAND_ANG), py = Math.sin(WAND_ANG), x0 = s * LW - 6, x1 = s * LW + LW + 6;
  for (const a of [-g.head * g.h, (1 - g.head) * g.h]) for (const b of [-hw, hw]) {
    const x = g.tip.x + g.dir.x * a + px * b, y = g.tip.y + g.dir.y * a + py * b;
    if (x < x0 || x > x1 || y < -6 || y > LH + 6) return true;
  }
  return false;
}
// let go partly off screen: the wand floats back to its spot at the bottom centre
function wandHomeIfOff(s, wasOff) {
  if (!wasOff && !wandOffScreen(s)) return;
  const W = wandAt(s); wandFloat = { s, fx: W.x, fy: W.y, to: wandSpawn(s), t0: time }; SFX.wand();
}
function updateWandFloat() {
  const f = wandFloat; if (!f) return;
  const k = clamp((time - f.t0) / 0.5), e = 1 - (1 - k) ** 3, W = wandAt(f.s);
  W.x = f.fx + (f.to.x - f.fx) * e; W.y = f.fy + (f.to.y - f.fy) * e - Math.sin(k * Math.PI) * 40;   // a little float up on the way
  if (k >= 1) wandFloat = null;
}
const toScr = w => ({ x: w.x - camX(), y: w.y });
function toLogical(e) { return { x: (e.clientX - OX) / S, y: (e.clientY - OY) / S }; }
const ptrs = new Map();
let primaryId = null, twist = null;
cv.addEventListener('pointerdown', e => {
  try { cv.setPointerCapture && cv.setPointerCapture(e.pointerId); } catch (err) { }
  const p = toLogical(e); ptrs.set(e.pointerId, p);
  if (primaryId !== null && primaryId !== e.pointerId) { startTwist(); e.preventDefault(); return; }
  primaryId = e.pointerId; onDown(e, p);
});
cv.addEventListener('pointermove', e => {
  const p = toLogical(e);
  if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, p);
  if (twist) { updateTwist(); if (e.pointerId !== primaryId) return; }
  if (primaryId === null || e.pointerId === primaryId) onMove(e, p);
});
const endPtr = e => {
  ptrs.delete(e.pointerId);
  if (twist && ptrs.size < 2) twist = null;
  if (e.pointerId === primaryId) { primaryId = null; onUp(e, toLogical(e)); }
};
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('contextmenu', e => e.preventDefault());
cv.addEventListener('wheel', e => { e.preventDefault(); onWheel(e); }, { passive: false });
window.addEventListener('keydown', e => {
  if (nameBox.open) return;
  if (e.key === 'Escape') { if (LB.open) { LB.open = false; return; } if (paused) { closePause(); return; } openPause(); return; }
  if (scene !== 'play' || summary || paused || LB.open) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (k === 'ArrowRight' || k === 'd') goScreen(1); if (k === 'ArrowLeft' || k === 'a') goScreen(0);   // D / → = Prep board, A / ← = Grill
  if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); if (!e.repeat) spaceAction(); }
});
// Space: flips the food the Flipper is holding (it goes back down where it was picked up, flipped); with the Knife, peek.
// On a hot dog, Space grabs it right away while you hold the Flipper or Tongs on it.
function spaceAction() {
  if (!settled() || screen !== 0) return;
  const tool = curTool();
  if (lidT >= 0.4) { toast('The lid is on! Tap its handle or Open to lift it.', 1.6); return; }
  if (tool === 'flipper' && held && held.tool && held.item) { const g = gesture; if (g) g.flicked = true; flipHeld(g); return; }
  const it = wandItemAt(wandAt(0));
  if (!it || it.st !== 'grill') { toast(tool === 'flipper' ? 'Pick food up with the Flipper first, then press Space to flip it.' : 'Line the wand up with some food first.', 1.8); return; }
  if (tool === 'flipper' || tool === 'tongs') {
    const g = gesture;
    if (MEAT[it.kind].quarter) {
      if (g && g.kind === 'wand' && pointer.down && !held && !g.endDrag && g.dwellItem === it) { g.acted = true; wandGrab(g); }
      else toast('Hold the wand on the hot dog, then press Space to grab it.', 2.2);
    }
    else if (tool === 'flipper') toast('Pick it up with the Flipper first (hold until the ring fills), then press Space to flip.', 2.4);
  } else if (tool === 'knife') peek(it);
}
// a flick = let go while moving up fast (a sharp jerk over the last ~0.1 s), not over the shelf, tabs or bin.
// Carrying food up to the shelf is slower and ends over the shelf, so it still just drops there.
const FLICK_VY = -800, FLICK_DY = 35;   // in real screen pixels (per second / total), so it feels the same on a phone and a PC
function isFlick(g, p) {
  if (!g || !g.fl || g.fl.length < 2 || !held || held.origin.st !== 'grill' || lidT >= 0.4) return false;
  const now = performance.now() / 1000, last = g.fl[g.fl.length - 1];
  if (now - last.t > 0.08) return false;   // it stopped moving before letting go: a normal drop, not a flick
  const pts = g.fl.filter(q => last.t - q.t <= 0.15), f = pts[0];
  const dy = (Math.min(p.y, last.y) - f.y) * S, vy = dy / Math.max(0.016, last.t - f.t);   // logical px -> screen px
  if (vy > FLICK_VY || dy > -FLICK_DY) return false;
  const sp = { x: held.x, y: held.y }, w = toWorld(sp), bin = L.bins[screen];
  if (inRect(sp, L.shelf) || inRect(p, L.shelf) || L.tabs.some(t => inRect(sp, t) || inRect(p, t)) || hyp(w.x - bin.x, w.y - bin.y) < bin.r * 1.25) return false;
  return true;
}
// the Flipper is holding food it lifted from the grill: put it back down where it came from, flipped
function flipHeld(g) {
  const h = held; if (!h || !h.item) return false;
  const it = h.item;
  if (h.origin.st !== 'grill') { toast('Flip food on the grill: put it down first.', 1.8); return false; }
  held = null; it.st = 'grill'; it.x = h.origin.x; it.y = h.origin.y;
  if (g) { const W = wandAt(screen); if (g.rest) { W.x = g.rest.x; W.y = g.rest.y; } g.acted = true; }
  if (it.kind === 'gcheese' && !it.built) { SFX.squish(); toast('Finish the sandwich first: cheese, then another bottom bun on top.', 2.4); return true; }
  flipItem(it); return true;
}

function heldOffset() { return pointer.type === 'mouse' ? 0 : -60; }
const inCircle = (p, c) => hyp(p.x - c.x, p.y - c.y) < c.r;
const settled = () => Math.abs(camT - screen) < 0.02 && pan === 0;

function wandItemAt(w) { return screen === 0 ? (lidT < 0.4 && inGrate(w) ? grillItemAt(w) : null) : boardItemAt(w) || pickAt(w); }
function grabWithTool(it, t) {
  held = { src: it.st, item: it, origin: { st: it.st, x: it.x, y: it.y, bx: it.bx, by: it.by, slot: it.slot }, x: t.x, y: t.y, tool: true };
  it.st = 'held'; SFX.pop();
}
// half-length of a food along its long axis, in world px
function foodHalf(it) { const m = MEAT[it.kind], R = L.grill.R; return m.vert ? m.grill * R * 0.5 : m.hitR * R; }
// the head has rested on food long enough: pick it up (or, with tongs near one end, hold that end)
function wandGrab(g) {
  const it = g.dwellItem, W = wandAt(screen), tool = curTool(); g.dwellItem = null; g.dwell = 0;
  if (!it || held) return;   // anything can be picked up, even a sandwich that's still being built
  if (screen === 1 && !it.kind) { if (it === plate) liftPlate(W); else liftFromStack(it, W, tool); if (tool === 'tongs') tongsClosed = true; return; }   // food on the board or plate, or the plate itself
  if (tool === 'tongs' && it.st === 'grill') {
    const c = grillToL(it.x, it.y), ox = W.x - c.x, oy = W.y - c.y, r = hyp(ox, oy);
    if (r > foodHalf(it) * 0.4) {     // grabbed by one end: drag it, pivoting around the other end
      g.endDrag = { it, r, phi: Math.atan2(oy, ox) - it.rot }; tongsClosed = true; SFX.pop();
      if (!tipsSeen.endDrag) { tipsSeen.endDrag = 1; toast('Holding one end: drag to swing it around. Grab the middle to lift it.', 2.8); }
      return;
    }
  }
  grabWithTool(it, toScr(W)); if (tool === 'tongs') tongsClosed = true;
}
function updateEndDrag(g, W) {
  const d = g.endDrag, it = d.it; if (it.st !== 'grill') { g.endDrag = null; return; }
  const c = grillToL(it.x, it.y), ax = W.x - c.x, ay = W.y - c.y, len = Math.max(1, hyp(ax, ay));
  let nx = W.x - ax / len * d.r, ny = W.y - ay / len * d.r;           // follow the leader: the far end trails behind
  const q = lToGrill({ x: nx, y: ny }), qd = hyp(q.x, q.y), k = qd > 0.82 ? 0.82 / qd : 1;
  it.x = q.x * k; it.y = q.y * k;
  const c2 = grillToL(it.x, it.y); it.rot = Math.atan2(W.y - c2.y, W.x - c2.x) - d.phi;
  if (it.inPan && skillet) { it.x = skillet.x; it.y = skillet.y; }   // the egg stays in its pan
}
// knife: each up or down stroke across the chicken is a cut (saw back and forth)
function knifeStroke(g, W) {
  const p = g.tpath; p.push({ ...W }); if (p.length < 3) return;
  const dy = W.y - p[p.length - 2].y; if (Math.abs(dy) < 0.5) return;
  const dir = Math.sign(dy);
  if (!g.sawDir) { g.sawDir = dir; return; }
  if (dir !== g.sawDir) {               // direction changed: score the stroke so far
    const ys = p.map(q => q.y); const turnY = g.sawDir > 0 ? Math.max(...ys) : Math.min(...ys);
    if (Math.abs(W.y - turnY) > 18) { const seg = p.slice(0, p.length - 1); tryCut({ item: g.item, tpath: seg, quiet: true }); g.tpath = [p[p.length - 2], { ...W }]; g.sawDir = dir; }
  }
}

// ---- rotating food: two-finger twist or the scroll wheel
function rotTargetAt(w) {
  if (held) return held.stack || held.plateHeld ? null : held.item ? { get: () => held.item.rot, set: v => { held.item.rot = v; } } : { get: () => held.rot, set: v => { held.rot = v; } };
  if (screen === 0 && lidT < 0.4) { const it = grillItemAt(w); if (it) return { get: () => it.rot, set: v => { it.rot = v; } }; }
  if (screen === 1 && plate && plate.placed) {
    const d = L.plate.d;
    for (let i = plate.layers.length - 1; i >= 0; i--) {
      const l = plate.layers[i], c = plateToL(l.x, l.y);
      if (hyp(w.x - c.x, w.y - c.y) < l.size * d * 0.45) return { get: () => l.rot, set: v => { l.rot = v; } };
    }
  }
  return null;
}
function startTwist() {
  if (scene !== 'play' || summary) return;
  const [a, b] = [...ptrs.values()]; if (!a || !b) return;
  const mid = toWorld({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const tgt = rotTargetAt(mid); if (!tgt) return;
  twist = { a0: Math.atan2(b.y - a.y, b.x - a.x), base: tgt.get(), tgt };
  if (gesture && gesture.kind === 'maybePan') gesture.kind = 'none';
}
function updateTwist() {
  const [a, b] = [...ptrs.values()]; if (!a || !b || !twist) return;
  twist.tgt.set(twist.base + Math.atan2(b.y - a.y, b.x - a.x) - twist.a0);
}
function onWheel(e) {
  if (scene !== 'play' || summary) return;
  const p = toLogical(e), t = (held && held.tool) ? { x: held.x, y: held.y } : p;
  const tgt = rotTargetAt(toWorld(t)); if (!tgt) return;
  tgt.set(tgt.get() + Math.sign(e.deltaY || e.deltaX) * 0.18);
}

function onDown(e, p) {
  e.preventDefault();
  Object.assign(pointer, p, { type: e.pointerType || 'mouse', down: true, seen: true });
  initAudio();
  if (nameBox.open) return;
  if (LB.open) { lbDown(p); return; }
  if (paused) { pauseDown(p); return; }
  if (scene === 'title') { titleDown(p); return; }
  if (scene === 'over') { overDown(p); return; }
  if (scene !== 'play') return;
  if (summary) { if (time - summary.born > 0.8) closeSummary(); return; }
  gesture = { start: { ...p }, last: { ...p }, t0: time, moved: 0, kind: null, path: [{ ...p }], hist: [{ t: time, y: p.y }] };
  const tool = curTool();

  if (saucePop && screen === 1) {
    const c = L.saucePop.cells.find(c => inRect(p, c));
    if (c) { sauceSel = c.k; toolBy[1] = 'sauce'; saucePop = false; SFX.wand(); toast(SAUCES[c.k].name + ' ready! Draw on the food.', 2); gesture.kind = 'none'; return; }
    saucePop = false;
  }
  for (const b of [L.btnMusic, ...L.tabs]) if (inRect(p, b)) { gesture.kind = 'btn'; gesture.btn = b; return; }
  const ar = L.arrows[screen]; if (inCircle(toWorld(p), ar)) { gesture.kind = 'btn'; gesture.btn = ar; return; }
  if (screen === 1 && settled() && inRect(toWorld(p), L.clearBtn)) { gesture.kind = 'btn'; gesture.btn = L.clearBtn; return; }
  if (screen === 0 && inCircle(p, L.lidBtn)) { gesture.kind = 'btn'; gesture.btn = L.lidBtn; return; }
  const tc = L.toolCells[screen].find(c => inRect(p, c));
  if (tc) { gesture.kind = 'btn'; gesture.btn = tc; return; }
  let sc = L.shelfCells[screen].find(c => inRect(p, c));
  if (sc && COOKED.includes(sc.k)) {
    const it = cookedCellItem(sc.k);
    if (!it) { toast(screen === 0 ? 'Scoop cooked food here from the grill.' : 'Cooked food from the grill waits here.', 2); gesture.kind = 'none'; return; }
    held = { src: 'cooked', item: it, origin: { st: 'shelf', slot: it.slot }, x: p.x, y: p.y + heldOffset() };
    it.st = 'held'; gesture.kind = 'drag'; SFX.pop(); return;
  }
  if (sc) {
    sc = { ...sc, k: shelfKey(sc.k) };
    const cost = priceOf(sc.k);
    if (cost > money) { toast('Not enough money for that! ($' + cost + ')', 2); SFX.sad(); gesture.kind = 'none'; return; }
    const ing = ING[sc.k];
    held = { src: 'shelf', k: sc.k, img: ing.imgs ? pick(ing.imgs) : ing.img, rot: ing.type === 'meat' || ing.type === 'base' || ing.type === 'plate' ? 0 : rand(-0.6, 0.6), x: p.x, y: p.y + heldOffset() };
    if (sc.k === 'pickle' && plateDish() === 'hotdog') held.rot = 0.72;
    if (sc.k === 'skillet') held.rot = rand(-Math.PI, Math.PI);   // comes out at a random angle; scroll or twist to turn it before setting it down
    if (ing.type === 'meat') held.item = Object.assign(newMeat(sc.k), { st: 'held' });
    gesture.kind = 'drag'; SFX.pop(); return;
  }
  if (!settled()) { gesture.kind = 'maybePan'; return; }
  const fw = toWorld(p);
  if (tool === 'sauce') { const ss = stackAt(fw); if (ss && stackFood(ss).length) { gesture.strokeStack = ss; withStack(ss, () => startStroke(fw)); return; } gesture.kind = 'maybePan'; return; }   // sauce on the plate or on a stack on the board
  if (wandHit(fw, screen)) {
    if (wandFloat && wandFloat.s === screen) wandFloat = null;   // caught it mid-float
    const wasPressing = screen === 0 ? pressTarget : null; if (screen === 0) pressTarget = null;
    const W = wandAt(screen);
    gesture.kind = 'wand'; gesture.off = { x: W.x - fw.x, y: W.y - fw.y }; gesture.rest = { x: W.x, y: W.y };
    gesture.dwellItem = (tool === 'flipper' || tool === 'tongs') ? wandItemAt(W) : null; gesture.dwell = gesture.dwellItem ? 0.15 : 0;   // already lined up
    gesture.pressMode = !!(screen === 0 && tool === 'flipper' && gesture.dwellItem && gesture.dwellItem === wasPressing);   // it was pressing this: keep pressing
    if (screen === 0 && lidT > 0.6 && inGrate(W)) toast('The lid is on! Tap its handle or Open to lift it.', 1.8);
    if (tool === 'knife' && screen === 1) { gesture.item = boardItemAt(W) || boardItem(); gesture.tpath = [{ ...W }]; }
    return;
  }
  if (screen === 0 && lidOn && lidT > 0.6 && inRect(fw, L.lidHandle)) { gesture.kind = 'btn'; gesture.btn = L.lidHandle; return; }   // tap the lid's handle to lift it
  if (screen === 0 && lidT < 0.4 && skilletHandleHit(fw)) { const q = lToGrill(fw); gesture.kind = 'skillet'; gesture.skOff = { x: skillet.x - q.x, y: skillet.y - q.y }; SFX.pop(); return; }   // move the pan by its handle
  gesture.kind = 'maybePan';
  if (!tipsSeen.wandTouch && (screen === 0 ? inGrate(fw) : onBoard(fw))) { tipsSeen.wandTouch = 1; toast('Grab the wand by its handle to move it!', 2.4); }
}

function onMove(e, p) {
  Object.assign(pointer, p, { type: e.pointerType || pointer.type, seen: true });
  if (!gesture || !pointer.down) return;
  const g = gesture, dx = p.x - g.last.x, dy = p.y - g.last.y, step = hyp(dx, dy);
  g.moved += step; g.last = { ...p }; g.path.push({ ...p });
  g.hist.push({ t: time, y: p.y }); while (g.hist.length > 2 && time - g.hist[0].t > 0.09) g.hist.shift();
  const now = performance.now() / 1000; (g.fl = g.fl || []).push({ t: now, y: p.y }); while (g.fl.length > 2 && now - g.fl[0].t > 0.15) g.fl.shift();   // for the flick check
  // horizontal swipe from an empty spot changes station
  if (g.kind === 'maybePan' && !twist) {
    const sx = p.x - g.start.x, sy = p.y - g.start.y;
    if (Math.abs(sx) > 26 && Math.abs(sx) > Math.abs(sy) * 1.3) { g.kind = 'pan'; }
  }
  if (g.kind === 'pan') { pan = p.x - g.start.x; return; }
  if (g.kind === 'drag' && held) { held.x = p.x; held.y = p.y + heldOffset(); return; }
  if (g.kind === 'skillet' && skillet) {
    const q = lToGrill(toWorld(p)), n = { x: q.x + g.skOff.x, y: q.y + g.skOff.y }; g.skRaw = n;
    const c = clampSkillet(n), dx = c.x - skillet.x, dy = c.y - skillet.y;
    panEggs().forEach(e => { e.x += dx; e.y += dy; }); skillet.x = c.x; skillet.y = c.y; return;
  }
  if (g.kind === 'stroke') { g.acted = true; withStack(g.strokeStack || plate, () => addStrokePoint(toWorld(p))); return; }
  if (g.kind !== 'wand' || g.flicked) return;
  const tool = curTool(), fw = toWorld(p), W = wandAt(screen), prev = { x: W.x, y: W.y };
  const h0 = g.hist[0], vy = (p.y - h0.y) / Math.max(0.016, time - h0.t);
  // (flipping happens on release: see the flick check in onUp; only the Flipper flips, and only food it's holding)
  W.x = fw.x + g.off.x; W.y = fw.y + g.off.y;
  if (vy > -500) g.rest = { x: W.x, y: W.y };
  const tw = W, wstep = hyp(W.x - prev.x, W.y - prev.y);
  if (held && held.tool) { const s = toScr(W); held.x = s.x; held.y = s.y; return; }
  if (g.endDrag) { updateEndDrag(g, W); return; }
  if (tool === 'knife' && screen === 1) { knifeStroke(g, W); return; }
  if (tool === 'grillbrush' && screen === 0) {
    if (!inGrate(tw) || lidT > 0.4) return;
    g.acted = true;
    if (grimeMarks.length) {
      const before = grime, q = lToGrill(tw), rad = 70 / L.grill.R;
      for (const m of grimeMarks) if (hyp(m.x - q.x, m.y - q.y) < rad) m.a -= wstep * 0.006;
      grimeMarks = grimeMarks.filter(m => m.a > 0.03); recalcGrime();
      g.cleaned = (g.cleaned || 0) + Math.max(0, before - grime);
      if (g.cleaned > 0.08) { g.cleaned -= 0.08; addStars(1, tw.x, tw.y - 30); }
      if (Math.random() < 0.3) particles.push({ type: 'spark', x: tw.x, y: tw.y, vx: rand(-90, 90), vy: rand(-120, 0), life: 0.5, max: 0.5, size: rand(8, 14), rot: 0, vr: 4, col: '#fff' });
      if (time - (g.lastScrub || 0) > 0.1) { SFX.scrub(); g.lastScrub = time; }
      if (!grimeMarks.length) { toast('Sparkly clean grill!', 1.8); SFX.chime(); }
    } else if (time - (g.lastScrub || 0) > 1.2) { toast('The grill is already clean!', 1.4); g.lastScrub = time; }
    return;
  }
  if (tool === 'saucebrush' && screen === 0) {
    const it = lidT < 0.4 ? grillItemAt(tw) : null; if (!it) return;
    g.acted = true;
    const v = Math.max(it.sides[it.down], upVal(it));
    it.glaze = clamp(it.glaze + wstep * 0.0024);
    if (Math.random() < 0.25) particles.push({ type: 'drip', x: tw.x, y: tw.y, vx: rand(-30, 30), vy: rand(20, 60), life: 0.5, max: 0.5, size: rand(5, 9), col: '#6b2a12' });
    const lvl = Math.floor(it.glaze / 0.34);
    if (lvl > it.glazeStars) { it.glazeStars = lvl; if (v >= 0.55) addStars(2, tw.x, tw.y - 30); else toast('Baste near the end of cooking for stars!', 2); }
  }
}
// called every frame: resting the flipper or tongs head on food grabs it
function updateWandDwell(dt) {
  const g = gesture;
  if (!g || g.kind !== 'wand' || g.flicked || held || g.endDrag || !pointer.down) return;
  const tool = curTool(); if (tool !== 'flipper' && tool !== 'tongs') return;
  const it = wandItemAt(wandAt(screen));
  if (it !== g.dwellItem) {
    g.dwellItem = it; g.dwell = 0; g.pressMode = false;
    if (it && tool === 'flipper') {
      // brought down onto it from above = press it; brought in from below = slide under (hold to pick up)
      const c = grillToL(it.x, it.y);
      g.pressMode = screen === 0 && !MEAT[it.kind].quarter && wandAt(screen).y < c.y - MEAT[it.kind].hitR * L.grill.R * 0.4;   // came in through its top part
      if (!g.pressMode) SFX.squish();
    }
    return;
  }
  if (!it || g.pressMode) return;   // pressing: no grab ring
  g.dwell += dt;
  if (g.dwell >= GRAB_TIME) { g.acted = true; wandGrab(g); }
}

function onUp(e, p) {
  pointer.down = false;
  const g = gesture; gesture = null;
  if (!g) return;
  const dt = time - g.t0, tap = g.moved < 16 && dt < 0.4;
  switch (g.kind) {
    case 'btn': {
      const b = g.btn, hit = b.r ? (b === L.lidBtn ? inCircle(p, b) : inCircle(toWorld(p), b)) : inRect(b.world ? toWorld(p) : p, b);
      if (hit) pressButton(b); break;
    }
    case 'drag': dropHeld(g, tap, dt); break;
    case 'skillet': {   // let go over the bin: the pan (and any eggs in it) goes in the bin
      const bin = L.bins[0], w = toWorld(p);
      if (skillet && hyp(w.x - bin.x, w.y - bin.y) < bin.r * 1.4) { items = items.filter(i => !(i.inPan && i.st === 'grill')); skillet = null; SFX.fall(); binPop = 1; popText('Pan away!', bin.x, bin.y - 90, '#ffe0ec', 40); }
      else SFX.squish();
      break;
    }
    case 'wand': {
      const tool = curTool(), W = wandAt(screen), wasCarrying = !!(held && held.tool);
      if (held && held.tool && tool === 'flipper' && screen === 0 && isFlick(g, p)) flipHeld(g);   // flick up and let go = flip
      else if (held && held.tool) dropHeld(g, false, dt);              // letting go drops it
      else if (g.endDrag) {
        const it = g.endDrag.it, sp = toScr(W), bin = L.bins[screen];
        if (inRect(sp, L.shelf) || inRect(sp, L.tabs[1])) sendToShelf(it, true);
        else if (hyp(W.x - bin.x, W.y - bin.y) < bin.r * 1.25) { held = { src: 'grill', item: it, origin: { st: 'grill', x: it.x, y: it.y }, x: sp.x, y: sp.y, tool: true }; it.st = 'held'; dropHeld(g, false, dt); }
        else { landOnGrill(it); SFX.squish(); }   // swung to a new spot
      }
      else if (g.flicked) { /* already flipped */ }
      else if (tool === 'knife' && screen === 1) { if (g.moved > 30) tryCut({ item: g.item, tpath: g.tpath }); else if (tap) toast('Saw the blade up and down across the chicken to slice it.', 2); }
      else if (tap) {
        if (tool === 'knife') { const it = lidT < 0.4 ? grillItemAt(W) : null; if (it) peek(it); else toast('Move the Knife onto grilled food, then tap the handle to peek inside.', 2.2); }
        else if (tool === 'flipper') toast('Rest the Flipper on food and hold to scoop it up. While you hold it, flick up and let go to flip!', 2.8);
        else if (tool === 'tongs') toast('Rest the Tongs on food and hold to grab it. Grab an end to swing it around.', 2.6);
      }
      tongsClosed = false; const off = wandOffScreen(screen); clampWand(screen); wandHomeIfOff(screen, off);
      if (screen === 0) pressTarget = null;   // pressing only lasts while you hold the Flipper
      break;
    }
    case 'stroke': if (!g.strokeStack || g.strokeStack === plate) endStroke(); else { squeeze(false); shapeCache = null; } break;
    case 'pan': {
      const v = (p.x - g.start.x) / Math.max(0.05, dt);
      const cur = camX() / LW; pan = 0; camT = cur;
      if ((p.x - g.start.x < -LW * 0.12 || v < -900) && screen === 0) goScreen(1);
      else if ((p.x - g.start.x > LW * 0.12 || v > 900) && screen === 1) goScreen(0);
      break;
    }
  }
}

function pressButton(b) {
  SFX.click();
  if (b === L.btnMusic) {
    openPause();
  } else if (b.scr !== undefined) {
    goScreen(b.scr);
  } else if (b === L.lidBtn || b === L.lidHandle) {
    lidOn = !lidOn; SFX.lid(); toast(lidOn ? 'Lid on: cooks much faster, warms the top side and melts cheese!' : 'Lid off!', 2);
  } else if (b.k === 'serve') {
    if (!plateBase()) { toast('Build the dish on the plate first!', 2); return; }
    serve();
  } else if (b.k === 'clear') {
    if (!plate.layers.length && !plate.strokes.length) { toast('The plate is already empty.', 1.5); return; }
    plate.layers.forEach(l => { const q = plateToL(l.x, l.y); particles.push({ type: 'fall', img: l.item ? itemImg(l.item) : IMG[l.img], x: q.x, y: q.y, vx: rand(-80, 80), vy: -200, life: 1, max: 1, size: (l.size || 0.5) * L.plate.d * 0.8, rot: l.rot, vr: rand(-4, 4) }); });
    plate = newPlate(); lostSet = new Set(); SFX.fall(); toast('Plate cleared.', 1.5);
  } else if (b.k) { // tool
    if (b.k === 'sauce') { saucePop = !saucePop; if (saucePop) toast(TOOL_TIP.sauce, 2.6); return; }
    toolBy[screen] = b.k; store.set(screen ? 'toolP' : 'toolG', b.k); saucePop = false; SFX.wand();
    wandPos[screen] = wandSpawn(screen); wandPop = { s: screen, t: time }; SFX.star();
    { const g = wandGeom(screen), mx = g.tip.x + g.dir.x * g.len * 0.45, my = g.tip.y + g.dir.y * g.len * 0.45; for (let i = 0; i < 14; i++) { const a = rand(0, TAU), v = rand(200, 420); particles.push({ type: 'spark', x: mx, y: my, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 100, life: 0.6, max: 0.6, size: rand(10, 18), rot: rand(0, TAU), vr: rand(-6, 6), col: pick(['#ffd84d', '#ff8fbf', '#fff']) }); } }
    toast(screen === 1 ? TOOL_TIP_PREP[b.k] : TOOL_TIP[b.k], 3);
  }
}

function lostTopping(k, wx, wy, img, rot, size) {
  lostSet.add(k);
  particles.push({ type: 'fall', img: IMG[img], x: wx, y: wy, vx: rand(-60, 60), vy: -120, life: 1.2, max: 1.2, size, rot, vr: rand(-5, 5) });
  SFX.fall(); popText('Missed!', wx, wy - 40, '#ffe0ec'); setFace('embarrassed', 2); say(pick(['Oops!', 'Eek!', 'Noo…']), 1.6);
  toast(ING[k].name + ' is gone for this meal.', 2.2);
}

function sendToShelf(it, fromGrill, want) {
  const free = want != null && !shelfItem(want) ? want : [0, 1, 2].find(i => !shelfItem(i));
  if (free === undefined) { toast('The shelf only holds 3 cooked foods. Use one first!', 2); return false; }
  it.st = 'shelf'; it.slot = free; it.anim = null; SFX.squish();
  if (fromGrill) { toast(it.kind === 'chicken' ? 'On the shelf! On the Prep table, put the chicken on the board to slice it.' : 'On the shelf! Take it to the plate on the Prep table.', 2.6); }
  if (grime > 0.45) toast('The grate is getting dirty. Scrub it with the Grill brush!', 3);
  return true;
}
function sendToBoard(it, w) {
  const b = boardItem(); if (b && b !== it) { toast('The cutting board already has something on it!', 1.8); return false; }
  const a = L.boardArea, x = clamp(w.x, a.x0, a.x1), y = clamp(w.y, a.y0, a.y1);
  it.st = 'board'; it.bx = (x - L.plate.cx) / L.plate.d; it.by = (y - L.plate.cy) / L.plate.d; it.anim = null; SFX.squish(); return true;
}

function dropHeld(g, tap, dt) {
  const h = held; held = null; if (!h) return;
  const sp = { x: h.x, y: h.y }, w = toWorld(sp);
  const overShelf = inRect(sp, L.shelf) || inRect(sp, L.tools) || (!h.tool && (inRect(pointer, L.shelf) || inRect(pointer, L.tools)));
  const overTab = L.tabs.find(t => inRect(sp, t) || (!h.tool && inRect(pointer, t)));
  const bin = L.bins[screen], overBin = hyp(w.x - bin.x, w.y - bin.y) < bin.r * 1.25;
  if (h.stack) { if (tap) { restoreStack(h); return; } dropStack(h, w, sp, overShelf || !!overTab, overBin); return; }
  if (h.plateHeld) { dropPlate(h, w, overBin); return; }
  if (overBin) {
    if (h.item && h.src !== 'shelf') {
      const it = h.item; items = items.filter(i => i !== it);
      particles.push({ type: 'fall', img: itemImg(it), x: bin.x, y: bin.y - 40, vx: 0, vy: -160, life: 0.6, max: 0.6, size: MEAT[it.kind].grill * L.grill.R * 0.6, rot: it.rot, vr: 6 });
      SFX.fall(); binPop = 1; popText(maxSide(it) >= BURNT ? 'Tossed!' : 'Binned', bin.x, bin.y - 90, '#ffe0ec', 40);
      if (maxSide(it) >= BURNT) say(pick(['Bye-bye, charcoal!', 'Into the bin!', 'We don\u2019t talk about that one.']), 2);
      return;
    }
    return; // nothing bought yet: just cancel
  }
  // ---- meat already in play
  if (h.item && h.src !== 'shelf') {
    const it = h.item, back = () => { it.st = h.origin.st; if (h.origin.st === 'shelf') it.slot = h.origin.slot; else { it.x = h.origin.x; it.y = h.origin.y; it.bx = h.origin.bx; it.by = h.origin.by; } };
    if (tap && !h.tool) { back(); return; }
    if (tap) { back(); if (h.origin.st === 'board') toast(it.kind === 'chicken' && !it.sliced ? 'Slice the chicken with the Knife first!' : 'Drag the slices onto the salad.', 2); return; }
    if (overShelf || (overTab && overTab.scr === 1 && h.origin.st === 'grill')) {
      if (h.origin.st === 'shelf') { back(); return; }
      const ck = L.shelfCells[screen].find(c => COOKED.includes(c.k) && inRect(sp, c));   // the Cooked spot it was dropped on, if free
      if (!sendToShelf(it, h.origin.st === 'grill', ck ? COOKED.indexOf(ck.k) : null)) back(); return;
    }
    if (screen === 1) {
      if (stackAt(w)) { if (placeMeatOnPlate(it, w)) return; back(); return; }
      if (inPrep(w)) {
        if (it.kind === 'chicken' || (it.kind === 'gcheese' && it.built)) { if (!sendToBoard(it, w)) back(); else if (it.kind === 'chicken' && !it.sliced) toast('Pick the Knife and swipe down across the chicken to slice it.', 3); return; }
        if (placeMeatOnPlate(it, w)) return;
        toast('Put a bun down first, then the ' + MEAT[it.kind].name.toLowerCase() + ' on it.', 2.2); back(); return;
      }
      back(); return;
    }
    if (h.origin.st === 'grill' && !overShelf && !inGrate(w)) { back(); toast('Move cooked food to the shelf first!', 2); return; }
    if (inGrate(w) && lidT < 0.4) {
      const q = lToGrill(w);
      if (it.kind === 'egg') { if (!inSkillet(q) || panEggs().some(e => e !== it)) { back(); toast(inSkillet(q) ? 'The pan is full!' : 'Eggs cook in the pan!', 1.8); return; } placeInPan(it); SFX.squish(); return; }
      if (inSkillet(q)) { back(); toast('The pan is just for eggs!', 1.8); return; }
      const d = hyp(q.x, q.y); const k = d > 0.8 ? 0.8 / d : 1; it.st = 'grill'; it.inPan = false; it.x = q.x * k; it.y = q.y * k; landOnGrill(it); SFX.squish(); return;
    }
    back(); return;
  }
  dropIngredient(h, w, overShelf, overTab);
}
// a toasting bottom bun becomes a grilled cheese being built (it keeps its spot and its toast, side down)
function bunToSandwich(it) {
  const sw = Object.assign(newMeat('gcheese'), { x: it.x, y: it.y, rot: it.rot, st: it.st, slot: it.slot, built: false, cheeseIn: false, bacon: false, landed: it.landed });
  sw.sides[0] = it.sides[0]; sw.down = 0;
  items = items.map(i => i === it ? sw : i); return sw;
}
// one step of building a grilled cheese (on the board or on the grill): cheese, bacon if wanted, then the second bottom bun
function addToSandwich(sw, h, w, payIf) {
  const onGrill = sw.st === 'grill', c = onGrill ? grillToL(sw.x, sw.y) : sw.st === 'board' ? boardPos(sw) : w;
  if (h.k === 'cheese') { if (sw.cheeseIn) { toast('It already has cheese!', 1.6); return; } sw.cheeseIn = true; payIf('cheese', w.x, w.y); SFX.squish(); return; }
  if (h.k === 'bacon') { if (sw.bacon) { toast('It already has bacon!', 1.6); return; } sw.bacon = true; payIf('bacon', w.x, w.y); SFX.squish(); return; }
  if (h.k === 'bun_bottom') {
    if (!sw.cheeseIn) { toast('Cheese goes in the middle first!', 1.8); return; }
    sw.built = true; payIf('bun_bottom', w.x, w.y); SFX.pop(); popText('Sandwich!', c.x, c.y - 80);
    toast(onGrill ? 'Grill both sides: scoop it up with the Flipper, flick up and let go to flip!' : 'Now grill it: drag it onto the grill and toast both sides!', 3.4); return;
  }
  toast('Grilled cheese: bottom bun, cheese' + (order.bacon ? ', bacon' : '') + ', then another bottom bun.', 2.2);
}
function dropIngredient(h, w, overShelf, overTab) {
  const payIf = (k, x, y) => { if (!h.prepaid) pay(k, x, y); };
  const sp = { x: h.x, y: h.y };
  // one tomato / onion button: slices on burgers and hot dogs, chopped pieces on a salad
  if ((h.k === 'tomato' || h.k === 'onion') && !h.item && plateDish() === 'salad') { h.k = 's_' + h.k; h.img = pick(ING[h.k].imgs || [ING[h.k].img]); }
  const ing = ING[h.k];
  // ---- the frying pan
  if (ing.type === 'skillet') {
    if (screen !== 0 || !inGrate(w)) { if (!overShelf) toast('Put the pan on the grill!', 1.6); return; }
    if (lidT > 0.4) { toast('Open the lid first!', 1.6); return; }
    if (skillet) { toast('There\u2019s already a pan on the grill.', 1.8); return; }
    skillet = { ...clampSkillet(lToGrill(w)), rot: h.rot || 0 }; SFX.lid();
    if (!tipsSeen.skillet) { tipsSeen.skillet = 1; toast('Crack eggs into the pan! Drag the pan by its handle to move it, or into the bin to put it away.', 3.4); }
    return;
  }
  // ---- raw meat from the shelf
  if (ing.type === 'meat') {
    if (screen === 0 && inGrate(w) && h.k === 'egg') {   // eggs get cracked into the pan
      if (lidT > 0.4) { toast('Open the lid first!', 1.6); return; }
      const q = lToGrill(w);
      if (!skillet) { toast('Put the frying pan on the grill first (it\u2019s on the shelf)!', 2.4); return; }
      if (!inSkillet(q)) { toast('Crack the egg into the pan!', 1.8); return; }
      if (panEggs().length) { toast('The pan is full! One egg at a time.', 1.8); return; }
      const it = h.item; it.rot = rand(-0.5, 0.5); placeInPan(it); items.push(it); payIf('egg', w.x, w.y);
      particles.push({ type: 'fall', img: IMG.egg_cracked, x: w.x, y: w.y - 30, vx: rand(-40, 40), vy: -140, life: 0.8, max: 0.8, size: L.grill.R * 0.34, rot: rand(-0.4, 0.4), vr: rand(-3, 3) });
      SFX.chop(); SFX.squish(); noise(0.4, 4500, 0.18, 0.6);
      if (!tipsSeen.egg) { tipsSeen.egg = 1; toast('Over easy: don\u2019t flip it, take it off while the yolk is still soft. Fried: flip it once and cook it through.', 4); }
      return;
    }
    if (screen === 0 && inGrate(w) && inSkillet(lToGrill(w))) { toast('The pan is just for eggs!', 1.8); return; }
    if (screen === 0 && inGrate(w)) {
      if (lidT > 0.4) { toast('Open the lid first!', 1.6); return; }
      const q = lToGrill(w), d = hyp(q.x, q.y), k = d > 0.8 ? 0.8 / d : 1;
      const it = h.item; it.st = 'grill'; it.x = q.x * k; it.y = q.y * k; it.rot = h.item.rot; landOnGrill(it); items.push(it);
      payIf(h.k, w.x, w.y);
      SFX.squish(); noise(0.5, 4000, 0.2, 0.7);
      if (!tipsSeen[it.kind]) { tipsSeen[it.kind] = 1; toast(it.kind === 'hotdog' ? 'Hot dogs cook on the side touching the grill. Swing an end with the Tongs to turn it a quarter. Keep turning until it looks done all over!' : 'Watch the steam: it builds up as the bottom cooks. Big fluffy clouds = ready to flip!', 3.8); }
      return;
    }
    if (!overShelf) toast('Raw food goes on the grill!', 1.6);
    return;
  }
  // ---- on a Cooked spot: cheese on a toasting bottom bun, or the next layer of a grilled cheese being built
  { const cc = h.x != null && (h.k === 'cheese' || h.k === 'bacon' || h.k === 'bun_bottom') ? L.shelfCells[screen].find(c => COOKED.includes(c.k) && inRect(sp, c)) : null;
    let ci = cc ? cookedCellItem(cc.k) : null;
    if (ci && ci.kind === 'tbun_bottom' && h.k === 'cheese') ci = bunToSandwich(ci);
    if (ci && ci.kind === 'gcheese' && !ci.built) { addToSandwich(ci, h, w, payIf); return; } }
  // ---- a bun dropped on a Cooked spot (either shelf) waits there to be toasted on the grill
  const ckCell = BUN_TOAST[h.k] ? L.shelfCells[screen].find(c => COOKED.includes(c.k) && inRect(sp, c)) : null;
  if (ckCell) {
    const it = Object.assign(newMeat(BUN_TOAST[h.k]), { rot: 0 });
    if (!sendToShelf(it, false, COOKED.indexOf(ckCell.k))) return;
    items.push(it); payIf(h.k, w.x, w.y);
    if (!tipsSeen.toastBun) { tipsSeen.toastBun = 1; toast('Bun on the shelf! Drag it onto the grill to toast it, then back to the shelf and onto the plate.', 3.4); }
    return;
  }
  if (overShelf || overTab) return; // cancelled
  // ---- the grill: cheese on a patty, a grilled cheese built right on the grill, buns to toast
  if (screen === 0) {
    if (!inGrate(w)) return;   // not on the grill: cancelled, nothing paid
    if (lidT > 0.4) { toast('Open the lid first!', 1.6); return; }
    const it = grillItemAt(w);
    // a grilled cheese being built on the grill: cheese, bacon (if wanted), then the second bottom bun
    if (it && it.kind === 'gcheese' && !it.built) { addToSandwich(it, h, w, payIf); return; }
    // cheese on a toasting bottom bun on a grilled cheese order starts the grilled cheese right there
    if (it && it.kind === 'tbun_bottom' && h.k === 'cheese') { addToSandwich(bunToSandwich(it), h, w, payIf); return; }
    if (h.k === 'cheese') {
      if (it && it.kind === 'patty' && !it.cheese) {
        const c = grillToL(it.x, it.y), sz = MEAT.patty.grill * L.grill.R;
        const dx = (w.x - c.x) / sz, dy = (w.y - c.y) / sz, d = hyp(dx, dy);
        const cov = circleOverlapFrac(d, 0.5, 0.5); if (cov < 0.2) { toast('Missed the patty! Try again.', 1.6); return; }
        const acc = clamp(0.45 * cov + 0.55 * (1 - d / 0.5));
        it.cheese = { dx, dy, rot: h.rot, melt: 0, acc }; payIf('cheese', w.x, w.y);
        SFX.squish(); popText(accLabel(acc), w.x, w.y - 50); addStars(accStars(acc), w.x, w.y - 20);
        if (!lidOn) toast('Put the lid on to melt the cheese!', 2.2);
        return;
      }
      toast('Cheese goes on a patty, or on a bottom bun for a grilled cheese.', 2.2); return;
    }
    if (BUN_TOAST[h.k]) {   // a bun carried over from the Prep shelf goes straight on the grill
      const q = lToGrill(w);
      if (inSkillet(q)) { toast('The pan is just for eggs!', 1.8); return; }
      const d = hyp(q.x, q.y), k = d > 0.8 ? 0.8 / d : 1;
      const b = Object.assign(newMeat(BUN_TOAST[h.k]), { st: 'grill', x: q.x * k, y: q.y * k, rot: h.rot || 0 });
      landOnGrill(b); items.push(b); payIf(h.k, w.x, w.y); SFX.squish();
      if (h.k === 'bun_bottom' && !tipsSeen.gcGrill) { tipsSeen.gcGrill = 1; toast('Toasting! Drop cheese on a bottom bun to build a grilled cheese right here.', 3); }
      return;
    }
    toast(ing.name + ' goes on the plate (Prep table).', 1.8); return;
  }
  // ---- the plate itself: set it down anywhere on the board (an empty plate can be moved)
  if (ing.type === 'plate') {
    if (plate.placed && stackFood(plate).length) { toast('There\u2019s already a plate with food on it!', 2); return; }
    if (!inPrep(w)) { toast('Set the plate down on the cutting board!', 1.8); return; }
    plate.placed = true; plate.ox = (w.x - L.plate.cx) / L.plate.d; plate.oy = (w.y - L.plate.cy) / L.plate.d;
    const c = plateCenter(); SFX.lid(); popText('Plate ready!', c.x, c.y - L.plate.d * 0.4, '#fff6c8', 44);
    if (!order.plateHint) { order.plateHint = true; toast(order.dish === 'grilledcheese' ? 'Build the grilled cheese on the board or the grill, grill it, then put it on the plate!' : 'Build the ' + dishTitle(order).toLowerCase() + ' on the plate, or on the board and carry it over!', 3); }
    return;
  }
  // ---- food: onto the stack under it (the plate, or one on the board); a bun on a free spot starts a new stack on the board
  const tgt = stackAt(w);
  if (!tgt) {
    if (!inPrep(w)) return;   // off the board: cancelled, nothing paid
    if (BUN_TOAST[h.k]) {
      const s = newStack(w); boardStacks.push(s); withStack(s, () => dropOnStack(h, w, payIf));
      if (!s.layers.length) boardStacks = boardStacks.filter(x => x !== s);
      else if (!tipsSeen.boardStack) { tipsSeen.boardStack = 1; toast('Build it right here on the board! The Flipper scoops up the whole stack; the Tongs pick up one piece.', 3.4); }
      return;
    }
    if (ing.type === 'base') toast(plate.placed ? 'Salad greens go on the plate!' : 'Put a plate down for the salad first (it\u2019s on the shelf)!', 2.2);
    else toast('Missed! Drop it on the food.', 1.6);
    return;
  }
  withStack(tgt, () => dropOnStack(h, w, payIf));
}
// an ingredient dropped onto a stack: the plate, or a stack on the board (plate points at it)
function dropOnStack(h, w, payIf) {
  const ing = ING[h.k];
  const pp = lToPlate(w);
  // an egg sandwich's second bottom bun is its lid
  const asCap = h.k === 'bun_bottom' && plateBases().some(b => b.k === 'bun_bottom');
  const isCap = h.k === 'bun_top' || asCap;
  // ---- a closed sandwich (it has its lid) is locked: anything dropped on top is a garnish; sauce on top is fine
  if (closedStack(plate) && (ing.type !== 'base' || asCap)) {
    if (isCap || BUN_TOAST[h.k]) { toast('It\u2019s already closed!', 1.6); return; }
    const onIt = placeAccuracy(pp, 0.02) >= 0;
    if (!onIt && (plate.stack || !inPlate(w))) { toast('Missed! Try again.', 1.6); return; }
    payIf(h.k, w.x, w.y);
    plate.layers.push({ k: h.k, img: h.img, x: pp.x, y: pp.y, rot: h.rot, size: Math.min(ing.size * 0.75, 0.24), garnish: true, onFood: onIt });
    SFX.pop(); popText('Garnish!', w.x, w.y - 40, '#e9ffd9', 40); shapeCache = null;
    if (onIt && !tipsSeen.closedGarnish) { tipsSeen.closedGarnish = 1; toast('It\u2019s closed! Toppings on top are just garnish. Order toppings go inside, before the top bun.', 3.6); }
    return;
  }
  // ---- bases (they sit on top of any garnish already on the plate)
  if (ing.type === 'base' && !asCap) {
    if (!inPlate(w)) { toast('Put it on the plate!', 1.5); return; }
    if (plate.stack && ing.dish === 'salad') { toast('Salad greens go on the plate!', 2); return; }
    const bases = plateBases(), dish = ing.dish, maxB = dish === 'hotdog' && order.dish === 'hotdog' ? order.n || 1 : 1;
    if (bases.length && (ING[bases[0].k].dish !== dish || bases.length >= maxB)) { toast(plate.stack ? 'There\u2019s already food there.' : 'There\u2019s already food on this plate. Lift it off with the Tongs, or use Clear.', 2.4); return; }
    let size = ing.size, x, y;
    if (dish === 'hotdog' && maxB > 1) {
      size = ing.size * 0.8; x = clamp(pp.x, -0.06, 0.06);
      y = bases.length ? -bases[0].y : (pp.y < 0 ? -0.17 : 0.17);
    } else { const r = hyp(pp.x, pp.y), k = r > 0.14 ? 0.14 / r : 1; x = pp.x * k; y = pp.y * k; }
    plate.layers.push({ k: h.k, img: h.img, x, y, rot: ing.vert ? Math.PI / 2 + h.rot : h.rot, size });
    shapeCache = null; payIf(h.k, w.x, w.y); SFX.pop();
    if (dish !== baseDish(order.dish) && !plate.stack) toast('Hmm, the order is a ' + dishTitle(order).toLowerCase() + '…', 2.2);
    else if (dish === 'hotdog' && maxB > 1 && bases.length === 0) toast('This order needs 2 hot dogs: add the second bun too!', 2.4);
    return;
  }
  // ---- a lone top bun starts its own stack on the board
  const sz = ing.size;
  if (plate.stack && !stackFood(plate).length) { plate.layers.push({ k: h.k, img: h.img, x: pp.x, y: pp.y, rot: h.rot, size: sz, acc: 1 }); payIf(h.k, w.x, w.y); SFX.pop(); return; }
  // ---- toppings & top bun: dropped off the food = missed (not used, not charged)
  // dropped with its centre on the food = a topping (scored on accuracy); on the plate but off the food = a garnish
  const onFood = hyp(pp.x, pp.y) < 0.7 && placeAccuracy(pp, 0.02) >= 0;
  const acc = onFood ? Math.max(0.05, placeAccuracy(pp, sz)) : -1;
  if (h.k === 'bun_top' && plateDish() !== 'burger') { toast('Top buns are for burgers!', 1.8); return; }
  if (acc < 0) {
    if (isCap) { toast('Missed! Try again.', 1.6); return; }
    if (!inPlate(w) || plate.stack) { toast(plate.stack ? 'Missed! Drop it on the food.' : 'Missed the plate! Try again.', 1.6); SFX.click(); return; }   // nothing is lost or paid for
    payIf(h.k, w.x, w.y);
    {
      plate.layers.push({ k: h.k, img: h.img, x: pp.x, y: pp.y, rot: h.rot, size: Math.min(sz * 0.75, 0.24), garnish: true });
      SFX.pop(); popText('Garnish!', w.x, w.y - 40, '#e9ffd9', 40); shapeCache = null;
      if (!tipsSeen.garnish) { tipsSeen.garnish = 1; toast('Garnishes on the plate rim earn style points when you serve!', 3); }
      return;
    }
  }
  plate.layers.push({ k: h.k, img: h.img, x: pp.x, y: pp.y, rot: h.rot, size: sz, acc, ...(asCap ? { cap: true } : {}) });
  payIf(h.k, w.x, w.y); SFX.squish(); popText(accLabel(acc), w.x, w.y - 50); addStars(accStars(acc), w.x, w.y - 20);
  if (acc >= 0.85) setFace('happy', 1.2);
}

// a toasted bun goes on the plate just like a fresh one (no charge, it's paid for), keeping its toast colour
function placeToastBun(it, w) {
  const k = MEAT[it.kind].bun, before = plate.layers.length;
  dropIngredient({ src: 'shelf', k, img: ING[k].img, rot: ING[k].type === 'cap' ? rand(-0.3, 0.3) : 0, prepaid: true }, w, false, null);
  if (plate.layers.length > before) { plate.layers[plate.layers.length - 1].toast = it.sides[0]; items = items.filter(i => i !== it); it.st = 'plate'; return true; }
  return false;
}
// cooked food (or a toasted bun) dropped on the Prep table: onto the stack under it, or a new stack on the board
function placeMeatOnPlate(it, w) {
  const tgt = stackAt(w);
  if (tgt) return withStack(tgt, () => placeMeatOnStack(it, w));
  if (!inPrep(w) || !(MEAT[it.kind].bun || (it.kind === 'gcheese' && !it.built))) return false;
  const s = newStack(w); boardStacks.push(s);
  const ok = withStack(s, () => itemToStack(it, w));
  if (!ok || !s.layers.length) boardStacks = boardStacks.filter(x => x !== s);
  return ok;
}
function placeMeatOnStack(it, w) {
  if (!plate.placed) { toast('Put a plate on the board first!', 2); return false; }
  if (closedStack(plate) && !(it.kind === 'gcheese' && it.built && !stackFood(plate).length)) { toast('That sandwich is already closed!', 1.8); return false; }
  if (MEAT[it.kind].bun) return placeToastBun(it, w);
  if (it.kind === 'egg') {
    const bs = plateBases(), b = bs[0];
    if (!b) { toast('Put a bottom bun on the plate first!', 2); return false; }
    if (ING[b.k].dish !== 'burger') { toast('Eggs go on burgers and egg sandwiches!', 2); return false; }
    if (plate.layers.some(l => l.item && l.item.kind === 'egg')) { toast('There\u2019s already an egg on it!', 1.8); return false; }
    const pp = lToPlate(w), sz = MEAT.egg.plate, acc = placeAccuracy(pp, sz, b);
    if (acc < 0) { toast('Missed! Drop it right on the bun.', 2); return false; }
    const meats = plate.layers.filter(l => l.item);
    items = items.filter(i => i !== it); it.st = 'plate';
    plate.layers.push({ k: 'egg', item: it, x: pp.x, y: pp.y - meats.length * 0.035, rot: it.rot, size: sz, acc, on: b });
    SFX.squish(); popText(accLabel(acc), w.x, w.y - 50); addStars(accStars(acc), w.x, w.y - 20);
    return true;
  }
  if (it.kind === 'gcheese') {   // the grilled cheese is the whole dish: it sits right on the plate
    if (!it.built) return itemToStack(it, w);   // still being built: it comes apart into its layers (bun, cheese, bacon)
    if (plateBases().length) { toast(plate.stack ? 'There\u2019s already food there.' : 'There\u2019s already food on this plate. Lift it off with the Tongs, or use Clear.', 2.4); return false; }
    const pp = lToPlate(w), r = hyp(pp.x, pp.y), k = r > 0.14 ? 0.14 / r : 1;
    items = items.filter(i => i !== it); it.st = 'plate';
    plate.layers.push({ k: 'gcheese', item: it, x: pp.x * k, y: pp.y * k, rot: it.rot, size: MEAT.gcheese.plate, acc: 1 });
    shapeCache = null; SFX.squish(); popText('Yum!', w.x, w.y - 50);
    if (order.dish !== 'grilledcheese') toast('Hmm, the order is a ' + dishTitle(order).toLowerCase() + '…', 2.2);
    return true;
  }
  const pp = lToPlate(w), bases = plateBases();
  // chicken goes whole on a bun (chicken burger) or sliced on the greens (salad)
  let need = { patty: 'burger', hotdog: 'hotdog', chicken: 'salad' }[it.kind];
  if (it.kind === 'chicken' && (bases.length ? ING[bases[0].k].dish === 'burger' : order.dish === 'chickenburger')) need = 'burger';
  if (!bases.length) { toast('Put the ' + { burger: 'bottom bun', hotdog: 'hot dog bun', salad: 'lettuce' }[need] + ' on the plate first!', 2.4); return false; }
  if (ING[bases[0].k].dish !== need) { toast('That doesn’t go on this plate!', 2); return false; }
  const meats = plate.layers.filter(l => l.item && l.item.kind !== 'egg');
  let b;
  if (need === 'hotdog') {
    b = baseNear(pp);
    if (meats.some(l => l.on === b)) { b = bases.find(x => !meats.some(l => l.on === x)); if (!b) { toast('Every bun already has a hot dog!', 2); return false; } }
  } else {
    b = bases[0];
    if (meats.length >= (need === 'burger' && it.kind === 'patty' && !meats.some(l => l.k === 'chicken') ? 3 : 1)) { toast(need === 'burger' ? 'That’s a tall enough stack!' : 'There’s already one on the plate!', 2); return false; }
  }
  if (it.kind === 'chicken' && !it.sliced && need === 'salad') { toast('Slice the chicken on the board first!', 2.4); return false; }
  const sz = MEAT[it.kind].plate * (need === 'hotdog' ? b.size / ING.bun_hotdog.size : 1);
  let acc = placeAccuracy(pp, it.kind === 'hotdog' ? 0.5 : sz, b);
  if (acc < 0 && need === 'hotdog') acc = placeAccuracy({ x: b.x + (pp.x - b.x) * 0.5, y: b.y }, 0.5, b) * 0.6;   // nudged into the free bun
  if (acc < 0) { toast('Missed! Drop it right on the ' + (need === 'salad' ? 'greens' : 'bun') + '.', 2); return false; }
  items = items.filter(i => i !== it); it.st = 'plate';
  const lx = need === 'hotdog' ? b.x + clamp(pp.x - b.x, -0.08, 0.08) : pp.x, ly = need === 'hotdog' ? b.y : pp.y - meats.length * 0.035;
  plate.layers.push({ k: it.kind, item: it, x: lx, y: ly, rot: it.kind === 'hotdog' ? 0 : it.rot, size: sz, acc, on: b });
  if (it.cheese) {
    const c = it.cheese;
    plate.layers.push({ k: 'cheese', img: 'top_cheese', x: lx + c.dx * sz, y: ly + c.dy * sz, rot: c.rot, size: sz * (1 + c.melt * 0.1), acc: c.acc, melt: c.melt });
    it.cheese = null;
  }
  SFX.squish(); popText(accLabel(acc), w.x, w.y - 50); addStars(accStars(acc), w.x, w.y - 20);
  return true;
}

function flipItem(it) {
  if (MEAT[it.kind].quarter) { toast('Hot dogs don\u2019t flip! Grab an end with the Tongs and swing it a quarter turn.', 2.6); return; }
  if (it.anim) return;
  const c = grillToL(it.x, it.y), dog = it.kind === 'hotdog';
  const gn = it.inPan ? 0 : stickyGunkUnder(it);   // sticks only where the grate was already dirty when it was put down (never in the pan)
  if (gn > 1.6 && Math.random() < Math.min(0.9, 0.25 + (gn - 1.6) * 0.25)) {
    it.anim = { type: 'roll', t: 0, dur: 0.25 }; popText('Stuck!', c.x, c.y - 60, '#ffe0ec');
    toast('Food is sticking! Scrub the grill with the Grill brush.', 2.4); SFX.squish(); return;
  }
  const v = it.sides[it.down];
  if (it.sides.length > 1) it.down = 1 - it.down;
  it.flipped = true; it.anim = dog ? { type: 'roll', t: 0, dur: 0.34 } : { type: 'flip', t: 0, dur: 0.38 }; SFX.flip();
  if (v >= PERFECT_LO && v <= PERFECT_HI) { popText(dog ? 'Perfect roll!' : 'Perfect flip!', c.x, c.y - 70); addStars(3, c.x, c.y - 30); setFace('happy', 1.2); }
  else if (v < 0.5) popText('Too soon!', c.x, c.y - 70, '#ffe0ec');
}
function peek(it) {
  const mn = minSide(it), mx = maxSide(it), c = grillToL(it.x, it.y);
  let t;
  if (mx >= BURNT) t = 'Burnt!'; else if (mn < 0.5) t = it.kind === 'chicken' ? 'Raw inside!' : 'Still raw!'; else if (mn < PERFECT_LO) t = it.kind === 'chicken' ? 'Still pink!' : 'Almost…'; else t = 'Cooked through!';
  popText(t, c.x, c.y - 70, mn >= PERFECT_LO && mx < BURNT ? '#d9ffd9' : '#ffe0ec', 50); SFX.chop();
}
function tryCut(g) {
  const it = g.item; if (!it || it.st !== 'board') return;
  if (it.kind !== 'chicken') { toast('Only the chicken needs slicing.', 1.6); return; }
  if (it.sliced) { toast('Already sliced! Use the Tongs to put it on the salad.', 2.4); return; }
  const bp = boardPos(it), sz = L.cutSize, wp = g.tpath.filter(q => Math.abs(q.x - bp.x) < sz * 0.5 && Math.abs(q.y - bp.y) < sz * 0.62);   // only the part over the chicken
  if (wp.length < 3) { if (!g.quiet) toast('Saw up or down across the chicken to slice!', 1.8); return; }
  const ys = wp.map(q => q.y), xs = wp.map(q => q.x);
  const span = Math.max(...ys) - Math.min(...ys), mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const cx = (mx - bp.x) / sz;
  if (span < sz * 0.38 || Math.abs(cx) > 0.42) { if (!g.quiet) toast('Saw up or down across the chicken to slice!', 1.8); return; }
  if (it.cuts.some(c => Math.abs(c - cx) < 0.09)) { if (!g.quiet) toast('Slice somewhere new!', 1.4); return; }
  it.cuts.push(cx); SFX.chop(); addStars(2, mx, bp.y - 50);
  for (let i = 0; i < 6; i++) particles.push({ type: 'spark', x: mx, y: bp.y + rand(-40, 40), vx: rand(-120, 120), vy: rand(-160, -20), life: 0.4, max: 0.4, size: rand(6, 11), rot: 0, vr: 5, col: '#fff' });
  if (it.cuts.length >= 4) { it.sliced = true; popText('Sliced!', bp.x, bp.y - 90); toast('Now use the Tongs to put the slices on the salad.', 3); }
}

function startStroke(w) {
  gesture.kind = 'stroke';
  const q = lToPlate(w);
  const spk = []; for (let i = 0; i < 7; i++) spk.push([rand(-1, 1), rand(-1, 1)]);
  plate.strokes.push({ sauce: sauceSel, pts: [[q.x, q.y]], after: plate.layers.length, spk });
  squeeze(true);
}
function addStrokePoint(w) {
  const s = plate.strokes[plate.strokes.length - 1]; if (!s) return;
  const q = lToPlate(w);
  if (hyp(q.x, q.y) > 0.5) return;
  const [lx, ly] = s.pts[s.pts.length - 1], d = hyp(q.x - lx, q.y - ly);
  if (d < 0.006) return;
  const n = Math.ceil(d / 0.012);
  for (let i = 1; i <= n; i++) s.pts.push([lerp(lx, q.x, i / n), lerp(ly, q.y, i / n)]);
}
function endStroke() {
  squeeze(false); shapeCache = null;
  if (!order) return;
  const i = order.sauces.findIndex(r => r.sauce === sauceSel);
  if (i >= 0 && plateBase()) {
    const a = sauceAccuracy(order.sauces[i]);
    const c = plateToL(plateBase().x, plateBase().y);
    popText(Math.round(a * 100) + '% ' + SHAPE_NAME[order.sauces[i].shape], c.x, c.y - L.plate.d * 0.35, a >= 0.75 ? '#d9ffd9' : '#ffffff', 44);
  }
}
function squeeze(on) { if (squeezeGain && actx) squeezeGain.gain.setTargetAtTime(on ? 0.25 : 0, actx.currentTime, 0.04); }

// ---------------------------------------------------------------- serving
function timerColor(sec, target) { const r = sec / target; return r < 0.6 ? '#4cbf62' : r < 1 ? '#e5b62a' : r < 1.4 ? '#f08a2c' : '#e04848'; }
// style points for garnishes and decorative sauce on the plate rim
function styleScore() {
  const gs = plate.layers.filter(l => l.garnish);
  let pts = 0;
  gs.forEach((l, i) => {
    const d = hyp(l.x, l.y), r = l.size / 2;
    const fit = clamp(1 - Math.max(0, d + r * 0.6 - 0.5) / (r * 0.8));            // sits on the plate, not hanging off
    const onFood = placeAccuracy({ x: l.x, y: l.y }, l.size * 0.6) >= 0 ? 0.6 : 0;  // covering the food is messy
    let crowd = 0; gs.forEach((o, j) => { if (j !== i && hyp(o.x - l.x, o.y - l.y) < (o.size + l.size) * 0.35) crowd = 0.4; });
    const p = 4 * fit * (1 - onFood) * (1 - crowd);
    pts += i < 4 ? p : p * 0.4;
  });
  // decorative sauce (dots and swirls on the rim, away from the food)
  let deco = 0;
  plate.strokes.forEach(s => s.pts.forEach(([x, y]) => { const d = hyp(x, y); if (d > 0.36 && d < 0.49 && placeAccuracy({ x, y }, 0.02) < 0) deco++; }));
  pts += Math.min(6, deco / 12);
  return Math.min(24, Math.round(pts));
}
// over easy = not flipped, taken off while the yolk is still soft; fried = flipped once and cooked through
function eggResult(it, style) {
  const v = eggVal(it);
  if (maxSide(it) >= BURNT) return { burnt: true, t: 'Burnt egg…', n: 0 };
  if (v < 0.35) return { fail: true, t: 'Raw egg!', n: 0 };
  if (style === 'fried') {
    if (!it.flipped) return { slip: true, t: 'Wanted it fried (flip it once!)', n: 0.3 };
    return v >= 0.9 ? { t: 'Fried egg, cooked through', n: 1 } : { slip: true, t: 'Egg a bit runny (wanted fried)', n: 0.3 };
  }
  if (it.flipped) return { slip: true, t: 'Wanted it over easy (no flip!)', n: 0.3 };
  if (v > 0.95) return { slip: true, t: 'Over easy, but the yolk went hard', n: 0.3 };
  if (v < 0.55) return { slip: true, t: 'Egg a bit runny', n: 0.3 };
  return { t: 'Egg over easy', n: 1 };
}
function serve() {
  const o = order, res = { lines: [], stars: 0, face: 'happy' };
  let fail = false, burnt = false, slip = false;
  const add = (t, n, ok = true) => { res.lines.push({ t, n, ok }); res.stars += n; };
  const b = plateBase(), food = plate.layers.filter(l => !l.garnish), n = o.n || 1, kind = DISH_MEAT[o.dish];
  const meats = food.filter(l => l.item && l.item.kind === kind), xn = n > 1 ? ' \u00d7' + n : '';
  if (!b || ING[b.k].dish !== baseDish(o.dish)) { fail = true; add('Wrong dish!', 0, false); }
  else if (o.dish === 'hotdog' && plateBases().length < n) { fail = true; add('Needed ' + n + ' buns', 0, false); }
  if (!meats.length) { fail = true; add('Missing the ' + MEAT[kind].name.toLowerCase(), 0, false); }
  else {
    if (meats.length < n) { fail = true; add('Only ' + meats.length + ' of ' + n + ' ' + (kind === 'patty' ? 'patties' : 'hot dogs'), 0, false); }
    if (kind === 'egg') {   // the egg sandwich's egg is its main
      const r = eggResult(meats[0].item, o.egg);
      if (r.burnt) burnt = true; if (r.fail) fail = true; if (r.slip) slip = true;
      add(r.t, Math.round(20 * r.n), !(r.burnt || r.fail || r.slip));
    } else {
    const mn = Math.min(...meats.map(l => minSide(l.item))), mx = Math.max(...meats.map(l => maxSide(l.item))), k = meats.length;
    if (mx >= BURNT) { burnt = true; add('Burnt ' + MEAT[kind].name.toLowerCase() + '…', 0, false); }
    else if (kind === 'chicken' && mn < PERFECT_LO) { fail = true; add('Pink chicken! Not safe to eat', 0, false); }
    else if (mn < 0.5) { fail = true; add('Raw inside!', 0, false); }
    else if (mn < PERFECT_LO) { slip = true; add('A little undercooked', 5 * k, false); }
    else if (mx > PERFECT_HI) add('Well done (a bit crispy)' + xn, 12 * k);
    else add('Cooked perfectly!' + xn, 20 * k);
    }
  }
  if (isBurgerish(o.dish)) { if (food.some(l => l.k === 'bun_top')) add('Top bun', 2); else { slip = true; add('Forgot the top bun', 0, false); } }
  if (o.dish === 'eggsandwich') {   // a second toasted bottom bun on top, and both buns toasted
    if (food.some(l => l.cap)) add('Top bun', 2); else { slip = true; add('Forgot the top bun', 0, false); }
    const bunsL = food.filter(l => l.k === 'bun_bottom'), raw = bunsL.filter(l => l.toast == null || l.toast < 0.5).length;
    if (raw) { slip = true; add(raw > 1 ? 'Buns weren\u2019t toasted' : 'A bun wasn\u2019t toasted', 0, false); }
  } else if (o.egg) {   // an egg on the burger
    const e = food.find(l => l.item && l.item.kind === 'egg');
    if (!e) { slip = true; add('Missing the ' + EGG_NAME[o.egg].toLowerCase(), 0, false); }
    else { const r = eggResult(e.item, o.egg); if (r.burnt || r.fail || r.slip) slip = true; add(r.t, Math.round(8 * r.n), !(r.burnt || r.fail || r.slip)); }
  }
  if (o.bacon && meats.length) { if (meats[0].item.bacon) add('Bacon inside', 2); else { slip = true; add('Forgot the bacon inside', 0, false); } }
  const need = topsNeed(o);
  o.tops.forEach(t => { const n = food.filter(l => l.k === t).length; const nm = ING[t].name + (need > 1 ? ' ×' + need : ''); if (n >= need) add(nm, 2 * need); else { slip = true; add('Missing ' + nm.toLowerCase(), 0, false); } });
  o.sauces.forEach(r => {
    const a = sauceAccuracy(r), n = Math.round(a * 15);
    const lbl = SAUCES[r.sauce].name + ' ' + SHAPE_NAME[r.shape];
    if (a < messyBelow(o)) { slip = true; add(a < 0.05 ? 'No ' + lbl : 'Messy ' + lbl, n, false); } else add(lbl + ' ' + Math.round(a * 100) + '%', n);
  });
  const gCount = plate.layers.filter(l => l.garnish).length;
  if (o.garnish) { if (gCount >= o.garnish) add('Garnish ×' + o.garnish, 4); else { slip = true; add('Needed ' + o.garnish + ' garnishes', 0, false); } }
  const core = res.stars, coreMax = 20 * n + (isBurgerish(o.dish) || o.dish === 'eggsandwich' ? 2 : 0) + (o.egg && o.dish !== 'eggsandwich' ? 8 : 0) + (o.bacon ? 2 : 0) + o.tops.length * 2 * need + o.sauces.length * 15 + (o.garnish ? 4 : 0);
  const style = styleScore(); if (style > 0) add('Style points', style);
  // toasted buns are a bit of style: golden-brown best, burnt is a shame
  const tb = plate.layers.filter(l => l.toast != null && !l.garnish);
  const tpts = tb.reduce((a, l) => a + (l.toast >= BURNT ? 0 : l.toast >= PERFECT_LO && l.toast <= PERFECT_HI ? 3 : l.toast >= 0.4 ? 1 : 0), 0), nb = tb.filter(l => l.toast >= BURNT).length;
  if (tpts) add('Toasted bun' + (tb.length > 1 ? 's' : ''), tpts);
  if (nb) { add('Burnt bun' + (nb > 1 ? 's' : ''), 0, false); if (o.dish === 'eggsandwich') slip = true; }
  // melted cheese is a bit of style too: +2 for each slice that's gooey (a grilled cheese counts its own melt)
  const melts = plate.layers.filter(l => !l.garnish && (l.k === 'cheese' ? (l.melt || 0) >= 0.6 : l.item && l.item.kind === 'gcheese' && sandwichMelt(l.item) >= 0.9)).length;
  if (melts) add('Melty cheese', melts * 2);
  const secs = time - o.start;
  if (!fail && !burnt) {
    add('Served!', 10);
    const r = secs / o.target, bonus = r < 0.6 ? 12 : r < 1 ? 6 : r < 1.4 ? 2 : 0;
    if (bonus) add('Speedy (' + fmtTime(secs) + ')', bonus);
  }
  if (o.mult > 1 && res.stars > 0) { const extra = Math.round(res.stars * (o.mult - 1)); res.lines.push({ t: 'Level bonus ×' + o.mult.toFixed(2).replace(/\.?0+$/, ''), n: extra, ok: true }); res.stars += extra; }
  if (slip && !fail && !burnt && picky(o)) { fail = true; res.lines.push({ t: 'Too sloppy for this customer!', n: 0, ok: false }); }
  const failed = fail || burnt;
  res.face = fail ? 'upset' : burnt ? 'mad' : slip ? 'embarrassed' : 'happy';
  res.during = o.stars; res.spent = o.spent; res.failed = failed; res.secs = secs;
  score += res.stars; starPulse = 1;
  // the customer pays: full price when it's right, less if something slipped, nothing if it failed; a tip for quality and speed
  const price = failed ? 0 : slip ? Math.round(menuPrice(o) * 0.7) : menuPrice(o);
  const spd = secs / o.target, tip = failed || slip ? 0 : Math.round(menuPrice(o) * tipRate(o) * clamp(core / coreMax)) + (spd < 0.6 ? 2 : spd < 1 ? 1 : 0);
  money += price + tip; if (price + tip) moneyPulse = 1; res.paid = price; res.tip = tip;
  runOrders++; ordersServed++; store.set('served', ordersServed);
  if (failed) { lives--; lifePulse = 1; lastFail = burnt ? 'burnt' : 'fail'; res.lines.push({ t: lives > 0 ? 'Lost a heart (' + lives + ' left)' : 'No hearts left!', n: 0, ok: false }); }
  if (score > best) { best = score; store.set('best', best); }
  setFace(res.face, 4);
  say({ happy: pick(['Yummy!', 'Perfect!', 'Magical!', 'Grill-iant!']), embarrassed: pick(['Almost…', 'Hehe, oops.', 'Not bad!']), mad: pick(['Hmph! Burnt!', 'Grr!', 'Too much char!']), upset: pick(['Oh no…', 'Waaah…']) }[res.face], 3);
  (res.face === 'happy' ? SFX.yay : res.face === 'embarrassed' ? SFX.chime : SFX.sad)();
  summary = { res, born: time, orderNo };
  plate.leaving = true;
  if (lives > 0) saveRun({ next: true, plate: null });   // auto save: end of the level (continue goes on to the next order)
}
function customerLeft() {
  const o = order, res = { lines: [{ t: 'The customer got tired of waiting…', n: 0, ok: false }], stars: 0, face: 'upset', during: o.stars, spent: o.spent, failed: true, secs: time - o.start, paid: 0, tip: 0 };
  lives--; lifePulse = 1; lastFail = 'slow'; runOrders++;
  res.lines.push({ t: lives > 0 ? 'Lost a heart (' + lives + ' left)' : 'No hearts left!', n: 0, ok: false });
  setFace('upset', 4); say(pick(['They left…', 'Too slow!', 'Waaah, come back!']), 3); SFX.sad();
  if (held && !held.item) held = null;
  summary = { res, born: time, orderNo }; plate.leaving = true;
  if (lives > 0) saveRun({ next: true, plate: null });   // auto save: end of the level (continue goes on to the next order)
}
function fmtTime(sec) { sec = Math.max(0, Math.floor(sec)); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
function closeSummary() {
  summary = null;
  if (lives <= 0) { gameOver('hearts'); return; }
  newOrder(); goScreen(0);
}
// ---------------------------------------------------------------- saving
// One saved run in storage ('run'). Auto-saved at the start of each level and right after each order is served;
// Save & quit (pause menu) saves the exact moment. Cleared at game over.
const SAVE_V = 1;
let saveFlag = null;   // cached: is there a saved run?
function hasSave() { if (saveFlag === null) { const r = store.get('run', null); saveFlag = !!(r && r.v === SAVE_V); } return saveFlag; }
function clearSave() { store.set('run', null); saveFlag = false; }
function snapshot(extra) {
  // food being carried goes back where it came from; a loose ingredient in hand is simply let go (it isn't paid for until dropped)
  const its = items.map(it => it.st === 'held' ? { ...it, st: 'grill', anim: null } : { ...it, anim: null });
  const marks = grimeMarks.map(m => { const { lumps, ...r } = m; return r; });
  return { v: SAVE_V, at: Date.now(), money, score, lives, runOrders, orderNo, lastDishes, lastFail, seasonIdx, items: its, plate: plate && { ...plate, leaving: false, alpha: 1, x: 0, lifted: false }, boardStacks,
    order, lost: [...lostSet], grime, grimeMarks: marks, skillet, lidOn, time, screen, sauceSel, nextId, wandPos, tipsSeen, seenPrepHint, ...extra };
}
function saveRun(extra) { if (scene === 'play' && !(held && (held.stack || held.plateHeld))) {   // (skipped for the moment a stack or plate is in hand)
  store.set('run', snapshot(extra)); saveFlag = null; } }
function continueRun() {
  const r = store.get('run', null);
  if (!r || r.v !== SAVE_V) { clearSave(); newRun(); return; }
  try {
    money = r.money; score = r.score; lives = r.lives; runOrders = r.runOrders; orderNo = r.orderNo; lastDishes = r.lastDishes || []; lastFail = r.lastFail || '';
    seasonIdx = r.seasonIdx || 0; items = r.items || []; plate = r.plate || newPlate(); boardStacks = r.boardStacks || []; order = r.order; lostSet = new Set();   // toppings are never locked out any more
    grime = r.grime || 0; grimeMarks = r.grimeMarks || []; skillet = r.skillet || null; lidOn = !!r.lidOn; lidT = lidOn ? 1 : 0; time = r.time || 0;
    screen = r.screen || 0; camT = screen; sauceSel = r.sauceSel || sauceSel; nextId = Math.max(nextId, r.nextId || 1);
    wandPos = r.wandPos || [null, null]; tipsSeen = r.tipsSeen || tipsSeen; seenPrepHint = !!r.seenPrepHint;
    held = null; gesture = null; summary = null; particles = []; toasts = []; shapeCache = null; gunkKey = ''; tongsClosed = false; wandPop = null; wandFloat = null; pressTarget = null; paused = false;
    scene = 'play';
    if (r.next || !order) newOrder();   // saved right after serving: carry on with the next order
    else toast('Welcome back! Picking up where you left off.', 2.6);
    if (musicOn) { musicMode = wantTrack(); playMusic(); }
  } catch (e) { clearSave(); newRun(); }
}
// starting a new game over a saved run ends that run: its score counts for the best score and the leaderboard
function finishSavedRun() {
  const r = store.get('run', null); clearSave();
  if (!r || r.v !== SAVE_V || !(r.score > 0)) return;
  if (r.score > best) { best = r.score; store.set('best', best); }
  const sc = r.score, lvl = r.order ? r.order.level + 1 : 1, ord = r.runOrders || 0;
  if (!playerName()) setTimeout(() => askName('Your last run scored ' + sc.toLocaleString() + '! What’s your name for the leaderboard?', () => postScore(sc, lvl, ord)), 600);
  else postScore(sc, lvl, ord);
}
function saveAndQuit() {
  if (scene !== 'play') return;
  returnHeld(); saveRun(); held = null; gesture = null; paused = false; scene = 'title'; titleConfirm = false; girl.face = 'neutral'; girl.until = 0;
  if (musicOn) { musicMode = wantTrack(); playMusic(); }
}
// ---------------------------------------------------------------- run start / game over
function newRun() {
  money = START_MONEY; score = 0; lives = 3; runOrders = 0; orderNo = 0; lastDishes = []; lastFail = '';
  items = []; boardStacks = []; grime = 0; grimeMarks = []; skillet = null; lidOn = false; held = null; summary = null; screen = 0; camT = 0; wandPos = [null, null]; tongsClosed = false; wandPop = null; wandFloat = null; pressTarget = null;
  scene = 'play'; newOrder();
}
let over = null;
function gameOver(why) {
  clearSave();
  if (score > best) { best = score; store.set('best', best); }
  const sc = score;
  let face, line;
  if (why === 'broke') { face = 'embarrassed'; line = pick(['We’re out of money… I guess we’re grill-ty of overspending!', 'Broke! That’s a rare situation… well done, actually.']); }
  else if (sc < 120) { face = 'upset'; line = pick(['Well… nobody got food poisoning. Probably.', 'That was a mis-steak. Let’s ketchup next time!']); }
  else if (sc < 350) { face = 'embarrassed'; line = pick(['Not bad! You’re a rare talent… medium-rare, anyway.', 'You’ve got sauce! Just a little more practice.']); }
  else if (sc < 800) { face = 'happy'; line = pick(['You’re on fire! The good kind, this time!', 'Bun-believable work! I relish cooking with you!']); }
  else { face = 'happy'; line = pick(['Grill-iant! You’re the toast of the patio!', 'Legendary! I’d say you’re well done, but you’re PERFECTLY done!']); }
  if (why !== 'broke' && lastFail === 'burnt' && sc < 350) { face = 'mad'; line = 'Hmph! Next time: less char, more charm.'; }
  over = { why, face, line, score: sc, orders: runOrders, born: time, newBest: sc >= best && sc > 0 };
  { const lvl = order ? order.level + 1 : 1, ord = runOrders;
    if (sc > 0 && !playerName()) setTimeout(() => askName('Nice run! What\u2019s your name?', () => postScore(sc, lvl, ord)), 900);
    else postScore(sc, lvl, ord); }
  setFace(face, 999); scene = 'over'; held = null; gesture = null;
  (face === 'happy' ? SFX.yay : SFX.sad)();
}
function overButtons() {
  const w = 310, h = 104, gap = 24, y = PORTRAIT ? LH - 260 : LH - 150, x0 = LW / 2 - (w * 3 + gap * 2) / 2;
  return ['again', 'board', 'title'].map((k, i) => ({ k, x: x0 + i * (w + gap), y, w, h }));
}
function overDown(p) {
  if (time - over.born < 0.8) return;
  const b = overButtons().find(b => inRect(p, b)); if (!b) return;
  SFX.click();
  if (b.k === 'board') { openLeaderboard(); return; }
  if (b.k === 'again') newRun(); else { scene = 'title'; girl.face = 'neutral'; girl.until = 0; }
}

// ---------------------------------------------------------------- leaderboard
// Online (claude.ai artifact): a live, shared top-10 in the artifact's database, one entry per player (their best run).
// Elsewhere (APK, browser zip): the best runs on this device.
const LB = { mode: 'local', status: 'local', db: null, user: null, me: null, rows: [], names: {}, mine: null, mineLoaded: false, rank: 0, posting: false, postFail: false, open: false, openedAt: 0 };
// ---- player name (asked for at the first scored game over; changeable from the leaderboard)
function cleanName(v) { return String(v || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16); }
function playerName() { return cleanName(store.get('playerName', '')); }
const nameBox = { open: false, el: null, input: null, cb: null };
function askName(title, cb) {
  if (!nameBox.el) {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;inset:0;display:none;align-items:flex-start;justify-content:center;padding-top:18vh;background:rgba(61,16,38,0.55);z-index:20;font-family:' + FONT.replace(/"/g, "'") + ';';
    el.innerHTML = '<form style="background:#fffaf2;border:4px solid #e7739f;border-radius:22px;padding:22px 22px 18px;width:min(86vw,380px);box-shadow:0 10px 30px rgba(0,0,0,.35);text-align:center">' +
      '<div class="t" style="color:#c2417a;font-weight:900;font-size:24px;margin-bottom:6px"></div>' +
      '<div style="color:#8b2c55;font-weight:700;font-size:15px;margin-bottom:14px">This name shows on the leaderboard.</div>' +
      '<input maxlength="16" autocomplete="nickname" enterkeyhint="done" placeholder="Your name" style="width:100%;box-sizing:border-box;font:inherit;font-size:22px;font-weight:800;color:#6d2443;padding:12px 14px;border:3px solid #f2a7c6;border-radius:14px;outline:none;text-align:center">' +
      '<div style="display:flex;gap:12px;margin-top:16px"><button type="button" class="skip" style="flex:1;font:inherit;font-weight:900;font-size:18px;padding:12px;border-radius:14px;border:3px solid #e7739f;background:#fff;color:#c2417a">Skip</button>' +
      '<button type="submit" style="flex:1.3;font:inherit;font-weight:900;font-size:18px;padding:12px;border-radius:14px;border:3px solid #d48f12;background:#ffc94a;color:#7a4300">Save</button></div></form>';
    document.body.appendChild(el);
    nameBox.el = el; nameBox.input = el.querySelector('input');
    const done = v => { el.style.display = 'none'; nameBox.open = false; const cb = nameBox.cb; nameBox.cb = null; if (cb) cb(v); };
    el.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const v = cleanName(nameBox.input.value); if (!v) { nameBox.input.focus(); return; } store.set('playerName', v); SFX.chime(); done(v); });
    el.querySelector('.skip').addEventListener('click', () => done(null));
    nameBox.input.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); done(null); } e.stopPropagation(); });
    el.addEventListener('pointerdown', e => e.stopPropagation());
  }
  nameBox.el.querySelector('.t').textContent = title;
  nameBox.input.value = playerName();
  nameBox.cb = cb; nameBox.open = true; nameBox.el.style.display = 'flex';
  setTimeout(() => { try { nameBox.input.focus(); nameBox.input.select(); } catch (e) { } }, 50);
}
function localRuns() { return store.get('runs', []); }
function saveLocalRun(r) { const runs = localRuns(); runs.push(r); runs.sort((a, b) => b.score - a.score); store.set('runs', runs.slice(0, 10)); }
async function initLeaderboard() {
  if (!window.claude || typeof window.claude.use !== 'function') return;
  let db = null, user = null;
  try { [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]); } catch (e) { return; }
  if (!db) return;
  LB.mode = 'live'; LB.status = 'loading'; LB.db = db; LB.user = user;
  try { LB.me = user ? await user.id() : null; } catch (e) { LB.me = null; }
  const slow = setTimeout(() => { if (LB.status === 'loading') LB.status = 'slow'; }, 10000);
  try {
    db.collection('scores').orderBy('best', 'desc').limit(10).onSnapshot(snap => {
      LB.rows = snap.docs.map(d => { const v = d.data() || {}; return { id: d.id, best: +v.best || 0, level: +v.level || 1, name: typeof v.name === 'string' ? v.name : '' }; });
      if (!snap.metadata.fromCache) { clearTimeout(slow); LB.status = 'live'; }
      resolveNames(LB.rows.map(r => r.id));
    }, () => { clearTimeout(slow); LB.status = 'error'; });
    if (LB.me) db.doc('scores/' + LB.me).onSnapshot(sn => { LB.mine = sn.exists ? sn.data() : null; if (!sn.metadata.fromCache) LB.mineLoaded = true; }, () => { });
  } catch (e) { clearTimeout(slow); LB.status = 'error'; }
}
async function resolveNames(ids) {
  if (!LB.user || !ids.length) return;
  try { const ps = await LB.user.profiles(ids); ids.forEach(id => { LB.names[id] = (ps && ps[id] && ps[id].name) || ''; }); } catch (e) { }
}
function lbName(r) { const n = cleanName(r.name) || LB.names[r.id] || 'Player'; return r.id === LB.me ? n + ' (you)' : n; }
// called at game over: save locally, and post to the live board if it beats this player's best
async function postScore(sc, level, orders) {
  if (sc <= 0) return;
  const nm = playerName();
  saveLocalRun({ score: sc, level, orders, at: Date.now(), name: nm });
  if (LB.mode !== 'live' || !LB.db || !LB.me) return;
  LB.posting = true; LB.postFail = false; LB.rank = 0;
  try {
    const ref = LB.db.doc('scores/' + LB.me);
    let prev = LB.mineLoaded ? LB.mine : null;
    if (!LB.mineLoaded) { const sn = await ref.get(); prev = sn.exists ? sn.data() : null; }
    const top = Math.max(sc, prev && +prev.best || 0);
    if (!prev || sc > (+prev.best || 0)) await ref.set({ best: sc, level, orders, at: Date.now(), name: nm });
    else if (nm && prev.name !== nm) await ref.update({ name: nm });
    const above = await LB.db.collection('scores').where('best', '>', top).get();
    LB.rank = above.size + 1;
  } catch (e) { LB.postFail = true; }
  LB.posting = false;
}
function lbNameBtn() { const r = LB.box; return r ? { x: r.x + r.w / 2 - 200, y: r.y + r.h - 150, w: 400, h: 78 } : null; }
function lbDown(p) {
  if (rt - LB.openedAt < 0.25) return;
  const nb = lbNameBtn();
  if (nb && inRect(p, nb)) { SFX.click(); askName('Your leaderboard name', v => { if (v) renameOnBoard(v); }); return; }
  LB.open = false; SFX.click();
}
async function renameOnBoard(v) {
  if (LB.mode !== 'live' || !LB.db || !LB.me) return;
  try { const ref = LB.db.doc('scores/' + LB.me), sn = await ref.get(); if (sn.exists) await ref.update({ name: v }); } catch (e) { }
}
function openLeaderboard() { LB.open = true; LB.openedAt = rt; SFX.chime(); }
function drawLeaderboard() {
  if (!LB.open) return;
  const a = clamp((rt - LB.openedAt) * 5);
  ctx.save(); ctx.globalAlpha = 0.6 * a; ctx.fillStyle = '#3d1026'; ctx.fillRect(-1000, -1000, LW + 2000, LH + 2000); ctx.restore();
  const live = LB.mode === 'live';
  const rows = live ? LB.rows.map(r => ({ name: lbName(r), score: r.best, level: r.level, me: r.id === LB.me }))
    : localRuns().map((r, i) => ({ name: cleanName(r.name) || new Date(r.at).toLocaleDateString(), score: r.score, level: r.level || 1, me: false }));
  const rh = 72, cw = Math.min(LW - 60, 920), ch = 200 + Math.max(1, rows.length) * rh + 200, cx0 = LW / 2 - cw / 2, cy0 = Math.max(40, LH / 2 - ch / 2);
  ctx.save(); ctx.globalAlpha = a; ctx.translate(0, (1 - a) * 60);
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 30; rr(cx0, cy0, cw, ch, 40); ctx.fillStyle = '#fffaf2'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 8; ctx.strokeStyle = '#e7739f'; ctx.stroke();
  starPath(cx0 + 70, cy0 + 72, 30); ctx.fillStyle = '#ffcf33'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#d08f00'; ctx.stroke();
  text('Leaderboard', cx0 + 116, cy0 + 74, 56, '#c2417a', 'left', 900);
  // status pill
  const st = !live ? 'This device' : LB.status === 'live' ? 'Live' : LB.status === 'error' ? 'Offline' : 'Connecting…';
  ctx.font = font(30, 900); const pw = ctx.measureText(st).width + (st === 'Live' ? 64 : 40), px = cx0 + cw - pw - 36;
  rr(px, cy0 + 50, pw, 50, 25); ctx.fillStyle = st === 'Live' ? '#e3f8e8' : '#ffe9f1'; ctx.fill();
  if (st === 'Live') { ctx.beginPath(); ctx.arc(px + 28, cy0 + 75, 9 + Math.sin(time * 5) * 2, 0, TAU); ctx.fillStyle = '#2fb35a'; ctx.fill(); }
  text(st, px + (st === 'Live' ? 44 : 20), cy0 + 77, 30, st === 'Live' ? '#1f7a3d' : '#a3416d', 'left', 900);
  text(live ? 'Best run of each player' : 'Best runs on this device (live board: online version)', cx0 + cw / 2, cy0 + 140, fitText(live ? 'Best run of each player' : 'Best runs on this device (live board: online version)', cw - 60, 30, 700), '#8b2c55', 'center', 700);
  const y0 = cy0 + 190;
  if (!rows.length) text(live && LB.status !== 'live' ? (LB.status === 'error' ? 'Couldn’t load the leaderboard.' : 'Loading…') : 'No scores yet. Be the first!', LW / 2, y0 + rh / 2, 38, '#6d2443', 'center', 800);
  const medal = ['#ffcf33', '#cfd6e0', '#e3a06a'];
  rows.forEach((r, i) => {
    const y = y0 + i * rh;
    if (r.me) { rr(cx0 + 24, y + 4, cw - 48, rh - 8, 22); ctx.fillStyle = '#ffe0ec'; ctx.fill(); }
    if (i < 3) { ctx.beginPath(); ctx.arc(cx0 + 74, y + rh / 2, 26, 0, TAU); ctx.fillStyle = medal[i]; ctx.fill(); }
    text(String(i + 1), cx0 + 74, y + rh / 2 + 2, 34, '#6d2443', 'center', 900);
    const nm = r.name; text(nm, cx0 + 124, y + rh / 2 + 2, fitText(nm, cw * 0.42, 38, 800), '#6d2443', 'left', 800);
    text('Lv ' + r.level, cx0 + cw * 0.66, y + rh / 2 + 2, 32, '#a3416d', 'center', 800);
    starPath(cx0 + cw - 220, y + rh / 2, 18); ctx.fillStyle = '#ffcf33'; ctx.fill();
    text(r.score.toLocaleString(), cx0 + cw - 44, y + rh / 2 + 2, 40, '#8b2c55', 'right', 900);
  });
  LB.box = { x: cx0, y: cy0, w: cw, h: ch };
  { const nb = lbNameBtn(), nm = playerName(); button(nb, nm ? 'Name: ' + nm : 'Set your name', { px: 32 }); }
  text('Tap anywhere else to close', LW / 2, cy0 + ch - 44, 28, '#b46a8c', 'center', 800);
  ctx.restore();
}

// ---------------------------------------------------------------- pause menu (Menu button or Esc)
let pausedAt = 0;
function openPause() { if (scene !== 'play' || summary) return; paused = true; pausedAt = rt; held = held && held.tool ? held : held; gesture = null; pointer.down = false; }
function closePause() { paused = false; }
function toggleMusic() {
  musicOn = !musicOn; store.set('music', musicOn ? 'on' : 'off');
  if (!musicOn) { musicMode = 'off'; stopMusic(); } else { musicMode = wantTrack(); playMusic(); }
}
function pauseButtons() {
  const w = PORTRAIT ? 620 : 560, h = PORTRAIT ? 110 : 96, gap = PORTRAIT ? 30 : 22, x = LW / 2 - w / 2, n = 5, y0 = LH / 2 - (n * h + (n - 1) * gap) / 2 + (PORTRAIT ? 60 : 50);
  return ['resume', 'music', 'board', 'save', 'end'].map((k, i) => ({ k, x, y: y0 + i * (h + gap), w, h }));
}
function pauseDown(p) {
  if (rt - pausedAt < 0.15) return;
  const b = pauseButtons().find(b => inRect(p, b)); if (!b) return;
  SFX.click();
  if (b.k === 'resume') closePause();
  else if (b.k === 'music') toggleMusic();
  else if (b.k === 'board') openLeaderboard();
  else if (b.k === 'save') saveAndQuit();
  else if (b.k === 'end') { closePause(); endRun(); }
}
function endRun() { if (scene !== 'play') return; held = null; gameOver('quit'); }
function drawPause() {
  if (!paused) return;
  const a = clamp((rt - pausedAt) * 6);
  ctx.save(); ctx.globalAlpha = 0.62 * a; ctx.fillStyle = '#3d1026'; ctx.fillRect(-1000, -1000, LW + 2000, LH + 2000); ctx.restore();
  const bs = pauseButtons(), top = bs[0].y - (PORTRAIT ? 200 : 170), bot = bs[bs.length - 1].y + bs[0].h + 60, cw = bs[0].w + 120;
  ctx.save(); ctx.globalAlpha = a;
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 30; rr(LW / 2 - cw / 2, top, cw, bot - top, 44); ctx.fillStyle = '#fffaf2'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 8; ctx.strokeStyle = '#e7739f'; ctx.stroke();
  text('Paused', LW / 2, top + (PORTRAIT ? 80 : 70), PORTRAIT ? 72 : 64, '#c2417a', 'center', 900);
  text('Score ' + score.toLocaleString() + '  \u00b7  Level ' + (order ? order.level + 1 : 1), LW / 2, top + (PORTRAIT ? 150 : 128), 34, '#8b2c55', 'center', 800);
  const px = PORTRAIT ? 44 : 40;
  bs.forEach(b => {
    if (b.k === 'resume') button(b, 'Resume', { c1: '#ffe6a3', c2: '#ffc94a', border: '#d48f12', col: '#7a4300', px });
    else if (b.k === 'music') button(b, musicOn ? '\u266a Music: On' : '\u266a Music: Off', musicOn ? { c1: '#ff9cc4', c2: '#ff6fa6', border: '#c2417a', col: '#fff', px } : { px });
    else if (b.k === 'board') button(b, 'Leaderboard', { px });
    else if (b.k === 'save') button(b, 'Save & quit', { c1: '#d9f2ff', c2: '#9fd8ff', border: '#3a8fc0', col: '#123f5c', px });
    else button(b, 'End run (keep score)', { c1: '#ffd6d6', c2: '#ff9f9f', border: '#c0213a', col: '#7a1020', px });
  });
  ctx.restore();
}

// ---------------------------------------------------------------- title
function titleButtons() {
  const cx = LW / 2, by = PORTRAIT ? LH - 280 : 900;
  const w = 220, gap = 24, x0 = cx - (w * 3 + gap * 2) / 2;
  const w2 = 290, x1 = cx - (w2 * 3 + gap * 2) / 2;
  return ['on', 'off', 'board'].map((k, i) => ({ k, x: x1 + i * (w2 + gap), y: by, w: w2, h: 84 }));
}
let titleConfirm = false;
function titlePlayButtons() {
  const cx = LW / 2, w = PORTRAIT ? 460 : 400, h = PORTRAIT ? 120 : 90, gap = 30, y = PORTRAIT ? LH - 470 : 796;   // landscape: between the logo and the music buttons
  return [{ k: 'continue', x: cx - w - gap / 2, y, w, h }, { k: 'new', x: cx + gap / 2, y, w, h }];
}
function confirmButtons() {
  const w = PORTRAIT ? 300 : 280, h = PORTRAIT ? 110 : 96, gap = 40, y = LH / 2 + (PORTRAIT ? 70 : 50);
  return [{ k: 'yes', x: LW / 2 - w - gap / 2, y, w, h }, { k: 'no', x: LW / 2 + gap / 2, y, w, h }];
}
function titleDown(p) {
  if (titleConfirm) {
    const c = confirmButtons().find(b => inRect(p, b)); if (!c) return;
    SFX.click(); titleConfirm = false;
    if (c.k === 'yes') { finishSavedRun(); SFX.wand(); if (musicOn && !musicPlaying) { musicMode = PLAYLIST[0]; playMusic(); } newRun(); }
    return;
  }
  if (hasSave()) {
    const pb = titlePlayButtons().find(b => inRect(p, b));
    if (pb && pb.k === 'continue') { SFX.wand(); continueRun(); return; }
    if (pb && pb.k === 'new') { SFX.click(); titleConfirm = true; return; }
  }
  const b = titleButtons().find(b => inRect(p, b));
  if (b && b.k === 'board') { SFX.click(); openLeaderboard(); return; }
  if (b) { musicOn = b.k === 'on'; store.set('music', musicOn ? 'on' : 'off'); SFX.click(); if (!musicOn) { musicMode = 'off'; stopMusic(); } else { musicMode = wantTrack(); playMusic(); } return; }
  if (hasSave()) return;   // with a saved run, use Continue or New game
  SFX.wand(); if (musicOn && !musicPlaying) { musicMode = PLAYLIST[0]; playMusic(); }
  newRun();
}
// ---------------------------------------------------------------- update
function heatFlicker(t, seed = 0) { return 0.62 + 0.18 * Math.sin(t * 5.3 + seed) + 0.12 * Math.sin(t * 11.7 + seed * 2.1) + 0.08 * Math.sin(t * 23.1 + seed * 3.7); }
// the Flipper left lying on a patty or chicken presses it: it cooks faster and sweats
const PRESS_BOOST = 1.5;
let pressedLast = null, pressTarget = null;   // the food you let the Flipper go on
function pressedItem() {
  if (scene !== 'play' || toolBy[0] !== 'flipper' || lidT > 0.4 || (wandFloat && wandFloat.s === 0)) return null;
  if (held && held.tool) return null;
  const g = gesture, holding = g && g.kind === 'wand' && screen === 0 && pointer.down;
  const it = holding ? (g.pressMode ? g.dwellItem : null) : pressTarget;
  return it && it.st === 'grill' && !MEAT[it.kind].quarter && grillItemAt(wandAt(0)) === it ? it : null;
}
function update(dt) {
  time += dt;
  starPulse = Math.max(0, starPulse - dt * 2); moneyPulse = Math.max(0, moneyPulse - dt * 2);
  girl.bounce = Math.max(0, girl.bounce - dt * 2.5);
  if (time > girl.until && girl.face !== 'neutral') girl.face = 'neutral';
  lidT = clamp(lidT + (lidOn ? dt : -dt) * 4);
  updateWandFloat();
  updateMusic();
  updateWandDwell(dt);
  // camera glides to the current screen
  if (!(gesture && gesture.kind === 'pan')) { camT += (screen - camT) * Math.min(1, dt * 9); if (Math.abs(screen - camT) < 0.001) camT = screen; }
  let sizzle = 0;
  const pressed = pressedItem();
  if (pressed && pressed !== pressedLast) SFX.squish();
  pressedLast = pressed;
  for (const it of items) {
    if (it.anim) { it.anim.t += dt; if (it.anim.t >= it.anim.dur) it.anim = null; }
    if (it.st !== 'grill') continue;
    const m = MEAT[it.kind], d = hyp(it.x, it.y);
    if (m.quarter) {
      const nd = quarterDown(it);
      if (nd !== it.down) {
        const v0 = it.sides[it.down], c0 = grillToL(it.x, it.y);
        if (v0 >= PERFECT_LO && v0 <= PERFECT_HI && !(it.turned || (it.turned = []))[it.down]) { it.turned[it.down] = true; popText('Nice turn!', c0.x, c0.y - 70); addStars(2, c0.x, c0.y - 30); setFace('happy', 1); }
        it.down = nd; SFX.squish();
      }
    }
    const heat = (0.55 + 0.65 * (1 - clamp(d) ** 2)) * (lidOn ? 2 : 1) * grillHeat() * (it === pressed ? PRESS_BOOST : 1);
    if (!it.inPan) { it.gt = (it.gt || 0) + dt * heat; if (it.gt > 5) { it.gt = 0; addGrimeMark(it, it.sides[it.down] >= PERFECT_HI); } }
    const before = it.sides[it.down];
    it.sides[it.down] += m.rate * heat * dt * (it.glaze > 0.2 ? 1.08 : 1) * (before > 1 ? 0.6 : 1); // lingers at well done
    // the lid traps heat, so the top side cooks a little too
    for (let s = 0; s < it.sides.length; s++) if (s !== it.down) { const u = it.sides[s]; it.sides[s] += m.rate * (lidOn ? Math.max(0.3, m.topRate || 0) : (m.topRate || 0.04)) * heat * dt * (u > 1 ? 0.6 : 1); }
    sizzle += 0.6 + heat * 0.4 + (it === pressed ? 1 : 0);
    if (it === pressed && Math.random() < dt * 11) {   // juice beads up on the food and glistens
      const c = grillToL(it.x, it.y), R = MEAT[it.kind].hitR * L.grill.R, a = rand(0, TAU), r = R * rand(0.55, 0.92);   // squeezed out toward the edges, around the flipper
      particles.push({ type: 'bead', x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r * 0.85, vx: 0, vy: rand(4, 12), life: rand(1.2, 2), max: 2, size: rand(9, 17) });
    }
    if (it.cheese) it.cheese.melt = clamp(it.cheese.melt + dt * (lidOn ? 0.35 : 0.06));
    const v = it.sides[it.down], c = grillToL(it.x, it.y);
    if (before < BURNT && v >= BURNT && !it.burnt[it.down]) {
      it.burnt[it.down] = true; setFace('mad', 2.5); say(pick(['It’s burning!', 'Hmph!', 'Grr, burnt!']), 2); SFX.sad();
      if (lidT < 0.5) popText('Burnt!', c.x, c.y - 60, '#ffd0d0');
      if (screen === 1) toast('Something is burning on the grill!', 2.2);
    }
    // steam tells you how the side on the grill is doing (it seeps out through the lid too):
    // faint wisps → steady puffs → big fluffy clouds when it's ready → grey smoke when overdone → dark smoke when burnt
    {
      const R = MEAT[it.kind].hitR * L.grill.R, lid = lidT > 0.5, sx = c.x, sy = lid ? c.y - L.grill.R * 0.12 : c.y;
      let rate = 0, size = 0, col = '#ffffff', life = 1.2, vy = -55;
      if (v >= BURNT) { rate = 9; size = 48; col = '#3a3232'; life = 1.8; vy = -70; }
      else if (v > PERFECT_HI) { rate = 7; size = 42; col = '#8f8686'; life = 1.6; vy = -65; }
      else if (v >= PERFECT_LO) { rate = 7; size = 50; life = 1.6; vy = -50; }
      else if (v >= 0.55) { rate = 4.5; size = 30; }
      else if (v > 0.15) { rate = 2; size = 18; life = 0.9; }
      if (lid) rate *= 0.7;
      if (rate && Math.random() < dt * rate) particles.push({ type: 'smoke', x: sx + rand(-R * 0.6, R * 0.6), y: sy + rand(-R * 0.3, R * 0.3), vx: rand(-12, 12), vy: vy * rand(0.8, 1.2), life, max: life, size: size * rand(0.8, 1.2), col });
    }
  }
  // embers rising off the coals
  if (lidT < 0.5 && Math.random() < dt * (9 + Math.min(10, heatLv()))) {
    const a = rand(0, TAU), r = Math.sqrt(Math.random()) * 0.62, c = grillToL(Math.cos(a) * r, Math.sin(a) * r);
    particles.push({ type: 'ember', x: c.x, y: c.y, vx: rand(-25, 25), vy: rand(-140, -60) * (1 + Math.min(0.6, heatLv() * 0.04)), life: rand(0.8, 1.6), max: 1.6, size: rand(3.5, 6.5) * (1 + Math.min(0.5, heatLv() * 0.04)), seed: rand(0, 10), rgb: emberCol() });
  }
  if (sizzleGain && actx) sizzleGain.gain.setTargetAtTime(Math.min(0.22, sizzle * 0.05) * (lidOn ? 0.5 : 1) * (screen === 0 ? 1 : 0.45), actx.currentTime, 0.2);
  // seasonal ambience (screen space)
  const season = SEASONS[seasonIdx];
  if (scene !== 'loading' && particles.filter(q => q.season).length < 26 && Math.random() < dt * 3) {
    const base = { season: true, ui: true, x: rand(-50, LW + 50), y: -40, life: 14, max: 14, rot: rand(0, TAU), vr: rand(-1.5, 1.5) };
    if (season === 'winter') particles.push({ ...base, type: 'snow', vx: rand(-20, 20), vy: rand(50, 110), size: rand(5, 11) });
    if (season === 'spring') particles.push({ ...base, type: 'petal', vx: rand(20, 60), vy: rand(45, 90), size: rand(10, 16), col: pick(['#ffc3d8', '#ffd9e6', '#ffb0cb']) });
    if (season === 'fall') particles.push({ ...base, type: 'leaf', vx: rand(10, 60), vy: rand(50, 100), size: rand(14, 22), col: pick(['#e2702a', '#c9461f', '#e9a23b']) });
    if (season === 'summer') particles.push({ ...base, type: 'glow', y: rand(0, LH), vx: rand(-20, 20), vy: rand(-20, 20), life: 5, max: 5, size: rand(4, 8), col: '#fff6b0' });
  }
  for (const q of particles) {
    q.life -= dt; q.x += (q.vx || 0) * dt; q.y += (q.vy || 0) * dt; if (q.vr) q.rot += q.vr * dt;
    if (q.type === 'spark' || q.type === 'fall' || q.type === 'drip') q.vy += 600 * dt;
    if (q.type === 'ember') q.x += Math.sin(time * 6 + q.seed) * 30 * dt;
    if (q.type === 'petal' || q.type === 'leaf' || q.type === 'snow') q.x += Math.sin(time * 1.5 + q.rot) * 20 * dt;
    if (q.y > LH + 60) q.life = 0;
  }
  particles = particles.filter(q => q.life > 0);
  toasts = toasts.filter(t => t.until > time);
  if (scene === 'play' && order && !summary && !held && Math.floor(time * 2) !== Math.floor((time - dt) * 2)) {
    const k = DISH_MEAT[order.dish], baseK = { burger: 'bun_bottom', hotdog: 'bun_hotdog', salad: 'greens', chickenburger: 'bun_bottom' }[order.dish];
    const haveMeat = items.length > 0 || plate.layers.some(l => l.item);
    const need = (haveMeat ? 0 : priceOf(k)) + (plateBase() ? 0 : priceOf(baseK));
    if (money < need && !haveMeat) gameOver('broke');
  }
  lifePulse = Math.max(0, lifePulse - dt * 1.5); binPop = Math.max(0, binPop - dt * 3);
  if (plate && plate.leaving) { plate.x += dt * 2.2; plate.alpha = Math.max(0, 1 - plate.x); }
  if (summary && time - summary.born > 5.5) closeSummary();
  if (scene === 'play' && order && !summary) {
    const left = order.patience - (time - order.start);
    if (left < order.patience * 0.25 && !order.warned) { order.warned = true; say(pick(['Hurry, they\u2019re waiting!', 'Quick quick!', 'They look hungry\u2026']), 2.4); SFX.chime(); }
    if (left <= 0) customerLeft();
  }
}

// ---------------------------------------------------------------- draw
function drawBackground() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const img = IMG['bg_' + SEASONS[seasonIdx]];
  if (!img || !img.width) { ctx.fillStyle = '#fbe3ec'; ctx.fillRect(0, 0, W, H); return; }
  const k = Math.max(W / img.width, H / img.height) * (PORTRAIT ? 1.3 : 1.15);
  const iw = img.width * k, ih = img.height * k;
  const gx = OX + L.grill.cx * S, gy = OY + L.grill.cy * S;
  let x = gx - iw * 0.49, y = gy - ih * 0.5;
  x -= camX() * S * 0.18; // gentle parallax between stations
  x = Math.min(0, Math.max(W - iw, x)); y = Math.min(0, Math.max(H - ih, y));
  ctx.drawImage(img, x, y, iw, ih);
  ctx.fillStyle = 'rgba(255,240,246,0.10)'; ctx.fillRect(0, 0, W, H);
}

function drawGrill() {
  const g = L.grill;
  const f1 = heatFlicker(time, 0), f2 = heatFlicker(time * 1.13, 4.2);
  // warm light spilling onto the patio
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  let gr = ctx.createRadialGradient(g.cx, g.cy, g.R * 0.3, g.cx, g.cy, g.R * 1.7);
  gr.addColorStop(0, `rgba(255,120,40,${0.22 * f1 * (1 - lidT * 0.7)})`); gr.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = gr; ctx.fillRect(g.cx - g.R * 1.8, g.cy - g.R * 1.8, g.R * 3.6, g.R * 3.6); ctx.restore();
  ctx.save(); ctx.fillStyle = 'rgba(60,20,30,0.25)'; ctx.beginPath(); ctx.ellipse(g.cx + 12, g.cy + 26, g.w * 0.45, g.h * 0.47, 0, 0, TAU); ctx.fill(); ctx.restore();
  drawImg(IMG.grill, g.cx, g.cy, g.w);
  // the coals glow and flicker
  const heat = 1 - lidT;
  if (heat > 0.01) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (0.55 + 0.45 * f2) * heat; drawImg(fireTint('grill_bloom'), g.cx, g.cy, g.w);
    ctx.globalAlpha = (0.35 + 0.55 * f1) * heat; drawImg(fireTint('grill_glow'), g.cx, g.cy, g.w);
    // the fire's colour climbs with the level (orange → red → pink → purple → blue → white-hot)
    const [er, eg, eb] = emberCol(), lvT = Math.min(1, heatLv() / 4);
    const hot = ctx.createRadialGradient(g.cx, g.cy, 0, g.cx, g.cy, g.R * 0.85);
    hot.addColorStop(0, `rgba(${er},${eg},${eb},${(0.16 + 0.22 * lvT) * f1 * heat})`); hot.addColorStop(1, `rgba(${er},${eg},${eb},0)`);
    ctx.globalAlpha = 1; ctx.fillStyle = hot; ctx.beginPath(); ctx.arc(g.cx, g.cy, g.R * 0.85, 0, TAU); ctx.fill();
    ctx.restore();
  }
  if (grimeMarks.length) drawGunk(g);   // caked-on, crispy buildup along the bars where food has been cooking
  drawSkillet();
  const fu = flipperUnder();
  for (const it of items) if (it.st === 'grill' && it !== fu) { const c = grillToL(it.x, it.y); drawMeat(it, c.x, c.y, MEAT[it.kind].grill * g.R, it.rot); }
  if (lidT > 0.001) drawImg(IMG.grill_lid, g.cx, g.cy - (1 - lidT) * g.R * 0.7, g.w * 0.86, 0, lidT);
}
function flipperUnder() {
  const g = gesture;
  return scene === 'play' && screen === 0 && curTool() === 'flipper' && g && g.kind === 'wand' && !held && !g.pressMode && g.dwellItem ? g.dwellItem : null;
}
// on the Prep screen: ⚠️⚠️⚠️ on the grill side when something on the grill needs you
function grillAttention() {
  let lvl = 0;
  for (const it of items) if (it.st === 'grill') { const v = it.sides[it.down]; if (v > PERFECT_HI) return 2; if (v >= PERFECT_LO) lvl = 1; }
  return lvl;
}
function drawGrillWarning() {
  if (scene !== 'play' || camT < 0.5) return;
  const a = grillAttention(); if (!a) return;
  const st = L.stage, x = st.x + 58, cy = Math.max(st.y + st.h * 0.42, L.arrows[1].y + 310), gap = 118, pulse = 0.5 + 0.5 * Math.sin(time * (a === 2 ? 12 : 6));
  ctx.save(); ctx.globalAlpha = (0.55 + 0.45 * pulse) * Math.min(1, (camT - 0.5) * 4);
  for (let i = -1; i <= 1; i++) {
    const y = cy + i * gap, r = 46 * (1 + 0.08 * pulse);
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.95, y + r * 0.72); ctx.lineTo(x - r * 0.95, y + r * 0.72); ctx.closePath();
    ctx.lineJoin = 'round'; ctx.lineWidth = 14; ctx.strokeStyle = a === 2 ? '#c0213a' : '#7a4300'; ctx.stroke();
    ctx.fillStyle = a === 2 ? '#ff6b6b' : '#ffcf33'; ctx.fill();
    text('!', x, y + r * 0.12, 54, a === 2 ? '#fff' : '#5a3000', 'center', 900);
  }
  ctx.restore();
}
function drawBin(b) {
  const hover = held && held.item && held.src !== 'shelf' && (() => { const p = toWorld({ x: held.x, y: held.y }); return hyp(p.x - b.x, p.y - b.y) < b.r * 1.25; })();
  const open = hover ? 1 : binPop, r = b.r, wob = Math.sin(time * 30) * 3 * binPop;
  ctx.save(); ctx.translate(b.x + wob, b.y);
  ctx.shadowColor = 'rgba(60,20,30,0.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 8;
  // body
  ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.45); ctx.lineTo(r * 0.7, -r * 0.45); ctx.lineTo(r * 0.56, r * 0.85); ctx.lineTo(-r * 0.56, r * 0.85); ctx.closePath();
  const g = ctx.createLinearGradient(0, -r, 0, r); g.addColorStop(0, hover ? '#ff9cc4' : '#ffc1d8'); g.addColorStop(1, hover ? '#e9578f' : '#f08ab2');
  ctx.fillStyle = g; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 5; ctx.strokeStyle = '#c2417a'; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 4; [-0.28, 0, 0.28].forEach(k => { ctx.beginPath(); ctx.moveTo(r * k, -r * 0.25); ctx.lineTo(r * k * 0.85, r * 0.68); ctx.stroke(); });
  // lid (lifts when food hovers over it)
  ctx.save(); ctx.translate(-r * 0.72, -r * 0.5); ctx.rotate(-0.7 * open);
  rr(0, -r * 0.18, r * 1.44, r * 0.2, r * 0.08); ctx.fillStyle = '#ffd1e3'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#c2417a'; ctx.stroke();
  rr(r * 0.55, -r * 0.34, r * 0.34, r * 0.18, r * 0.08); ctx.fill(); ctx.stroke();
  ctx.restore();
  starPath(0, r * 0.25, r * 0.18); ctx.fillStyle = '#fff6c8'; ctx.fill();
  ctx.restore();
  text('Bin', b.x, b.y + r * 1.15, 28, '#fff', 'center', 900, '#c2417a', 7);
}
function drawLidBtn() {
  const lb = L.lidBtn, pressed = gesture && gesture.btn === lb;
  ctx.save(); ctx.shadowColor = 'rgba(122,35,73,0.3)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = pressed ? 2 : 6;
  ctx.beginPath(); ctx.arc(lb.x, lb.y + (pressed ? 3 : 0), lb.r, 0, TAU); ctx.fillStyle = lidOn ? '#ffe7a3' : '#fff4f8'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 5; ctx.strokeStyle = '#e7739f'; ctx.stroke(); ctx.restore();
  drawImg(IMG.grill_lid, lb.x, lb.y - 10, lb.r * 1.15);
  text(lidOn ? 'Open' : 'Lid', lb.x, lb.y + lb.r * 0.62, 30, '#8b2c55', 'center', 900, '#fff', 6);
}
function drawArrow(a, label) {
  const pressed = gesture && gesture.btn === a, nudge = a.scr === 1 && items.some(i => i.st === 'grill' && minSide(i) >= PERFECT_LO) ? Math.sin(time * 6) * 8 : 0;
  ctx.save(); ctx.translate(a.x + nudge * a.dir, a.y + (pressed ? 3 : 0));
  ctx.shadowColor = 'rgba(122,35,73,0.3)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 5;
  ctx.beginPath(); ctx.arc(0, 0, a.r, 0, TAU); ctx.fillStyle = 'rgba(255,244,248,0.95)'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 5; ctx.strokeStyle = '#e7739f'; ctx.stroke();
  ctx.strokeStyle = '#c2417a'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-8 * a.dir, -18); ctx.lineTo(10 * a.dir, 0); ctx.lineTo(-8 * a.dir, 18); ctx.stroke();
  ctx.restore();
  text(label, a.x, a.y + a.r + 26, 28, '#fff', 'center', 900, '#c2417a', 8);
}

function drawPrep() {
  const b = L.board;
  ctx.save(); ctx.shadowColor = 'rgba(60,20,30,0.35)'; ctx.shadowBlur = 24; ctx.shadowOffsetY = 12;
  drawImg(IMG.board, b.cx, b.cy, b.h, b.rot); ctx.restore();
  if (!(plate && plate.lifted)) drawPlate();
  boardStacks.forEach(st => { drawStackFood(st); drawGuide(st); });
  const it = boardItem();
  if (it) { const c = boardPos(it); drawMeat(it, c.x, c.y, L.cutSize, 0); }
  if (plate && plate.lifted && held && held.plateHeld) {   // the plate being carried follows the wand, on top
    const w = toWorld({ x: held.x, y: held.y }); plate.ox = (w.x - L.plate.cx) / L.plate.d; plate.oy = (w.y - L.plate.cy) / L.plate.d;
    plate.free = true; drawPlate(); plate.free = false;
  }
}

// the dotted sauce guide on a stack (the plate, or one on the board)
function drawGuide(st) {
  if (!(scene === 'play' && curTool() === 'sauce' && screen === 1 && order)) return;
  withStack(st, () => {
    if (!plateBase() || plate.leaving) return;
    const req = order.sauces.find(r => r.sauce === sauceSel); if (!req) return;
    const g = guideFor(req), cov = plate.stack ? 0 : shapeCache ? shapeCache[order.sauces.indexOf(req)] : 0;
    ctx.save(); ctx.globalAlpha = 0.85 - cov * 0.4;
    g.forEach(poly => { for (let i = 0; i < poly.length; i += 2) { const p = plateToL(...poly[i]); ctx.beginPath(); ctx.arc(p.x, p.y, 5.5, 0, TAU); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = SAUCES[req.sauce].dark; ctx.stroke(); } });
    ctx.restore();
  });
}
function drawPlate() {
  const P = L.plate; if (!plate) return;
  if (!plate.placed) {
    const c = plateCenter(), pulse = 0.55 + Math.sin(time * 4) * 0.2;
    ctx.save(); ctx.globalAlpha = pulse; ctx.setLineDash([16, 14]); ctx.lineWidth = 6; ctx.strokeStyle = '#fff';
    ctx.beginPath(); ctx.arc(c.x, c.y, P.d * 0.48, 0, TAU); ctx.stroke(); ctx.restore();
    rr(c.x - 150, c.y - 34, 300, 68, 30); ctx.fillStyle = 'rgba(255,246,236,0.85)'; ctx.fill();
    text('Place a plate', c.x, c.y + 1, 34, '#8a4a28', 'center', 800);
    return;
  }
  const PC = plateCenter();
  ctx.save(); ctx.globalAlpha = plate.alpha; ctx.translate(plate.x * 400, 0);
  ctx.save(); ctx.fillStyle = 'rgba(60,20,30,0.25)'; ctx.beginPath(); ctx.ellipse(PC.x + 8, PC.y + 16, P.d * 0.5, P.d * 0.48, 0, 0, TAU); ctx.fill(); ctx.restore();
  drawImg(IMG.plate, PC.x, PC.y, P.d);
  drawStackFood(plate);
  drawGuide(plate);
  ctx.restore();
}

function drawGirl() {
  const G = L.girl, img = IMG['girl_' + girl.face]; if (!img || !img.width) return;
  const h = G.h, k = h / img.height, w = img.width * k;
  const bob = Math.sin(time * 2.2) * 5 - girl.bounce * 26;
  const top = G.bottom - h + bob;
  ctx.drawImage(img, G.cx - w / 2, top, w, h);
  if (girl.bubble && time < girl.bubbleUntil) {
    const px = 34; ctx.font = font(px, 900); const tw = ctx.measureText(girl.bubble).width + 44;
    const x = clamp(G.cx - w * 0.35 - tw, 10, LW - tw - 10), y = top + h * 0.12;
    ctx.save(); ctx.shadowColor = 'rgba(122,35,73,0.25)'; ctx.shadowBlur = 10;
    rr(x, y - 34, tw, 68, 34); ctx.fillStyle = '#fff'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 4; ctx.strokeStyle = '#e7739f'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + tw - 30, y + 26); ctx.lineTo(x + tw + 8, y + 44); ctx.lineTo(x + tw - 58, y + 32); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
    text(girl.bubble, x + tw / 2, y, px, '#8b2c55', 'center', 900);
  }
}

function drawIcon(k, x, y, size) {
  if (k === 'gcheese') { drawTinted(IMG.bun_bottom, x, y, size, 0, '#7a3d10', 0.5); return; }
  if (k === 'egg') { drawImg(IMG.egg_fried, x, y, size); return; }
  if (MEAT[k]) { drawImg(IMG[MEAT[k].img + '_welldone'], x, y, size, MEAT[k].vert ? Math.PI / 2 : 0); return; }
  const ing = ING[k]; drawImg(IMG[ing.img], x, y, size, ing.vert ? Math.PI / 2 : 0);
}
function drawShapeMini(shape, x, y, r, col) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = col;
  const long = shape === 'zigzag' || shape === 'wave' || shape === 'loops', sx = r, sy = long ? r * 0.55 : r;
  shapeUnit(shape).forEach(poly => { ctx.beginPath(); poly.forEach(([px, py], i) => i ? ctx.lineTo(x + px * sx, y + py * sy) : ctx.moveTo(x + px * sx, y + py * sy)); ctx.stroke(); });
  ctx.restore();
}
function check(x, y, ok, size = 30) {
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, size / 2, 0, TAU); ctx.fillStyle = ok ? '#5cc46a' : '#fff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = ok ? '#3a9a48' : '#e7a6bf'; ctx.stroke();
  if (ok) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - size * 0.22, y); ctx.lineTo(x - size * 0.05, y + size * 0.18); ctx.lineTo(x + size * 0.25, y - size * 0.18); ctx.stroke(); }
  ctx.restore();
}
function drawTicket() {
  const T = L.ticket; if (!order) return;
  ctx.save(); ctx.shadowColor = 'rgba(122,35,73,0.28)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 8;
  rr(T.x, T.y, T.w, T.h, 26); ctx.fillStyle = '#fffaf2'; ctx.fill(); ctx.restore();
  ctx.save(); rr(T.x, T.y, T.w, T.h, 26); ctx.lineWidth = 5; ctx.strokeStyle = '#e7739f'; ctx.stroke();
  const hh = PORTRAIT ? 58 : 68;
  ctx.clip(); ctx.fillStyle = '#ffd1e3'; ctx.fillRect(T.x, T.y, T.w, hh); ctx.restore();
  const st = orderStatus();
  const title = '#' + orderNo + ' ' + dishTitle(order) + '  \u00b7  Lv ' + (order.level + 1);
  const secs = summary ? summary.res.secs : time - order.start, tcol = timerColor(secs, order.target), tlabel = fmtTime(secs);
  const tw2 = 132, tx = T.x + T.w - tw2 - 10, ty2 = T.y + 8;
  const scl = score.toLocaleString(); ctx.font = font(32, 900); const sw = PORTRAIT ? ctx.measureText(scl).width + 40 : 0;
  if (PORTRAIT) { text(scl, tx - 14, T.y + hh / 2 + 2, 32, '#c2417a', 'right', 900); starPath(tx - sw - 2, T.y + hh / 2, 17); ctx.fillStyle = '#ffcf33'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#d08f00'; ctx.stroke(); }
  text(title, T.x + 24, T.y + hh / 2 + 2, fitText(title, T.w - tw2 - sw - 70, PORTRAIT ? 36 : 34, 900), '#8b2c55', 'left', 900);
  rr(tx, ty2, tw2, hh - 16, (hh - 16) / 2); ctx.fillStyle = tcol; ctx.fill();
  ctx.save(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath(); const cx2 = tx + 28, cy2 = ty2 + (hh - 16) / 2; ctx.arc(cx2, cy2, 13, 0, TAU); ctx.moveTo(cx2, cy2); ctx.lineTo(cx2, cy2 - 8); ctx.moveTo(cx2, cy2); ctx.lineTo(cx2 + 6, cy2 + 3); ctx.stroke(); ctx.restore();
  text(tlabel, tx + tw2 / 2 + 16, ty2 + (hh - 16) / 2 + 2, 32, '#fff', 'center', 900);
  // customer patience: a thin bar under the ticket header that drains, flashing near the end
  if (order.patience) {
    const left = clamp(1 - secs / order.patience), flash = left < 0.25 && Math.floor(time * 4) % 2 === 0;
    ctx.save(); rr(T.x + 14, T.y + hh - 7, T.w - 28, 8, 4); ctx.fillStyle = 'rgba(194,65,122,0.18)'; ctx.fill();
    if (left > 0) { rr(T.x + 14, T.y + hh - 7, (T.w - 28) * left, 8, 4); ctx.fillStyle = flash ? '#ffffff' : timerColor((1 - left) * 1.6, 1); ctx.fill(); }
    ctx.restore();
  }
  const rows = [];
  const n = order.n || 1;
  const parts = order.dish === 'eggsandwich' ? ['bun_bottom', 'egg', 'bun_bottom'] : order.dish === 'grilledcheese' ? ['bun_bottom', 'cheese', 'bun_bottom'] : order.dish === 'chickenburger' ? ['bun_bottom', 'chicken', 'bun_top'] : order.dish === 'burger' ? ['bun_bottom', ...Array(n).fill('patty'), 'bun_top'] : order.dish === 'hotdog' ? (n > 1 ? ['bun_hotdog', 'hotdog', 'bun_hotdog', 'hotdog'] : ['bun_hotdog', 'hotdog']) : ['greens', 'chicken'];
  const blabel = order.dish === 'eggsandwich' ? 'Toasted buns + ' + (order.egg === 'fried' ? 'fried egg' : 'egg over easy') : order.dish === 'grilledcheese' ? 'Grilled cheese (both sides)' : order.dish === 'chickenburger' ? 'Bun + chicken breast + bun' : order.dish === 'salad' ? 'Greens + sliced chicken' : order.dish === 'burger' ? (n > 1 ? 'Bun + ' + n + ' patties + bun' : 'Bun + patty + bun') : n > 1 ? n + ' buns + ' + n + ' hot dogs' : 'Bun + hot dog';
  rows.push({ icons: parts, label: blabel, ok: st.base && st.meat && (!isBurgerish(order.dish) && order.dish !== 'eggsandwich' || st.cap) });
  if (order.egg && order.dish !== 'eggsandwich') rows.push({ icons: ['egg'], label: EGG_NAME[order.egg], ok: !!plate && plate.layers.some(l => l.item && l.item.kind === 'egg') });
  if (order.bacon) rows.push({ icons: ['bacon'], label: 'Bacon inside', ok: plate && plate.layers.some(l => l.item && l.item.kind === 'gcheese' && l.item.bacon) });
  order.tops.forEach(t => rows.push({ icons: [t], label: ING[t].name + (topsNeed(order) > 1 ? ' \u00d7' + topsNeed(order) : ''), ok: st.tops[t] }));
  if (order.garnish) rows.push({ icons: ['pickle'], label: 'Garnish the plate \u00d7' + order.garnish, ok: st.garnish >= order.garnish });
  order.sauces.forEach((r, i) => rows.push({ sauce: r, label: SAUCES[r.sauce].name + ' ' + SHAPE_NAME[r.shape], ok: st.sauces[i] >= 0.6 }));
  const cols = T.cols === 2 && rows.length > 6 ? 3 : T.cols, perCol = Math.ceil(rows.length / cols), colW = (T.w - 20) / cols;
  const top = T.y + hh + 6, rh = Math.min(PORTRAIT ? 52 : 70, (T.h - hh - 12) / perCol), isz = rh * 0.84;
  rows.forEach((r, i) => {
    const col = Math.floor(i / perCol), row = i % perCol;
    const y = top + row * rh + rh / 2, x0 = T.x + 10 + col * colW; let x = x0 + 12;
    if (r.icons) { const m = r.icons.length > 1 ? 0.72 : 1; r.icons.forEach(k => { drawIcon(k, x + isz * m / 2, y, isz * m); x += isz * m * 0.62; }); x += isz * (r.icons.length > 1 ? 0.45 : 0.45); }
    else { drawImg(IMG['sauce_' + r.sauce.sauce], x + isz * 0.3, y, isz); x += isz * 0.65; drawShapeMini(r.sauce.shape, x + isz * 0.4, y, isz * 0.36, SAUCES[r.sauce.sauce].col === '#fff6dc' ? '#cdb27a' : SAUCES[r.sauce.sauce].col); x += isz * 0.95; }
    const avail = x0 + colW - 52 - x;
    text(r.label, x, y, fitText(r.label, avail, PORTRAIT ? 32 : 34, 800), '#6d2443', 'left', 800);
    check(x0 + colW - 26, y, r.ok, Math.min(32, rh * 0.6));
  });
}

function drawShelf() {
  const sh = L.shelf;
  ctx.save(); ctx.shadowColor = 'rgba(122,35,73,0.25)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
  rr(sh.x, sh.y, sh.w, sh.h, 28); ctx.fillStyle = 'rgba(255,246,250,0.95)'; ctx.fill(); ctx.restore();
  rr(sh.x, sh.y, sh.w, sh.h, 28); ctx.lineWidth = 5; ctx.strokeStyle = '#e7739f'; ctx.stroke();
  const needed = new Set(order ? [...(plate && !plate.placed ? ['plate'] : []), ...order.tops.map(t => t.replace('s_', '')), ...(order.egg ? ['egg', ...(skillet ? [] : ['skillet'])] : []), ...(order.dish === 'eggsandwich' ? ['bun_bottom'] : order.dish === 'grilledcheese' ? ['bun_bottom', 'cheese', ...(order.bacon ? ['bacon'] : [])] : order.dish === 'chickenburger' ? ['chicken', 'bun_bottom', 'bun_top'] : order.dish === 'burger' ? ['patty', 'bun_bottom', 'bun_top'] : order.dish === 'hotdog' ? ['hotdog', 'bun_hotdog'] : ['chicken', 'greens'])] : []);
  L.shelfCells[screen].forEach(c => {
    if (COOKED.includes(c.k)) {
      const it = cookedCellItem(c.k), cx = c.x + c.w / 2, cy = c.y + c.h / 2, r = Math.min(c.w, c.h) * 0.42;
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fillStyle = it ? 'rgba(255,214,102,0.5)' : 'rgba(255,209,227,0.45)'; ctx.fill();
      if (!it) { ctx.setLineDash([10, 9]); ctx.lineWidth = 4; ctx.strokeStyle = '#e7739f'; ctx.stroke(); }
      ctx.restore();
      if (it) drawMeat(it, cx, cy, r * (it.kind === 'hotdog' ? 2.1 : 1.8), it.kind === 'hotdog' ? -0.6 : 0);
      else text('Cooked', cx, cy, fitText('Cooked', c.w - 16, 26, 800), '#c2417a', 'center', 800);
      return;
    }
    c = { ...c, k: shelfKey(c.k) };
    const lost = lostSet.has(c.k) || lostSet.has('s_' + c.k), cx = c.x + c.w / 2, cy = c.y + c.h / 2, sz = Math.min(c.w, c.h) * (screen === 0 ? 0.78 : 0.82);
    if (needed.has(c.k) && !lost) { ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, sz * 0.58, 0, TAU); ctx.fillStyle = 'rgba(255,214,102,0.45)'; ctx.fill(); ctx.restore(); }
    ctx.save(); if (lost) ctx.globalAlpha = 0.25;
    drawImg(IMG[ING[c.k].img], cx, cy, sz * (ING[c.k].type === 'meat' ? 0.92 : 0.85), ING[c.k].vert ? Math.PI / 2 : 0);
    ctx.restore();
    if (c.k === 's_tomato' || c.k === 's_onion') drawImg(IMG.salad_greens, c.x + 26, c.y + 26, 38);
    const cost = priceOf(c.k);
    if (cost) { const tx = c.x + c.w - 14, ty = c.y + 24, poor = cost > money; ctx.font = font(26, 900); const tw = ctx.measureText(cost + '').width + 40; rr(tx - tw, ty - 18, tw, 36, 18); ctx.fillStyle = poor ? '#e04848' : '#fff4c7'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = poor ? '#a82020' : '#d6a21e'; ctx.stroke(); text(cost + '', tx - tw + 14, ty + 1, 26, poor ? '#fff' : '#7a4300', 'left', 900); coin(tx - 15, ty, 12); }
    else if (c.k === 'plate') text('Free', c.x + c.w - 14, c.y + 24, 24, '#3a9a48', 'right', 900, '#fff', 5);
    if (screen === 0) text(ING[c.k].name, cx, c.y + c.h - 24, Math.min(30, c.w * 0.2), '#8b2c55', 'center', 800, '#fff', 6);
    if (lost) { ctx.save(); ctx.strokeStyle = '#d0446f'; ctx.lineWidth = 7; ctx.lineCap = 'round'; const r = sz * 0.3; ctx.beginPath(); ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r); ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r); ctx.stroke(); ctx.restore(); }
  });
}

function wandHead(k, x, y, size) {
  const img = k === 'sauce' ? IMG['sauce_' + sauceSel] : IMG['wand_' + k];
  if (!img || !img.width) return;
  if (k === 'sauce') { drawImg(img, x, y, size); return; }
  const frac = k === 'tongs' ? 0.42 : k === 'knife' ? 0.5 : 0.36;
  const sw = img.width, shh = img.height * frac, s = size / Math.max(sw, shh);
  ctx.drawImage(img, 0, 0, sw, shh, x - sw * s / 2, y - shh * s / 2, sw * s, shh * s);
}
function drawTools() {
  const tool = curTool();
  L.toolCells[screen].forEach(c => {
    const r = { x: c.x + 6, y: c.y + 4, w: c.w - 12, h: c.h - 8 };
    if (c.k === 'serve') { const ready = plate && plate.layers.length > 0; button(r, 'Serve!', ready ? { c1: '#ffe6a3', c2: '#ffc94a', border: '#d48f12', col: '#7a4300', px: 44 } : { px: 44 }); return; }
    if (c.k === 'clear') { button(r, 'Clear', { px: 36 }); return; }
    const sel = c.k === tool || (c.k === 'sauce' && saucePop);
    button(r, null, sel ? { c1: '#ff9cc4', c2: '#ff6fa6', border: '#c2417a' } : {});
    wandHead(c.k, r.x + r.w / 2, r.y + r.h / 2 - 2, Math.min(r.h * 0.8, r.w * 0.8));
  });
  if (saucePop && screen === 1) {
    const P = L.saucePop;
    ctx.save(); ctx.shadowColor = 'rgba(122,35,73,0.3)'; ctx.shadowBlur = 18; rr(P.x, P.y, P.w, P.h, 28); ctx.fillStyle = '#fff7fb'; ctx.fill(); ctx.restore();
    rr(P.x, P.y, P.w, P.h, 28); ctx.lineWidth = 5; ctx.strokeStyle = '#e7739f'; ctx.stroke();
    P.cells.forEach(c => {
      if (c.k === sauceSel && tool === 'sauce') { rr(c.x + 8, c.y + 8, c.w - 16, c.h - 16, 20); ctx.fillStyle = '#ffd1e3'; ctx.fill(); }
      drawImg(IMG['sauce_' + c.k], c.x + c.w / 2, c.y + c.h / 2 - 10, c.h * 0.7);
      if (order && order.sauces.some(r => r.sauce === c.k)) { starPath(c.x + c.w - 26, c.y + 28, 16); ctx.fillStyle = '#ffcf33'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#c98a00'; ctx.stroke(); }
      text(SAUCES[c.k].name.replace(' sauce', ''), c.x + c.w / 2, c.y + c.h - 22, 24, '#8b2c55');
    });
  }
}

function heartPath(x, y, r) { ctx.beginPath(); ctx.moveTo(x, y + r * 0.9); ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.7, y - r * 1.3, x, y - r * 0.45); ctx.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9); ctx.closePath(); }
function drawHUD() {
  button(L.btnMusic, '\u2630 Menu', { px: 32 });
  // hearts (orders you can still fail)
  const lv = L.lives;
  ctx.save(); ctx.shadowColor = 'rgba(122,35,73,0.25)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 5;
  rr(lv.x, lv.y, lv.w, lv.h, lv.h / 2); ctx.fillStyle = 'rgba(255,244,248,0.95)'; ctx.fill(); ctx.restore();
  rr(lv.x, lv.y, lv.w, lv.h, lv.h / 2); ctx.lineWidth = 5; ctx.strokeStyle = '#e7739f'; ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const x = lv.x + lv.w / 2 + (i - 1) * 62, y = lv.y + lv.h / 2 + 2, on = i < lives;
    const k = on && i === lives - 1 ? 1 + lifePulse * 0.0 : 1, sh = !on && i === lives && lifePulse > 0 ? Math.sin(time * 40) * 6 * lifePulse : 0;
    heartPath(x + sh, y, 22 * k); ctx.fillStyle = on ? '#ff5f93' : 'rgba(200,170,180,0.45)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = on ? '#c2417a' : 'rgba(160,120,140,0.6)'; ctx.stroke();
  }
  L.tabs.forEach(t => button(t, SCREEN_NAME[t.scr], screen === t.scr ? { c1: '#ff9cc4', c2: '#ff6fa6', border: '#c2417a', col: '#fff', px: 36 } : { px: 36 }));
  const dy = L.tabs[0].y + L.tabs[0].h + 8, dx = (L.tabs[0].x + L.tabs[1].x + L.tabs[1].w) / 2;
  for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.arc(dx - 12 + i * 24, dy, 6, 0, TAU); ctx.fillStyle = Math.round(camT) === i ? '#c2417a' : 'rgba(255,255,255,0.8)'; ctx.fill(); }
  // money (buys ingredients) and score (stars)
  const sc = L.score, s = 1 + moneyPulse * 0.15;
  ctx.save(); ctx.translate(sc.x, sc.y); ctx.scale(s, s);
  const label = '$' + money.toLocaleString();
  ctx.font = font(46, 900); const tw = ctx.measureText(label).width, w = Math.max(150, tw + 104);
  ctx.shadowColor = 'rgba(122,35,73,0.25)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 6;
  rr(-w, -35, w, 70, 35); ctx.fillStyle = '#fff4f8'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 5; ctx.strokeStyle = '#e7739f'; ctx.stroke();
  coin(-w + 40, 0, 25);
  text(label, -20, 2, 46, money < 5 ? '#d0344f' : '#8b2c55', 'right', 900);
  ctx.restore();
  if (!PORTRAIT) {
    const k = 1 + starPulse * 0.15, lab = score.toLocaleString(); ctx.font = font(44, 900); const w2 = ctx.measureText(lab).width + 96, x2 = sc.x - w - 20;
    ctx.save(); ctx.translate(x2, sc.y); ctx.scale(k, k); rr(-w2, -35, w2, 70, 35); ctx.fillStyle = '#fff4f8'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = '#e7739f'; ctx.stroke();
    starPath(-w2 + 38, 0, 24); ctx.fillStyle = '#ffcf33'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#d08f00'; ctx.stroke(); text(lab, -20, 2, 44, '#8b2c55', 'right', 900); ctx.restore();
  }
}

function drawParticles(filter) {
  for (const q of particles) {
    if (filter && !filter(q)) continue;
    const a = clamp(q.life / q.max);
    ctx.save(); ctx.globalAlpha = q.season ? Math.min(1, a * 3) * 0.85 : a;
    switch (q.type) {
      case 'spark': starPath(q.x, q.y, q.size, 0.4); ctx.fillStyle = q.col; ctx.fill(); break;
      case 'text': text(q.text, q.x, q.y, q.size, q.col, 'center', 900, q.outline || '#a8325f', 8); break;
      case 'smoke': { const r = q.size * (1.8 - a); ctx.globalAlpha = a * 0.45; ctx.fillStyle = q.col; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.fill(); break; }
      case 'ember': { ctx.globalCompositeOperation = 'lighter'; const r = q.size * (0.6 + a * 0.6), [cr, cg, cb] = q.rgb || [255, 140, 40]; const gg = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r * 4); gg.addColorStop(0, `rgba(${Math.min(255, cr + 60)},${Math.min(255, cg + 80)},${Math.min(255, cb + 80)},1)`); gg.addColorStop(0.3, `rgba(${cr},${cg},${cb},0.8)`); gg.addColorStop(1, `rgba(${cr},${cg},${cb},0)`); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(q.x, q.y, r * 4, 0, TAU); ctx.fill(); break; }
      case 'drip': ctx.fillStyle = q.col; ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, TAU); ctx.fill(); break;
      case 'bead': {   // a glossy bead of juice that swells, then fades
        const gr = Math.min(1, (q.max - q.life) / 0.35), r = q.size * (0.45 + 0.55 * gr); ctx.globalAlpha = Math.min(1, a * 2.2);
        ctx.fillStyle = 'rgba(90,35,15,0.35)'; ctx.beginPath(); ctx.ellipse(q.x + r * 0.15, q.y + r * 0.25, r, r * 1.1, 0, 0, TAU); ctx.fill();   // little shadow
        const bg = ctx.createRadialGradient(q.x - r * 0.3, q.y - r * 0.35, r * 0.1, q.x, q.y, r * 1.1); bg.addColorStop(0, 'rgba(255,248,225,0.95)'); bg.addColorStop(0.55, 'rgba(255,200,140,0.75)'); bg.addColorStop(1, 'rgba(190,90,40,0.8)');
        ctx.fillStyle = bg; ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * 1.1, 0, 0, TAU); ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(120,45,15,0.7)'; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(q.x - r * 0.35, q.y - r * 0.4, r * 0.3, 0, TAU); ctx.fill();
        break;
      }
      case 'fall': drawImg(q.img, q.x, q.y, q.size, q.rot, 1); break;
      case 'snow': ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, TAU); ctx.fill(); break;
      case 'petal': ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.fillStyle = q.col; ctx.beginPath(); ctx.ellipse(0, 0, q.size, q.size * 0.55, 0, 0, TAU); ctx.fill(); break;
      case 'leaf': ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.fillStyle = q.col; ctx.beginPath(); ctx.moveTo(-q.size, 0); ctx.quadraticCurveTo(0, -q.size * 0.7, q.size, 0); ctx.quadraticCurveTo(0, q.size * 0.7, -q.size, 0); ctx.fill(); break;
      case 'glow': { ctx.globalAlpha = Math.sin(a * Math.PI) * 0.8; const gg = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.size * 3); gg.addColorStop(0, q.col); gg.addColorStop(1, 'rgba(255,246,176,0)'); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(q.x, q.y, q.size * 3, 0, TAU); ctx.fill(); break; }
    }
    ctx.restore();
  }
}

function drawHeld() {
  if (!held || held.plateHeld) return;
  if (held.stack) { drawHeldStack(); return; }
  if (held.item && held.src === 'shelf' && held.item.kind === 'egg') {   // a fresh egg is carried whole, in its shell, until it's cracked into the pan
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 12;
    drawImg(IMG.egg, held.x, held.y, MEAT.egg.grill * L.grill.R * 0.55, -0.25); ctx.restore(); return;
  }
  if (held.item) {
    const it = held.item, onPrep = screen === 1 && held.src !== 'grill';
    const size = onPrep ? (it.kind === 'chicken' ? L.cutSize : MEAT[it.kind].plate * L.plate.d) : MEAT[it.kind].grill * L.grill.R * 1.05;
    drawMeat(it, held.x, held.y, size, onPrep ? 0 : it.rot);
  } else if (held.k === 'skillet') {
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 12; drawPanAt(held.x, held.y, held.rot, false); ctx.restore();
  } else {
    const ing = ING[held.k], size = held.k === 'plate' ? L.plate.d : screen === 1 ? ing.size * L.plate.d : held.k === 'cheese' ? MEAT.patty.grill * L.grill.R : ing.size * L.plate.d;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 12;
    drawImg(IMG[held.img], held.x, held.y, size, ing.vert ? Math.PI / 2 : held.rot);
    ctx.restore();
  }
}

// the wand lying at each station (world space)
function drawWand(s) {
  const tool = toolBy[s]; if (tool === 'sauce') return;
  const img = IMG['wand_' + tool]; if (!img || !img.width) return;
  const g = wandGeom(s), k = g.h / img.height, w = img.width * k;
  const gs = gesture, active = s === screen && gs && gs.kind === 'wand';
  // a new tool pops in inside a star bubble
  if (wandPop && wandPop.s === s && time - wandPop.t < 1.1) {
    const t = time - wandPop.t, e = t < 0.3 ? 1 + 0.15 * Math.sin(t / 0.3 * Math.PI) : 1, sc = Math.min(1, t / 0.18) * e, al = 1 - clamp((t - 0.6) / 0.5);
    const mx = g.tip.x + g.dir.x * g.len * 0.45, my = g.tip.y + g.dir.y * g.len * 0.45, r = g.len * 0.62 * sc;
    ctx.save(); ctx.globalAlpha = al * 0.9; ctx.translate(mx, my); ctx.rotate(t * 0.6);
    starPath(0, 0, r, 0.62); const gr = ctx.createRadialGradient(0, 0, r * 0.1, 0, 0, r); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(1, 'rgba(255,190,220,0.75)');
    ctx.fillStyle = gr; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = '#ff8fbf'; ctx.stroke(); ctx.restore();
  }
  ctx.save(); ctx.translate(g.tip.x, g.tip.y); ctx.rotate(WAND_ANG);
  if (tool === 'tongs' && tongsClosed && s === screen) ctx.scale(0.8, 1);
  ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = active ? 20 : 12; ctx.shadowOffsetX = active ? 12 : 6; ctx.shadowOffsetY = active ? 16 : 8;
  ctx.drawImage(img, -w / 2, -g.head * g.h, w, g.h);
  ctx.restore();
  // the handle (the only part you can grab) gets a soft glow
  if (!active) {
    const hx = g.tip.x + g.dir.x * g.len * 0.72, hy = g.tip.y + g.dir.y * g.len * 0.72, pulse = 0.25 + 0.12 * Math.sin(time * 3 + s);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const gg = ctx.createRadialGradient(hx, hy, 0, hx, hy, 70); gg.addColorStop(0, 'rgba(255,200,230,' + pulse + ')'); gg.addColorStop(1, 'rgba(255,200,230,0)'); ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(hx, hy, 70, 0, TAU); ctx.fill(); ctx.restore();
  }
  // holding the head on food: a ring fills up until it grabs
  if (active && gs.dwellItem && gs.dwell > 0.06 && !held && !gs.pressMode) {
    const pr = clamp(gs.dwell / GRAB_TIME), r = 46;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(g.tip.x, g.tip.y, r, 0, TAU); ctx.stroke();
    ctx.lineWidth = 8; ctx.strokeStyle = '#ff5f9c'; ctx.beginPath(); ctx.arc(g.tip.x, g.tip.y, r, -Math.PI / 2, -Math.PI / 2 + pr * TAU); ctx.stroke(); ctx.restore();
  }
  if (active && Math.random() < 0.3) particles.push({ type: 'spark', x: g.tip.x + rand(-10, 10), y: g.tip.y + rand(-10, 10), vx: rand(-40, 40), vy: rand(-60, 0), life: 0.4, max: 0.4, size: rand(5, 9), rot: 0, vr: 3, col: pick(['#fff', '#ffd1e3', '#ffe680']) });
}
// squeeze bottle: points down, nozzle at your finger (screen space)
function drawSauceCursor() {
  if (scene !== 'play' || summary || !pointer.seen || screen !== 1 || curTool() !== 'sauce' || saucePop) return;
  if (pointer.type !== 'mouse' && !pointer.down) return;
  if (gesture && (gesture.kind === 'pan' || gesture.kind === 'btn' || gesture.kind === 'none' || gesture.kind === 'drag')) return;
  if (!pointer.down && (inRect(pointer, L.shelf) || inRect(pointer, L.tools) || !inRect(pointer, L.stage))) return;
  const img = IMG['sauce_' + sauceSel]; if (!img || !img.width) return;
  const h = PORTRAIT ? 290 : 250, w = img.width * h / img.height;
  ctx.save(); ctx.translate(pointer.x, pointer.y); ctx.rotate(Math.PI + 0.12);
  ctx.globalAlpha = 0.97; ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 14; ctx.shadowOffsetX = -8; ctx.shadowOffsetY = -10;
  ctx.drawImage(img, -w / 2, -h * 0.02, w, h);
  ctx.restore();
}

function drawToasts() {
  if (!toasts.length) return;
  const t = toasts[toasts.length - 1];
  const y = PORTRAIT ? L.stage.y + L.stage.h - 40 : L.stage.y + L.stage.h - 34;
  const cx = PORTRAIT ? LW / 2 - 60 : L.stage.x + L.stage.w / 2 - 120, maxW = PORTRAIT ? 900 : 1100;
  const px = fitText(t.t, maxW - 50, 34, 800);
  ctx.font = font(px, 800); const tw = Math.min(maxW, ctx.measureText(t.t).width + 50);
  const a = clamp((t.until - time) * 3) * clamp((time - t.born) * 6);
  ctx.save(); ctx.globalAlpha = a; rr(cx - tw / 2, y - 32, tw, 64, 32); ctx.fillStyle = 'rgba(139,44,85,0.92)'; ctx.fill();
  text(t.t, cx, y + 1, px, '#fff', 'center', 800); ctx.restore();
}

function drawSummary() {
  if (!summary) return;
  const r = summary.res, a = clamp((time - summary.born) * 4);
  ctx.save(); ctx.globalAlpha = a * 0.35; ctx.fillStyle = '#5a1a36'; ctx.fillRect(-1000, -1000, LW + 2000, LH + 2000); ctx.restore();
  const w = PORTRAIT ? 860 : 900, lh = 50, h = 200 + r.lines.length * lh, x = LW / 2 - w / 2, y = LH / 2 - h / 2 + (1 - a) * 60;
  ctx.save(); ctx.globalAlpha = a; ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 30;
  rr(x, y, w, h, 36); ctx.fillStyle = '#fffaf2'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 7; ctx.strokeStyle = '#e7739f'; ctx.stroke();
  const title = { happy: 'Magical!', embarrassed: 'Almost!', mad: 'Burnt…', upset: 'Order failed' }[r.face];
  text(title, LW / 2, y + 60, 64, '#c2417a', 'center', 900);
  r.lines.forEach((l, i) => {
    const ly = y + 120 + i * lh;
    check(x + 60, ly, l.ok, 32);
    text(l.t, x + 96, ly, fitText(l.t, w - 260, 34, 800), l.ok ? '#6d2443' : '#b0446f', 'left', 800);
    if (l.n) { text('+' + l.n, x + w - 80, ly, 36, '#c98a00', 'right', 900); starPath(x + w - 52, ly, 16); ctx.fillStyle = '#ffcf33'; ctx.fill(); }
  });
  const foot = '+' + (r.stars + r.during) + '\u2605   \u00b7   paid $' + r.paid + (r.tip ? ' (tip $' + r.tip + ')' : '') + '   \u00b7   spent $' + (r.spent || 0);
  text(foot, LW / 2, y + h - 50, fitText(foot, w - 60, 38, 900), '#8b2c55', 'center', 900);
  ctx.restore();
}

function drawOver() {
  const o = over, a = clamp((time - o.born) * 2);
  ctx.save(); ctx.globalAlpha = 0.45 * a; ctx.fillStyle = '#5a1a36'; ctx.fillRect(-1000, -1000, LW + 2000, LH + 2000); ctx.restore();
  const img = IMG['girl_' + o.face];
  const gh = PORTRAIT ? LH * 0.5 : LH * 0.92, bob = Math.sin(time * 2) * 6;
  const gx = PORTRAIT ? LW * 0.3 : LW * 0.24, gy = PORTRAIT ? LH * 0.2 : LH * 0.06;
  if (img && img.width) { const k = gh / img.height; ctx.globalAlpha = a; ctx.drawImage(img, gx - img.width * k / 2, gy + bob + (1 - a) * 80, img.width * k, gh); ctx.globalAlpha = 1; }
  // speech bubble with her comment
  const bw = PORTRAIT ? 600 : 760, bx = PORTRAIT ? LW - bw - 30 : LW * 0.44, by = PORTRAIT ? LH * 0.17 : LH * 0.1;
  ctx.font = font(40, 800); const words = o.line.split(' '), lines = []; let cur = '';
  words.forEach(wd => { const t = cur ? cur + ' ' + wd : wd; if (ctx.measureText(t).width > bw - 70 && cur) { lines.push(cur); cur = wd; } else cur = t; }); if (cur) lines.push(cur);
  const bh = 110 + lines.length * 52;
  ctx.save(); ctx.globalAlpha = a; ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 24;
  rr(bx, by, bw, bh, 40); ctx.fillStyle = '#fff'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 6; ctx.strokeStyle = '#e7739f'; ctx.stroke();
  text(GIRL_NAME + ' says:', bx + 40, by + 50, 34, '#c2417a', 'left', 900);
  lines.forEach((ln, i) => text(ln, bx + 40, by + 104 + i * 52, 40, '#6d2443', 'left', 800));
  ctx.restore();
  // results card
  const cw = PORTRAIT ? 860 : 760, cx0 = PORTRAIT ? LW / 2 - cw / 2 : LW * 0.44, cy0 = PORTRAIT ? LH * 0.62 : by + bh + 40, ch = 380;
  ctx.save(); ctx.globalAlpha = a; ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 24;
  rr(cx0, cy0, cw, ch, 36); ctx.fillStyle = '#fffaf2'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 7; ctx.strokeStyle = '#e7739f'; ctx.stroke();
  text(o.why === 'broke' ? 'Out of money!' : o.why === 'quit' ? 'Run ended' : 'Out of hearts!', cx0 + cw / 2, cy0 + 56, 48, '#c2417a', 'center', 900);
  text('Final score', cx0 + cw / 2, cy0 + 120, 34, '#8b2c55', 'center', 800);
  starPath(cx0 + cw / 2 - 150, cy0 + 188, 34); ctx.fillStyle = '#ffcf33'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#d08f00'; ctx.stroke();
  text(o.score.toLocaleString(), cx0 + cw / 2 + 20, cy0 + 190, 80, '#8b2c55', 'center', 900);
  { const ln = o.orders + ' orders served  ·  Best ' + best.toLocaleString() + (o.newBest ? '  — new best!' : ''); text(ln, cx0 + cw / 2, cy0 + 278, fitText(ln, cw - 40, 32, 800), '#6d2443', 'center', 800); }
  { const rk = LB.mode !== 'live' ? '' : LB.posting ? 'Posting to the leaderboard…' : LB.postFail ? 'Couldn\u2019t post to the leaderboard' : LB.rank ? '#' + LB.rank + ' on the leaderboard!' : '';
    if (rk) text(rk, cx0 + cw / 2, cy0 + 332, fitText(rk, cw - 40, 36, 900), LB.rank && LB.rank <= 3 ? '#d48f12' : '#c2417a', 'center', 900); }
  ctx.restore();
  if (time - o.born > 0.8) overButtons().forEach(b => button(b, b.k === 'again' ? 'Play again' : b.k === 'board' ? 'Leaderboard' : 'Title', b.k === 'again' ? { c1: '#ffe6a3', c2: '#ffc94a', border: '#d48f12', col: '#7a4300', px: 42 } : { px: 42 }));
}

function drawTitle() {
  const logo = IMG.logo;
  const lh = PORTRAIT ? Math.min(1500, LH - 620) : 760;
  const bob = Math.sin(time * 1.6) * 8;
  if (logo && logo.width) { const k = lh / logo.height; ctx.drawImage(logo, LW / 2 - logo.width * k / 2, (PORTRAIT ? 120 : 20) + bob, logo.width * k, lh); }
  const ty = PORTRAIT ? LH - 400 : 830, pulse = 1 + Math.sin(time * 4) * 0.04;
  if (hasSave()) {
    const pxs = PORTRAIT ? 46 : 42;
    titlePlayButtons().forEach(b => button(b, b.k === 'continue' ? 'Continue' : 'New game', b.k === 'continue' ? { c1: '#ffe6a3', c2: '#ffc94a', border: '#d48f12', col: '#7a4300', px: pxs } : { c1: '#ff9cc4', c2: '#ff6fa6', border: '#c2417a', col: '#fff', px: pxs }));
  } else { ctx.save(); ctx.translate(LW / 2, ty); ctx.scale(pulse, pulse); text('Tap to play!', 0, 0, 64, '#fff', 'center', 900, '#c2417a', 12); ctx.restore(); }
  titleButtons().forEach(b => b.k === 'board' ? button(b, 'Leaderboard', { c1: '#ffe6a3', c2: '#ffc94a', border: '#d48f12', col: '#7a4300', px: 34 }) : button(b, b.k === 'off' ? 'Music off' : '♪ Music on', (b.k === 'on') === musicOn ? { c1: '#ff9cc4', c2: '#ff6fa6', border: '#c2417a', col: '#fff', px: 34 } : { px: 34 }));
  text('Best score: ' + best.toLocaleString(), LW / 2, PORTRAIT ? LH - 120 : 1020, 40, '#fff', 'center', 900, '#c2417a', 10);
  text(VERSION, LW - 28, LH - 28, 30, '#fff', 'right', 800, '#c2417a', 8);
  if (titleConfirm) {   // New game over a saved run: ask first
    ctx.save(); ctx.globalAlpha = 0.62; ctx.fillStyle = '#3d1026'; ctx.fillRect(-1000, -1000, LW + 2000, LH + 2000); ctx.restore();
    const bs = confirmButtons(), cw = PORTRAIT ? 860 : 760, top = bs[0].y - (PORTRAIT ? 250 : 220), bot = bs[0].y + bs[0].h + 60;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 30; rr(LW / 2 - cw / 2, top, cw, bot - top, 44); ctx.fillStyle = '#fffaf2'; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.lineWidth = 8; ctx.strokeStyle = '#e7739f'; ctx.stroke(); ctx.restore();
    text('Start a new game?', LW / 2, top + (PORTRAIT ? 90 : 80), PORTRAIT ? 60 : 54, '#c2417a', 'center', 900);
    text('Your saved run will be lost.', LW / 2, top + (PORTRAIT ? 160 : 140), 36, '#8b2c55', 'center', 800);
    bs.forEach(b => button(b, b.k === 'yes' ? 'Yes' : 'No', b.k === 'yes' ? { c1: '#ffd6d6', c2: '#ff9f9f', border: '#c0213a', col: '#7a1020', px: 44 } : { c1: '#ffe6a3', c2: '#ffc94a', border: '#d48f12', col: '#7a4300', px: 44 }));
  }
}

function draw() {
  drawBackground();
  setLogical();
  if (scene === 'title') { drawParticles(q => q.season); drawTitle(); drawLeaderboard(); return; }
  if (scene === 'over') { drawParticles(q => q.season); drawOver(); drawLeaderboard(); return; }
  if (scene !== 'play') return;
  drawParticles(q => q.season);
  // ---- stations (world space)
  const cx = camX();
  ctx.save(); ctx.translate(-cx, 0);
  if (cx < LW * 0.999) drawGrill();
  if (cx > 1) drawPrep();
  drawParticles(q => !q.ui && (q.type === 'smoke' || q.type === 'drip' || q.type === 'ember' || q.type === 'bead'));
  drawArrow(L.arrows[0], 'Prep'); drawArrow(L.arrows[1], 'Grill');
  drawBin(L.bins[0]); drawBin(L.bins[1]);
  button(L.clearBtn, 'Clear', { px: PORTRAIT ? 36 : 32 });
  if (cx < LW * 0.999) drawLidBtn();
  ctx.restore();
  // ---- interface (screen space)
  drawGirl();
  const tongsOnTop = held && held.tool && curTool() === 'tongs';
  ctx.save(); ctx.translate(-cx, 0); for (const sIdx of [0, 1]) if (!(tongsOnTop && sIdx === screen)) drawWand(sIdx);
  // the flipper slides under food: that food sits on top of the flipper head, lifted a touch
  { const fu = flipperUnder(); if (fu) { const c = grillToL(fu.x, fu.y), k = clamp(gesture.dwell / 0.2); drawMeat(fu, c.x, c.y - k * 10, MEAT[fu.kind].grill * L.grill.R * (1 + k * 0.04), fu.rot); } }
  ctx.restore();
  drawTicket();
  drawShelf();
  drawTools();
  drawHUD();
  drawGrillWarning();
  ctx.save(); ctx.translate(-cx, 0); drawParticles(q => !q.ui && q.type !== 'smoke' && q.type !== 'drip' && q.type !== 'ember' && q.type !== 'bead'); ctx.restore();
  drawParticles(q => q.ui && !q.season);
  drawHeld();
  if (tongsOnTop) { ctx.save(); ctx.translate(-camX(), 0); drawWand(screen); ctx.restore(); }
  drawSauceCursor();
  drawToasts();
  drawSummary();
  drawPause();
  drawLeaderboard();
}

function frame(now) {
  const dt = Math.min(0.05, (now - (lastNow || now)) / 1000); lastNow = now;
  rt += dt;
  if (paused && scene !== 'play') paused = false;
  if (!paused) update(dt);
  draw();
  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------- boot
window.addEventListener('resize', layout);
window.addEventListener('orientationchange', () => setTimeout(layout, 120));
document.addEventListener('visibilitychange', () => { if (!actx) return; if (document.hidden) actx.suspend(); else actx.resume(); });
layout();
loadAssets(() => {
  const ld = document.getElementById('loading'); if (ld) { ld.style.opacity = 0; setTimeout(() => ld.remove(), 450); }
  scene = 'title';
  initLeaderboard();
  if (window.__MGS_TEST) window.__MGS = {
    setScore(n) { score = n; }, grime: () => grimeMarks, setWand(sc, x, y) { const W = wandAt(sc); W.x = x; W.y = y; }, wandOff: sc => wandOffScreen(sc), wandFloating: () => !!wandFloat, pressed: () => { const p = pressedItem(); return p ? items.indexOf(p) : -1; }, spawn: sc => wandSpawn(sc), paused: () => paused, time: () => time, pauseBtns: () => pauseButtons(), nameOpen: () => nameBox.open, overBtns: () => overButtons(), titleBtns: () => titleButtons(), playBtns: () => titlePlayButtons(), confirmBtns: () => confirmButtons(), hasSave: () => hasSave(), save: () => store.get('run', null), confirmOpen: () => titleConfirm, skillet: () => skillet, panHandle: () => { if (!skillet) return null; const c = grillToL(skillet.x, skillet.y), r = skillet.rot || 0; return { x: c.x - Math.sin(r) * L.grill.R * 0.55, y: c.y + Math.cos(r) * L.grill.R * 0.55 }; },
    lb: () => ({ mode: LB.mode, status: LB.status, rows: LB.rows, rank: LB.rank, open: LB.open, local: localRuns() }),
    get state() { return { items, plate, order, held, money, lidOn, grime, summary, scene, screen, camT, score, lives, lost: [...lostSet], toasts: toasts.map(t => t.t) }; },
    setTool(s, t) { toolBy[s] = t; }, setSauce(v) { sauceSel = v; toolBy[1] = 'sauce'; }, L: () => L, cook(v) { items.forEach(i => i.sides = i.sides.map(() => v)); },
    stacks: () => boardStacks.map(st => ({ layers: st.layers.map(l => l.k + (l.cap ? '(cap)' : '') + (l.garnish ? '(g)' : '') + (l.melt ? '(melt ' + l.melt.toFixed(2) + ')' : '')), strokes: st.strokes.length, c: withStack(st, () => plateCenter()) })), plateC: () => plateCenter(), stackLayerPos: (si, li) => { const st = si < 0 ? plate : boardStacks[si]; return withStack(st, () => { const l = st.layers[li]; return plateToL(l.x, l.y); }); },
    newOrder, goScreen, setLives(n) { lives = n; }, setMoney(n) { money = n; }, wand: s => { const g = wandGeom(s); return { tip: { ...g.tip }, end: { ...g.end }, cam: camX() }; }, toScr, scr: () => ({ S, OX, OY }), get scene() { return scene; }, boardPos: () => { const it = boardItem(); return it ? boardPos(it) : null; }, placePlate() { plate.placed = true; plate.ox = 0; plate.oy = 0; }, setOrder(o) { Object.assign(order, o); shapeCache = null; }, closeSummary,
    bins: () => L.bins, music: () => Object.keys(musicBufs), track: () => musicPlaying, rate: () => musicSrc ? +musicSrc.playbackRate.value.toFixed(3) : 0, toScreen: (x, y) => ({ x: OX + (x - camX()) * S, y: OY + y * S }),
    guide: () => { const r = order.sauces.find(q => q.sauce === sauceSel); if (!r) return null; return guideFor(r).map(poly => poly.map(([x, y]) => { const p = plateToL(x, y); return [OX + (p.x - camX()) * S, OY + p.y * S]; })); }
  };
});
requestAnimationFrame(frame);
})();
