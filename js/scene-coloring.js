/*
 * 색칠 놀이: 그림 고르기 → 색 고르기 → 콕(칸 채우기) 또는 붓(칸 밖으로 안 나감) → [다 했어]를 누르면 앨범에 저장.
 * 밑그림 line_<id>.png 는 투명 바탕 + 검은 선. 선을 벽으로 보고 누른 자리의 칸을 찾음.
 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const line = (k) => UI.line(k);
  TG.Scenes = TG.Scenes || {};

  const PICTURES = ['elephant', 'fish', 'house', 'flower', 'car', 'butterfly', 'icecream', 'rocket', 'blank'];
  const COLORS = ['red', 'orange', 'yellow', 'lime', 'green', 'sky', 'blue', 'navy', 'purple', 'pink', 'brown', 'black'];
  const HEX = { red: '#E53935', orange: '#FB8C00', yellow: '#FDD835', lime: '#9CCC2C', green: '#2E9E44', sky: '#81D4FA',
    blue: '#1976D2', navy: '#0D3C8C', purple: '#9C27B0', pink: '#F48FB1', brown: '#7B4A2A', black: '#212121', erase: '#FFFFFF' };
  const W = 860, H = 620, AT = { x: 215, y: 130 };
  const BRUSH_W = 46;
  const WALL_ALPHA = 90;      // 이보다 진한 선은 벽
  const GROW = 3;             // 칸을 선 밑으로 넓혀 흰 틈이 안 보이게
  const ALBUM_KEY = 'tg_coloring_album', ALBUM_MAX = 6;

  function loadAlbum() {
    try { return JSON.parse(root.localStorage.getItem(ALBUM_KEY)) || []; } catch (e) { return []; }
  }
  /** 저장 공간이 모자라면 오래된 그림부터 버림. 저장했으면 true */
  function saveAlbum(list) {
    for (let n = Math.min(list.length, ALBUM_MAX); n > 0; n--) {
      try { root.localStorage.setItem(ALBUM_KEY, JSON.stringify(list.slice(0, n))); return true; } catch (e) { /* 줄여서 다시 */ }
    }
    return false;
  }

  /** (x,y)가 속한 칸. 벽을 눌렀으면 null. 결과는 선 밑으로 GROW 만큼 넓힘 */
  function regionAt(walls, x, y) {
    if (walls[y * W + x]) return null;
    const out = new Uint8Array(W * H);
    const stack = [y * W + x];
    out[y * W + x] = 1;
    while (stack.length) {
      const i = stack.pop(), cx = i % W;
      const near = [cx > 0 ? i - 1 : -1, cx < W - 1 ? i + 1 : -1, i - W, i + W];
      for (const j of near) {
        if (j < 0 || j >= W * H || out[j] || walls[j]) continue;
        out[j] = 1;
        stack.push(j);
      }
    }
    let cur = out;
    for (let g = 0; g < GROW; g++) {
      const next = cur.slice();
      for (let i = 0; i < W * H; i++) {
        if (cur[i]) continue;
        const cx = i % W;
        if ((cx > 0 && cur[i - 1]) || (cx < W - 1 && cur[i + 1]) || cur[i - W] || cur[i + W]) next[i] = 1;
      }
      cur = next;
    }
    return cur;
  }

  function maskCanvas(region) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const img = g.createImageData(W, H);
    for (let i = 0; i < W * H; i++) if (region[i]) img.data[i * 4 + 3] = 255;
    g.putImageData(img, 0, 0);
    return c;
  }

  TG.Scenes.coloring = (rootEl, p, app) => {
    const L = app.life();
    UI.background(rootEl, 'bg_desk.webp');
    UI.h('div', 'edge-calm desk', rootEl);
    const box = UI.h('div', 'coloring', rootEl);
    let board = null;
    let view = 'picker';   // picker | paint | album

    // ---------- 그림 고르기 ----------
    function picker() {
      view = 'picker';
      board = null;
      box.innerHTML = '';
      app.elephant.show(true);
      const grid = UI.h('div', 'pick-grid', box);
      PICTURES.forEach((id) => {
        const b = UI.h('button', 'pick-card', grid, { type: 'button', 'data-pic': id });
        if (id === 'blank') UI.sprite(b, 'tool_brush.webp', { position: 'relative', width: '55%' });
        else UI.sprite(b, 'line_' + id + '.png', { position: 'relative', width: '92%', height: '88%', objectFit: 'contain' });
        b.addEventListener('click', (e) => { e.stopPropagation(); TG.Sfx.play('tap'); open(id); });
      });
      const al = UI.h('button', 'pick-card album', grid, { type: 'button' });
      UI.sprite(al, 'album.webp', { position: 'relative', width: '70%' });
      al.addEventListener('click', (e) => { e.stopPropagation(); TG.Sfx.play('tap'); album(); });
      L.say(line('coloring.pick'));
    }

    function album() {
      view = 'album';
      box.innerHTML = '';
      const list = loadAlbum();
      const grid = UI.h('div', 'pick-grid album-grid', box);
      list.forEach((item) => { UI.h('img', 'album-shot', grid, { src: item.data, alt: '' }); });
      const close = UI.h('button', 'tool album-close', box, { type: 'button', 'aria-label': '닫기' });
      UI.sprite(close, 'icons/close.webp', { position: 'relative', width: '100%' });
      close.addEventListener('click', (e) => { e.stopPropagation(); TG.Sfx.play('tap'); picker(); });
      L.say(line(list.length ? 'coloring.album' : 'coloring.empty'));
    }

    // ---------- 칠하기 ----------
    function open(id) {
      view = 'paint';
      box.innerHTML = '';
      const paper = UI.h('div', 'color-paper', box);
      Object.assign(paper.style, { left: AT.x + 'px', top: AT.y + 'px', width: W + 'px', height: H + 'px' });
      const canvas = UI.h('canvas', '', paper, { width: W, height: H });
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, W, H);
      const temp = document.createElement('canvas');
      temp.width = W; temp.height = H;
      const tctx = temp.getContext('2d');
      const b = board = { id, color: 'red', mode: id === 'blank' ? 'brush' : 'fill', walls: new Uint8Array(W * H), lines: null, stroke: null, painted: false };

      if (id !== 'blank') {
        const img = new Image();
        img.onload = () => {
          if (board !== b) return;
          const c = document.createElement('canvas');
          c.width = W; c.height = H;
          const g = c.getContext('2d');
          const k = Math.min((W - 40) / img.width, (H - 40) / img.height);
          g.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
          const d = g.getImageData(0, 0, W, H).data;
          for (let i = 0; i < W * H; i++) b.walls[i] = d[i * 4 + 3] > WALL_ALPHA ? 1 : 0;
          b.lines = c;
          c.className = 'color-lines';
          paper.appendChild(c);
        };
        img.src = (root.LINE_ART || {})[id] || 'assets/line_' + id + '.png';
      }

      const point = (e) => {
        const r = canvas.getBoundingClientRect();
        const clamp = (v, max) => Math.max(0, Math.min(max - 1, Math.round(v)));
        return [clamp((e.clientX - r.left) * (W / r.width), W), clamp((e.clientY - r.top) * (H / r.height), H)];
      };
      /** 붓 한 구간: 임시 판에 긋고, 시작한 칸 모양으로 오려서 종이에 올림 */
      function segment(from, to) {
        tctx.globalCompositeOperation = 'source-over';
        tctx.clearRect(0, 0, W, H);
        tctx.strokeStyle = HEX[b.color];
        tctx.lineWidth = BRUSH_W;
        tctx.lineCap = tctx.lineJoin = 'round';
        tctx.beginPath();
        tctx.moveTo(from[0], from[1]);
        tctx.lineTo(to[0] + 0.01, to[1]);
        tctx.stroke();
        if (b.stroke.mask) {
          tctx.globalCompositeOperation = 'destination-in';
          tctx.drawImage(b.stroke.mask, 0, 0);
        }
        ctx.drawImage(temp, 0, 0);
      }
      canvas.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (b.stroke || (id !== 'blank' && !b.lines)) return;
        const at = point(e);
        const region = regionAt(b.walls, at[0], at[1]);
        if (!region) return;                       // 선을 누름
        b.painted = true;
        if (b.mode === 'fill') {
          tctx.globalCompositeOperation = 'source-over';
          tctx.clearRect(0, 0, W, H);
          tctx.fillStyle = HEX[b.color];
          tctx.fillRect(0, 0, W, H);
          tctx.globalCompositeOperation = 'destination-in';
          tctx.drawImage(maskCanvas(region), 0, 0);
          ctx.drawImage(temp, 0, 0);
          TG.Sfx.play('snap');
          return;
        }
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 일부 브라우저 */ }
        b.stroke = { id: e.pointerId, last: at, mask: id === 'blank' ? null : maskCanvas(region) };
        segment(at, at);
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!b.stroke || e.pointerId !== b.stroke.id) return;
        const at = point(e);
        segment(b.stroke.last, at);
        b.stroke.last = at;
      });
      const end = (e) => { if (b.stroke && e.pointerId === b.stroke.id) b.stroke = null; };
      canvas.addEventListener('pointerup', end);
      canvas.addEventListener('pointercancel', end);

      // 색 고르기(오른쪽)
      const palette = UI.h('div', 'color-wells', box);
      const wells = {};
      const tools = UI.h('div', 'color-tools', box);
      const modeBtn = {};
      function mark() {
        for (const k in wells) wells[k].classList.toggle('on', k === b.color);
        for (const k in modeBtn) modeBtn[k].classList.toggle('on', k === 'erase' ? b.color === 'erase' : k === b.mode && b.color !== 'erase');
      }
      COLORS.forEach((c) => {
        const w = UI.h('button', 'well', palette, { type: 'button', 'data-color': c, 'aria-label': c });
        w.style.background = HEX[c];
        w.addEventListener('click', (e) => { e.stopPropagation(); b.color = c; mark(); TG.Sfx.play('pick'); L.say(line('colorNames.' + c)); });
        wells[c] = w;
      });
      function tool(key, file, say, onTap) {
        const t = UI.h('button', 'tool', tools, { type: 'button', 'data-tool': key });
        UI.sprite(t, file, { position: 'relative', width: '100%', height: '100%', objectFit: 'contain' });
        t.addEventListener('click', (e) => { e.stopPropagation(); TG.Sfx.play('tap'); onTap(); mark(); if (say) L.say(line('coloring.' + say)); });
        return t;
      }
      const unErase = () => { if (b.color === 'erase') b.color = 'red'; };
      modeBtn.fill = tool('fill', 'tool_fill.webp', 'fill', () => { b.mode = 'fill'; unErase(); });
      modeBtn.brush = tool('brush', 'tool_brush.webp', 'brush', () => { b.mode = 'brush'; unErase(); });
      modeBtn.erase = tool('erase', 'tool_erase.webp', 'erase', () => { b.color = 'erase'; });
      tool('clear', 'icon_replay.webp', 'clear', () => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); b.painted = false; });
      tool('done', 'icons/check.webp', null, done);
      mark();

      async function done() {
        if (b.finished) return;
        if (!b.painted) { picker(); return; }
        b.finished = true;
        const shot = document.createElement('canvas');
        shot.width = W / 2; shot.height = H / 2;
        const g = shot.getContext('2d');
        g.drawImage(canvas, 0, 0, W / 2, H / 2);
        if (b.lines) g.drawImage(b.lines, 0, 0, W / 2, H / 2);
        const ok = saveAlbum([{ id, data: shot.toDataURL('image/jpeg', 0.75) }].concat(loadAlbum()).slice(0, ALBUM_MAX));
        app.elephant.cheer();
        await Promise.all([L.say(line(ok ? 'coloring.saved' : 'coloring.nice')), UI.starBurst(app, [AT.x + W / 2, AT.y + H / 2])]);
        if (!L.alive() || board !== b || app.problemDone()) return;
        picker();
      }
      L.say(line('coloring.start'));
    }

    if (app.debug && p.pic) open(p.pic); else if (app.debug && app.params.get('pic')) open(app.params.get('pic')); else picker();
    return {
      town: 'paintTown',
      // [뒤로]: 칠하기·앨범에서는 그림 고르기로, 그림 고르기에서는 마을로
      back() { if (view === 'picker') return false; picker(); return true; },
      repeat() { L.say(line(board ? 'coloring.start' : 'coloring.pick')); },
    };
  };
})(window);
