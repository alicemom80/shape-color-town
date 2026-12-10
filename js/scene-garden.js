/* 상상 정원: 7조각 자유 만들기, 색 고르기, 이름 붙이기, 작품 저장, 그림자로 문제 내기 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const C = TG.TangramCore;
  const T = TG.Tangram;
  const K = TG.Colors;
  TG.Scenes = TG.Scenes || {};

  // 놀이판: 코끼리(왼쪽 아래)와 겹치지 않게 아래 끝을 코끼리 위로
  const BOARD = { x0: 130, y0: 110, x1: 870, y1: 570 };
  const TRAY = { x0: 905, y0: 130, x1: 1256, y1: 640 };
  const UNIT = 60;
  const PIECES = [['L1', 'L'], ['L2', 'L'], ['M', 'M'], ['S1', 'S'], ['S2', 'S'], ['Q', 'Q'], ['P', 'P']];
  const ICONS = [['house', '집'], ['tree', '나무'], ['flower', '꽃'], ['cat', '고양이'], ['dog', '강아지'], ['bird', '새'],
    ['fish', '물고기'], ['car', '자동차'], ['boat', '배'], ['rocket', '로켓'], ['child', '사람'], ['mystery', '비밀이야!']];
  const COUNT_KO = ['한', '두', '세', '네', '다섯', '여섯', '일곱'];
  const SHADOW = '#5B6475';

  TG.Scenes.garden = (rootEl, params, app) => {
    const L = app.life();
    UI.background(rootEl, 'bg_garden.webp');
    const st = TG.Store.load();
    const level = st.places.forest.level;
    const pieceSnap = level === '하' ? 0.5 : 0.3;
    const svg = UI.svgLayer(rootEl);
    T.svgEl('rect', { x: TRAY.x0 - 10, y: TRAY.y0 - 14, width: TRAY.x1 - TRAY.x0 + 20, height: TRAY.y1 - TRAY.y0 + 28, rx: 34,
      fill: 'rgba(255,248,230,.85)', stroke: '#e7d3a8', 'stroke-width': 5 }, svg);
    const shadowLayer = T.svgEl('g', {}, svg);
    const layer = T.svgEl('g', {}, svg);
    const palette = UI.h('div', '', rootEl);
    Object.assign(palette.style, { position: 'absolute', left: '250px', top: '690px', height: '96px', display: 'flex', gap: '14px',
      alignItems: 'center', padding: '6px 18px', background: 'rgba(255,255,255,.75)', borderRadius: '48px' });
    const flipBtn = UI.button(rootEl, '', 'flip', () => doFlip(), { left: '940px', top: '676px' });
    const doneBtn = UI.button(rootEl, '', 'check', () => finish(), { left: '1120px', top: '676px' });
    let board = null;
    let mode = 'free';          // free | named | challenge
    let challenge = null;
    let lastArt = null;

    function colorSwatches() {
      palette.innerHTML = '';
      const made = TG.Store.load().madeColors.filter((h) => !K.BASIC7.some((n) => K.PALETTE[n] === h));
      K.BASIC7.map((n) => K.PALETTE[n]).concat(made).forEach((hex) => {
        const b = UI.h('button', '', palette, { type: 'button' });
        Object.assign(b.style, { width: '70px', height: '70px', borderRadius: '50%', border: '4px solid ' + T.darker(hex, 0.7),
          background: `radial-gradient(circle at 35% 30%, #fff8 0, ${hex} 45%)`, cursor: 'pointer', padding: 0 });
        b.addEventListener('pointerdown', (e) => e.stopPropagation());
        b.addEventListener('click', () => recolor(hex));
      });
    }

    function makeBoard(onDrop) {
      if (board) board.destroy();
      board = new TG.TangramBoard(svg, layer, { origin: [0, 0], unit: UNIT, onPress, onTap, onDrop });
      return board;
    }

    function addTrayPieces(colors, rotZero) {
      // 쟁반: 2줄 배치(0.55배)
      const s = 0.55, u = UNIT;
      const pos = [[0.27, 0.13], [0.73, 0.13], [0.27, 0.42], [0.73, 0.40], [0.27, 0.68], [0.73, 0.66], [0.5, 0.9]];
      PIECES.forEach(([id, type], i) => {
        const x = TRAY.x0 + (TRAY.x1 - TRAY.x0) * pos[i][0], y = TRAY.y0 + (TRAY.y1 - TRAY.y0) * pos[i][1];
        const hex = colors[i];
        board.addPiece({ id, type, hex, colorName: K.nameOfHex(hex), rot: rotZero ? 0 : 0, flip: false, cx: x / u, cy: y / u, scale: s, state: 'tray' });
      });
    }

    function pieceName(p) { return K.adj(p.colorName || '') + ' ' + C.SHAPE_NAME[p.type]; }
    function onPress(p) {
      TG.Sfx.play('pick');
      const now = Date.now();
      if (!board.lastSpoken[p.id] || now - board.lastSpoken[p.id] > 3000) { board.lastSpoken[p.id] = now; L.say(pieceName(p), 'pc'); }
    }
    async function onTap(p) {
      if (p.locked || p.movable === false) return;
      if (p.state === 'snapped' || p.state === 'drag') return;   // 붙은 조각은 돌리지 않음(문제 내기 판정이 어긋나지 않게)
      TG.Sfx.play('rotate');
      await board.rotate(p);
      if (mode === 'challenge') checkChallengeSnap(p);
    }
    async function doFlip() {
      const p = board && board.selected;
      if (!p || !p.movable || p.state === 'snapped') { TG.Sfx.play('boing'); return; }
      TG.Sfx.play('flip');
      await board.flip(p);
    }
    function recolor(hex) {
      const p = board && board.selected;
      if (!p || mode !== 'free') return;
      board.setColor(p, hex, K.nameOfHex(hex));
      TG.Sfx.play('tap');
      L.say(pieceName(p), 'pc');
    }

    const inBoard = (p) => { const [x, y] = board.toPx(p.cx, p.cy); return x > BOARD.x0 && x < BOARD.x1 && y > BOARD.y0 && y < BOARD.y1; };

    // ---------- 자유 만들기 ----------
    async function freeDrop(p) {
      if (!inBoard(p)) { TG.Sfx.play('drop'); return board.bounceHome(p); }
      p.state = 'board';
      // 가까운 꼭짓점끼리 약하게 붙기
      const mine = board.vertices(p);
      let best = null;
      board.pieces.filter((q) => q !== p && q.state === 'board').forEach((q) => {
        for (const a of mine) for (const b of board.vertices(q)) {
          const d = C.dist(a, b);
          if (d < pieceSnap && (!best || d < best.d)) best = { d, dx: b[0] - a[0], dy: b[1] - a[1] };
        }
      });
      if (best) { await board.moveTo(p, { cx: p.cx + best.dx, cy: p.cy + best.dy }, 0.12); TG.Sfx.play('snap'); }
      else TG.Sfx.play('drop');
      board.setHome(p, {});
      board.jelly(p);
    }

    function startFree() {
      mode = 'free';
      shadowLayer.innerHTML = '';
      makeBoard(freeDrop);
      addTrayPieces(K.BASIC7.map((n) => K.PALETTE[n]));
      colorSwatches();
      palette.style.display = 'flex';
      doneBtn.classList.remove('hidden');
      L.say('마음대로 만들어 봐!').then(() => L.say('물감을 누르면 색이 바뀌어.'));
    }

    // ---------- 완성 → 이름 붙이기 → 저장 ----------
    async function finish() {
      if (mode !== 'free') return;
      const used = board.pieces.filter((p) => p.state === 'board');
      if (!used.length) { TG.Sfx.play('boing'); L.say('마음대로 만들어 봐!'); return; }
      board.enabled = false;
      await L.say('멋지다! 이름이 뭐야?');
      const ov = UI.h('div', 'overlay', rootEl);
      const grid = UI.h('div', 'icon-grid', ov);
      ICONS.forEach(([k, name]) => {
        const cell = UI.h('div', 'icon-cell', grid);
        UI.sprite(cell, 'icon_' + k + '.webp', { position: 'static' });
        cell.addEventListener('click', async () => {
          grid.querySelectorAll('.icon-cell').forEach((c) => c.classList.remove('on'));
          cell.classList.add('on');
          TG.Sfx.play('tap');
          await L.say(name);
          if (ov.dataset.saved) return;
          ov.dataset.saved = '1';
          await UI.wait(300);
          ov.remove();
          save(k, used);
        });
      });
    }

    async function save(nameIcon, used) {
      const art = C.serializeArt(used.map((p) => ({ id: p.id, type: p.type, rot: p.rot, flip: p.flip, cx: p.cx, cy: p.cy, color: p.hex, colorName: p.colorName })),
        { extra: { nameIcon, unit: UNIT } });
      // 저장 결과에 따라 말을 나눔: 성공일 때만 "앨범에 넣었어!"(실패·꽉 참은 부모 메뉴에 글로 알림)
      const res = TG.Store.addArt(art);
      if (res === 'saved') TG.Store.addLog({ place: 'garden', id: art.id, result: 'saved', name: nameIcon });
      lastArt = art;
      if (res === 'saved') await L.say('앨범에 넣었어!');
      else if (res === 'full') await L.say('앨범이 꽉 찼어!');
      if (!L.alive()) return;
      const tri = used.filter((p) => 'LMS'.includes(p.type)).length;
      const colors = new Set(used.map((p) => p.hex)).size;
      if (tri >= 2) await L.say(`세모를 ${COUNT_KO[Math.min(tri, 5) - 1]} 개나 썼네!`);
      else await L.say(`색을 ${COUNT_KO[colors - 1]} 가지나 썼네!`);
      await app.jar.fly([500, 380], app.stage);
      if (!L.alive()) return;
      mode = 'named';
      afterSave(art);
    }

    function afterSave(art) {
      doneBtn.classList.add('hidden');
      palette.style.display = 'none';
      const shadowBtn = UI.button(rootEl, art.shadowReady ? 'glow' : 'dim', 'shadow', () => {
        if (!art.shadowReady) { L.say('일곱 개를 다 쓰면 낼 수 있어!'); return; }
        shadowBtn.remove();
        startChallenge(art);
      }, { left: '1120px', top: '676px' });
      L.say('이 버튼은 그림자야.').then(() => { if (art.shadowReady) L.say('엄마 아빠한테 문제 내 볼까?'); });
    }

    // ---------- 문제 내기(부모가 상 규칙으로 풂) ----------
    function startChallenge(art) {
      mode = 'challenge';
      const sol = C.artToSolution(art);
      const judge = new C.Judge([sol]);
      // 작품을 판 가운데로 옮겨 그림자로
      const bb = C.bbox(sol.map((s) => s.vertices).flat());
      const cx = (BOARD.x0 + BOARD.x1) / 2 / UNIT - (bb.x0 + bb.x1) / 2, cy = (BOARD.y0 + BOARD.y1) / 2 / UNIT - (bb.y0 + bb.y1) / 2;
      const slots = sol.map((s) => ({ type: s.type, vertices: s.vertices.map(([x, y]) => [x + cx, y + cy]) }));
      challenge = { judge: new C.Judge([slots]), slots, art, t0: Date.now(), colors: art.pieces.map((p) => p.color) };
      void judge;
      makeBoard(challengeDrop);
      slots.forEach((s) => T.svgEl('path', { d: T.slotPath(board, s.vertices), fill: SHADOW, stroke: SHADOW, 'stroke-width': 1.5 }, shadowLayer));
      addTrayPieces(K.BASIC7.map((n) => K.PALETTE[n]), true);
      L.say('엄마 아빠한테 문제 내 볼까?');
      // 태블릿을 건네는 손 그림(2.5초 뒤 사라짐)
      const hand = UI.sprite(rootEl, 'hand_tablet.webp', { left: '400px', top: '250px', width: '440px', zIndex: 30 });
      void hand;
      setTimeout(() => rootEl.querySelectorAll('[data-file="hand_tablet.webp"]').forEach((h) => h.remove()), 2500);
      const hintBtn = UI.button(rootEl, 'hidden', 'hint', () => glowOne(), { left: '1000px', top: '676px' });
      const eyeBtn = UI.button(rootEl, '', 'eye', () => peek(), { left: '24px', top: '130px' });
      challenge.btns = [hintBtn, eyeBtn];
      challenge.timer = setTimeout(() => hintBtn.classList.remove('hidden'), 60000);
    }
    function placedNow() {
      return board.pieces.filter((p) => p.state === 'snapped').map((p) => ({ id: p.id, type: p.type, vertices: board.vertices(p) }));
    }
    async function checkChallengeSnap(p) {
      const snap = challenge.judge.trySnap(p.type, board.vertices(p), placedNow(), 0.35);
      if (!snap) return false;
      p.state = 'snapped';
      TG.Sfx.play('snap');
      await board.snapTo(p, snap.slot.vertices);
      checkSolved();
      return true;
    }
    async function challengeDrop(p) {
      if (!inBoard(p)) { TG.Sfx.play('drop'); return board.bounceHome(p); }
      if (await checkChallengeSnap(p)) return;
      // 다른 방법으로 채워도 인정: 7조각이 모두 판 위에 있으면 덮은 비율로 확인
      p.state = 'board';
      board.setHome(p, {});
      board.jelly(p);
      checkSolved();
    }
    async function checkSolved() {
      if (challenge.solved) return;
      const onBoard = board.pieces.filter((p) => p.state === 'board' || p.state === 'snapped');
      let ok = challenge.judge.isComplete(placedNow());
      if (!ok && onBoard.length === 7) {
        const cov = C.sampleCoverage(onBoard.map((p) => board.vertices(p)), challenge.slots.map((s) => s.vertices), 0.1);
        ok = cov.covered >= 0.98 && cov.overlap < 0.3 && cov.outside < 0.3;
      }
      if (!ok) return;
      challenge.solved = true;
      clearTimeout(challenge.timer);
      // 아이 작품의 원래 색으로
      shadowLayer.innerHTML = '';
      challenge.slots.forEach((s, i) => T.svgEl('path', { d: T.slotPath(board, s.vertices, 5), fill: challenge.colors[i], stroke: T.darker(challenge.colors[i], 0.7), 'stroke-width': 2 }, shadowLayer));
      board.pieces.forEach((p) => board.tween(p, { alpha: 0 }, 0.6));
      await L.say('와, 풀었다!');
      app.elephant.cheer();
      TG.Store.addLog({ place: 'garden', id: challenge.art.id, result: 'challengeSolved' });
      await app.jar.fly([500, 380], app.stage);
      if (!app.problemDone()) setTimeout(() => L.go('map'), 800);
    }
    function glowOne() {
      const free = challenge.judge.consistent(placedNow())[0];
      if (!free || !free.free.length) return;
      const g = T.svgEl('path', { d: T.slotPath(board, free.free[0].vertices), fill: '#fff59d', 'fill-opacity': 0.8, class: 'pulse' }, shadowLayer);
      setTimeout(() => g.remove(), 6000);
    }
    function peek() {
      const g = T.svgEl('g', { opacity: 0.85 }, shadowLayer);
      challenge.slots.forEach((s, i) => T.svgEl('path', { d: T.slotPath(board, s.vertices), fill: challenge.colors[i], stroke: '#fff', 'stroke-width': 2 }, g));
      setTimeout(() => g.remove(), 2000);
    }

    startFree();
    if (app.debug && params.state === 'built') {
      // 캡처용: 7조각으로 고양이 모양(퍼즐데이터 중3)을 만든 상태
      const src = root.PUZZLE_DATA.puzzles.find((x) => x.id === 'forest_m3');
      board.pieces.forEach((p) => {
        const s = src.pieces.find((q) => q.id === p.id);
        const c = C.centroid(s.vertices);
        Object.assign(p, { cx: c[0] + 4, cy: c[1] + 3, rot: s.rot, vrot: s.rot, flip: s.flip, scale: 1, state: 'board' });
        board.setHome(p, {}); p.dirty = true;
      });
      if (params.next === 'name') setTimeout(finish, 200);
    }

    return {
      exit() { L.clear(); if (board) board.destroy(); if (challenge) clearTimeout(challenge.timer); },
      /** 시간이 다 됐을 때: 만들던 작품을 물음표 괴물 이름으로 자동 저장 */
      async onTimeUp() {
        if (mode !== 'free' || !board) return;
        const used = board.pieces.filter((p) => p.state === 'board');
        if (!used.length) return;
        const art = C.serializeArt(used.map((p) => ({ id: p.id, type: p.type, rot: p.rot, flip: p.flip, cx: p.cx, cy: p.cy, color: p.hex, colorName: p.colorName })),
          { extra: { nameIcon: 'mystery', unit: UNIT, auto: true } });
        const res = TG.Store.addArt(art);
        if (res === 'saved') { TG.Store.addLog({ place: 'garden', id: art.id, result: 'saved', name: 'mystery', auto: true }); await L.say('앨범에 넣어 둘게!'); }
      },
      repeat() { L.say(mode === 'challenge' ? '엄마 아빠한테 문제 내 볼까?' : '마음대로 만들어 봐!'); },
      get board() { return board; },
      get challenge() { return challenge; },
    };
  };
})(window);
