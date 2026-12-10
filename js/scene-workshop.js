/* 물감 공방: 물감 젤리 두 개를 통에 넣어 섞기(물감 규칙, 정한 색표만 사용) */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const K = TG.Colors;
  TG.Scenes = TG.Scenes || {};

  const POT = { x: 300, y: 250, w: 400 };            // 물감 통 그림 자리
  const POT_HIT = { cx: 500, cy: 400, r: 230 };
  const TRAY = { x0: 910, y0: 150, x1: 1250, y1: 660 };
  const SHELF = { x0: 300, y: 715, step: 92 };
  const JELLY = 84;
  const LIFT = 64;
  const RECIPES = {
    '주황': [['빨강', '노랑']], '초록': [['노랑', '파랑']], '보라': [['빨강', '파랑']], '분홍': [['빨강', '하양']],
    '하늘색': [['파랑', '하양']], '회색': [['하양', '검정']], '연한 노랑': [['노랑', '하양']],
    '연두': [['노랑', '파랑'], ['초록', '노랑']], '연한 초록': [['노랑', '파랑'], ['초록', '하양']],
    '연한 주황': [['빨강', '노랑'], ['주황', '하양']], '진한 파랑': [['파랑', '검정']],
    '연한 보라': [['빨강', '파랑'], ['보라', '하양']], '갈색': [['빨강', '노랑'], ['주황', '파랑']],
  };
  const JUNG = [['주황', ['빨강', '노랑', '파랑']], ['초록', ['빨강', '노랑', '파랑']], ['보라', ['빨강', '노랑', '파랑']],
    ['분홍', ['빨강', '파랑', '하양']], ['하늘색', ['노랑', '파랑', '하양']], ['회색', ['빨강', '하양', '검정']]];
  const SANG = ['연두', '연한 초록', '연한 주황', '진한 파랑', '연한 보라'];
  const SANG_TRAY = ['빨강', '노랑', '파랑', '하양', '검정'];
  const HA_MIXES = 5;

  function blobSvg(hex) {
    const dark = TG.Tangram.darker(hex, hex === '#FFFFFF' ? 0.78 : 0.7);
    return `<svg viewBox="0 0 100 100" width="100%" height="100%"><path d="M50 6 C66 6 92 26 92 56 C92 80 74 94 50 94 C26 94 8 80 8 56 C8 26 34 6 50 6Z" fill="${hex}" stroke="${dark}" stroke-width="4"/>
      <ellipse cx="36" cy="34" rx="14" ry="9" fill="#fff" opacity=".45" transform="rotate(-25 36 34)"/></svg>`;
  }

  TG.Scenes.workshop = (rootEl, params, app) => {
    const L = app.life();
    UI.background(rootEl, 'bg_workshop.webp');
    const st = TG.Store.load();
    const level = params.level || st.places.workshop.level;
    const orderMode = params.from === 'restaurant';
    const potBox = UI.h('div', '', rootEl);
    Object.assign(potBox.style, { position: 'absolute', left: POT.x + 'px', top: POT.y + 'px', width: POT.w + 'px', height: POT.w + 'px' });
    UI.sprite(potBox, 'paint_pot_empty.webp', { left: 0, top: 0, width: POT.w + 'px' });
    // 통은 빈 통으로 시작. 물감을 넣으면 통 안에 그 색 물감 면을 코드로 채움
    const EMPTY = 'transparent';
    const paintTop = UI.h('div', '', potBox);
    Object.assign(paintTop.style, { position: 'absolute', left: '17%', top: '17%', width: '66%', height: '22%', borderRadius: '50%',
      background: EMPTY, boxShadow: 'inset 0 6px 10px rgba(0,0,0,.18)', transition: 'background .5s', pointerEvents: 'none' });
    const panel = UI.h('div', '', rootEl);
    Object.assign(panel.style, { position: 'absolute', left: TRAY.x0 - 10 + 'px', top: TRAY.y0 - 14 + 'px', width: TRAY.x1 - TRAY.x0 + 20 + 'px',
      height: TRAY.y1 - TRAY.y0 + 28 + 'px', borderRadius: '34px', background: 'rgba(255,248,230,.85)', border: '5px solid #e7d3a8' });
    // 내 색 선반: 만든 색이 놓일 받침 자리 6개(점선 동그라미)
    for (let i = 0; i < 6; i++) {
      const spot = UI.h('div', 'shelf-spot', rootEl);
      Object.assign(spot.style, { left: SHELF.x0 + i * SHELF.step - JELLY / 2 + 'px', top: SHELF.y - JELLY / 2 + 'px' });
    }
    const bubble = UI.h('div', 'bubble', rootEl);
    Object.assign(bubble.style, { left: '120px', top: '110px', width: '150px', height: '130px', display: 'none' });

    let jellies = [];
    let pot = [];
    let busy = false;
    let task = null;          // {target, tray, misses, maxHint}
    let mixes = 0;
    let done = 0;
    let active = null;
    let saidGarden = false;
    const shelf = [];
    const debugTask = params.task && JUNG.concat(SANG.map((n) => [n, SANG_TRAY])).find((t) => t[0] === params.task);
    const tasks = orderMode ? [params.orderColor] : debugTask ? [debugTask] :
      level === '중' ? shuffle(JUNG).slice(0, 3) : level === '상' ? shuffle(SANG).slice(0, 3) : [];

    function shuffle(a) { return a.map((v) => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map((x) => x[1]); }

    // ---------- 젤리 ----------
    function addJelly(paint, x, y, where) {
      const d = UI.h('div', '', rootEl);
      Object.assign(d.style, { position: 'absolute', width: JELLY + 'px', height: JELLY + 'px', left: 0, top: 0, touchAction: 'none', cursor: 'grab', zIndex: 5 });
      d.innerHTML = blobSvg(paint.hex);
      const j = { paint, el: d, home: [x, y], x, y, where, s: 1 };
      draw(j);
      d.addEventListener('pointerdown', (e) => down(e, j));
      jellies.push(j);
      return j;
    }
    function draw(j) { j.el.style.transform = `translate(${j.x - JELLY / 2}px, ${j.y - JELLY / 2}px) scale(${j.s})`; }
    function tweenTo(j, x, y, ms, s) {
      return new Promise((res) => {
        const fx = j.x, fy = j.y, fs = j.s, ts = s === undefined ? j.s : s, t0 = performance.now();
        const step = (now) => {
          const k = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - k, 3);
          j.x = fx + (x - fx) * e; j.y = fy + (y - fy) * e; j.s = fs + (ts - fs) * e; draw(j);
          if (k < 1) requestAnimationFrame(step); else res();
        };
        requestAnimationFrame(step);
      });
    }
    function toStage(e) {
      const r = app.stage.getBoundingClientRect();
      return [(e.clientX - r.left) * 1280 / r.width, (e.clientY - r.top) * 800 / r.height];
    }
    function down(e, j) {
      e.stopPropagation();
      if (active || busy) return;                      // 한 손가락만
      active = { id: e.pointerId, j, start: toStage(e), moved: false };
      TG.Sfx.play('pick');
      j.el.style.zIndex = 10;
      j.s = 0.95; draw(j); setTimeout(() => { j.s = 1; draw(j); }, 100);
      L.say(j.paint.name, 'pc');
    }
    function move(e) {
      if (!active || e.pointerId !== active.id) return;
      const [x, y] = toStage(e);
      if (!active.moved && Math.hypot(x - active.start[0], y - active.start[1]) < 12) return;
      active.moved = true;
      active.j.x = x; active.j.y = y - LIFT; active.j.s = 1.08; draw(active.j);
    }
    async function up(e) {
      if (!active || e.pointerId !== active.id) return;
      const { j, moved } = active;
      active = null;
      j.el.style.zIndex = 5;
      if (!moved) return;
      if (Math.hypot(j.x - POT_HIT.cx, j.y - POT_HIT.cy) < POT_HIT.r && !busy) return intoPot(j);
      TG.Sfx.play('drop');
      await tweenTo(j, j.home[0], j.home[1] - 30, 120, 1);
      await tweenTo(j, j.home[0], j.home[1], 280, 1);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);

    async function intoPot(j) {
      TG.Sfx.play('drop');
      const paint = j.paint;
      await tweenTo(j, POT.x + POT.w / 2, POT.y + POT.w * 0.18, 220, 0.3);
      // 원래 자리에 다시 생김(물감은 계속 쓸 수 있음)
      j.x = j.home[0]; j.y = j.home[1]; j.s = 0; draw(j);
      tweenTo(j, j.home[0], j.home[1], 300, 1);
      pot.push(paint);
      paintTop.style.background = paint.hex;
      if (pot.length === 2) await mixNow();
    }

    async function mixNow() {
      busy = true;
      const [a, b] = pot;
      pot = [];
      const r = K.mix(a, b);
      if (r.refused) {
        // 색 + 하양 + 검정은 섞지 않음(회색은 하양 + 검정만). 틀림으로 세지 않음
        TG.Sfx.play('boing');
        await L.say('이건 안 섞여~');
        paintTop.style.background = EMPTY;
        busy = false;
        return;
      }
      TG.Sfx.play('swirl');
      L.say('빙글빙글~');
      potBox.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(0)' }], { duration: 800 });
      await UI.wait(800);
      paintTop.style.background = r.hex;
      remember(r);
      const target = task && task.target;
      if (!target || r.name === target) {
        if (!target) await L.say(K.iGa(r.name) + ' 됐다!');
        putOnShelf(r);
      } else {
        await L.say('어? ' + K.iGa(r.name) + ' 됐네!');
        putOnShelf(r);
      }
      await UI.wait(300);
      if (!L.alive()) return;
      paintTop.style.background = EMPTY;
      busy = false;
      if (!target) {
        mixes++;
        if (mixes >= HA_MIXES) { await finishTask(); }
        return;
      }
      if (r.name === target) return success();
      // 상의 두 번 섞기 중간 결과는 틀림이 아님
      const recipe = RECIPES[target] || [];
      const isStep = recipe.length > 1 && recipe.slice(0, -1).some((st2) => K.mix(K.paint(st2[0]), K.paint(st2[1])).name === r.name);
      if (isStep) return;
      task.misses++;
      task.maxHint = Math.max(task.maxHint, Math.min(3, task.misses));
      if (task.misses === 2) glowNeeded();
      if (task.misses >= 3) helpFirst();
    }

    function remember(r) {
      if (K.BASE_PAINT[r.name]) return;
      TG.Store.update((s) => {
        s.madeColors = s.madeColors.filter((h) => h !== r.hex).concat([r.hex]).slice(-6);
      });
      if (!saidGarden) { saidGarden = true; L.later(() => L.say('정원에서 쓸 수 있어!'), 1800); }
    }

    function putOnShelf(r) {
      if (shelf.some((j) => j.paint.name === r.name)) return;
      if (shelf.length >= 6) { const old = shelf.shift(); old.el.remove(); jellies = jellies.filter((x) => x !== old); shelf.forEach((j, i) => { j.home = [SHELF.x0 + i * SHELF.step, SHELF.y]; tweenTo(j, j.home[0], j.home[1], 200); }); }
      const j = addJelly(r, POT.x + POT.w / 2, POT.y + 60, 'shelf');
      j.home = [SHELF.x0 + shelf.length * SHELF.step, SHELF.y];
      shelf.push(j);
      j.s = 0.4; draw(j);
      tweenTo(j, j.home[0], j.home[1], 500, 1);
    }

    function nextNeeded() {
      const recipe = RECIPES[task.target] || [];
      // 두 번 섞는 문제: 재료가 다 있는 마지막 단계부터 알려 줌
      for (const step of recipe.slice().reverse()) {
        const have = (name) => !!K.BASE_PAINT[name] || shelf.some((j) => j.paint.name === name);
        if (step.every(have)) return step[0];
      }
      return recipe[0] && recipe[0][0];
    }
    function glowNeeded() {
      const name = nextNeeded();
      const j = jellies.find((x) => x.paint.name === name);
      if (!j) return;
      j.el.classList.add('pulse');
      j.el.style.filter = 'drop-shadow(0 0 14px #fff59d)';
      setTimeout(() => { j.el.classList.remove('pulse'); j.el.style.filter = ''; }, 6000);
    }
    async function helpFirst() {
      const name = nextNeeded();
      const j = jellies.find((x) => x.paint.name === name);
      if (!j) return;
      await L.say('같이 해 보자!');
      await tweenTo(j, POT.x + POT.w / 2, POT.y + 40, 500, 1);
      intoPot(j);
    }

    async function success() {
      await L.say('바로 이 색이야!');
      app.elephant.cheer();
      await finishTask();
    }

    async function finishTask() {
      busy = true;
      const result = task ? TG.Rules.resultOf(task.maxHint, { misses: task.misses, level }) : 'clean';
      TG.Store.addLog({ place: 'workshop', id: task ? task.target : 'free', result, hints: task ? task.maxHint : 0, level, made: shelf.map((j) => j.paint.name) });
      // 하(마음대로 섞기 5번)도 한 문제로 기록해 단계가 오를 수 있게
      if (!orderMode && !params.task && !params.level) {
        TG.Store.update((s) => {
          const w = s.places.workshop;
          if (w.level !== level) return;
          s.places.workshop = TG.Rules.record(w, { result, id: task ? task.target : 'free_' + Date.now() }).state;
        });
      }
      await app.jar.fly([POT.x + POT.w / 2, POT.y + 80], app.stage);
      if (!L.alive()) return;
      done++;
      if (orderMode) return L.go('restaurant', { fromWorkshop: '1' });
      if (app.problemDone()) return;
      if (!task || done >= tasks.length) return L.go('map');
      busy = false;
      startTask(tasks[done]);
    }

    function clearTray() {
      jellies.filter((j) => j.where === 'tray').forEach((j) => j.el.remove());
      jellies = jellies.filter((j) => j.where !== 'tray');
    }
    function setTray(names) {
      clearTray();
      const cols = 2, cw = (TRAY.x1 - TRAY.x0) / cols;
      names.forEach((n, i) => addJelly(K.paint(n), TRAY.x0 + cw * (i % cols) + cw / 2, TRAY.y0 + 70 + Math.floor(i / cols) * 130, 'tray'));
    }

    async function startTask(t) {
      if (!L.alive()) return;
      if (Array.isArray(t)) { task = { target: t[0], misses: 0, maxHint: 0 }; setTray(t[1]); } else { task = { target: t, misses: 0, maxHint: 0 }; setTray(SANG_TRAY); }
      const hex = K.PALETTE[task.target];
      bubble.style.display = 'flex';
      bubble.innerHTML = blobSvg(hex).replace('width="100%" height="100%"', 'width="96" height="96"');
      await L.say(task.target + ' 만들어 줘!');
      if (level === '상' && !orderMode) {
        if (/^연한|분홍|하늘/.test(task.target)) L.say('더 연하게 만들어 볼까?');
        else if (/^진한/.test(task.target)) L.say('더 진하게 해 볼까?');
      }
    }

    if (tasks.length) startTask(tasks[0]);
    else {
      setTray(['빨강', '노랑', '파랑', '하양']);
      L.say('두 개를 넣어 섞어 봐!');
    }

    return {
      exit() {
        L.clear();
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
      },
      repeat() { if (task) L.say(task.target + ' 만들어 줘!'); else L.say('두 개를 넣어 섞어 봐!'); },
      get jellies() { return jellies; },
      get task() { return task; },
    };
  };
})(window);
