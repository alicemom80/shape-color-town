/*
 * 물감 섞기(물감 마을): 나무 책상 위 도화지·팔레트·물통·걸레, 붓은 손가락을 따라다님.
 * 팔레트를 찍으면 붓 끝 색이 바뀌고, 도화지에 문지르면 붓 자국. 다른 색 자국 위를 문지르면 물감 규칙대로 섞임
 * (colors.js 섞기 표, 빛 섞기 금지). 섞임 판정은 칸(4px) 격자로 하고, 화면은 칸마다 부드러운 둥근 물감 방울을 겹쳐 canvas에 그림
 * (선 굵기 일정·끝 둥글게·가장자리 살짝 번짐·약한 종이 질감. getImageData 안 씀).
 * 목표 카드는 "[색1] + [색2] = ?" 식(섞은 결과가 ?를 채움). 새싹·꽃은 아이 어휘 색 이름만 말함.
 * 미션은 물감미션.json(js/paint-missions.js).
 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const Col = TG.Colors;
  const line = (k) => UI.line(k);
  TG.Scenes = TG.Scenes || {};

  const DATA = root.PAINT_MISSIONS || { missions: [] };
  const LV = { '하': '하', '중': '중', '상': '상' };
  const PAPER = { x: 330, y: 140, w: 620 };                 // paper.webp 804x571
  const CANVAS = { x: 356, y: 162, w: 560, h: 392 };
  const CELL = 4, BRUSH_R = 20, STAMP_STEP = 5, MIN_CELLS = 160;   // 칸 4px(가장자리가 매끈하도록), 160칸 = 예전 8px 칸 40개 넓이
  const PALETTE_IMG = { x: 14, y: 500, w: 330 };            // palette.webp 714x608
  const WELLS = [[0.244, 0.355], [0.496, 0.204], [0.756, 0.303], [0.204, 0.658], [0.448, 0.783]];
  const WELL_COLORS = ['빨강', '노랑', '파랑', '하양', '검정'];
  const WELL_R = 30, WELL_HIT = WELL_R * 1.5;   // 물감 칸 터치 영역은 그림의 1.5배
  const BLOB = 24;                                   // 칸마다 찍는 둥근 물감 방울 크기(칸 8px보다 커서 서로 이어짐)
  const PREDICT_MS = 5000;                           // 섞기 전에 "무슨 색이 될까?" 묻고 기다리는 시간
  // 새싹·꽃 단계에서 말할 수 있는 색 이름(아이 어휘). 나머지는 열매 단계에서만
  const KID_NAMES = new Set(['빨강', '주황', '노랑', '초록', '파랑', '보라', '분홍', '하늘색', '연두', '갈색', '회색', '하양', '검정']);
  const KID_MAP = { '연한 노랑': '노랑', '연한 연두': '연두', '연한 초록': '초록', '살구색': '주황', '연보라': '보라', '베이지': '갈색' };
  const CUP = { x: 1060, y: 560, w: 190 };
  const RAG = { x: 1040, y: 320, w: 210 };
  const SWATCH = { x: 40, y: 150, w: 240 };                 // swatch.webp 554x498
  const SWATCH_COLOR = { x: 72, y: 222, w: 176, h: 132 };
  const BRUSH_REST = [1130, 395];
  const NO_PAINT_GAP = 5000;

  const pr = (img, fx, fy) => [img.x + img.w * fx, img.y + img.w * (608 / 714) * fy];
  const wellPos = WELLS.map(([fx, fy]) => pr(PALETTE_IMG, fx, fy));
  const clamp01 = (c) => c.map((v) => (v > 0 ? 1 : 0));

  /** 약한 종이 질감: 물감 알파에 곱하는 무늬(부드러운 얼룩 + 잔 알갱이). 한 번만 만들어 CSS mask로 */
  function applyGrain(cv) {
    try {
      const N = 128, c = document.createElement('canvas');
      c.width = c.height = N;
      const g = c.getContext('2d');
      const lo = document.createElement('canvas');
      lo.width = lo.height = 16;
      const lg = lo.getContext('2d');
      const img = lg.createImageData(16, 16);
      for (let i = 0; i < 256; i++) { const v = 150 + Math.random() * 105; img.data.set([v, v, v, 255], i * 4); }
      lg.putImageData(img, 0, 0);
      g.imageSmoothingEnabled = true;
      g.drawImage(lo, 0, 0, N, N);
      const px = g.getImageData(0, 0, N, N);
      for (let i = 0; i < N * N; i++) {
        const base = px.data[i * 4], fine = Math.random();
        px.data[i * 4] = px.data[i * 4 + 1] = px.data[i * 4 + 2] = 255;
        px.data[i * 4 + 3] = Math.round(205 + (base - 150) * 0.22 + fine * 28);   // 알파 0.8~1
      }
      g.putImageData(px, 0, 0);
      const url = 'url(' + c.toDataURL() + ')';
      cv.classList.add('grain');
      cv.style.webkitMaskImage = url;
      cv.style.maskImage = url;
    } catch (e) { TG.Store.lastError = String(e && e.message); }
  }
  const blobCache = {};
  /** 색 이름별 둥근 물감 방울(가운데 불투명, 가장자리로 부드럽게 옅어짐). 칸마다 이걸 겹쳐 찍음 */
  function blobFor(name) {
    if (blobCache[name]) return blobCache[name];
    const k = 2, S = BLOB * k, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    const hex = Col.PALETTE[name] || '#888888';
    const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.55, `rgba(${rgb},1)`);
    gr.addColorStop(0.72, `rgba(${rgb},.7)`); gr.addColorStop(0.88, `rgba(${rgb},.25)`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    return (blobCache[name] = c);
  }

  TG.Scenes.paint = (rootEl, params, app) => {
    const L = app.life();
    const level = LV[TG.Store.levelOf('paint')] || '하';
    /** 말할 색 이름: 열매 단계만 살구색·카키색 같은 이름, 새싹·꽃은 가까운 아이 어휘로 */
    const sayName = (n) => (level === '상' || !n || KID_NAMES.has(n) ? n : KID_MAP[n] || n.replace(/^(연한|진한) /, ''));
    UI.background(rootEl, 'bg_desk.webp');
    UI.h('div', 'edge-calm desk', rootEl);   // 모서리 장식(크레파스·화분·연필꽂이)을 눈에 덜 띄게 — 도구 그림보다 아래층
    UI.sprite(rootEl, 'swatch.webp', { left: SWATCH.x + 'px', top: SWATCH.y + 'px', width: SWATCH.w + 'px' }).classList.add('soft-shadow');
    UI.sprite(rootEl, 'paper.webp', { left: PAPER.x + 'px', top: PAPER.y + 'px', width: PAPER.w + 'px' }).classList.add('soft-shadow');
    UI.sprite(rootEl, 'palette.webp', { left: PALETTE_IMG.x + 'px', top: PALETTE_IMG.y + 'px', width: PALETTE_IMG.w + 'px' }).classList.add('soft-shadow');
    UI.sprite(rootEl, 'rag.webp', { left: RAG.x + 'px', top: RAG.y + 'px', width: RAG.w + 'px' }).classList.add('soft-shadow');
    UI.sprite(rootEl, 'water_cup.webp', { left: CUP.x + 'px', top: CUP.y + 'px', width: CUP.w + 'px' }).classList.add('soft-shadow');
    app.elephant.place({ left: 850, bottom: 0, scale: 0.26 });

    // 도화지 canvas
    const cv = UI.h('canvas', 'paint-canvas', rootEl, { width: CANVAS.w * 2, height: CANVAS.h * 2 });
    Object.assign(cv.style, { position: 'absolute', left: CANVAS.x + 'px', top: CANVAS.y + 'px', width: CANVAS.w + 'px', height: CANVAS.h + 'px', pointerEvents: 'none' });
    const ctx = cv.getContext('2d');
    ctx.scale(2, 2);
    applyGrain(cv);
    const GW = Math.ceil(CANVAS.w / CELL), GH = Math.ceil(CANVAS.h / CELL);

    // 팔레트 물감·목표 색 카드(코드로 광택 있게)
    const svg = UI.svgLayer(rootEl);
    svg.style.pointerEvents = 'none';
    svg.innerHTML = '<defs><radialGradient id="paint-gloss" cx="35%" cy="30%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".55"/>' +
      '<stop offset=".35" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".18"/></radialGradient></defs>';
    const wellLayer = TG.Tangram.svgEl('g', {}, svg);
    const swatchLayer = TG.Tangram.svgEl('g', {}, svg);

    // 붓(손가락을 따라다님, 붓 끝은 손가락 자리)
    const brushEl = UI.h('div', 'paint-brush', rootEl);
    UI.sprite(brushEl, 'brush.webp', {});
    const tip = UI.h('div', 'tip', brushEl);
    const BR = { tipX: 298, tipY: 39, angle: 145 };
    let brushPos = BRUSH_REST.slice();
    function putBrush(x, y) {
      brushPos = [x, y];
      brushEl.style.transform = `translate(${x}px, ${y}px) rotate(${BR.angle}deg) translate(${-BR.tipX}px, ${-BR.tipY}px)`;
    }
    putBrush(...BRUSH_REST);

    const s = {
      mission: null, grid: new Array(GW * GH).fill(null), counts: {}, created: new Set(), brush: null,
      misses: 0, done: false, made: new Set(), mode: 'play', palette: [], lastNoPaint: 0, refusedAt: 0, announced: new Set(),
    };

    // ---------- 팔레트 ----------
    function drawWells(names, glow) {
      wellLayer.innerHTML = '';
      WELL_COLORS.forEach((name, i) => {
        if (!names.includes(name)) return;
        const [x, y] = wellPos[i];
        const hex = Col.PALETTE[name];
        const g = TG.Tangram.svgEl('g', { 'data-well': name, class: glow && glow.includes(name) ? 'paint-glow' : '' }, wellLayer);
        TG.Tangram.svgEl('ellipse', { cx: x, cy: y + 2, rx: WELL_R, ry: WELL_R * 0.92, fill: hex, stroke: name === '하양' ? '#d9d2c4' : 'rgba(0,0,0,.25)', 'stroke-width': 2 }, g);
        TG.Tangram.svgEl('ellipse', { cx: x, cy: y + 2, rx: WELL_R, ry: WELL_R * 0.92, fill: 'url(#paint-gloss)' }, g);
        TG.Tangram.svgEl('ellipse', { cx: x - WELL_R * 0.35, cy: y - WELL_R * 0.35, rx: WELL_R * 0.28, ry: WELL_R * 0.16, fill: '#fff', opacity: 0.75, transform: `rotate(-30 ${x} ${y})` }, g);
      });
    }

    // ---------- 목표 색 카드 ----------
    function drawSwatch() {
      swatchLayer.innerHTML = '';
      const m = s.mission;
      if (!m) return;
      const r = SWATCH_COLOR;
      if (m.type === 'free') {
        const n = m.goal.mixCount, made = Array.from(s.created);
        for (let i = 0; i < n; i++) {
          const cx = r.x + (r.w / n) * (i + 0.5), cy = r.y + r.h / 2, rad = Math.min(30, r.w / n / 2 - 6);
          const hex = made[i] ? Col.PALETTE[made[i]] : 'none';
          TG.Tangram.svgEl('circle', { cx, cy, r: rad, fill: hex, stroke: '#b8aa90', 'stroke-width': 3, 'stroke-dasharray': made[i] ? '' : '6 5' }, swatchLayer);
          if (made[i]) TG.Tangram.svgEl('circle', { cx, cy, r: rad, fill: 'url(#paint-gloss)' }, swatchLayer);
        }
        return;
      }
      // "[색1] + [색2] = ?" 식. 섞은 결과가 ?를 채움(두 번 섞는 미션은 줄이 둘). 목표와 다른 색은 아래 작은 동그라미
      const rows = recipeRows(m);
      s.hits = [];
      const one = rows.length === 1, rad = one ? 21 : 17;
      const xs = [r.x + rad, r.x + r.w / 2, r.x + r.w - rad], plusX = (xs[0] + xs[1]) / 2, eqX = (xs[1] + xs[2]) / 2;
      rows.forEach((row, i) => {
        const cy = one ? r.y + 36 : r.y + 30 + i * 66;
        dot(xs[0], cy, rad, row.a, !row.aIsMix || s.made.has(row.a));
        sign(plusX, cy, rad, false);
        dot(xs[1], cy, rad, row.b, true);
        sign(eqX, cy, rad, true);
        dot(xs[2], cy, rad, row.res, s.made.has(row.res), s.predicting && !s.made.has(row.res));
      });
      if (one) {
        const expected = new Set(rows.map((x) => x.res));
        Array.from(s.made).filter((n) => !expected.has(n)).slice(0, 5).forEach((name, i) => {
          const cx = r.x + 20 + i * 36, cy = r.y + 104;
          dot(cx, cy, 15, name, true);
        });
      }
    }
    /** 목표 카드 식 줄들: answers의 각 섞기 → 결과(마지막 줄 결과는 목표 색). 첫 번째 줄의 결과가 두 번째 줄의 첫 재료 */
    function recipeRows(m) {
      return (m.answers || []).map((ans, i, all) => ({
        a: ans[0], b: ans[1], res: i === all.length - 1 ? m.target : Col.mix(Col.paint(ans[0]), Col.paint(ans[1])).name,
        aIsMix: i > 0,
      })).map((row, i, all) => (i > 0 ? Object.assign(row, { a: all[i - 1].res }) : row));
    }
    function dot(cx, cy, r, name, filled, pulse) {
      const E = TG.Tangram.svgEl;
      if (!filled) {
        const q = E('g', { class: pulse ? 'paint-glow' : '' }, swatchLayer);
        E('circle', { cx, cy, r, fill: '#FFF3C4', stroke: '#8d7b5a', 'stroke-width': 3.5, 'stroke-dasharray': '7 5' }, q);
        E('text', { x: cx, y: cy + r * 0.38, 'text-anchor': 'middle', 'font-size': r * 1.1, 'font-weight': 800, fill: '#8d7b5a', 'font-family': 'sans-serif' }, q).textContent = '?';
        return;
      }
      E('circle', { cx, cy, r, fill: Col.PALETTE[name], stroke: name === '하양' ? '#d9d2c4' : 'rgba(0,0,0,.22)', 'stroke-width': 2.5 }, swatchLayer);
      E('circle', { cx, cy, r, fill: 'url(#paint-gloss)' }, swatchLayer);
      s.hits.push({ x: cx, y: cy, r: r + 8, name });
    }
    /** + 와 = 기호(코드로 그린 선) */
    function sign(cx, cy, r, equals) {
      const E = TG.Tangram.svgEl, w = Math.max(9, r * 0.45);
      const bar = (x1, y1, x2, y2) => E('line', { x1, y1, x2, y2, stroke: '#8d7b5a', 'stroke-width': 5, 'stroke-linecap': 'round' }, swatchLayer);
      if (equals) { bar(cx - w, cy - 5, cx + w, cy - 5); bar(cx - w, cy + 5, cx + w, cy + 5); } else { bar(cx - w, cy, cx + w, cy); bar(cx, cy - w, cx, cy + w); }
    }

    /** 목표 색 카드 누르기: 위쪽 큰 칸=목표 색 이름, 아래 동그라미=내가 만든 색 이름 */
    function swatchName(x, y) {
      const m = s.mission, r = SWATCH_COLOR;
      if (!m || m.type === 'tutorial') return null;
      if (m.type === 'free') {
        if (x < r.x || x > r.x + r.w || y < r.y - 10 || y > r.y + r.h + 10) return null;
        const n = m.goal.mixCount, i = Math.floor((x - r.x) / (r.w / n));
        return Array.from(s.created)[i] || null;
      }
      const h = (s.hits || []).find((q) => Math.hypot(q.x - x, q.y - y) <= q.r);
      return h ? h.name : null;
    }

    // ---------- 붓 ----------
    function setBrush(name) {
      s.brush = name && Col.BASE_PAINT[name] ? Col.paint(name) : null;
      tip.style.background = name ? Col.PALETTE[name] : 'transparent';
      tip.style.opacity = name ? 0.9 : 0;
    }
    function loadWell(name) {
      TG.Sfx.play('pick');
      setBrush(name);
      L.say(name, 'pc');
    }
    function washBrush() {
      if (!s.brush) return;
      setBrush(null);
      TG.Sfx.play('swirl');
      L.say(line('paint.wash'));
    }

    // ---------- 도화지(칸 격자로 섞기) ----------
    // 바뀐 칸 영역만 지우고 다시 그림(칸 순서대로 방울을 겹침). 한 번 긋는 동안 모아서 한 번에
    let dirty = null;
    function markDirty(ix, iy) {
      if (!dirty) dirty = { x0: ix, y0: iy, x1: ix, y1: iy };
      else { dirty.x0 = Math.min(dirty.x0, ix); dirty.y0 = Math.min(dirty.y0, iy); dirty.x1 = Math.max(dirty.x1, ix); dirty.y1 = Math.max(dirty.y1, iy); }
    }
    function flush() {
      if (!dirty) return;
      const { x0, y0, x1, y1 } = dirty;
      dirty = null;
      const REACH = Math.ceil(BLOB / 2 / CELL);
      const px0 = Math.max(0, (x0 - 1) * CELL), py0 = Math.max(0, (y0 - 1) * CELL);
      const px1 = Math.min(CANVAS.w, (x1 + 2) * CELL), py1 = Math.min(CANVAS.h, (y1 + 2) * CELL);
      ctx.save();
      ctx.beginPath(); ctx.rect(px0, py0, px1 - px0, py1 - py0); ctx.clip();
      ctx.clearRect(px0, py0, px1 - px0, py1 - py0);
      for (let iy = Math.max(0, y0 - 1 - REACH); iy <= Math.min(GH - 1, y1 + 1 + REACH); iy++) {
        for (let ix = Math.max(0, x0 - 1 - REACH); ix <= Math.min(GW - 1, x1 + 1 + REACH); ix++) {
          const c = s.grid[iy * GW + ix];
          if (c) ctx.drawImage(blobFor(c.name), ix * CELL + CELL / 2 - BLOB / 2, iy * CELL + CELL / 2 - BLOB / 2, BLOB, BLOB);
        }
      }
      ctx.restore();
    }
    function applyCell(ix, iy) {
      const k = iy * GW + ix;
      const cur = s.grid[k];
      const b = s.brush;
      if (cur && cur.name === b.name) return;
      let next;
      if (!cur) next = { name: b.name, comp: b.comp.slice() };
      else {
        const comp = clamp01(cur.comp.map((v, i) => v + b.comp[i]));
        const name = Col.nameOf(comp);
        if (!name) { refused(); return; }   // 색 + 하양 + 검정은 안 섞임
        next = { name, comp };
      }
      if (cur) s.counts[cur.name] = (s.counts[cur.name] || 1) - 1;
      s.counts[next.name] = (s.counts[next.name] || 0) + 1;
      s.grid[k] = next;
      markDirty(ix, iy);
    }
    function stamp(x, y) {
      const cx = x - CANVAS.x, cy = y - CANVAS.y;
      const r = Math.ceil(BRUSH_R / CELL);
      const ix0 = Math.floor(cx / CELL), iy0 = Math.floor(cy / CELL);
      for (let iy = iy0 - r; iy <= iy0 + r; iy++) {
        for (let ix = ix0 - r; ix <= ix0 + r; ix++) {
          if (ix < 0 || iy < 0 || ix >= GW || iy >= GH) continue;
          if (Math.hypot(ix * CELL + CELL / 2 - cx, iy * CELL + CELL / 2 - cy) <= BRUSH_R) applyCell(ix, iy);
        }
      }
    }
    function strokeTo(from, to) {
      const d = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const n = Math.max(1, Math.ceil(d / STAMP_STEP));
      for (let i = 1; i <= n; i++) stamp(from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n);
      flush();
      check();
    }
    function clearPaper() {
      ctx.clearRect(0, 0, CANVAS.w, CANVAS.h);
      dirty = null;
      s.grid = new Array(GW * GH).fill(null);
      s.counts = {};
      s.created = new Set();
      s.made = new Set();
      s.announced = new Set();
    }
    function refused() {
      if (Date.now() - s.refusedAt < NO_PAINT_GAP) return;
      s.refusedAt = Date.now();
      L.say(line('paint.refuse'));
    }

    // ---------- 판정 ----------
    function check() {
      const m = s.mission;
      if (!m || s.done) return;
      for (const [name, n] of Object.entries(s.counts)) {
        if (n < MIN_CELLS || s.announced.has(name) || s.palette.includes(name)) continue;
        s.announced.add(name);
        onCreated(name);
        if (s.done) return;
      }
    }
    async function onCreated(name) {
      const m = s.mission;
      if (s.mode === 'tutorial') return;
      if (m.type === 'free') {
        s.created.add(name);
        drawSwatch();
        if (s.created.size >= m.goal.mixCount) return success(name);
        L.say(Col.iGa(sayName(name)) + ' 됐다!');
        return;
      }
      s.made.add(name);
      drawSwatch();
      if (name === m.target) return success(name);
      // 2단계 미션의 중간 색: 다음 단계 안내(틀림 아님)
      const step = (m.answers || []).findIndex((a, i) => i < m.answers.length - 1 && Col.mix(Col.paint(a[0]), Col.paint(a[1])).name === name);
      if (step >= 0) {
        const nextAdd = m.answers[step + 1][1];
        await L.say(Col.iGa(sayName(name)) + ' 됐다!');   // 이름을 먼저 말하고 다음 안내
        return L.say(line(nextAdd === '하양' ? 'paint.addWhite' : 'paint.addBlack'));
      }
      s.misses++;
      L.say('어? ' + Col.iGa(sayName(name)) + ' 됐네!');
      if (s.misses === 2) drawWells(s.palette, m.answers[0]);
      if (s.misses >= 3) { setBrush(m.answers[0][0]); L.later(() => L.say(line('paint.hint3')), 1400); }
    }
    async function success(name) {
      s.done = true;
      app.elephant.cheer();
      const m = s.mission;
      TG.Store.update((st) => {
        const p = st.paint || { done: [] };
        st.paint = { done: Array.from(new Set((p.done || []).concat(m.id))) };
      });
      TG.Store.addLog({ place: 'paint', id: m.id, misses: s.misses, level });
      await L.say(Col.iGa(sayName(name || m.target)) + ' 됐다!');   // 결과 색 이름은 항상 말함
      await Promise.all([L.say(line(m.type === 'free' ? 'paint.freeDone' : 'paint.done')), UI.starBurst(app, [CANVAS.x + CANVAS.w / 2, CANVAS.y + CANVAS.h / 2])]);
      if (!L.alive() || app.problemDone()) return;
      L.later(() => startMission(nextMission()), 1200);
    }

    // ---------- 미션 ----------
    const list = DATA.missions.filter((m) => m.level === level);
    // 섞은 순서로 모두 한 번씩(안 해 본 것 먼저). 바로 앞과 나오는 색이 겹치는 미션은 뒤로
    let bag = [], last = null;
    const resultsOf = (m) => (m.target ? [m.target] : m.possible || []);
    const alike = (x, y) => x.id === y.id || resultsOf(x).some((c) => resultsOf(y).includes(c));
    const mixUp = (a) => a.map((m) => [Math.random(), m]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
    function nextMission() {
      if (!bag.length) {
        const done = ((TG.Store.load().paint || {}).done) || [];
        bag = mixUp(list.filter((m) => !done.includes(m.id))).concat(mixUp(list.filter((m) => done.includes(m.id))));
      }
      const i = Math.max(0, bag.findIndex((m) => !last || !alike(m, last)));
      last = bag.splice(i, 1)[0];
      return last;
    }
    function startMission(m) {
      if (!L.alive() || !m) return;
      s.mission = m;
      s.palette = m.palette.slice();
      s.done = false;
      s.misses = 0;
      s.mode = 'play';
      clearPaper();
      setBrush(null);
      drawWells(s.palette);
      drawSwatch();
      ask(m);
    }
    /** 미션 안내 → (자유 섞기가 아니면) "무슨 색이 될까?" 한 번 묻고 5초 기다림(예상하기). 자유 모드는 묻지 않고 섞은 뒤 이름만 */
    async function ask(m) {
      await L.say(m.voiceIntro);
      if (m.type === 'free' || s.mission !== m || !L.alive()) return;
      s.predicting = true;
      drawSwatch();
      await L.say(line('paint.predict'));
      L.later(() => { if (s.mission === m) { s.predicting = false; drawSwatch(); } }, PREDICT_MS);
    }

    // ---------- 튜토리얼(튜토리얼.md 2번: 빨강·노랑만) ----------
    function runTutorial() {
      s.mission = { id: 'practice', type: 'tutorial', palette: ['빨강', '노랑'] };
      s.palette = ['빨강', '노랑'];
      s.mode = 'tutorial';
      s.done = false;
      clearPaper();
      setBrush(null);
      drawWells(s.palette);
      swatchLayer.innerHTML = '';
      const red = wellPos[0], yellow = wellPos[1];
      const spot = [CANVAS.x + 200, CANVAS.y + 190];
      return TG.Tutor.run(app, rootEl, 'paint', async (t) => {
        t.hand.put(1150, 720);
        await t.hand.moveTo(red[0], red[1], 700);
        putBrush(red[0], red[1]);
        await t.hand.tap();
        setBrush('빨강'); TG.Sfx.play('pick');
        await t.say('paint1', 'point');
        // 손과 붓이 함께 도화지로 → 콕콕 문질러 빨간 자국
        for (let i = 0; i <= 20 && !t.skipped; i++) {
          const x = red[0] + (spot[0] - red[0]) * i / 20, y = red[1] + (spot[1] - red[1]) * i / 20;
          t.hand.put(x, y); putBrush(x, y);
          await UI.wait(25);
        }
        let prev = spot;
        for (let i = 0; i < 24 && !t.skipped; i++) {
          const q = [spot[0] + 50 * Math.sin(i / 3), spot[1] + 22 * Math.cos(i / 2)];
          strokeTo(prev, q); prev = q; t.hand.put(q[0], q[1]); putBrush(q[0], q[1]);
          await UI.wait(30);
        }
        await t.say('paint2', 'point');
        await t.hand.moveTo(yellow[0], yellow[1], 700);
        t.hand.blink(true);
        await t.say('paint3');
        const yellowDone = () => (s.counts['노랑'] || 0) + (s.counts['주황'] || 0) >= MIN_CELLS / 2;
        await t.waitFor(yellowDone, async () => { t.hand.blink(false); await t.hand.tap(); t.hand.blink(true); });
        t.hand.blink(false);
        await t.hand.moveTo(spot[0] + 60, spot[1], 500);
        await t.say('paint4', 'think');
        const rub = async () => { for (let i = 0; i < 16 && !t.skipped; i++) { t.hand.put(spot[0] + 60 * Math.cos(i / 2), spot[1] + 25 * Math.sin(i / 2)); await UI.wait(40); } };
        await rub();
        await t.waitFor(() => (s.counts['주황'] || 0) >= MIN_CELLS, rub);
        if ((s.counts['주황'] || 0) >= MIN_CELLS) await t.say('paint5', 'happy');
      }).then(() => { if (L.alive()) L.later(() => startMission(nextMission()), 600); });
    }

    // ---------- 손가락 하나만 ----------
    function stagePt(e) {
      const r = app.stage.getBoundingClientRect();
      return [(e.clientX - r.left) * 1280 / r.width, (e.clientY - r.top) * 800 / r.height];
    }
    const inBox = (x, y, b, hRatio) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.w * hRatio;
    const onPaper = (x, y) => x >= CANVAS.x && x <= CANVAS.x + CANVAS.w && y >= CANVAS.y && y <= CANVAS.y + CANVAS.h;
    function wellAt(x, y) {
      const i = wellPos.findIndex(([wx, wy]) => Math.hypot(wx - x, wy - y) <= WELL_HIT);
      return i >= 0 && s.palette.includes(WELL_COLORS[i]) ? WELL_COLORS[i] : null;
    }
    let act = null;
    function touchAt(x, y, first) {
      const w = wellAt(x, y);
      if (w) { if (!s.brush || s.brush.name !== w) loadWell(w); return; }
      const sw = first ? swatchName(x, y) : null;
      if (sw) { TG.Sfx.play('pick'); L.say(sayName(sw), 'pc'); return; }
      if (inBox(x, y, CUP, 1) || inBox(x, y, RAG, 0.9)) { washBrush(); return; }
      if (onPaper(x, y)) {
        if (!s.brush) {
          if (first && !s.predicting && Date.now() - s.lastNoPaint > NO_PAINT_GAP) { s.lastNoPaint = Date.now(); app.elephant.anim('point', 1200); L.say(line('paint.noPaint')); }
          return;
        }
        strokeTo(act && act.last ? act.last : [x, y], [x, y]);
      }
    }
    function onDown(e) {
      if (act) return;
      const [x, y] = stagePt(e);
      act = { id: e.pointerId, last: null };
      putBrush(x, y);
      touchAt(x, y, true);
      act.last = [x, y];
    }
    function onMove(e) {
      const [x, y] = stagePt(e);
      if (!act) { if (e.pointerType === 'mouse') putBrush(x, y); return; }
      if (e.pointerId !== act.id) return;
      putBrush(x, y);
      touchAt(x, y, false);
      act.last = [x, y];
    }
    function onUp(e) { if (act && e.pointerId === act.id) act = null; }
    rootEl.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    TG.Tutor.replayButton(app, rootEl, () => runTutorial());
    if (TG.Tutor.shouldRun(app, 'paint')) runTutorial();
    else startMission(params.mission ? DATA.missions.find((m) => m.id === params.mission) : nextMission());

    return {
      town: 'paintTown',
      get state() { return s; },
      paintAt: (name, pts) => { setBrush(name); for (let i = 1; i < pts.length; i++) strokeTo(pts[i - 1], pts[i]); },
      repeat() { if (s.mission && s.mission.voiceIntro) L.say(s.mission.voiceIntro); },
      exit() {
        L.clear();
        rootEl.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      },
    };
  };
})(window);
