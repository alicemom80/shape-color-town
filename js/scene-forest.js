/*
 * 그림자 퍼즐(축소판, 장면 이름은 예전대로 'forest'): 피크닉 매트 위 펼친 책(왼쪽 면 그림자) + 원목 상자(조각).
 * 조각은 그림자와 같은 크기로 상자에 겹치지 않게 놓임. 완성하면 책의 오른쪽 면에 변신 그림.
 * 단계는 나이 카드(st.age). 자동 단계 조절 없음. 힌트 3단계·머물기·뒤집기 시범은 예전 그대로.
 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const C = TG.TangramCore;
  const T = TG.Tangram;
  const line = (k) => UI.line(k);
  const PIECE_KIND = { L: 'triangle', M: 'triangle', S: 'triangle', Q: 'square', P: 'parallelogram' };
  TG.Scenes = TG.Scenes || {};

  const DATA = root.PUZZLE_DATA;
  const BOOK = { x: 14, y: 168, w: 770 };                         // book.webp 900x588
  const PAGE_L = { x0: 62, y0: 214, x1: 380, y1: 640 };          // 그림자 쪽 면
  const PAGE_R = { x0: 420, y0: 214, x1: 738, y1: 640 };         // 변신 그림 쪽 면
  const BOX = { x: 800, y: 170, w: 460 };                         // tangram_box.webp 609x641
  const TRAY = { x0: 850, y0: 222, x1: 1210, y1: 628 };          // 상자 안쪽
  const TRAY_GAP = 14;
  const SPREAD = { x0: PAGE_L.x0, y0: PAGE_L.y0, x1: PAGE_R.x1, y1: PAGE_R.y1 };
  const SPREAD_UNDER = 36, MIN_UNIT = 20;
  const SHADOW = '#4B5A86';                                       // 부드러운 남색
  const OUTLINE = '#38446b';
  const SNAP_HELP_SANG = 0.5, STAY_HELP_JUNG = 1.5;
  const IDLE_TALK = 20000, NO_SNAP_HINT = 40000, STAY_NUDGE = 15000, NEXT_PUZZLE_MS = 1600;
  const PIECE_SHADOW = 'drop-shadow(0 5px 4px rgba(70,45,15,.35))';
  // 변신 그림 파일(드리미나-변신그림-프롬프트.md 표)
  const MORPH = { '돛단배': 'sailboat', '물고기': 'fish', '집': 'house', '우산': 'umbrella', '튤립': 'tulip', '자동차': 'car',
    '생쥐': 'mouse', '나무': 'tree', '토끼': 'rabbit', '오리': 'duck', '강아지': 'dog', '고래': 'whale', '고양이': 'cat',
    '여우': 'fox', '비행기': 'airplane', '펭귄': 'penguin', '새': 'bird', '코끼리': 'elephant', '거북이': 'turtle',
    '달팽이': 'snail', '닭': 'rooster', '말': 'horse', '악어': 'crocodile', '공룡': 'dino' };
  const morphFile = (name) => (MORPH[name] ? 'morph_' + MORPH[name] + '.webp' : null);

  /** 뒤집기가 꼭 필요한 문제(모든 정답 세트에서 평행사변형를 뒤집어야 함) */
  const needsFlip = (p) => (typeof p.needFlip === 'boolean' ? p.needFlip : p.level === '상' && p.solutions.every((sol) => sol.some((s) => s.type === 'P' && !C.posesForSlot('P', s.vertices).some((q) => !q.flip))));
  // 상은 뒤집기가 필요한 문제를 맨 뒤에
  const byLevel = (lv) => DATA.puzzles.filter((p) => p.level === lv).sort((a, b) => (needsFlip(a) - needsFlip(b)) || (a.order - b.order));
  const validIds = new Set(DATA.puzzles.map((p) => p.id));
  const solvedIds = () => (TG.Store.load().places.forest.solved || []).filter((id) => validIds.has(id));

  function queueFor(level) {
    const list = byLevel(level), done = solvedIds();
    return list.filter((p) => !done.includes(p.id)).concat(list.filter((p) => done.includes(p.id))).map((p) => p.id);
  }

  /** 튜토리얼 연습 문제: 작은 삼각형 2개로 만든 정사각형 그림자(중은 한 조각이 90° 돌아가 있음) */
  function practicePuzzle(level) {
    const A = [[2, 2], [2, 4], [1, 3]], B = [[2, 2], [2, 4], [3, 3]];
    const ref = DATA.puzzles.find((p) => p.level === level);
    const mk = (id, verts, turn) => {
      const pose = C.posesForSlot('S', verts)[0];
      return { id, type: 'S', color: '파랑', hex: '#1976D2', voice: '파란 작은 삼각형', rot: pose.rot, flip: pose.flip, vertices: verts,
        preplaced: false, tray: { rot: (pose.rot + (turn || 0)) % 360, flip: pose.flip } };
    };
    return { id: 'practice', practice: true, name: '정사각형', level, order: 0,
      display: Object.assign({}, ref.display, { outlinedPieces: level === '하' ? ['S1', 'S2'] : [], hiddenOutlines: [], flipButton: level === '상' }),
      pieces: [mk('S1', A, 0), mk('S2', B, level === '중' ? 90 : 0)],
      solutions: [[{ type: 'S', vertices: A }, { type: 'S', vertices: B }]] };
  }

  /** 상자에 크기 그대로(scale 1) 겹치지 않게 줄 맞춰 놓기. 못 넣으면 null */
  function packTray(specs, unit) {
    const W = TRAY.x1 - TRAY.x0, H = TRAY.y1 - TRAY.y0;
    const items = specs.map((sp) => {
      const pts = C.transform(sp.type, sp.rot, sp.flip), b = C.bbox(pts);
      return { sp, b, gc: C.centroid(pts), w: (b.x1 - b.x0) * unit, h: (b.y1 - b.y0) * unit };
    }).sort((a, b) => b.h - a.h);
    const rows = [];
    let row = null;
    for (const it of items) {
      if (!row || row.w + TRAY_GAP + it.w > W) { row = { items: [], w: -TRAY_GAP, h: 0 }; rows.push(row); }
      row.items.push(it); row.w += TRAY_GAP + it.w; row.h = Math.max(row.h, it.h);
    }
    const total = rows.reduce((t, r) => t + r.h, 0) + TRAY_GAP * (rows.length - 1);
    if (total > H || rows.some((r) => r.w > W)) return null;
    const out = [];
    let y = TRAY.y0 + (H - total) / 2;
    for (const r of rows) {
      let x = TRAY.x0 + (W - r.w) / 2;
      for (const it of r.items) {
        out.push({ sp: it.sp, px: x + it.w / 2, py: y + r.h / 2, it });
        x += it.w + TRAY_GAP;
      }
      y += r.h + TRAY_GAP;
    }
    return out;
  }

  TG.Scenes.forest = (rootEl, params, app) => {
    app.elephant.place({ left: -5, bottom: 0, scale: 0.26 });   // 몸 전체가 보이게
    const L = app.life();
    UI.background(rootEl, 'bg_picnic.webp');
    UI.h('div', 'edge-calm soft', rootEl);   // 가장자리 배경 장식 대비 약하게
    UI.sprite(rootEl, 'book.webp', { left: BOOK.x + 'px', top: BOOK.y + 'px', width: BOOK.w + 'px' }).classList.add('soft-shadow');
    UI.sprite(rootEl, 'tangram_box.webp', { left: BOX.x + 'px', top: BOX.y + 'px', width: BOX.w + 'px' }).classList.add('soft-shadow');
    const svg = UI.svgLayer(rootEl);
    const level = params.puzzle ? (DATA.puzzles.find((p) => p.id === params.puzzle) || {}).level || '하' : (TG.Store.levelOf('shadow') || '하');
    let queue = params.puzzle ? [params.puzzle] : queueFor(level);
    let game = null;
    let forceTut = false;

    // 나뭇결 무늬(조각에 살짝 곱하기)
    const defs = T.svgEl('defs', {}, svg);
    const pat = T.svgEl('pattern', { id: 'wood-pat', patternUnits: 'userSpaceOnUse', width: 323, height: 310 }, defs);
    T.svgEl('image', { href: 'assets/wood_tile.webp', width: 323, height: 310, preserveAspectRatio: 'none' }, pat);
    const figure = T.svgEl('g', {}, svg);
    const slotLayer = T.svgEl('g', {}, figure);
    const pieceLayer = T.svgEl('g', {}, figure);
    const flipBtn = UI.h('button', 'icon-btn btn-flip hidden', rootEl, { type: 'button', 'data-icon': 'flip' });
    UI.sprite(flipBtn, 'icon_flip.webp', { left: 0, top: 0, width: '100%', height: '100%', objectFit: 'contain' });
    Object.assign(flipBtn.style, { left: '1150px', top: '660px', width: '96px', height: '96px' });
    flipBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    flipBtn.addEventListener('click', (e) => { e.stopPropagation(); TG.Sfx.play('tap'); if (game) game.flipSelected(); });

    /** 뒤집기: 조각이 가운데 점선 축을 기준으로 거울처럼 0.4초 뒤집히고, 축선이 잠깐 번쩍 */
    async function flipAnim(board, p) {
      const [cx] = board.toPx(p.cx, p.cy);
      const ys = board.vertices(p).map((v) => board.toPx(v[0], v[1])[1]);
      const axis = T.svgEl('line', { x1: cx, x2: cx, y1: Math.min(...ys) - 22, y2: Math.max(...ys) + 22, class: 'flip-axis' }, figure);
      setTimeout(() => axis.remove(), 600);
      await board.tween(p, { flipK: 0 }, 0.2, 'inOut');
      const f = C.flipPose(p.rot, p.flip);
      p.rot = f.rot; p.flip = f.flip; p.vrot = f.rot; p.flipK = 0;
      await board.tween(p, { flipK: 1 }, 0.2, 'inOut');
    }

    function startNext() {
      if (!L.alive()) return;
      if (game) game.destroy();
      if (!queue.length) queue = queueFor(level);
      const id = queue.shift();
      game = makeGame(DATA.puzzles.find((p) => p.id === id));
    }

    function makeGame(puzzle) {
      const lv = puzzle.level;
      const disp = puzzle.display;
      const base = puzzle.pieces;
      const judge = new C.Judge(puzzle.solutions);
      const snapDist = lv === '상' ? disp.snapDist || SNAP_HELP_SANG : disp.snapDist;
      const stayDist = lv === '중' ? disp.stayDist || STAY_HELP_JUNG : null;
      const canRotate = lv !== '하';
      const g = { puzzle, level: lv, misses: {}, streak: 0, totalMisses: 0, maxHint: 0, rotations: 0, flips: 0, t0: Date.now(), done: false,
        showTint: lv === '하' && !TG.Store.load().everSolvedHa, drawnHidden: new Set(),
        timers: [], lastSnapAt: Date.now(), lastTouchAt: Date.now(), stayedOnce: false };

      // 1칸 크기: 그림자가 책 한쪽 면에 크게 + 조각 7개가 같은 크기로 상자에 들어가는 크기 중 작은 것
      const allV = base.map((p) => p.vertices).flat();
      const bb = C.bbox(allV);
      const bw = bb.x1 - bb.x0, bh = bb.y1 - bb.y0;
      // 아주 긴 그림(악어 등)은 한쪽 면에 넣으면 너무 작아져서 책 양쪽 면을 함께 씀(변신 그림은 그 자리에)
      const fitIn = (pg) => Math.min((pg.x1 - pg.x0) / (bw + 0.3), (pg.y1 - pg.y0) / (bh + 0.3));
      g.spread = fitIn(PAGE_L) < SPREAD_UNDER;
      const PAGE = g.spread ? SPREAD : PAGE_L;
      const pageFit = fitIn(PAGE);
      const traySpecs = base.filter((p) => !p.preplaced).map((p) => {
        const pose = lv === '상' ? { rot: 0, flip: false } : { rot: p.tray.rot, flip: p.tray.flip };
        return Object.assign({ id: p.id, type: p.type, hex: p.hex, colorName: p.color, voice: p.voice }, pose);
      });
      let unit = Math.floor(pageFit), packed = null;
      for (; unit >= MIN_UNIT; unit -= 1) { packed = packTray(traySpecs, unit); if (packed) break; }
      const origin = [(PAGE.x0 + PAGE.x1) / 2 - (bb.x0 + bw / 2) * unit, (PAGE.y0 + PAGE.y1) / 2 - (bb.y0 + bh / 2) * unit];
      g.bbox = bb;
      g.unit = unit;

      const board = new TG.TangramBoard(svg, pieceLayer, { origin, unit, onPress, onTap, onDragStart, onDrop });
      g.board = board;
      // 조각마다 나뭇결을 살짝 곱하기(엔진은 그대로, 이 보드에서만)
      const addRaw = board.addPiece.bind(board);
      board.addPiece = (spec) => {
        const pc = addRaw(spec);
        pc.gloss.setAttribute('fill', 'url(#wood-pat)');
        pc.gloss.setAttribute('opacity', '0.38');
        pc.gloss.style.mixBlendMode = 'multiply';
        return pc;
      };
      pieceLayer.style.filter = PIECE_SHADOW;

      base.filter((p) => p.preplaced).forEach((p) => {
        const c = C.centroid(p.vertices);
        board.addPiece({ id: p.id, type: p.type, hex: p.hex, colorName: p.color, voice: p.voice, rot: p.rot, flip: p.flip,
          cx: c[0], cy: c[1], state: 'fixed', movable: false });
      });
      (packed || []).forEach(({ sp, px, py, it }) => {
        const [ux, uy] = board.toUnits(px, py);
        const bc = [(it.b.x0 + it.b.x1) / 2, (it.b.y0 + it.b.y1) / 2];
        board.addPiece(Object.assign({}, sp, { cx: ux + it.gc[0] - bc[0], cy: uy + it.gc[1] - bc[1], scale: 1, state: 'tray' }));
      });

      flipBtn.classList.toggle('hidden', !disp.flipButton);
      flipBtn.classList.add('dim');

      // ----- 그림자·테두리 -----
      function placed() {
        return board.pieces.filter((p) => p.state === 'fixed' || p.state === 'snapped')
          .map((p) => ({ id: p.id, type: p.type, vertices: board.vertices(p) }));
      }
      function occupied(slotVerts) { return placed().some((q) => C.matchPoints(q.vertices, slotVerts, 0.05)); }

      function renderSlots() {
        slotLayer.innerHTML = '';
        if (disp.outerOutline) base.forEach((p) => T.svgEl('path', { d: T.slotPath(board, p.vertices), fill: OUTLINE, stroke: OUTLINE, 'stroke-width': 9, 'stroke-linejoin': 'round' }, slotLayer));
        const shadowG = T.svgEl('g', { class: 'shadow-g' }, slotLayer);
        base.forEach((p) => T.svgEl('path', { d: T.slotPath(board, p.vertices), fill: SHADOW, stroke: SHADOW, 'stroke-width': 1.5, 'stroke-linejoin': 'round' }, shadowG));
        g.shadowG = shadowG;
        if (g.showTint) {
          const free = base.filter((p) => !occupied(p.vertices));
          const unplacedByType = {};
          board.pieces.filter((p) => p.state !== 'snapped' && p.state !== 'fixed').forEach((p) => { (unplacedByType[p.type] = unplacedByType[p.type] || []).push(p); });
          free.forEach((slot) => {
            const list = unplacedByType[slot.type] || [];
            const owner = list.find((p) => p.id === slot.id) || list[0];
            if (!owner) return;
            list.splice(list.indexOf(owner), 1);
            T.svgEl('path', { d: T.slotPath(board, slot.vertices), fill: '#fbfaf5', 'fill-opacity': 0.8 }, slotLayer);
            T.svgEl('path', { d: T.slotPath(board, slot.vertices), fill: owner.hex, 'fill-opacity': 0.3 }, slotLayer);
          });
        }
        const lines = new Set(disp.outlinedPieces || []);
        g.drawnHidden.forEach((id) => lines.add(id));
        base.filter((p) => lines.has(p.id) && !p.preplaced).forEach((p) => {
          T.svgEl('path', { d: T.slotPath(board, p.vertices), fill: 'none', stroke: 'rgba(255,255,255,.9)', 'stroke-width': 3.5,
            'stroke-linejoin': 'round', 'stroke-dasharray': g.drawnHidden.has(p.id) && !(disp.outlinedPieces || []).includes(p.id) ? '10 7' : '' }, slotLayer);
        });
        if (g.glow) {
          T.svgEl('path', { d: T.slotPath(board, g.glow), fill: '#FFE082', 'fill-opacity': 0.9, stroke: '#FFB300', 'stroke-width': 6,
            'stroke-linejoin': 'round', class: 'glow-breathe' }, slotLayer);
        }
      }
      g.renderSlots = renderSlots;
      renderSlots();

      // ----- 말 -----
      function pieceName(p) {
        if (lv === '하') return TG.Colors.adj(p.colorName) + ' ' + C.SHORT_NAME[p.type];
        return p.voice || (TG.Colors.adj(p.colorName) + ' ' + C.SHAPE_NAME[p.type]);
      }
      async function intro() {
        if (puzzle.practice) return;
        await L.say(line('shadow.who'));
        if (g.done) return;
        await L.say(line('shadow.intro' + lv));
        if (needsFlip(puzzle) && !g.done && L.alive()) {
          flipBtn.classList.add('glow');
          const pp = board.pieces.find((q) => q.type === 'P' && q.state === 'tray');
          const demo = pp && puzzle.display.flipDemo !== false && !TG.Store.load().flipDemoDone;
          if (demo) { app.elephant.anim('point', 1500); await flipAnim(board, pp); }
          await L.say(line('shadow.flipBtn'));
          if (demo && pp.state === 'tray') { await UI.wait(300); await flipAnim(board, pp); TG.Store.update((x) => { x.flipDemoDone = true; }); }
          setTimeout(() => flipBtn.classList.remove('glow'), 3000);
        }
      }
      g.intro = intro;

      // ----- 조작 -----
      function touch() { g.lastTouchAt = Date.now(); }
      function onPress(p) {
        touch();
        TG.Sfx.play('pick');
        flipBtn.classList.toggle('dim', !p.movable);
        const now = Date.now();
        if (!board.lastSpoken[p.id] || now - board.lastSpoken[p.id] > 3000) {
          board.lastSpoken[p.id] = now;
          L.say(pieceName(p), 'pc');
        }
      }
      async function onTap(p) {
        touch();
        if (!canRotate || g.done) return;
        if (p.locked) { board.wiggle(p); L.say(line('shadow.push')); return; }
        if (p.state === 'snapped' || p.state === 'fixed' || p.state === 'drag') return;
        TG.Sfx.play('rotate');
        g.rotations++;
        await board.rotate(p);
        if (p.state === 'stay') {
          clearTimeout(p.nudge);
          const snap = judge.trySnap(p.type, board.vertices(p), placed(), snapDist);
          if (snap) return doSnap(p, snap);
          p.nudge = setTimeout(() => { if (p.state === 'stay' && !g.done) L.say(line('shadow.stayTap')); }, STAY_NUDGE);
        }
      }
      g.flipSelected = async () => {
        const p = board.selected;
        if (!p || !p.movable || g.done) return;
        if (p.locked) { board.wiggle(p); L.say(line('shadow.push')); return; }
        if (p.state === 'snapped') return;
        TG.Sfx.play('flip');
        g.flips++;
        await flipAnim(board, p);
      };
      function onDragStart(p) {
        touch();
        clearTimeout(p.nudge);
        if (p.state === 'snapped') renderSlots();
      }
      function onShadow(c) {
        const pad = 0.4;
        return c[0] > bb.x0 - pad && c[0] < bb.x1 + pad && c[1] > bb.y0 - pad && c[1] < bb.y1 + pad;
      }
      async function onDrop(p) {
        touch();
        const verts = board.vertices(p);
        const c = [p.cx, p.cy];
        const snap = judge.trySnap(p.type, verts, placed(), snapDist);
        if (snap) return doSnap(p, snap);
        if (p.locked) {
          const hs = judge.hintSlot(p.type, placed());
          if (hs && C.dist(c, C.centroid(hs.vertices)) <= Math.max(stayDist || 0, 1.6)) return doSnap(p, { slot: hs });
          TG.Sfx.play('drop');
          return board.bounceHome(p);
        }
        if (stayDist) {
          const slot = judge.nearestFreeSlot(p.type, c, placed(), stayDist);
          if (slot) return doStay(p, slot);
        }
        if (onShadow(c)) {
          const kind = lv === '상' ? judge.classifyMiss(p.type, p.rot, p.flip, c, placed(), 0.8) : null;
          TG.Sfx.play('boing');
          board.bounceHome(p);
          return miss(p, kind);
        }
        TG.Sfx.play('drop');
        board.bounceHome(p);
      }
      async function doStay(p, slot) {
        const sc = C.centroid(slot.vertices);
        board.pieces.filter((q) => q !== p && q.state === 'stay' && C.dist([q.cx, q.cy], sc) < 0.3).forEach((q) => board.bounceHome(q));
        p.state = 'stay';
        TG.Sfx.play('drop');
        await board.moveTo(p, { cx: sc[0], cy: sc[1], scale: 1 }, 0.15);
        const snap = judge.trySnap(p.type, board.vertices(p), placed(), snapDist);
        if (snap) return doSnap(p, snap);
        board.jelly(p);
        if (!g.stayedOnce) { g.stayedOnce = true; L.say(line('shadow.stayTap')); }
        p.nudge = setTimeout(() => { if (p.state === 'stay' && !g.done) L.say(line('shadow.stayTap')); }, STAY_NUDGE);
      }
      async function doSnap(p, snap) {
        p.state = 'snapped';
        p.locked = false;
        p.movable = lv === '상';
        g.misses[p.id] = 0;
        g.streak = 0;
        const sc = C.centroid(snap.slot.vertices);
        board.pieces.filter((q) => q !== p && q.state === 'stay' && C.dist([q.cx, q.cy], sc) < 0.3)
          .forEach((q) => { clearTimeout(q.nudge); board.bounceHome(q); });
        g.glow = null;
        g.lastSnapAt = Date.now();
        TG.Sfx.play('snap');
        await board.snapTo(p, snap.slot.vertices);
        renderSlots();
        if (judge.isComplete(placed())) return complete();
        if (!puzzle.practice && Math.random() < 0.34) L.say(line('shadow.fit'));
      }
      /** 튜토리얼 시범: 조각을 자리까지 옮겨 붙임 */
      g.autoPlace = async (p, ms) => {
        const slot = judge.hintSlot(p.type, placed());
        if (!slot) return;
        const pose = C.posesForSlot(p.type, slot.vertices)[0];
        const sc = C.centroid(slot.vertices);
        p.state = 'board';
        board.bringToFront(p);
        await board.moveTo(p, { cx: sc[0], cy: sc[1], rot: pose.rot, flip: pose.flip, scale: 1 }, (ms || 900) / 1000, 'inOut');
        await doSnap(p, { slot });
      };

      // ----- 힌트(틀림은 문제 전체로 셈) -----
      async function miss(p, kind) {
        g.misses[p.id] = (g.misses[p.id] || 0) + 1;
        g.totalMisses++;
        const n = ++g.streak;
        if (n === 1) return hint1(kind);
        if (n === 2) return hint2(p, kind);
        return hint3(p);
      }
      function hint1(kind) {
        g.maxHint = Math.max(g.maxHint, 1);
        if (g.shadowG) { g.shadowG.classList.remove('shake'); void g.shadowG.getBBox(); g.shadowG.classList.add('shake'); }
        app.elephant.anim('tilt', 800);
        if (kind === 'rotate') return L.say(line('shadow.rotate'));
        if (kind === 'flip') return L.say(line('shadow.flip'));
        return L.say(line(Math.random() < 0.6 ? 'shadow.tickle' : 'shadow.notHere'));
      }
      function hint2(p, kind) {
        g.maxHint = Math.max(g.maxHint, 2);
        const slot = judge.hintSlot(p.type, placed());
        if (!slot) return null;
        app.elephant.anim('point', 1200);
        if (lv === '중') {
          const own = base.find((b) => b.type === p.type && C.matchPoints(b.vertices, slot.vertices, 0.05));
          if (own) g.drawnHidden.add(own.id);
          renderSlots();
          return L.say(line('shadow.line'));
        }
        if (lv === '하') g.showTint = true;
        g.glow = slot.vertices;
        renderSlots();
        setTimeout(() => { if (g.glow === slot.vertices) { g.glow = null; renderSlots(); } }, 6000);
        if (kind === 'rotate') return L.say(line('shadow.rotate'));
        if (kind === 'flip') return L.say(line('shadow.flip'));
        return L.say(line('shadow.glow'));
      }
      async function hint3(p) {
        g.maxHint = 3;
        const slot = judge.hintSlot(p.type, placed());
        if (!slot) return;
        const pose = C.posesForSlot(p.type, slot.vertices)[0];
        const sc = C.centroid(slot.vertices);
        const mid = [(bb.x0 + bb.x1) / 2, (bb.y0 + bb.y1) / 2];
        let dx = sc[0] - mid[0], dy = sc[1] - mid[1];
        const len = Math.hypot(dx, dy) || 1;
        dx /= len; dy /= len;
        if (!dx && !dy) dx = 1;
        await L.say(line('shadow.together'));
        if (!L.alive() || g.done || p.state === 'snapped') return;
        p.state = 'board';
        p.locked = true;
        board.bringToFront(p);
        const hintPose = { cx: sc[0] + dx * 1.2, cy: sc[1] + dy * 1.2, rot: pose.rot, flip: pose.flip, scale: 1 };
        board.setHome(p, hintPose);
        await board.moveTo(p, hintPose, 0.5, 'inOut');
        board.jelly(p);
        L.say(line('shadow.push'));
      }
      g.hint = (n, pieceId) => {
        const p = board.pieces.find((q) => q.id === pieceId) || board.pieces.find((q) => q.movable && q.state === 'tray');
        if (!p) return null;
        g.streak = n - 1;
        return miss(p, null);
      };

      // 멈춤 감시: 20초 안 만지면 말 걸기, 40초 동안 붙인 조각 없으면 힌트 2단계
      g.timers.push(setInterval(() => {
        if (g.done || app.inParent || app.tutorRunning) return;
        const now = Date.now();
        if (now - g.lastTouchAt > IDLE_TALK) { g.lastTouchAt = now; L.say(line('shadow.idle')); }
        if (now - g.lastSnapAt > NO_SNAP_HINT && !g.autoHinted) {
          g.autoHinted = true;
          const p = board.selected && board.selected.movable && board.selected.state !== 'snapped' ? board.selected :
            board.pieces.find((q) => q.movable && q.state !== 'snapped');
          if (p) hint2(p, null);
        }
      }, 1000));

      // ----- 완성: 왼쪽 면 그림은 그대로, 오른쪽 면에 변신 그림 → 이름 → 칭찬 → 별 → 다음 문제 -----
      async function complete(opts) {
        const forTime = opts && opts.forTime;
        g.done = true;
        board.enabled = false;
        flipBtn.classList.add('dim');
        g.timers.forEach(clearInterval);
        board.pieces.forEach((p) => clearTimeout(p.nudge));
        await UI.wait(150);
        if (!L.alive()) return;
        if (g.shadowG) g.shadowG.setAttribute('opacity', '0');
        slotLayer.style.transition = 'opacity .2s ease';
        slotLayer.style.opacity = '0';
        if (puzzle.practice) { await bounce(figure); return; }   // 연습 문제: 튜토리얼이 마무리
        const file = morphFile(puzzle.name);
        if (g.spread) { await bounce(figure); pieceLayer.style.transition = 'opacity .25s'; pieceLayer.style.opacity = '0'; }
        await Promise.all([g.spread ? UI.wait(250) : bounce(figure), file ? showMorph(file, g.spread ? SPREAD : PAGE_R) : UI.wait(300)]);
        if (!L.alive()) return;
        app.elephant.cheer();
        if (forTime) return;
        recordResult();
        await L.say(puzzle.name + '!');
        if (!L.alive()) return;
        const praise = g.flips > 0 ? 'shadow.doneFlip' : g.rotations >= 4 ? 'shadow.doneRotate' : 'shadow.doneFill';
        const c = [(PAGE_R.x0 + PAGE_R.x1) / 2, (PAGE_R.y0 + PAGE_R.y1) / 2];
        await Promise.all([L.say(line(praise)), UI.starBurst(app, c)]);
        if (!L.alive()) return;
        for (const kind of new Set(board.pieces.map((q) => PIECE_KIND[q.type]))) {
          board.pieces.filter((q) => PIECE_KIND[q.type] === kind).forEach((q) => board.wiggle(q));
          await L.say(line('traits.' + kind));
          if (!L.alive()) return;
        }
        afterPuzzle();
      }
      g.finishTogether = async () => {
        if (g.done) return;
        await L.say(line('shadow.together'));
        const rest = board.pieces.filter((p) => p.state !== 'snapped' && p.state !== 'fixed');
        for (const p of rest) {
          const slot = judge.hintSlot(p.type, placed());
          if (!slot) continue;
          p.state = 'snapped';
          board.snapTo(p, slot.vertices);
          await UI.wait(120);
        }
        await UI.wait(300);
        await complete({ forTime: true });
      };

      function recordResult() {
        TG.Store.addLog({ place: 'forest', id: puzzle.id, hints: g.maxHint, misses: g.totalMisses, sec: Math.round((Date.now() - g.t0) / 1000),
          rotations: g.rotations, flips: g.flips, level: lv });
        TG.Store.update((s) => {
          const f = s.places.forest;
          if (lv === '하') s.everSolvedHa = true;
          if (!f.solved.includes(puzzle.id)) { f.solved.push(puzzle.id); g.firstSolve = true; }
        });
      }

      function afterPuzzle() {
        if (app.problemDone()) return;
        // 한 카드 8문제를 처음 다 풀면 다음 카드를 권하기만 함(자동으로 바꾸지 않음)
        const all = byLevel(lv).every((p) => solvedIds().includes(p.id));
        if (all && g.firstSolve && lv !== '상' && !params.puzzle) {
          L.later(async () => { await L.say(line('common.nextCard')); L.go('age', { next: 'forest', town: 'shapeTown' }); }, 400);
          return;
        }
        L.later(startNext, NEXT_PUZZLE_MS);
      }

      g.destroy = () => {
        g.done = true;
        g.timers.forEach(clearInterval);
        board.pieces.forEach((p) => clearTimeout(p.nudge));
        board.destroy();
        pieceLayer.innerHTML = '';
        slotLayer.innerHTML = ''; slotLayer.style.opacity = ''; slotLayer.style.transition = '';
        g.shadowG = null; g.glow = null;
        figure.removeAttribute('transform');
        pieceLayer.style.opacity = ''; pieceLayer.style.filter = PIECE_SHADOW; pieceLayer.style.transition = '';
        rootEl.querySelectorAll('.morph').forEach((m) => m.remove());
      };
      g.complete = complete;
      g.placed = placed;
      g.judge = judge;
      intro();
      return g;
    }

    function bounce(el) {
      return new Promise((res) => {
        const t0 = performance.now(), dur = 600;
        const step = (now) => {
          const k = Math.min(1, (now - t0) / dur);
          el.setAttribute('transform', `translate(0 ${(-18 * Math.abs(Math.sin(k * Math.PI * 2))).toFixed(1)})`);
          if (k < 1) requestAnimationFrame(step); else { el.removeAttribute('transform'); res(); }
        };
        requestAnimationFrame(step);
      });
    }

    /** 변신 그림: 책 오른쪽 면에 비율 유지로 꽉 차게(다음 문제로 넘어갈 때까지 그대로) */
    async function showMorph(file, pg) {
      const w = pg.x1 - pg.x0, h = pg.y1 - pg.y0;
      const box = UI.h('div', 'morph', rootEl);
      Object.assign(box.style, { position: 'absolute', left: pg.x0 + 'px', top: pg.y0 + 'px', width: w + 'px', height: h + 'px',
        pointerEvents: 'none', zIndex: 5, opacity: 0, transform: 'scale(.85)', transformOrigin: '50% 80%',
        transition: 'opacity .25s ease, transform .45s cubic-bezier(.3,1.6,.5,1)' });
      UI.sprite(box, file, { left: 0, top: 0, width: '100%', height: '100%', objectFit: 'contain' });
      void box.offsetWidth;
      box.style.opacity = 1; box.style.transform = 'scale(1)';
      TG.Sfx.play('swirl');
      await UI.wait(500);
    }

    // ----- 튜토리얼(튜토리얼.md 1번): 연습 문제로 시범 → 따라 하기 -----
    function runTutorial() {
      if (game) game.destroy();
      const g = game = makeGame(practicePuzzle(level));
      const [S1, S2] = g.board.pieces;
      const shadowPx = g.board.toPx(2, 3);
      const piecePx = (p) => g.board.toPx(p.cx, p.cy);
      return TG.Tutor.run(app, rootEl, 'shadow', async (t) => {
        t.hand.put(1150, 720);
        await t.hand.moveTo(shadowPx[0], shadowPx[1], 700);
        await t.say('shadow1', 'point');
        const [sx, sy] = piecePx(S1);
        await t.hand.moveTo(sx, sy, 600);
        await t.hand.tap();
        t.hand.pose('drag');
        const follow = setInterval(() => { const q = piecePx(S1); t.hand.put(q[0], q[1]); }, 16);
        await g.autoPlace(S1, 900);
        clearInterval(follow);
        t.hand.pose('point');
        await t.say('shadow2', 'point');
        const [x2, y2] = piecePx(S2);
        await t.hand.moveTo(x2, y2, 600);
        if (level === '중') {
          await t.hand.tap(); TG.Sfx.play('rotate'); await g.board.rotate(S2);
          await t.say('shadow4중', 'think');
        } else if (level === '상') {
          g.board.selected = S2;
          flipBtn.classList.add('glow');
          await t.hand.moveTo(1198, 708, 500); await t.hand.tap();
          await flipAnim(g.board, S2); await t.say('shadow4상', 'think'); await t.wait(300); await flipAnim(g.board, S2);
          flipBtn.classList.remove('glow');
          await t.hand.moveTo(x2, y2, 500);
        }
        await t.say('shadow3');
        t.hand.blink(true);
        await t.waitFor(() => g.done, async () => {
          t.hand.blink(false);
          const q = piecePx(S2);
          await t.hand.moveTo(q[0], q[1], 400); t.hand.pose('drag'); await t.hand.moveTo(shadowPx[0], shadowPx[1], 800); t.hand.pose('point');
          t.hand.blink(true);
        });
        t.hand.blink(false);
        if (g.done) { await t.wait(500); await t.say('shadow5', 'happy'); }
      }).then(() => { if (L.alive()) L.later(startNext, 300); });
    }

    TG.Tutor.replayButton(app, rootEl, () => { forceTut = true; begin(); });
    function begin() {
      const want = forceTut || (!params.puzzle && TG.Tutor.shouldRun(app, 'shadow'));
      forceTut = false;
      if (want) runTutorial(); else startNext();
    }
    begin();

    // 디버그: 특정 상태로 바로(캡처용)
    if (app.debug && params.state) setTimeout(() => debugState(params.state), 300);
    function debugState(s) {
      const board = game.board;
      if (s === 'done') {
        board.pieces.filter((p) => p.state === 'tray').forEach((p) => {
          const slot = game.judge.consistent(game.placed())[0].free.find((q) => q.type === p.type);
          const c = C.centroid(slot.vertices);
          const pose = C.posesForSlot(p.type, slot.vertices)[0];
          Object.assign(p, { cx: c[0], cy: c[1], rot: pose.rot, vrot: pose.rot, flip: pose.flip, scale: 1, state: 'snapped', movable: false });
          p.dirty = true;
        });
        game.renderSlots();
        game.complete();
      } else if (/^hint[123]$/.test(s)) {
        const p = board.pieces.find((q) => q.state === 'tray' && (!params.piece || q.id === params.piece));
        game.hint(Number(s[4]), p.id);
      }
    }

    return {
      town: 'shapeTown',
      exit() { L.clear(); if (game) game.destroy(); },
      onTimeUp() { return game && !game.done ? game.finishTogether() : Promise.resolve(); },
      repeat() { if (game && !game.done) game.intro(); },
      get game() { return game; },
    };
  };

  TG.Shadow = { MORPH, morphFile, byLevel, TRAY, packTray };
})(window);
