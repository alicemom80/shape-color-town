/*
 * 자유 도형 놀이: 만들 것(집·구름·나무… 또는 마음대로)을 그림에서 고르면, 오른쪽 도형을 끌어다 놀이판에 만듦. 정답 없음.
 * 끌기 = 옮기기, 톡 = 45도 돌리기, 놀이판 밖에 놓기 = 치우기. 도형은 몇 번이든 꺼낼 수 있음.
 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const NS = 'http://www.w3.org/2000/svg';
  const line = (k) => UI.line(k);
  TG.Scenes = TG.Scenes || {};

  // 주제마다 예시 그림(assets/make_<주제>.webp)을 그대로 만들 수 있는 조각: [모양, 색, 놀이판에서의 크기(긴 쪽 px), 돌림 각도]
  // 그림 파일: assets/jelly/<모양>_<색>.webp
  const SETS = {
    house: [['rect', 'brown', 124, 90], ['square', 'yellow', 224], ['triangle', 'red', 264], ['square', 'sky', 88],
      ['door', 'green', 128]],
    cloud: [['cloud', 'sky', 350]],
    tree: [['rect', 'brown', 210, 90], ['cloud', 'green', 320]],
    car: [['semicircle', 'red', 236], ['rect', 'red', 340], ['righttri', 'sky', 84, 270], ['righttri', 'sky', 84],
      ['circle', 'black', 100], ['circle', 'gray', 40], ['circle', 'yellow', 40]],
    snowman: [['stick', 'brown', 116, 45], ['stick', 'brown', 116, 135], ['circle', 'white', 190], ['square', 'black', 72],
      ['stick', 'black', 124], ['stick', 'red', 68], ['circle', 'black', 22], ['triangle', 'orange', 44, 90]],
    plane: [['triangle', 'red', 164, 45], ['triangle', 'red', 164, 135], ['triangle', 'red', 100, 45], ['ellipse', 'blue', 330],
      ['semicircle', 'yellow', 88, 270], ['circle', 'sky', 44]],
    train: [['circle', 'sky', 52], ['square', 'green', 180], ['rect', 'red', 184], ['square', 'sky', 100],
      ['rect', 'yellow', 176], ['square', 'blue', 64], ['stick', 'blue', 80], ['circle', 'black', 108],
      ['circle', 'gray', 40]],
    boat: [['stick', 'brown', 300, 90], ['righttri', 'red', 160, 270], ['righttri', 'blue', 160], ['trapezoid', 'brown', 260, 180]],
    umbrella: [['hook', 'purple', 190], ['canopyl', 'red', 160], ['canopyr', 'green', 160], ['canopym', 'yellow', 180],
      ['circle', 'blue', 36]],
    icecream: [['triangle', 'brown', 200, 180], ['circle', 'blue', 120], ['circle', 'yellow', 120], ['circle', 'pink', 136]],
    flower: [['stick', 'green', 200, 90], ['leaf', 'green', 104, 45], ['leaf', 'green', 104, 135], ['circle', 'pink', 92],
      ['circle', 'yellow', 84]],
    fish: [['semicircle', 'blue', 128], ['semicircle', 'blue', 128, 180], ['heart', 'red', 144, 90], ['ellipse', 'yellow', 260],
      ['circle', 'black', 32]],
    rabbit: [['ellipse', 'pink', 192, 70], ['ellipse', 'pink', 192, 110], ['circle', 'pink', 280], ['circle', 'black', 36],
      ['ellipse', 'brown', 48], ['stick', 'brown', 84], ['arch', 'brown', 64, 180]],
    cake: [['rect', 'blue', 100, 90], ['rect', 'red', 100, 90], ['rect', 'green', 100, 90], ['drop', 'orange', 60],
      ['rect', 'brown', 304], ['icing', 'pink', 312]],
    bus: [['rect', 'yellow', 336], ['square', 'sky', 72], ['circle', 'black', 88], ['circle', 'gray', 36],
      ['circle', 'red', 36]],
    crown: [['crown', 'yellow', 290], ['circle', 'red', 54], ['diamond', 'purple', 96]],
    rainbow: [['arch', 'red', 344], ['arch', 'yellow', 276], ['arch', 'green', 208], ['arch', 'blue', 144]],
  };
  const TOPICS = Object.keys(SETS);
  // 마음대로 만들기: 모양 골고루 21개
  const FREE_SET = [['circle', 'red', 130], ['square', 'orange', 130], ['rect', 'yellow', 220], ['triangle', 'green', 150],
    ['righttri', 'sky', 140], ['semicircle', 'blue', 180], ['trapezoid', 'purple', 170], ['ellipse', 'pink', 190],
    ['star', 'yellow', 110], ['heart', 'red', 110], ['circle', 'white', 100], ['circle', 'black', 45],
    ['stick', 'brown', 220], ['hook', 'purple', 200], ['arch', 'orange', 240], ['drop', 'blue', 80],
    ['leaf', 'lime', 130], ['wave', 'sky', 220], ['cloud', 'white', 220], ['crown', 'yellow', 190], ['diamond', 'purple', 100]];
  // 길쭉한 모양의 [가로, 세로] 비율(긴 쪽 = 1). 없으면 정사각형 자리를 씀
  const SLIM = { stick: [1, 0.1], hook: [0.56, 1], arch: [1, 0.55], drop: [0.75, 1], leaf: [1, 0.59], wave: [1, 0.22],
    cloud: [1, 0.62], door: [0.73, 1], icing: [1, 0.54], crown: [1, 0.73], diamond: [0.69, 1], canopyl: [0.74, 1], canopym: [0.87, 1], canopyr: [0.73, 1] };
  const TOUCH = 56;                        // 얇은 도형도 손가락으로 잡히는 최소 두께
  // 그림(놀이판·보관함·표지판) 자리와, 그 안에서 도형을 놓는 자리
  const FRAME = { x: 140, y: 190, w: 850, h: 509 };
  const BOARD = { x: 172, y: 222, w: 786, h: 445 };
  const TRAY_IMG = { x: 1003, y: 150, w: 266, h: 548 };
  const TRAY = { x: 1033, y: 182, w: 206, h: 484 };
  const SIGN = { x: 305, y: 98, w: 520, h: 84 };
  const TRAY_COUNT = 12;                   // 주제 보관함: 필요한 조각 + 다른 조각을 섞어 이만큼
  const TAP_MOVE = 10;
  const TURN = 45;
  const NEXT_MS = 1200;

  const mixUp = (a) => a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  const thumbOf = (size, cell) => Math.max(cell * 0.45, Math.min(cell * 0.9, (size * 0.28 + 32) * cell / 105));   // 보관함에서의 크기

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  TG.Scenes.freeplay = (rootEl, p, app) => {
    const L = app.life();
    UI.background(rootEl, 'bg_picnic.webp');
    UI.h('div', 'edge-calm soft', rootEl);
    const box = (r) => ({ left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
    const picks = UI.h('div', 'free-pick', rootEl);       // 고르는 화면
    const play = UI.h('div', 'free-build', rootEl);       // 만드는 화면
    UI.sprite(play, 'free_frame.webp', box(FRAME)).classList.add('soft-shadow');
    UI.sprite(play, 'free_tray.webp', box(TRAY_IMG)).classList.add('soft-shadow');
    UI.sprite(play, 'free_sign.webp', box(SIGN)).classList.add('soft-shadow');
    const svg = UI.svgLayer(play);
    const trayLayer = el('g', {}, svg);
    const boardLayer = el('g', {}, svg);
    const banner = UI.h('button', 'free-topic', play, { type: 'button' });
    Object.assign(banner.style, box(SIGN));
    const tools = UI.h('div', 'color-tools free-tools', play);
    app.elephant.place({ left: -12, bottom: 0, scale: 0.23 });

    let topic = null, supply = [], busy = false, act = null;   // topic 이 null 이면 고르는 화면

    function shapeGroup(item, size, parent) {
      const g = el('g', { class: 'free-piece' }, parent);
      const [rw, rh] = SLIM[item.shape] || [1, 1];
      const w = size * rw, h = size * rh, tw = Math.max(w, TOUCH), th = Math.max(h, TOUCH);
      if (SLIM[item.shape]) el('rect', { x: -tw / 2, y: -th / 2, width: tw, height: th, fill: 'transparent' }, g);
      el('image', { href: `assets/jelly/${item.shape}_${item.color}.webp`, x: -w / 2, y: -h / 2, width: w, height: h }, g);
      return g;
    }
    const place = (pc) => pc.g.setAttribute('transform', `translate(${pc.x.toFixed(1)} ${pc.y.toFixed(1)}) rotate(${pc.angle})`);

    /** 주제에 필요한 조각에, 필요 없는 조각(모양·색이 다른 것)을 새로 뽑아 더함 */
    function withOthers(need) {
      const others = FREE_SET.filter((f) => !need.some((n) => n[0] === f[0] && n[1] === f[1]));
      return need.concat(mixUp(others).slice(0, Math.max(0, TRAY_COUNT - need.length)));
    }

    /** 이번에 쓸 도형을 섞어서 보관함에 놓음. 8개까지는 두 줄, 더 많으면 세 줄 */
    function deal() {
      trayLayer.innerHTML = '';
      const set = topic === 'free' ? FREE_SET : withOthers(SETS[topic]);
      const cols = set.length > 8 ? 3 : 2, rows = Math.ceil(set.length / cols);
      const cw = TRAY.w / cols, ch = TRAY.h / rows, cell = Math.min(cw, ch);
      supply = mixUp(set).map(([shape, color, size, angle], i) => {
        const item = { shape, color, size, angle: angle || 0 };
        const x = TRAY.x + cw * (i % cols + 0.5), y = TRAY.y + ch * (Math.floor(i / cols) + 0.5);
        const g = el('g', { 'data-tray': i, transform: `translate(${x} ${y})`, style: 'cursor:pointer' }, trayLayer);
        el('rect', { x: -cw / 2, y: -ch / 2, width: cw, height: ch, fill: 'transparent' }, g);
        shapeGroup(item, thumbOf(size, cell), g).setAttribute('transform', `rotate(${item.angle})`);
        return item;
      });
    }

    function picker() {
      topic = null;
      busy = false;
      act = null;
      boardLayer.innerHTML = '';
      play.hidden = true;
      picks.hidden = false;
      L.say(line('freeplay.pick'));
    }
    function build(id) {
      topic = id;
      picks.hidden = true;
      play.hidden = false;
      boardLayer.innerHTML = '';
      deal();
      banner.textContent = line('freeplay.' + id);
      L.say(line('freeplay.' + id));
    }
    TOPICS.concat('free').forEach((id) => {
      const b = UI.h('button', 'pick-card', picks, { type: 'button', 'data-topic': id });
      UI.sprite(b, 'make_' + id + '.webp', { position: 'relative', width: '100%', height: '100%', objectFit: 'contain' });
      b.addEventListener('click', (e) => { e.stopPropagation(); TG.Sfx.play('tap'); build(id); });
    });
    banner.addEventListener('click', (e) => { e.stopPropagation(); L.say(line('freeplay.' + topic)); });

    function tool(key, file, onTap) {
      const t = UI.h('button', 'tool', tools, { type: 'button', 'data-tool': key });
      UI.sprite(t, file, { position: 'relative', width: '100%', height: '100%', objectFit: 'contain' });
      t.addEventListener('click', (e) => { e.stopPropagation(); TG.Sfx.play('tap'); onTap(); });
    }
    // 되돌리기: 맨 마지막에 만진 도형 하나만 치움
    tool('undo', 'icon_replay.webp', () => { if (busy || !boardLayer.lastElementChild) return; boardLayer.lastElementChild.remove(); TG.Sfx.play('drop'); });
    tool('done', 'icons/check.webp', async () => {
      if (busy) return;
      if (!boardLayer.children.length) { picker(); return; }      // 아무것도 안 놓았으면 바로 고르는 화면
      busy = true;
      app.elephant.cheer();
      await Promise.all([L.say(line('freeplay.done')), UI.starBurst(app, [BOARD.x + BOARD.w / 2, BOARD.y + BOARD.h / 2])]);
      if (!L.alive() || app.problemDone()) return;
      const made = topic;
      L.later(() => { if (topic === made) picker(); }, NEXT_MS);
    });

    // ---------- 손가락 하나만 ----------
    function stagePt(e) {
      const m = svg.getScreenCTM();
      if (!m) return [0, 0];
      const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      return [q.x, q.y];
    }
    const onBoard = (x, y) => x >= BOARD.x && x <= BOARD.x + BOARD.w && y >= BOARD.y && y <= BOARD.y + BOARD.h;
    function onDown(e) {
      if (act || busy) return;
      const [x, y] = stagePt(e);
      const from = e.target.closest('[data-tray]');
      let pc = null, fresh = false;
      if (from) {
        const item = supply[Number(from.getAttribute('data-tray'))];
        pc = { x, y, angle: item.angle };
        pc.g = shapeGroup(item, item.size, boardLayer);
        pc.g.piece = pc;
        fresh = true;
        place(pc);
      } else {
        const g = e.target.closest('.free-piece');
        if (g && g.piece) pc = g.piece;
      }
      if (!pc) return;
      boardLayer.appendChild(pc.g);
      TG.Sfx.play('pick');
      act = { id: e.pointerId, pc, fresh, start: [x, y], off: [pc.x - x, pc.y - y], moved: false };
    }
    function onMove(e) {
      if (!act || e.pointerId !== act.id) return;
      const [x, y] = stagePt(e);
      if (Math.hypot(x - act.start[0], y - act.start[1]) > TAP_MOVE) act.moved = true;
      if (!act.moved) return;
      act.pc.x = x + act.off[0];
      act.pc.y = y + act.off[1];
      place(act.pc);
    }
    function onUp(e) {
      if (!act || e.pointerId !== act.id) return;
      const { pc, fresh, moved } = act;
      act = null;
      if (fresh && !moved) {            // 도형을 톡: 놀이판 가운데에 하나 놓아 줌
        pc.x = BOARD.x + BOARD.w / 2 + (Math.random() - 0.5) * 200;
        pc.y = BOARD.y + BOARD.h / 2 + (Math.random() - 0.5) * 160;
        place(pc);
        TG.Sfx.play('snap');
        return;
      }
      if (!moved) { pc.angle = (pc.angle + TURN) % 360; place(pc); TG.Sfx.play('rotate'); return; }
      if (!onBoard(pc.x, pc.y)) { pc.g.remove(); TG.Sfx.play('drop'); return; }
      TG.Sfx.play('snap');
    }
    svg.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    picker();
    return {
      town: 'shapeTown',
      repeat() { L.say(line('freeplay.' + (topic || 'pick'))); },
      back() { if (!topic) return false; picker(); return true; },
      exit() {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      },
    };
  };
})(window);
