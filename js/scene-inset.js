/*
 * 도형 틀 맞추기(몬테소리 기하 도형 틀 참고). 판 그림(inset_board) 위에 구멍·도형을 코드로 정확히 그림.
 * 1단계 눌러 보기: 누르면 통 튀며 이름, 안 누른 도형은 살짝 흔들림 → 모두 누르면 2단계.
 * 2단계 맞추기: 도형이 바구니로 들어가고 하나씩 나옴 → 같은 모양(이름+변형) 구멍에 쏙(틀리면 튕김).
 * 3단계 이름 찾기: 코끼리가 "삼각형 찾아 줘!" → 판 위 도형 중 그 이름을 눌러 고름(판의 도형 모두, 맞으면 칭찬+특징 한 줄) → 별.
 * 변형(2026-12-09): 같은 이름이어도 뒤집힌 세모·길쭉한 세모·납작한 네모처럼 모양이 달라진 것이 섞임. 구멍도 같은 변형.
 * 한 번에 한 손가락만 따름. 터치 영역은 도형보다 1.5배 넓게.
 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const NS = 'http://www.w3.org/2000/svg';
  const line = (k) => UI.line(k);
  TG.Scenes = TG.Scenes || {};

  const BOARD = { x: 150, y: 140, w: 780 };          // inset_board.webp 837x541
  const INNER = { x0: 225, y0: 200, x1: 855, y1: 600 };
  const BASKET = { x: 985, y: 480, w: 240 };
  const BASKET_C = [BASKET.x + BASKET.w / 2, BASKET.y + BASKET.w / 2];
  const BASKET_SCALE = 0.3;                           // 바구니 안 도형 크기(겹쳐 보이게)
  const BASKET_SPOTS = [[-34, -22], [30, -26], [-4, 8], [-32, 34], [36, 30]];
  const basketSpot = (i) => [BASKET_C[0] + BASKET_SPOTS[i % BASKET_SPOTS.length][0], BASKET_C[1] + BASKET_SPOTS[i % BASKET_SPOTS.length][1]];
  const WAIT = [1105, 280];                           // 바구니에서 나온 도형이 기다리는 자리
  const SIZE_FEW = 152, SIZE_MANY = 136;             // 도형 상자 크기(px): 3개 이하 / 4~5개(판의 빈 공간을 줄임)
  const HIT_K = 1.5, TAP_MOVE = 12, DROP_R = 0.55;   // 터치 영역 = 그림 크기의 1.5배
  const NAME_Y = 410;                                 // 기다리는 도형 아래 이름 글자 높이
  const FIND_WAIT_MS = 6500;                          // 이름 찾기: 말한 뒤 기다리는 시간(최소 5초) → 안 고르면 반짝이
  const WIGGLE_MS = 2600, NEXT_ROUND_MS = 1500;
  const BLUE = '#1976D2';
  const MIXED = ['#E53935', '#FB8C00', '#2E9E44', '#1976D2', '#9C27B0', '#F06292'];
  const COLOR_AFTER_ROUNDS = 2;

  const POOL = { '하': ['circle', 'square', 'triangle', 'heart', 'star'], '중': ['rect', 'rhombus', 'ellipse', 'trapezoid'],
    '상': ['righttri', 'isotri', 'equitri', 'sector', 'semicircle', 'pentagon', 'hexagon', 'octagon', 'parallelogram'] };
  // 이름이 겹쳐 헷갈리는 짝은 한 판에 같이 내지 않음(정삼각형은 이등변삼각형이기도 함)
  const CLASH = { isotri: ['equitri', 'triangle'], equitri: ['isotri', 'triangle'], righttri: ['triangle'], triangle: ['isotri', 'equitri', 'righttri'] };
  const fits = (list, s) => !(CLASH[s] || []).some((x) => list.includes(x));
  const COUNT = { '하': [2, 3], '중': [3, 4], '상': [4, 5] };
  const LOWER = { '하': [], '중': ['하'], '상': ['중', '하'] };

  // ---------- 모양(가운데 0,0, 크기 s 상자 안) ----------
  const f = (n) => n.toFixed(1);
  const poly = (pts) => 'M' + pts.map(([x, y]) => f(x) + ' ' + f(y)).join('L') + 'Z';
  const regular = (n, R, rot) => poly(Array.from({ length: n }, (_, i) => {
    const a = rot + (i * 2 * Math.PI) / n;
    return [R * Math.cos(a), R * Math.sin(a)];
  }));
  const ellipse = (rx, ry) => `M${f(-rx)} 0A${f(rx)} ${f(ry)} 0 1 0 ${f(rx)} 0A${f(rx)} ${f(ry)} 0 1 0 ${f(-rx)} 0Z`;
  const SHAPES = {
    circle: (s) => ellipse(0.5 * s, 0.5 * s),
    square: (s) => poly([[-0.42 * s, -0.42 * s], [0.42 * s, -0.42 * s], [0.42 * s, 0.42 * s], [-0.42 * s, 0.42 * s]]),
    triangle: (s) => poly([[0, -0.5 * s], [0.55 * s, 0.45 * s], [-0.55 * s, 0.45 * s]]),
    heart: (s) => `M0 ${f(0.44 * s)}C${f(-0.66 * s)} ${f(0)} ${f(-0.44 * s)} ${f(-0.56 * s)} 0 ${f(-0.24 * s)}` +
      `C${f(0.44 * s)} ${f(-0.56 * s)} ${f(0.66 * s)} ${f(0)} 0 ${f(0.44 * s)}Z`,
    star: (s) => poly(Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = (i % 2 ? 0.25 : 0.56) * s;
      return [r * Math.cos(a), r * Math.sin(a) + 0.05 * s];
    })),
    rect: (s) => poly([[-0.62 * s, -0.34 * s], [0.62 * s, -0.34 * s], [0.62 * s, 0.34 * s], [-0.62 * s, 0.34 * s]]),
    rhombus: (s) => poly([[0, -0.58 * s], [0.4 * s, 0], [0, 0.58 * s], [-0.4 * s, 0]]),
    ellipse: (s) => ellipse(0.62 * s, 0.38 * s),
    trapezoid: (s) => poly([[-0.32 * s, -0.34 * s], [0.32 * s, -0.34 * s], [0.6 * s, 0.34 * s], [-0.6 * s, 0.34 * s]]),
    pentagon: (s) => regular(5, 0.54 * s, -Math.PI / 2),
    hexagon: (s) => regular(6, 0.52 * s, 0),
    octagon: (s) => regular(8, 0.52 * s, Math.PI / 8),
    righttri: (s) => poly([[-0.46 * s, -0.52 * s], [0.56 * s, 0.46 * s], [-0.46 * s, 0.46 * s]]),
    isotri: (s) => poly([[0, -0.6 * s], [0.34 * s, 0.52 * s], [-0.34 * s, 0.52 * s]]),
    equitri: (s) => poly([[0, -0.55 * s], [0.55 * s, 0.4 * s], [-0.55 * s, 0.4 * s]]),
    sector: (s) => `M0 ${f(0.5 * s)}L${f(-0.74 * s)} ${f(-0.12 * s)}A${f(0.97 * s)} ${f(0.97 * s)} 0 0 1 ${f(0.74 * s)} ${f(-0.12 * s)}Z`,
    semicircle: (s) => `M${f(-0.6 * s)} ${f(0.3 * s)}A${f(0.6 * s)} ${f(0.6 * s)} 0 0 1 ${f(0.6 * s)} ${f(0.3 * s)}Z`,
    parallelogram: (s) => poly([[-0.34 * s, -0.32 * s], [0.62 * s, -0.32 * s], [0.34 * s, 0.32 * s], [-0.62 * s, 0.32 * s]]),
  };
  // 같은 이름의 모양 변형: 돌림·늘림. 같은 이름+같은 변형이어야 같은 구멍에 맞음
  const VARIANTS = { base: '', flip: 'rotate(180)', tall: 'scale(.72 1.2)', flat: 'scale(1.25 .7)', tilt: 'rotate(20)', side: 'rotate(90)', mirror: 'scale(-1 1)' };
  const VAR_OK = { circle: [], square: ['tilt'], triangle: ['flip', 'tall', 'side'], heart: ['tilt'], star: ['tilt'],
    rect: ['side', 'tilt'], rhombus: ['side'], ellipse: ['side'], trapezoid: ['flip'], pentagon: ['flip'], hexagon: ['side'],
    octagon: [], parallelogram: ['mirror'], righttri: ['mirror', 'flip'], isotri: ['flip'], equitri: [], sector: ['flip'], semicircle: ['flip', 'side'] };
  const ALIAS_SHAPES = ['circle', 'triangle', 'square'];
  const keyOf = (shape, v) => shape + ':' + (v || 'base');
  const iya = (w) => (TG.Colors ? TG.Colors.iya(w) : w + '이야');
  const INTRO_HA = ['circle', 'square', 'triangle', 'heart', 'star'];   // 새싹: 똑바른 원·네모·세모 → 하트 → 별 순서

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function defs(svg) {
    const d = el('defs', {}, svg);
    // 구멍: 안쪽 그림자(판이 파인 느낌)
    const fi = el('filter', { id: 'inset-hole', x: '-20%', y: '-20%', width: '140%', height: '140%' }, d);
    el('feFlood', { 'flood-color': '#2a1606', 'flood-opacity': '0.95' }, fi);
    el('feComposite', { in2: 'SourceAlpha', operator: 'out' }, fi);
    el('feGaussianBlur', { stdDeviation: 7 }, fi);
    el('feOffset', { dx: 5, dy: 10, result: 'sh' }, fi);
    el('feComposite', { in: 'sh', in2: 'SourceAlpha', operator: 'in', result: 'ins' }, fi);
    const m = el('feMerge', {}, fi);
    el('feMergeNode', { in: 'SourceGraphic' }, m);
    el('feMergeNode', { in: 'ins' }, m);
    const g = el('linearGradient', { id: 'inset-gloss', x1: 0, y1: 0, x2: 0, y2: 1 }, d);
    el('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': '0.5' }, g);
    el('stop', { offset: '0.5', 'stop-color': '#fff', 'stop-opacity': '0.08' }, g);
    el('stop', { offset: '1', 'stop-color': '#000', 'stop-opacity': '0.12' }, g);
  }

  /** 구멍 자리: 1줄(≤3), 2x2(4), 3+2(5) */
  function holeCenters(n) {
    const cx = (INNER.x0 + INNER.x1) / 2, cy = (INNER.y0 + INNER.y1) / 2;
    const rowsOf = n <= 3 ? [n] : n === 4 ? [2, 2] : [3, 2];
    const rowH = (INNER.y1 - INNER.y0) / rowsOf.length;
    const out = [];
    rowsOf.forEach((k, r) => {
      const y = rowsOf.length === 1 ? cy : INNER.y0 + rowH * (r + 0.5);
      const colW = (INNER.x1 - INNER.x0) / (n <= 3 ? 3 : 3);
      for (let i = 0; i < k; i++) out.push([cx + (i - (k - 1) / 2) * colW, y]);
    });
    return out;
  }

  function shuffled(list, seeded) {
    const a = list.slice();
    if (seeded) return a;
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /** 이 판에서 쓸 수 있는 변형(납작한 네모는 직사각형이 같이 있으면 헷갈리니 뺌) */
  function okVars(names, shape) {
    return VAR_OK[shape].filter((v) => !(shape === 'square' && v === 'flat' && names.includes('rect')));
  }
  const pickOne = (list, debug, k) => (debug ? list[k % list.length] : list[Math.floor(Math.random() * list.length)]);

  /** 도형 이름 목록 → [{shape, v}]. 새싹은 3판째부터 하나, 꽃·열매는 처음부터 변형이 섞이고 같은 이름 짝(똑바른 세모+뒤집힌 세모)도 나옴 */
  function assignVariants(names, level, round, debug) {
    const out = names.map((shape) => ({ shape, v: 'base' }));
    const max = level === '하' ? (round >= 3 ? 1 : 0) : level === '중' ? 1 + (round > 0 ? 1 : 0) : 2;
    const cand = shuffled(out.map((o, i) => i).filter((i) => okVars(names, names[i]).length), debug);
    cand.slice(0, max).forEach((i, k) => { out[i].v = pickOne(okVars(names, names[i]), debug, round + k); });
    const wantPair = level !== '하' && out.length >= 3 && round >= 1 && (debug ? round % 2 === 1 : Math.random() < 0.5);
    if (wantPair && cand.length) {
      const i = cand[0], j = i === out.length - 1 ? out.length - 2 : out.length - 1;
      out[i].v = 'base';
      out[j] = { shape: names[i], v: pickOne(okVars(names, names[i]), debug, round) };
    }
    return out;
  }

  /** 다음 판 도형 고르기: 지난 판에 없던 것 먼저, 배운 아래 단계 도형 하나를 섞음 */
  function pickShapes(level, round, prev, learned, debug) {
    const [lo, hi] = COUNT[level];
    if (level === '하' && round < 3) {
      if (round === 0) return INTRO_HA.slice(0, 3);
      const fresh = INTRO_HA[2 + round];
      const old = shuffled(INTRO_HA.slice(0, 2 + round), debug).slice(0, lo - 1 + (debug ? 0 : Math.floor(Math.random() * 2)));
      return shuffled([fresh].concat(old), debug);
    }
    const n = round === 0 ? lo : debug ? lo + (round % 2) : lo + Math.floor(Math.random() * (hi - lo + 1));
    const pool = shuffled(POOL[level], debug).sort((a, b) => prev.includes(a) - prev.includes(b));
    const lower = LOWER[level].flatMap((lv) => POOL[lv]);
    const learnedLower = shuffled(lower.filter((s) => learned.includes(s)), debug);
    const extra = learnedLower.length ? learnedLower : shuffled(lower, debug);
    const out = [];
    if (round > 0 && extra.length && level !== '상') out.push(extra[0]);
    for (const s of pool) if (out.length < n && !out.includes(s) && fits(out, s)) out.push(s);
    for (const s of extra) if (out.length < n && !out.includes(s) && fits(out, s)) out.push(s);
    return shuffled(out, debug);
  }

  TG.Scenes.inset = (rootEl, p, app) => {
    const L = app.life();
    const level = TG.Store.levelOf('inset') || '하';
    UI.background(rootEl, 'bg_picnic.webp');
    UI.h('div', 'edge-calm soft', rootEl);   // 판 가장자리 배경 장식(나무·버섯·꽃)의 대비를 약하게
    UI.sprite(rootEl, 'inset_board.webp', { left: BOARD.x + 'px', top: BOARD.y + 'px', width: BOARD.w + 'px' }).classList.add('soft-shadow');
    UI.sprite(rootEl, 'basket.webp', { left: BASKET.x + 'px', top: BASKET.y + 'px', width: BASKET.w + 'px' }).classList.add('soft-shadow');
    const svg = UI.svgLayer(rootEl);
    defs(svg);
    const holeLayer = el('g', {}, svg);
    const glowLayer = el('g', {}, svg);
    const pieceLayer = el('g', {}, svg);
    const topLayer = el('g', {}, svg);   // 이름 찾기 힌트 반짝이(도형 위)
    const nameLayer = el('g', { 'pointer-events': 'none' }, svg);
    const timers = [];
    let game = null;
    app.elephant.place({ left: -5, bottom: 0, scale: 0.28 });   // 몸 전체가 보이게

    /** 기다리는 도형 아래 이름 글자(빈 값이면 지움) */
    function showName(text) {
      nameLayer.innerHTML = '';
      if (!text) return;
      const w = text.length * 36 + 40;
      el('rect', { x: WAIT[0] - w / 2, y: NAME_Y - 32, width: w, height: 64, rx: 32, fill: '#fffdf3', stroke: '#c98d45', 'stroke-width': 4 }, nameLayer);
      el('text', { x: WAIT[0], y: NAME_Y + 13, 'text-anchor': 'middle', 'font-size': 36, 'font-weight': 800, fill: '#5a3716' }, nameLayer).textContent = text;
    }
    let round = 0, prevShapes = [];
    let forceTut = {};
    const wantTut = (k) => { const v = forceTut[k] || TG.Tutor.shouldRun(app, k); forceTut[k] = false; return v; };

    function store() {
      const s = TG.Store.load();
      return s.inset || { learned: [], rounds: {} };
    }
    const nameOf = (shape) => line('shapes.' + shape);
    const vattr = (v) => ({ transform: VARIANTS[v] || '' });

    // ---------- 도형 하나 ----------
    function makePiece(shape, v, hex, x, y, size) {
      const pc = { shape, v, key: keyOf(shape, v), size, hex, x, y, scale: 1, alpha: 1, lift: 0, home: [x, y] };
      pc.g = el('g', { class: 'inset-piece', 'data-shape': shape, 'data-key': pc.key }, pieceLayer);
      pc.inner = el('g', {}, pc.g);
      const d = SHAPES[shape](size * 0.92);
      pc.shadow = el('g', {}, pc.inner);
      el('path', Object.assign({ d, fill: 'rgba(30,30,60,.28)' }, vattr(v)), pc.shadow);
      el('path', Object.assign({ d, fill: hex, stroke: 'rgba(0,0,40,.35)', 'stroke-width': 3, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }, vattr(v)), pc.inner);
      el('path', Object.assign({ d, fill: 'url(#inset-gloss)', 'pointer-events': 'none' }, vattr(v)), pc.inner);
      const kw = size * 0.3, kh = kw * 256 / 237;
      el('image', { href: 'assets/inset_knob.webp', x: -kw / 2, y: -kh / 2 - 2, width: kw, height: kh }, pc.inner);
      draw(pc);
      // 터치 영역: 그림(변형 포함)의 가장 큰 반지름 × 1.5
      let r = size * 0.62;
      try { const b = pc.inner.getBBox(); if (b.width) r = Math.max(b.width, b.height) / 2; } catch (e) { /* 아직 안 보임 */ }
      pc.rad = r;
      return pc;
    }
    function draw(pc) {
      pc.g.setAttribute('transform', `translate(${f(pc.x)} ${f(pc.y - pc.lift * 10)}) scale(${pc.scale.toFixed(3)})`);
      pc.g.setAttribute('opacity', pc.alpha);
      pc.shadow.setAttribute('transform', `translate(${4 + pc.lift * 4} ${7 + pc.lift * 14})`);
    }
    function tween(pc, to, ms) {
      const from = { x: pc.x, y: pc.y, scale: pc.scale, alpha: pc.alpha, lift: pc.lift };
      const t0 = performance.now();
      return new Promise((res) => {
        const step = (now) => {
          if (!pc.g.isConnected) return res();
          const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
          for (const key in to) pc[key] = from[key] + (to[key] - from[key]) * e;
          draw(pc);
          if (k < 1) requestAnimationFrame(step); else res();
        };
        requestAnimationFrame(step);
      });
    }
    function boing(pc) { pc.inner.classList.remove('boing'); void pc.inner.getBBox(); pc.inner.classList.add('boing'); }

    // ---------- 한 판 ----------
    function newRound() {
      if (game) game.destroy();
      const st = store();
      const lvRounds = (st.rounds || {})[level] || 0;
      const names = p.shapes ? p.shapes.split(',') : pickShapes(level, round, prevShapes, st.learned || [], app.debug);
      prevShapes = names;
      const items = p.shapes ? names.map((shape) => ({ shape, v: 'base' })) : assignVariants(names, level, round, app.debug);
      const size = items.length <= 3 ? SIZE_FEW : SIZE_MANY;
      const colors = lvRounds >= COLOR_AFTER_ROUNDS ? shuffled(MIXED, app.debug) : null;
      const centers = holeCenters(items.length);
      const holes = items.map(({ shape, v }, i) => {
        const [x, y] = centers[i];
        const d = SHAPES[shape](size);
        const g = el('g', { transform: `translate(${f(x)} ${f(y)})`, 'data-hole': keyOf(shape, v) }, holeLayer);
        const sh = el('g', { filter: 'url(#inset-hole)' }, g);
        el('path', Object.assign({ d, fill: '#9a6331' }, vattr(v)), sh);
        const rim = el('g', { transform: 'translate(-1 -1)' }, g);
        el('path', Object.assign({ d, fill: 'none', stroke: 'rgba(255,240,210,.55)', 'stroke-width': 2.5, 'vector-effect': 'non-scaling-stroke' }, vattr(v)), rim);
        return { shape, v, key: keyOf(shape, v), x, y, size, filled: null, g };
      });
      const pieces = holes.map((h, i) => makePiece(h.shape, h.v, colors ? colors[i % colors.length] : BLUE, h.x, h.y, size));
      game = { stage: 1, size, holes, pieces, pressed: new Set(), current: null, misses: 0, done: false, drag: null, round };
      game.destroy = () => { holeLayer.innerHTML = ''; pieceLayer.innerHTML = ''; glowLayer.innerHTML = ''; topLayer.innerHTML = ''; showName(''); game.done = true; };
      game.pressAll = () => pieces.forEach((pc) => press(pc));
      game.solveAll = solveAll;
      game.tapPiece = (pc) => findTap(game, pc);   // 확인용
      startPress();
    }

    // ---------- 1단계: 눌러 보기 ----------
    async function startPress() {
      const g = game;
      if (wantTut('inset')) await tutorialPress(g);
      if (g.done || !L.alive()) return;
      if (g.pressed.size < g.pieces.length) L.say(line('inset.press'));
      const wig = setInterval(() => {
        if (g.stage !== 1 || g.done) return clearInterval(wig);
        const rest = g.pieces.filter((pc) => !g.pressed.has(pc));
        if (rest.length) UI.wiggle(rest[Math.floor(Math.random() * rest.length)].inner);
      }, WIGGLE_MS);
      timers.push(wig);
      checkPressDone(g);
    }
    function press(pc) {
      const g = game;
      if (!g || g.stage !== 1) return;
      boing(pc);
      TG.Sfx.play('pick');
      L.say(nameOf(pc.shape) + '!');
      g.pressed.add(pc);
      checkPressDone(g);
    }
    function checkPressDone(g) {
      if (g.stage !== 1 || g.pressed.size < g.pieces.length || g.goingIn) return;
      g.goingIn = true;
      L.later(async () => {
        await L.say(line('inset.go'));
        if (g === game && g.stage === 1) toBasket(g);
      }, 900);
    }

    // ---------- 2단계: 맞추기 ----------
    async function toBasket(g) {
      g.stage = 2;
      TG.Sfx.play('swirl');
      g.queue = shuffled(g.pieces, app.debug);
      await Promise.all(g.queue.map((pc, i) => UI.wait(i * 120).then(() => { const [bx, by] = basketSpot(i); return tween(pc, { x: bx, y: by, scale: BASKET_SCALE }, 500); })));
      if (g !== game) return;
      await L.say(line('inset.into'));
      nextOut(g);
    }
    async function nextOut(g) {
      if (g !== game || g.done) return;
      const pc = g.queue.shift();
      if (!pc) return startFind(g);
      g.current = pc;
      g.misses = 0;
      pc.home = WAIT.slice();
      pieceLayer.appendChild(pc.g);
      TG.Sfx.play('pick');
      // 바구니에 남은 도형은 빈 자리가 줄도록 모아 둠
      g.queue.forEach((q, i) => { const [bx, by] = basketSpot(i); tween(q, { x: bx, y: by }, 350); });
      await tween(pc, { x: WAIT[0], y: WAIT[1], scale: 1, alpha: 1 }, 450);
      boing(pc);
      showName(nameOf(pc.shape));
      L.say(nameOf(pc.shape) + '!');
      if (wantTut('inset2')) tutorialDrag(g, pc);
    }
    function holeAt(x, y) {
      let best = null, bd = Infinity;
      for (const h of game.holes) {
        const d = Math.hypot(h.x - x, h.y - y);
        if (d < bd) { bd = d; best = h; }
      }
      return bd <= game.size * DROP_R ? best : null;
    }
    async function drop(pc) {
      const g = game;
      const h = holeAt(pc.x, pc.y);
      if (h && !h.filled && h.key === pc.key) return fit(g, pc, h);
      tween(pc, { lift: 0 }, 150);
      if (!h) { TG.Sfx.play('drop'); return tween(pc, { x: pc.home[0], y: pc.home[1] }, 350); }
      // 다른 구멍: 통 튕겨 제자리로
      TG.Sfx.play('boing');
      g.misses++;
      await tween(pc, { x: pc.home[0], y: pc.home[1] }, 380);
      boing(pc);
      if (g.misses === 1) L.say(line('inset.wrong'));
      else showHint(g, pc);
    }
    function showHint(g, pc) {
      const h = g.holes.find((x) => !x.filled && x.key === pc.key);
      if (!h) return;
      glowLayer.innerHTML = '';
      const gg = el('g', { transform: `translate(${f(h.x)} ${f(h.y)})` }, glowLayer);
      el('path', Object.assign({ d: SHAPES[h.shape](h.size * 1.06), fill: '#FFE082', 'fill-opacity': 0.75,
        stroke: '#FFB300', 'stroke-width': 6, class: 'hole-glow', 'pointer-events': 'none', 'vector-effect': 'non-scaling-stroke' }, vattr(h.v)), gg);
      app.elephant.anim('point', 1200);
      L.say(line('inset.hint'));
    }
    async function fit(g, pc, h) {
      h.filled = pc;
      g.current = null;
      glowLayer.innerHTML = '';
      pc.home = [h.x, h.y];
      showName('');
      TG.Sfx.play('snap');
      await tween(pc, { x: h.x, y: h.y, lift: 0, scale: 0.96 }, 200);
      await tween(pc, { scale: 1 }, 120);
      L.say(nameOf(pc.shape) + ' 쏙!');
      L.later(() => nextOut(g), 900);
    }

    // ---------- 3단계: 이름 찾기 ----------
    /** 물어볼 이름: 이 판에 나온 도형 모두(맞힐 때마다 특징 설명) */
    function pickQuestions(g) {
      return shuffled(Array.from(new Set(g.pieces.map((pc) => pc.shape))), app.debug);
    }
    async function startFind(g) {
      if (g !== game || g.done) return;
      g.stage = 3;
      g.questions = pickQuestions(g);
      g.qi = -1;
      g.quiz = { asked: g.questions.length, wrong: 0, hinted: 0 };
      await L.say(line('inset.findStart'));
      askNext(g);
    }
    async function askNext(g) {
      if (g !== game || g.done) return;
      g.qi++;
      if (g.qi >= g.questions.length) return finish(g);
      g.target = g.questions[g.qi];
      g.wrongNow = 0;
      g.busy = false;
      await L.say(nameOf(g.target) + ' 찾아 줘!');
      armHint(g);
    }
    /** 말한 뒤 FIND_WAIT_MS(최소 5초) 기다려도 안 고르면 맞는 도형이 반짝 */
    function armHint(g) {
      clearTimeout(g.hintTimer);
      g.hintTimer = L.later(() => glowAnswer(g), FIND_WAIT_MS);
    }
    function glowAnswer(g) {
      if (g !== game || g.stage !== 3 || g.busy) return;
      const pc = g.pieces.find((q) => q.shape === g.target);
      if (!pc) return;
      g.quiz.hinted++;
      topLayer.innerHTML = '';
      const gg = el('g', { transform: `translate(${f(pc.x)} ${f(pc.y)})` }, topLayer);
      el('path', Object.assign({ d: SHAPES[pc.shape](pc.size * 1.08), fill: '#FFE082', 'fill-opacity': 0.35,
        stroke: '#FFB300', 'stroke-width': 7, class: 'hole-glow', 'pointer-events': 'none', 'vector-effect': 'non-scaling-stroke' }, vattr(pc.v)), gg);
      UI.wiggle(pc.inner);
      app.elephant.anim('point', 1200);
    }
    async function findTap(g, pc) {
      if (g !== game || g.stage !== 3 || g.busy || g.done) return;
      g.busy = true;
      clearTimeout(g.hintTimer);
      topLayer.innerHTML = '';
      boing(pc);
      if (pc.shape === g.target) {
        TG.Sfx.play('snap');
        await L.say(line('inset.right'));
        await L.say(line('traits.' + pc.shape));   // 맞춘 뒤 도형의 특징 한 줄
        // 새싹(3~4세): 쉬운 이름도 말로만 알려 줌(글자는 안 보임)
        if (level === '하' && ALIAS_SHAPES.includes(pc.shape)) await L.say(line('alias.' + pc.shape));
        if (g !== game) return;
        L.later(() => askNext(g), 500);
        return;
      }
      TG.Sfx.play('boing');
      g.quiz.wrong++;
      g.wrongNow++;
      await L.say('이건 ' + iya(nameOf(pc.shape)) + '.');
      await L.say(line('inset.again'));
      g.busy = false;
      if (g.wrongNow >= 2) glowAnswer(g); else armHint(g);
    }

    async function finish(g) {
      g.done = true;
      app.elephant.cheer();
      TG.Store.update((s) => {
        const x = s.inset || { learned: [], rounds: {} };
        const learned = Array.from(new Set((x.learned || []).concat(g.pieces.map((pc) => pc.shape))));
        s.inset = { learned, rounds: Object.assign({}, x.rounds, { [level]: ((x.rounds || {})[level] || 0) + 1 }) };
      });
      TG.Store.addLog({ place: 'inset', level, shapes: g.pieces.map((pc) => pc.key), quiz: g.quiz });
      await Promise.all([L.say(line('inset.done')), UI.starBurst(app, [(INNER.x0 + INNER.x1) / 2, (INNER.y0 + INNER.y1) / 2])]);
      if (!L.alive() || app.problemDone()) return;
      L.later(async () => {
        round++;
        newRound();
        L.say(line('inset.next'));
      }, NEXT_ROUND_MS);
    }
    function solveAll() {
      const g = game;
      g.stage = 2;
      g.queue = [];
      g.pieces.forEach((pc) => { const h = g.holes.find((x) => x.filled === pc) || g.holes.find((x) => x.key === pc.key && !x.filled); h.filled = pc; Object.assign(pc, { x: h.x, y: h.y, scale: 1, alpha: 1 }); draw(pc); });
      startFind(g);
    }

    // ---------- 튜토리얼(처음 한 번) ----------
    function tutorialPress(g) {
      return TG.Tutor.run(app, rootEl, 'inset', async (t) => {
        const pc = g.pieces[0];
        t.hand.put(1150, 700);
        await t.hand.moveTo(pc.x, pc.y, 700);
        await t.hand.tap();
        press(pc);
        await t.say('inset1', 'point');
        await t.say('inset3');
        t.hand.moveTo(1150, 700, 500);
        await t.waitFor(() => g.pressed.size >= 2 || g.done, async () => {
          const other = g.pieces.find((x) => !g.pressed.has(x));
          if (other) { await t.hand.moveTo(other.x, other.y, 600); await t.hand.tap(); await t.hand.moveTo(1150, 700, 500); }
        });
      });
    }
    function tutorialDrag(g, pc) {
      const h = g.holes.find((x) => x.key === pc.key);
      TG.Tutor.run(app, rootEl, 'inset2', async (t) => {
        const demo = async () => {
          if (g.current !== pc || Math.abs(pc.x - pc.home[0]) > 2) return;
          t.hand.put(pc.x, pc.y);
          t.hand.pose('drag');                       // 도형을 집은 손
          await t.wait(250);
          const from = [pc.x, pc.y], t0 = performance.now(), ms = 900;
          await new Promise((res) => {              // 손과 도형이 함께 구멍으로
            const step = (now) => {
              const k = Math.min(1, (now - t0) / ms), e = k * k * (3 - 2 * k);
              pc.x = from[0] + (h.x - from[0]) * e; pc.y = from[1] + (h.y - from[1]) * e;
              draw(pc); t.hand.put(pc.x, pc.y);
              if (k < 1 && !t.skipped && g.current === pc) requestAnimationFrame(step); else res();
            };
            requestAnimationFrame(step);
          });
          await t.wait(300);
          if (g.current === pc && !h.filled) { pc.x = pc.home[0]; pc.y = pc.home[1]; draw(pc); }
          t.hand.pose('point');
          await t.hand.moveTo(1150, 700, 500);
        };
        await demo();
        await t.say('inset2', 'point');
        await t.waitFor(() => h.filled || g.done, demo);
      });
    }

    // ---------- 손가락 하나만 ----------
    function stagePt(e) {
      const m = svg.getScreenCTM();
      if (!m) return [0, 0];
      const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      return [q.x, q.y];
    }
    /** 터치한 도형: 그림 반지름 × 1.5 안에서 가장 가까운 것 */
    function hit(x, y) {
      const list = game.stage === 2 ? (game.current ? [game.current] : []) : game.pieces;
      let best = null, bd = Infinity;
      for (const pc of list) {
        const d = Math.hypot(pc.x - x, pc.y - y);
        if (d <= pc.rad * HIT_K && d < bd) { bd = d; best = pc; }
      }
      return best;
    }
    let act = null;
    function onDown(e) {
      if (act || !game || game.done) return;
      const [x, y] = stagePt(e);
      const pc = hit(x, y);
      if (!pc) return;
      act = { id: e.pointerId, pc, start: [x, y], off: [pc.x - x, pc.y - y], moved: false };
      if (game.stage === 2) { pieceLayer.appendChild(pc.g); tween(pc, { lift: 1, scale: 1.06 }, 120); TG.Sfx.play('pick'); }
    }
    function onMove(e) {
      if (!act || e.pointerId !== act.id) return;
      const [x, y] = stagePt(e);
      if (Math.hypot(x - act.start[0], y - act.start[1]) > TAP_MOVE) act.moved = true;
      if (game.stage !== 2 || !act.moved) return;
      act.pc.x = x + act.off[0];
      act.pc.y = y + act.off[1] - 10;   // 손가락에 가리지 않게 살짝 위로
      draw(act.pc);
    }
    function onUp(e) {
      if (!act || e.pointerId !== act.id) return;
      const a = act;
      act = null;
      if (game.stage === 1) { if (!a.moved) press(a.pc); return; }
      if (game.stage === 3) { findTap(game, a.pc); return; }
      tween(a.pc, { scale: 1 }, 120);
      drop(a.pc);
    }
    svg.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    // [도움]: 튜토리얼을 처음부터(눌러 보기 → 끌어 넣기)
    TG.Tutor.replayButton(app, rootEl, () => { forceTut = { inset: true, inset2: true }; round = 0; prevShapes = []; newRound(); });
    newRound();
    if (app.debug && p.stage === '2') L.later(() => game.pressAll(), 300);   // 캡처용: 바로 맞추기 단계
    if (app.debug && p.stage === '3') L.later(() => { game.pressAll(); L.later(() => game.solveAll(), 60); }, 300);   // 캡처용: 바로 이름 찾기
    return {
      town: 'shapeTown',
      get game() { return game; },
      get round() { return round; },
      debugRound(n) { round = n; newRound(); },   // 확인용: 바로 n번째 판
      repeat() {
        if (game && game.stage === 3 && game.target) L.say(nameOf(game.target) + ' 찾아 줘!');
        else if (game && game.current) L.say(nameOf(game.current.shape) + '!');
        else L.say(line('inset.press'));
      },
      exit() {
        L.clear(); timers.forEach(clearInterval);
        svg.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      },
    };
  };

  TG.InsetShapes = { SHAPES, VARIANTS, VAR_OK, POOL, COUNT, pickShapes, assignVariants, keyOf };
})(window);
