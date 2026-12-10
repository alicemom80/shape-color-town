/* 색 알아보기: 한 화면의 풍선 12개를 누르면 색 이름(말+글자)과 그 색의 물건이 크게 나옴. 문제·정답 없음 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const line = (k) => UI.line(k);
  TG.Scenes = TG.Scenes || {};

  // id = balloon_<id>.webp, obj_<id>.webp, 대사 colorNames.<id> / colorThings.<id>
  const ITEMS = ['red', 'orange', 'yellow', 'lime', 'green', 'sky', 'blue', 'navy', 'purple', 'pink', 'brown', 'black', 'gray', 'white'];
  const GRID = { x: 145, y: 120, stepX: 148, stepY: 290, w: 118, cols: 7 };
  const THING_DELAY = 250;
  const BACK_AFTER_MS = 1000;   // 물건을 보여 준 뒤 풍선 화면으로 돌아가기까지

  TG.Scenes.colors = (rootEl, p, app) => {
    const L = app.life();
    UI.background(rootEl, 'bg_paint.webp');
    UI.h('div', 'veil light', rootEl);
    let card = null;
    let turn = 0;

    function close() {
      turn++;
      if (card) card.remove();
      card = null;
    }
    const label = (id) => line('colorNames.' + id).replace('!', '');

    async function show(id) {
      close();
      const my = turn;
      card = UI.h('div', 'color-card', rootEl);
      UI.sprite(card, 'balloon_' + id + '.webp', { left: '270px', top: '110px', width: '230px' }, 'color-pop');
      UI.h('div', 'color-word', card).textContent = label(id);
      card.addEventListener('click', (e) => { e.stopPropagation(); close(); });
      TG.Sfx.play('pick');
      await L.say(line('colorNames.' + id));
      if (my !== turn || !L.alive()) return;
      await UI.wait(THING_DELAY);
      if (my !== turn) return;
      UI.sprite(card, 'obj_' + id + '.webp', { left: '640px', top: '150px', width: '390px', height: '330px', objectFit: 'contain' }, 'color-pop');
      TG.Sfx.play('snap');
      await L.say(line('colorThings.' + id));
      if (my !== turn || !L.alive()) return;
      await UI.wait(BACK_AFTER_MS);
      if (my === turn) close();
    }

    ITEMS.forEach((id, i) => {
      const b = UI.h('button', 'balloon', rootEl, { type: 'button', 'data-color': id, 'aria-label': label(id) });
      Object.assign(b.style, {
        left: GRID.x + (i % GRID.cols) * GRID.stepX + 'px', top: GRID.y + Math.floor(i / GRID.cols) * GRID.stepY + 'px',
        width: GRID.w + 'px', animationDelay: (i % 5) * -0.6 + 's',
      });
      UI.sprite(b, 'balloon_' + id + '.webp', { position: 'relative', width: '100%' });
      b.addEventListener('click', (e) => { e.stopPropagation(); show(id); });
    });
    L.say(line('colors.pick'));
    return {
      town: 'paintTown', exit: close,
      // [뒤로]: 색을 크게 보는 중이면 풍선 화면으로, 풍선 화면이면 마을로
      back() { if (!card) return false; close(); return true; },
      repeat() { L.say(line('colors.pick')); },
    };
  };
})(window);
