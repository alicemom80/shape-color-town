/* 괴물 식당: 색(하) / 색+모양(중) / 색+모양+수(상). 젤리는 칠교와 따로인 식당 전용 조각(1.5배) */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const C = TG.TangramCore;
  const T = TG.Tangram;
  const P = TG.Colors.PALETTE;
  TG.Scenes = TG.Scenes || {};

  const SHAPE = { '세모': { type: 'S', rot: 0 }, '네모': { type: 'Q', rot: 45 }, '기울어진 네모': { type: 'P', rot: 0 } };
  const MON = {
    mong: { idle: 'mongle_idle.webp', eat: 'mongle_eat.webp', hello: '배고파~', w: 330, cheeks: [[0.2, 0.5], [0.8, 0.5]] },
    ppul: { idle: 'ppul_idle.webp', eat: 'ppul_eat.webp', hello: '뭐 맛있는 거 없나?', w: 270, cheeks: [[0.22, 0.4], [0.78, 0.4]] },
    wagl: { idle: 'wagle_idle.webp', eat: 'wagle_eat.webp', hello: '와글와글, 많이 줘!', w: 330, cheeks: [[0.17, 0.5], [0.83, 0.5]] },
  };
  const LEVEL_MON = { '하': 'mong', '중': 'ppul', '상': 'wagl' };
  const PAINT_MIX = { '주황': ['빨강', '노랑'], '보라': ['빨강', '파랑'], '초록': ['노랑', '파랑'] };
  const COUNT_WORD = ['하나!', '둘!', '셋!', '넷!', '다섯!'];
  const MOUTH = { x: 300, y: 330, w: 380, h: 420 };      // 괴물 자리(px)
  const TRAY = { x0: 900, y0: 150, x1: 1256, y1: 690 };

  // 기획서 5-2 표(쟁반: [색, 모양, 개수])
  const ORDERS = [
    { lv: '하', text: '빨강 줘!', color: '빨강', tray: [['빨강', '세모'], ['노랑', '세모'], ['파랑', '세모']] },
    { lv: '하', text: '노랑 먹고 싶어!', color: '노랑', tray: [['빨강', '네모'], ['노랑', '네모'], ['파랑', '네모']] },
    { lv: '하', text: '파랑 주세요!', color: '파랑', tray: [['노랑', '세모'], ['파랑', '네모'], ['빨강', '기울어진 네모']] },
    { lv: '하', text: '초록 냠냠!', color: '초록', later: true, tray: [['초록', '세모'], ['파랑', '세모'], ['노랑', '세모'], ['빨강', '네모']] },
    { lv: '하', text: '분홍 줘!', color: '분홍', later: true, tray: [['빨강', '세모'], ['분홍', '세모'], ['초록', '네모'], ['노랑', '네모'], ['파랑', '세모']] },
    { lv: '중', text: '빨간 세모 줘!', color: '빨강', shape: '세모', tray: [['빨강', '세모'], ['빨강', '네모'], ['파랑', '세모'], ['노랑', '기울어진 네모'], ['초록', '세모'], ['분홍', '네모']] },
    { lv: '중', text: '노란 네모 먹을래!', color: '노랑', shape: '네모', tray: [['노랑', '세모'], ['노랑', '네모'], ['초록', '네모'], ['빨강', '네모'], ['노랑', '기울어진 네모'], ['보라', '세모']] },
    { lv: '중', text: '파란 기울어진 네모!', color: '파랑', shape: '기울어진 네모', tray: [['파랑', '기울어진 네모'], ['파랑', '네모'], ['분홍', '기울어진 네모'], ['파랑', '세모'], ['노랑', '네모'], ['주황', '세모']] },
    { lv: '중', text: '보라 세모 주세요!', color: '보라', shape: '세모', tray: [['보라', '네모'], ['보라', '세모'], ['분홍', '세모'], ['파랑', '세모'], ['보라', '기울어진 네모'], ['초록', '네모']] },
    { lv: '중', text: '주황 네모 줘!', color: '주황', shape: '네모', tray: [['주황', '네모'], ['주황', '세모'], ['빨강', '네모'], ['노랑', '네모'], ['분홍', '기울어진 네모'], ['초록', '세모']] },
    { lv: '상', text: '초록 네모 두 개!', color: '초록', shape: '네모', count: 2, tray: [['초록', '네모', 2], ['초록', '세모'], ['파랑', '네모'], ['노랑', '네모'], ['초록', '기울어진 네모'], ['빨강', '세모'], ['보라', '네모']] },
    { lv: '상', text: '빨간 세모 세 개!', color: '빨강', shape: '세모', count: 3, tray: [['빨강', '세모', 3], ['빨강', '네모'], ['분홍', '세모', 2], ['주황', '세모'], ['파랑', '기울어진 네모']] },
    { lv: '상', text: '파란 기울어진 네모 하나!', color: '파랑', shape: '기울어진 네모', count: 1, tray: [['파랑', '기울어진 네모'], ['파랑', '네모', 2], ['분홍', '기울어진 네모'], ['파랑', '세모'], ['보라', '기울어진 네모'], ['노랑', '세모'], ['초록', '네모']] },
    { lv: '상', text: '노란 세모 네 개!', color: '노랑', shape: '세모', count: 4, later: true, tray: [['노랑', '세모', 4], ['노랑', '네모', 2], ['주황', '세모'], ['초록', '세모'], ['빨강', '기울어진 네모']] },
    { lv: '상', text: '주황 세모 두 개!', color: '주황', shape: '세모', count: 2, paint: true, tray: [['빨강', '세모', 2], ['노랑', '세모', 2], ['파랑', '네모'], ['초록', '기울어진 네모']] },
    { lv: '상', text: '보라 네모 하나!', color: '보라', shape: '네모', count: 1, paint: true, tray: [['빨강', '네모'], ['파랑', '네모'], ['분홍', '네모'], ['노랑', '세모']] },
  ];

  function roundOrders(level, round) {
    const all = ORDERS.filter((o) => o.lv === level);
    if (level === '하') {
      const pool = round === 0 ? all.filter((o) => !o.later) : all;
      return shuffle(pool).slice(0, 3);
    }
    if (level === '상') {
      const normal = shuffle(all.filter((o) => !o.paint && (round > 0 || !o.later))).slice(0, 2);
      const paint = shuffle(all.filter((o) => o.paint))[0];
      return normal.concat([paint]);
    }
    return shuffle(all).slice(0, 3);
  }
  function shuffle(a) { return a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); }

  TG.Scenes.restaurant = (rootEl, params, app) => {
    const L = app.life();
    UI.background(rootEl, 'bg_restaurant.webp');
    const st = TG.Store.load();
    const place = st.places.restaurant;
    const level = params.level || place.level;
    const resume = TG.restaurantSession && params.fromWorkshop === '1' ? TG.restaurantSession : null;
    let orders = resume ? resume.orders : roundOrders(level, place.round || 0);
    let idx = resume ? resume.idx : 0;
    if (params.order) { const o = ORDERS[Number(params.order) - 1]; if (o) orders = [o]; }
    TG.restaurantSession = null;

    const monBox = UI.h('div', '', rootEl);
    Object.assign(monBox.style, { position: 'absolute', left: MOUTH.x + 'px', top: MOUTH.y + 'px', width: MOUTH.w + 'px', height: MOUTH.h + 'px',
      transition: 'transform .7s ease', transform: 'translateX(-700px)' });
    const bubble = UI.h('div', 'bubble', rootEl);
    Object.assign(bubble.style, { left: '600px', top: '150px', width: '230px', height: '150px', display: 'none' });
    const svg = UI.svgLayer(rootEl);
    T.svgEl('rect', { x: TRAY.x0 - 10, y: TRAY.y0 - 14, width: TRAY.x1 - TRAY.x0 + 20, height: TRAY.y1 - TRAY.y0 + 28, rx: 34,
      fill: 'rgba(255,248,230,.85)', stroke: '#e7d3a8', 'stroke-width': 5 }, svg);
    const layer = T.svgEl('g', {}, svg);
    const potBtn = UI.button(rootEl, 'hidden', 'pot', () => goWorkshop(), { left: '1030px', top: '694px' });

    let cur = null;
    let board = null;

    function monsterImg(kind) {
      monBox.innerHTML = '';
      const m = MON[cur.mon];
      const img = UI.sprite(monBox, kind === 'eat' ? m.eat : m.idle, { left: (MOUTH.w - m.w) / 2 + 'px', bottom: 0, width: m.w + 'px' });
      img.style.top = 'auto';
      cur.cheekEls = m.cheeks.map(([cx, cy]) => {
        const c = UI.h('div', '', monBox);
        Object.assign(c.style, { position: 'absolute', width: '58px', height: '38px', borderRadius: '50%',
          left: (MOUTH.w - m.w) / 2 + m.w * cx - 29 + 'px', top: MOUTH.h - m.w * 1.12 + m.w * 1.12 * cy - 19 + 'px',
          background: cur.cheek || 'transparent', opacity: 0.55, filter: 'blur(3px)', pointerEvents: 'none' });
        return c;
      });
    }

    function drawBubble(o) {
      bubble.style.display = 'flex';
      const hex = P[o.color];
      let inner = '';
      if (!o.shape) {
        inner = `<svg viewBox="0 0 100 100" width="100" height="100"><path d="M50 8 C50 8 18 46 18 64 a32 32 0 0 0 64 0 C82 46 50 8 50 8Z" fill="${hex}" stroke="${T.darker(hex, 0.7)}" stroke-width="4"/><ellipse cx="38" cy="56" rx="8" ry="12" fill="#fff" opacity=".45"/></svg>`;
      } else {
        const sp = SHAPE[o.shape];
        const v = C.verticesAt(sp.type, sp.rot, false, 50, 52).map(([x, y]) => [50 + (x - 50) * 30, 52 + (y - 52) * 30]);
        inner = `<svg viewBox="0 0 100 100" width="100" height="100"><path d="${T.roundedPath(v, 4)}" fill="${hex}" stroke="${T.darker(hex, 0.7)}" stroke-width="3"/></svg>`;
        if (o.count) {
          inner += '<div style="display:flex;flex-direction:column;gap:8px">';
          for (let i = 0; i < o.count; i++) inner += `<span class="dot" style="width:22px;height:22px;border-radius:50%;background:${i < (cur.got || 0) ? '#bbb' : '#444'};display:block"></span>`;
          inner += '</div>';
        }
      }
      bubble.innerHTML = inner;
      bubble.style.width = o.count ? '260px' : '200px';
    }

    function buildTray(o, extra) {
      if (board) board.destroy();
      board = new TG.TangramBoard(svg, layer, { origin: [0, 0], unit: 96, onPress, onTap: () => {}, onDrop });
      const items = [];
      o.tray.forEach(([color, shape, n]) => { for (let i = 0; i < (n || 1); i++) items.push({ color, shape }); });
      (extra || []).forEach((x) => items.push(x));
      const list = app.debug ? items : shuffle(items);
      const cols = 2, cw = (TRAY.x1 - TRAY.x0) / cols, rows = Math.ceil(list.length / cols);
      const rh = Math.min(140, (TRAY.y1 - TRAY.y0) / Math.max(3, rows));
      list.forEach((it, i) => {
        const sp = SHAPE[it.shape];
        const px = TRAY.x0 + cw * (i % cols) + cw / 2, py = TRAY.y0 + rh * Math.floor(i / cols) + rh / 2 + 10;
        board.addPiece({ id: 'j' + i, type: sp.type, rot: sp.rot, hex: P[it.color], colorName: it.color, shape: it.shape,
          cx: px / 96, cy: py / 96, scale: 0.5, state: 'tray' });
      });
    }

    function onPress(p) {
      TG.Sfx.play('pick');
      // 물감 주문: 쟁반 젤리를 3개 이상 눌러 봤으면 바로 공방 안내
      if (cur && paintNeeded()) {
        cur.pressed = cur.pressed || new Set();
        cur.pressed.add(p.id);
        if (cur.pressed.size >= 3) guidePaint();
      }
      const name = TG.Colors.adj(p.colorName) + ' ' + p.shape;
      const now = Date.now();
      if (!board.lastSpoken[p.id] || now - board.lastSpoken[p.id] > 3000) { board.lastSpoken[p.id] = now; L.say(name, 'pc'); }
    }

    function inMouth(p) {
      const [x, y] = [p.cx * 96, p.cy * 96];
      return x > MOUTH.x - 30 && x < MOUTH.x + MOUTH.w + 30 && y > MOUTH.y - 80 && y < MOUTH.y + MOUTH.h;
    }

    async function onDrop(p) {
      if (!cur || cur.busy || !inMouth(p)) { TG.Sfx.play('drop'); return board.bounceHome(p); }
      const o = cur.order;
      const colorOk = p.colorName === o.color;
      const shapeOk = !o.shape || p.shape === o.shape;
      if (colorOk && shapeOk) return feed(p);
      TG.Sfx.play('boing');
      monBox.classList.remove('shake'); void monBox.offsetWidth; monBox.classList.add('shake');
      board.bounceHome(p);
      if (paintNeeded()) {
        // 물감으로 만들어야 하는 색: 틀림·헷갈림으로 세지 않고 바로 공방으로 안내
        await L.say('음… ' + TG.Colors.iGa(o.color) + ' 아니야~', cur.mon);
        const mixOf = PAINT_MIX[o.color];
        if (mixOf && mixOf.includes(p.colorName)) await L.say(mixOf[0] + '이랑 ' + mixOf[1] + '을 섞으면?');
        return guidePaint();
      }
      if (!colorOk) TG.Store.addLog({ place: 'restaurant', confusion: o.color + '-' + p.colorName });
      cur.misses++;
      cur.maxHint = Math.max(cur.maxHint, Math.min(3, cur.misses));
      // 힌트 1단계: 준 것 이름을 말함(색이 맞으면 모양이 다르다고)
      await L.say(colorOk ? '음… 모양이 달라!' : '이건 ' + TG.Colors.iya(p.colorName) + '~', cur.mon);
      if (cur.misses === 2) glowRight();
      if (cur.misses >= 3) helpFeed();
    }

    // 쟁반에 그 색이 없어서 물감 공방에서 만들어 와야 하는 주문인지
    function paintNeeded() {
      return cur && cur.order.paint && !board.pieces.some((q) => q.colorName === cur.order.color);
    }
    async function guidePaint() {
      if (!cur || cur.guided) return;
      cur.guided = true;
      clearTimeout(cur.paintTimer);
      potBtn.classList.remove('hidden');
      potBtn.classList.add('glow');
      await L.say('없네! 물감 공방 갈까?');
    }

    function rightPieces() {
      const o = cur.order;
      return board.pieces.filter((q) => q.state === 'tray' && q.colorName === o.color && (!o.shape || q.shape === o.shape));
    }
    function glowRight() {
      const q = rightPieces()[0];
      if (!q) return;
      q.g.classList.add('pulse');
      q.g.style.filter = 'drop-shadow(0 0 14px #fff59d) drop-shadow(0 0 6px #fff59d)';
      setTimeout(() => { q.g.classList.remove('pulse'); q.g.style.filter = ''; }, 6000);
    }
    async function helpFeed() {
      const q = rightPieces()[0];
      if (!q) return;
      await L.say('같이 해 보자!');
      app.elephant.anim('point', 1000);
      await board.moveTo(q, { cx: (MOUTH.x + MOUTH.w + 40) / 96, cy: (MOUTH.y + 120) / 96, scale: 1 }, 0.6, 'inOut');
      q.state = 'board';
      board.setHome(q, { cx: q.cx, cy: q.cy, scale: 1 });
    }

    async function feed(p) {
      cur.busy = true;
      const o = cur.order;
      p.movable = false;
      TG.Sfx.play('yum');
      await board.moveTo(p, { cx: (MOUTH.x + MOUTH.w / 2) / 96, cy: (MOUTH.y + MOUTH.h * 0.45) / 96, scale: 0.2 }, 0.3);
      board.removePiece(p);
      monsterImg('eat');
      cur.cheek = P[o.color];
      cur.cheekEls.forEach((c) => { c.style.background = cur.cheek; });
      cur.got = (cur.got || 0) + 1;
      if (o.count) { drawBubble(o); await L.say(COUNT_WORD[cur.got - 1] || '냠냠!', cur.mon); } else await L.say('냠냠!', cur.mon);
      monsterImg('idle');
      cur.busy = false;
      if (!L.alive()) return;
      if (o.count && cur.got < o.count) { L.say('하나 더!', cur.mon); return; }
      await finishCustomer();
    }

    async function finishCustomer() {
      cur.busy = true;
      const result = TG.Rules.resultOf(cur.maxHint, { misses: cur.misses, level });
      await L.say('잘 먹었습니다!', cur.mon);
      if (!L.alive()) return;
      TG.Store.addLog({ place: 'restaurant', id: cur.order.text, result, hints: cur.maxHint, level });
      TG.Store.update((s) => {
        const r0 = s.places.restaurant;
        if (r0.level !== level || params.order) return;
        const r = TG.Rules.record(r0, { result, id: cur.order.text });
        s.places.restaurant = Object.assign(r.state, { round: r0.round, maxCount: r0.maxCount, confusions: r0.confusions });
      });
      bubble.style.display = 'none';
      await app.jar.fly([MOUTH.x + MOUTH.w / 2, MOUTH.y + 100], app.stage);
      if (!L.alive()) return;
      monBox.style.transform = 'translateX(-700px)';
      await UI.wait(700);
      if (!L.alive()) return;
      idx++;
      if (app.problemDone()) return;
      if (idx >= orders.length) {
        TG.Store.update((s) => { s.places.restaurant.round = (s.places.restaurant.round || 0) + 1; });
        return L.go('map');
      }
      nextCustomer();
    }

    async function nextCustomer(extra) {
      if (!L.alive()) return;
      const o = orders[idx];
      cur = { order: o, mon: LEVEL_MON[o.lv], misses: 0, maxHint: 0, got: 0, busy: true };
      potBtn.classList.add('hidden');
      buildTray(o, extra);
      monsterImg('idle');
      await UI.wait(50);
      monBox.style.transform = 'translateX(0)';
      await UI.wait(700);
      if (!extra) await L.say(MON[cur.mon].hello, cur.mon);
      drawBubble(o);
      cur.busy = false;
      if (extra) { await L.say('기다렸어! 냠냠!', cur.mon); return; }
      await L.say(o.text, cur.mon);
      if (o.paint) {
        // 아무것도 안 하면 15초 뒤 안내
        cur.paintTimer = L.later(() => { if (cur && cur.order === o && !cur.got) guidePaint(); }, app.debug && params.fast ? 300 : 15000);
      }
    }

    function goWorkshop() {
      TG.restaurantSession = { orders, idx, order: cur.order };
      L.go('workshop', { orderColor: cur.order.color, orderShape: cur.order.shape, orderCount: String(cur.order.count || 1), from: 'restaurant' });
    }

    if (resume) {
      const o = orders[idx];
      const n = o.count || 1;
      nextCustomer(Array.from({ length: n }, () => ({ color: o.color, shape: o.shape })));
    } else nextCustomer();

    return {
      exit() { L.clear(); if (board) board.destroy(); if (cur) clearTimeout(cur.paintTimer); },
      repeat() { if (cur) L.say(cur.order.text, cur.mon); },
      get board() { return board; },
      get customer() { return cur; },
    };
  };
})(window);
