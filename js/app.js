/* 앱 뼈대: 16:10 무대 맞춤, 장면 전환, 공통 버튼(집·자물쇠), 코끼리, 별 항아리, 놀이 시간 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const W = 1280, H = 800;
  const params = new URLSearchParams(root.location.search);
  const DEBUG = params.get('debug') === '1';

  const stage = document.getElementById('stage');
  const sceneBox = document.getElementById('scene');
  const chrome = document.getElementById('chrome');

  // 휴대폰은 화면이 작아서, 장면마다 놀이에 쓰는 부분 [왼쪽, 위, 오른쪽, 아래](무대 px)만 화면에 꽉 차게 키움
  const FOCUS = {
    shapeTown: [40, 150, 1260, 775], paintTown: [60, 140, 1250, 785], age: [60, 125, 1230, 780],
    inset: [60, 120, 1240, 735], forest: [60, 130, 1275, 740], book: [60, 140, 1230, 795],
    freeplay: [20, 88, 1275, 712], colors: [60, 95, 1220, 775], coloring: [40, 118, 1260, 765], paint: [10, 120, 1260, 800],
  };
  const PHONE_SHORT = 600;   // 짧은 쪽이 이보다 작은 터치 기기는 휴대폰
  // 놀잇감이 양옆까지 있는 장면은 큰 버튼이 가리지 않게 양옆 자리를 남김
  const SIDE_ROOM = { inset: 1500, forest: 1500, freeplay: 1500, coloring: 1500, paint: 1620 };   // 보이는 최소 폭(무대 px)
  let sceneName = 'title';

  function fit() {
    const vw = root.innerWidth, vh = root.innerHeight;
    const rotated = TG.Rotation.isRotated();
    const longSide = rotated ? vh : vw, shortSide = rotated ? vw : vh;
    const phone = shortSide < PHONE_SHORT && root.matchMedia('(pointer: coarse)').matches;
    const parentOpen = !!stage.querySelector('.parent-modal, .parent');   // 부모 메뉴는 전체가 보이게
    const [x0, y0, x1, y1] = (phone && !parentOpen && FOCUS[sceneName]) || [0, 0, W, H];
    const minW = (phone && !parentOpen && SIDE_ROOM[sceneName]) || 0;
    const s = Math.min(longSide / Math.max(x1 - x0, minW), shortSide / (y1 - y0));
    const viewW = longSide / s, viewH = shortSide / s;                  // 화면에 보이는 크기(무대 px)
    const left = (viewW >= W ? W / 2 : (x0 + x1) / 2) - viewW / 2;
    const top = (y0 + y1) / 2 - viewH / 2;
    // 버튼·코끼리·어두운 막·배경이 화면 모서리를 따라가게 함(css/colors.css)
    stage.style.setProperty('--view-l', `${left}px`);
    stage.style.setProperty('--view-t', `${top}px`);
    stage.style.setProperty('--view-r', `${left + viewW - W}px`);
    stage.style.setProperty('--view-b', `${top + viewH - H}px`);
    stage.classList.toggle('phone', phone);
    stage.style.transform = rotated   // 세로로 든 휴대폰: 90도 돌려 가로로
      ? `translate(${vw + top * s}px, ${-left * s}px) rotate(90deg) scale(${s})`
      : `translate(${-left * s}px, ${-top * s}px) scale(${s})`;
  }
  root.addEventListener('resize', fit);
  fit();

  // 브라우저 기본 동작(두 손가락 확대, 길게 눌러 메뉴) 막기
  new MutationObserver(fit).observe(stage, { childList: true });   // 부모 메뉴가 열리고 닫힐 때
  stage.addEventListener('contextmenu', (e) => e.preventDefault());
  stage.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  const ALIAS = { start: 'title', map: 'title' };
  const EDGE_PEEK = { left: -5, bottom: 0, scale: 0.27 };   // 왼쪽 아래에 몸 전체가 보이게

  const App = {
    edgePeek: EDGE_PEEK,
    stage, debug: DEBUG, params, current: null, timeUp: false, inParent: false, token: 0,

    /**
     * 장면 수명: 장면을 떠나면 그 장면이 하던 말·장면 이동·지연 실행이 모두 멈춤.
     * 장면 함수 맨 위에서 const L = app.life(); 하고 TG.Voice.say 대신 L.say, app.go 대신 L.go를 씀.
     */
    life() {
      const t = App.token;
      const timers = new Set();
      const alive = () => App.token === t;
      return {
        alive,
        say: (x, sp) => (alive() ? TG.Voice.say(x, sp) : Promise.resolve()),
        go: (n, p) => (alive() ? App.go(n, p) : null),
        later(fn, ms) { const id = setTimeout(() => { timers.delete(id); if (alive()) fn(); }, ms); timers.add(id); return id; },
        clear() { timers.forEach(clearTimeout); timers.clear(); },
      };
    },

    async go(name, p) {
      // 축소판: 빠진 장면(지도·식당·정원·공방)으로 가라고 하면 시작 화면으로(빈 화면 방지)
      name = ALIAS[name] || name;
      if (!TG.Scenes[name]) name = 'title';
      sceneName = name;
      fit();
      App.token++;
      if (App.current && App.current.inst && App.current.inst.exit) App.current.inst.exit();
      TG.Voice.stop();
      sceneBox.innerHTML = '';
      const rootEl = UI.h('div', 'scene-root', sceneBox);
      App.current = { name, inst: null };
      App.tutorRunning = false;
      App.helpFn = null;
      App.elephant.show(name !== 'sleep');
      App.jar.show(false);   // 별 항아리는 완성할 때만 잠깐
      App.elephant.face('smile');
      App.elephant.place(EDGE_PEEK);
      App.current.inst = TG.Scenes[name](rootEl, p || {}, App) || {};
      const inst = App.current.inst;
      homeBtn.classList.toggle('hidden', !inst.isTown);
      backBtn.classList.toggle('hidden', !inst.town);
      setBtn.classList.remove('hidden');   // 자는 화면에서도 부모님이 시간을 더 줄 수 있게
      App.chromeSync();
      return inst;
    },

    /** 문제 하나를 끝낼 때마다 부름: 시간이 다 됐으면 잘 가 인사 */
    problemDone() {
      if (App.timeUp) { App.go('sleep'); return true; }
      return false;
    },

    say: (t, sp) => TG.Voice.say(t, sp),
  };
  TG.App = App;

  // ---------- 공통 버튼 ----------
  // 한글 앱 아이콘만(틀 없음): 집=시작 화면, 뒤로=마을, 설정=3초 누르면 부모 메뉴
  // 위치 통일: 집·뒤로=왼쪽 위(같은 자리), [도움][듣기][설정]=오른쪽 위. 지름 92px(스테이지 폭 7% 이상)
  const P = UI.POS;
  const homeBtn = UI.iconButton(chrome, 'home', () => { TG.Voice.say(UI.line('common.home')); App.go('title'); }, { left: P.edge + 'px', top: P.top + 'px' });
  const backBtn = UI.iconButton(chrome, 'back', () => {
    const inst = App.current && App.current.inst;
    if (inst && inst.back && inst.back()) return;   // 장면 안에서 한 단계 뒤로
    const town = inst && inst.town;
    TG.Voice.say(UI.line('common.back'));
    App.go(town || 'title');
  }, { left: P.edge + 'px', top: P.top + 'px' });
  const setBtn = UI.iconButton(chrome, 'settings', null, { left: P.settings + 'px', top: P.top + 'px' });
  homeBtn.classList.add('pin-l'); backBtn.classList.add('pin-l'); setBtn.classList.add('pin-r');
  // 게임 안 [도움](튜토리얼 다시 보기)·[듣기](지금 문제 음성 다시 듣기). 초록 ▶는 시작 화면에만
  const helpBtn = UI.iconButton(chrome, 'help', () => { if (App.helpFn) App.helpFn(); }, { left: P.help + 'px', top: P.top + 'px' });
  const speakBtn = UI.iconButton(chrome, 'speaker', () => {
    const inst = App.current && App.current.inst;
    if (inst && inst.repeat && !App.tutorRunning) inst.repeat();
  }, { left: P.speak + 'px', top: P.top + 'px' });
  helpBtn.classList.add('hidden', 'pin-r', 'pin-stack1'); speakBtn.classList.add('hidden', 'pin-r', 'pin-stack2');
  // 휴대폰에서는 [도움][듣기]를 설정 버튼 아래로 세로로 쌓음
  helpBtn.style.setProperty('--dx', `${P.settings - P.help}px`);
  speakBtn.style.setProperty('--dx', `${P.settings - P.speak}px`);
  App.chromeSync = () => {
    const on = !!App.helpFn && !App.tutorRunning;
    helpBtn.classList.toggle('hidden', !on);
    speakBtn.classList.toggle('hidden', !on);
  };
  // 부모 메뉴: 1초 누르고 있어야 열림. 아이가 톡 누르면 안내 말풍선만
  const tip = UI.h('div', 'parent-tip hidden', chrome, { role: 'status' });
  tip.textContent = '1초간 꾹 눌러주세요';
  tip.classList.add('pin-r');
  tip.style.left = P.settings - 300 + 'px';
  tip.style.top = P.top + 22 + 'px';
  let openedAt = 0, tipTimer = null;
  UI.holdButton(setBtn, 1000, () => { openedAt = Date.now(); tip.classList.add('hidden'); TG.Parent.open(App); });
  setBtn.addEventListener('click', () => {
    if (App.inParent || Date.now() - openedAt < 800) return;
    tip.classList.remove('hidden');
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => tip.classList.add('hidden'), 2000);
  });

  App.elephant = new UI.Elephant(chrome);
  App.elephant.onTap = async () => {
    const inst = App.current && App.current.inst;
    if (App.current && App.current.name === 'sleep') { TG.Voice.say('코끼리는 코 자는 중…'); return; }
    App.elephant.anim('nod', 600);
    if (inst && inst.repeat) { await TG.Voice.say(UI.line('common.again')); inst.repeat(); }
  };
  App.jar = new UI.StarJar(chrome);

  // ---------- 놀이 시간 ----------
  let warned = false, overSec = 0;
  setInterval(() => {
    const name = App.current && App.current.name;
    if (document.hidden || App.inParent || !name || name === 'title' || name === 'sleep') return;
    const st = TG.Store.load();
    st.playTime.usedSec += 1;
    if (st.playTime.usedSec % 10 === 0) TG.Store.save();
    const limit = (st.playTime.limitMin + (st.playTime.extraMin || 0)) * 60;
    if (!warned && st.playTime.warn && st.playTime.usedSec >= limit - 60 && st.playTime.usedSec < limit) {
      warned = true;
      TG.Voice.say('조금 있으면 쉴 시간이야.');
    }
    if (st.playTime.usedSec >= limit) {
      if (!App.timeUp) {
        App.timeUp = true;
        TG.Store.save();
        if (App.current.inst && App.current.inst.isTown) App.go('sleep');
        else TG.Voice.say('이것만 하고 쉬자!');
      }
      overSec += 1;
      if (overSec === 120) finishForTime();   // 하던 문제는 최대 2분 더, 그다음엔 같이 끝내고 쉼
    }
  }, 1000);
  /** 시간이 다 됐을 때: 퍼즐은 같이 맞춰 끝내고(기록 안 남김), 정원은 자동 저장한 뒤 잘 가 화면으로 */
  async function finishForTime() {
    const inst = App.current && App.current.inst;
    const t = App.token;
    if (inst && inst.onTimeUp) {
      try { await inst.onTimeUp(); } catch (e) { TG.Store.lastError = String(e && e.message); }
    }
    if (App.token === t && App.current && App.current.name !== 'sleep') App.go('sleep');
  }

  App.finishForTime = finishForTime;   // 확인용
  App.resetTimer = () => { warned = false; overSec = 0; App.timeUp = false; };

  function timeIsUp() {
    const st = TG.Store.load();
    return st.playTime.usedSec >= (st.playTime.limitMin + (st.playTime.extraMin || 0)) * 60;
  }

  // ---------- 잘 가 화면 ----------
  TG.Scenes.sleep = (rootEl, p, app) => {
    rootEl.classList.add('sleep-screen');
    UI.background(rootEl, 'bg_sleep.webp');   // 밤 배경 그림(오기 전에는 CSS 밤하늘 + 코드 별)
    [[180, 120], [320, 220], [520, 90], [760, 170], [980, 260], [1120, 110], [260, 360], [880, 380]].forEach(([x, y], i) => {
      const s = UI.h('div', 'sleep-star', rootEl);
      Object.assign(s.style, { left: x + 'px', top: y + 'px', opacity: 0.5 + (i % 3) * 0.2 });
      s.innerHTML = `<svg viewBox="0 0 20 20" width="18" height="18"><path d="${UI.starPath(10, 10, 9, 4)}" fill="#ffe9a8"/></svg>`;
    });
    app.elephant.show(true);
    app.elephant.place({ left: 440, bottom: 60, scale: 0.6 });
    app.elephant.face('sleep');
    TG.Voice.say(UI.line('common.bye'));
    rootEl.addEventListener('click', () => TG.Voice.say('코끼리는 코 자는 중…'));
    return { exit() { app.elephant.face('smile'); } };
  };

  // ---------- 시작 ----------
  function boot() {
    TG.Store.load();
    if (timeIsUp() && !DEBUG) { App.timeUp = true; }
    const scene = DEBUG && params.get('scene');
    if (scene) {
      if (params.get('reset') === '1') TG.Store.reset();
      App.go(scene, Object.fromEntries(params.entries()));
      if (params.get('parent') === '1') TG.Parent.open(App);
      return;
    }
    App.go('title');
  }
  root.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') boot();
})(window);
