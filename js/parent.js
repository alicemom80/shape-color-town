/* 부모님 메뉴(한글 앱과 같은 구성). 설정 버튼을 1초 누르면 열리는 작은 창 하나 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const DEFAULT_LIMIT_MIN = 15;
  const MORE_MINUTES = 5;
  const DAILY_MAX_MIN = 30;       // 늘려도 하루에 이만큼까지만
  const ALBUM_KEY = 'tg_coloring_album';
  const GAMES = ['age', 'inset', 'forest', 'book', 'paint', 'colors', 'coloring', 'freeplay'];
  const INSTAGRAM = 'https://www.instagram.com/alicemom80/';

  const limitSec = (pt) => (pt.limitMin + (pt.extraMin || 0)) * 60;

  let modal = null;
  let resetArmed = false;
  let message = '';

  function close(app) {
    if (modal) modal.remove();
    modal = null;
    resetArmed = false;
    message = '';
    app.inParent = false;
  }

  /** 시간을 바꾼 뒤: 시계를 다시 재고, 자는 화면이면 깨움 */
  function wake(app) {
    app.resetTimer();
    const pt = TG.Store.load().playTime;
    if (pt.usedSec < limitSec(pt) && app.current && app.current.name === 'sleep') app.go('title');
  }

  function moreTime(app) {
    const pt = TG.Store.load().playTime;
    const target = Math.min(Math.max(pt.usedSec, limitSec(pt)) + MORE_MINUTES * 60, DAILY_MAX_MIN * 60);
    if (limitSec(pt) >= DAILY_MAX_MIN * 60 || target <= pt.usedSec) {
      message = `오늘은 최대 ${DAILY_MAX_MIN}분까지 놀 수 있어요`;
    } else {
      TG.Store.update((x) => { x.playTime.extraMin = target / 60 - x.playTime.limitMin; });
      message = `${MORE_MINUTES}분 더 놀 수 있어요 (하루 최대 ${DAILY_MAX_MIN}분)`;
      wake(app);
    }
    render(app);
  }

  function setLimit(app, min, note) {
    TG.Store.update((x) => {
      x.playTime.limitMin = min;
      x.playTime.extraMin = 0;
      if (min === 1) x.playTime.usedSec = 0;
    });
    message = note || '';
    wake(app);
    render(app);
  }

  /** 놀이 기록·그림만 지움. 오늘 놀이 시간과 시간 제한은 그대로 */
  function resetRecords(app) {
    const playTime = Object.assign({}, TG.Store.load().playTime);
    TG.Store.reset();
    TG.Store.update((x) => { x.playTime = playTime; });
    try { root.localStorage.removeItem(ALBUM_KEY); } catch (e) { /* 저장소를 못 쓰는 환경 */ }
    app.jar.refresh();
    close(app);
    app.go('title');
  }

  function button(parent, text, cls, onClick) {
    const b = UI.h('button', cls, parent, { type: 'button' });
    b.textContent = text;
    b.addEventListener('click', onClick);
    return b;
  }

  function row(panel, title) {
    const r = UI.h('div', 'pm-row', panel);
    UI.h('span', '', r).textContent = title;
    return UI.h('span', 'pm-ctrls', r);
  }

  function render(app) {
    const pt = TG.Store.load().playTime;
    const left = Math.ceil(Math.max(0, limitSec(pt) - pt.usedSec) / 60);
    const next = document.createElement('div');
    next.className = 'parent-modal';
    next.addEventListener('pointerdown', (e) => e.stopPropagation());
    next.addEventListener('click', (e) => e.stopPropagation());
    const panel = UI.h('div', 'pm-panel', next, { role: 'dialog', 'aria-modal': 'true', 'aria-label': '부모님 메뉴' });
    UI.h('h3', '', panel).textContent = '부모님 메뉴';
    UI.h('div', 'pm-left', panel).textContent = `오늘 남은 놀이 시간: 약 ${left}분`;

    button(row(panel, '놀이 시간'), `${MORE_MINUTES}분 더 놀기`, 'pm-more', () => moreTime(app));
    const limits = row(panel, '시간 제한');
    button(limits, `${DEFAULT_LIMIT_MIN}분`, pt.limitMin === DEFAULT_LIMIT_MIN ? 'on' : '', () => setLimit(app, DEFAULT_LIMIT_MIN));
    if (app.params.get('test') === '1') button(limits, '1분 (시험용)', pt.limitMin === 1 ? 'on' : '', () => setLimit(app, 1, '1분 뒤에 잠겨요 (시험용)'));

    if (app.current && GAMES.includes(app.current.name)) {
      button(row(panel, '놀이 그만하고 나가기'), '놀이 고르기로', '', () => {
        const town = app.current.inst && app.current.inst.town;
        close(app);
        app.go(town || 'title');
      });
    }

    button(row(panel, '진행 기록 지우기'), resetArmed ? '한 번 더 누르면 지워져요' : '지우기', resetArmed ? 'danger' : '', () => {
      if (!resetArmed) { resetArmed = true; render(app); return; }
      resetRecords(app);
    });

    const link = UI.h('a', 'pm-ig', row(panel, '만든 사람 소식'), { href: INSTAGRAM, target: '_blank', rel: 'noopener noreferrer' });
    UI.h('i', 'pm-igicon', link);
    link.appendChild(document.createTextNode('@alicemom80'));

    if (message) UI.h('div', 'pm-message', panel, { role: 'status' }).textContent = message;
    button(panel, '닫기', 'pm-close', () => close(app));
    UI.h('div', 'pm-copyright', panel).textContent = '© 2026 alicemom80. All rights reserved.';

    if (modal) modal.replaceWith(next);
    else app.stage.appendChild(next);
    modal = next;
  }

  TG.Parent = {
    open(app) {
      if (modal) return;
      app.inParent = true;
      TG.Voice.stop();
      resetArmed = false;
      message = '';
      render(app);
    },
  };
})(window);
