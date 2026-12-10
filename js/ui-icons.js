/* 축소판(2026-12-09) 공통 화면 도구: 한글 앱 아이콘 버튼(그림만, 틀 없음), 손 그림, 대사 찾기 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const LINES = root.LINES || {};

  /** 대사 찾기: line('inset.go') → 문장. 없으면 오류를 숨기지 않고 키를 그대로 돌려줌(목록 누락이 보이게) */
  function line(key) {
    const [a, b] = key.split('.');
    const t = LINES[a] && LINES[a][b];
    if (!t) { TG.UI.missingLines.add(key); return key; }
    return t;
  }

  // 아이콘 버튼 지름: 스테이지 폭(1280)의 7% 이상(3세 손가락)
  const ICON_SIZE = 92;
  const ASSET_ICON = { help: 'icon_help.webp', hint: 'icon_hint.webp', replay: 'icon_replay.webp' };
  /** 그림 아이콘 버튼(assets/icons/*.webp). 장면 위 물건처럼 그림자만 살짝 */
  function iconButton(parent, name, onTap, style, size) {
    const b = UI.h('button', 'icon-btn', parent, { type: 'button', 'data-icon': name });
    const s = size || ICON_SIZE;
    Object.assign(b.style, { width: s + 'px', height: s + 'px' }, style || {});
    const file = name === 'lock' ? 'icons/lock.svg' : ASSET_ICON[name] || 'icons/' + name + '.webp';
    UI.sprite(b, file, { left: 0, top: 0, width: '100%', height: '100%', objectFit: 'contain' });
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      TG.Sfx.play('tap');
      if (onTap) onTap(e);
    });
    return b;
  }

  /**
   * 손 그림 3가지: point(가리키기), drag(끌기 시범, 도형 위에 얹음), tap(톡 누르기).
   * 각 그림의 기준점(손끝·집은 점)을 put(x, y)의 좌표에 맞춤. 크기는 원본 그림의 가로세로(px).
   */
  const HAND_K = 0.26;
  const HAND_POSES = {
    point: { file: 'hand_point.webp', w: 448, h: 572, tipX: 58, tipY: 38 },
    drag: { file: 'hand_drag.webp', w: 484, h: 529, tipX: 62, tipY: 168 },
    tap: { file: 'hand_tap.webp', w: 404, h: 571, tipX: 153, tipY: 524 },
  };
  function makeHand(parent) {
    const box = UI.h('div', 'tut-hand', parent);
    Object.assign(box.style, { width: '0px', height: '0px', overflow: 'visible' });
    const imgs = {};
    for (const [k, d] of Object.entries(HAND_POSES)) {
      imgs[k] = UI.sprite(box, d.file, { left: -d.tipX * HAND_K + 'px', top: -d.tipY * HAND_K + 'px', width: d.w * HAND_K + 'px', display: k === 'point' ? '' : 'none' });
    }
    let current = 'point';
    const setPose = (name) => {
      if (!imgs[name]) return;
      current = name;
      for (const k in imgs) imgs[k].style.display = k === name ? '' : 'none';
    };
    let pos = [1180, 700];
    const put = (x, y) => { pos = [x, y]; box.style.transform = `translate(${x}px, ${y}px)`; };
    put(pos[0], pos[1]);
    const anim = (to, ms) => new Promise((res) => {
      const from = pos.slice(), t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        put(from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e);
        if (k < 1 && box.isConnected) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
    return {
      el: box,
      show(v) { box.style.display = v ? '' : 'none'; },
      put,
      moveTo: (x, y, ms) => anim([x, y], ms || 600),
      pose: setPose,
      get current() { return current; },
      /** 손끝을 아래로 향한 '톡' 그림으로 잠깐 바꿨다가 원래 그림으로 */
      async tap() {
        const before = current;
        setPose('tap'); box.classList.add('press');
        await UI.wait(320);
        box.classList.remove('press'); setPose(before);
      },
      blink(on) { box.classList.toggle('blink', !!on); },
      remove() { box.remove(); },
    };
  }

  /** 별 항아리: 완성할 때만 잠깐 보였다가 사라짐 */
  async function starBurst(app, from) {
    app.jar.place(1080, 300);
    app.jar.show(true);
    app.jar.el.classList.add('pop-in');
    await app.jar.fly(from, app.stage);
    await UI.wait(700);
    app.jar.el.classList.remove('pop-in');
    app.jar.show(false);
  }

  /** 시간 지나면 반복하는 흔들기(안 누른 도형 등) */
  function wiggle(el) { el.classList.remove('wiggle'); void el.getBoundingClientRect(); el.classList.add('wiggle'); }

  UI.missingLines = new Set();
  // 위쪽 버튼 자리(왼쪽 x): 뒤로·집은 왼쪽 위, [도움][듣기][설정]은 오른쪽 위
  UI.POS = { top: 14, edge: 20, settings: 1280 - 20 - ICON_SIZE, speak: 1280 - 20 - ICON_SIZE - 100, help: 1280 - 20 - ICON_SIZE - 200 };
  UI.ICON_SIZE = ICON_SIZE;
  Object.assign(UI, { line, iconButton, makeHand, starBurst, wiggle });
})(window);
