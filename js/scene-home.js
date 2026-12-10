/* 축소판 시작 화면·마을 2곳·나이 카드 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const line = (k) => UI.line(k);
  TG.Scenes = TG.Scenes || {};

  const IDLE_TALK = 10000;
  const GATES = [
    { id: 'shapeTown', say: 'title.shapeTown' },
    { id: 'paintTown', say: 'title.paintTown' },
  ];

  /** 투명한 누름 자리(장면 그림 위). debug=1&hot=1이면 테두리 */
  function hotspot(rootEl, app, box, onTap) {
    const hot = UI.h('div', 'hot' + (app.params.get('hot') === '1' ? ' debug' : ''), rootEl);
    Object.assign(hot.style, { left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', height: box.h + 'px' });
    hot.addEventListener('click', (e) => { e.stopPropagation(); TG.Sfx.play('tap'); onTap(); });
    return hot;
  }

  /** 장면 위에 놓인 물건(누르면 이동). 살짝 통통 튀며 눌러 볼 수 있음을 알림 */
  function prop(rootEl, file, box, delay, onTap) {
    const wrap = UI.h('div', 'prop', rootEl);
    Object.assign(wrap.style, { left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', animationDelay: delay + 's' });
    UI.sprite(wrap, file, { position: 'relative', width: '100%' });
    wrap.addEventListener('click', (e) => { e.stopPropagation(); TG.Sfx.play('tap'); onTap(); });
    return wrap;
  }

  /** 게임 카드: 아이콘 그림 + 아래 푯말(글자는 그림에 있음). 누르면 이름을 말하고 이동 */
  function gameCard(rootEl, icon, plaque, box, delay, onTap) {
    const wrap = UI.h('div', 'town-card', rootEl);
    Object.assign(wrap.style, { left: box.x + 'px', top: box.y + 'px', width: box.w + 'px', animationDelay: delay + 's' });
    UI.sprite(wrap, icon, { width: '100%' });
    UI.sprite(wrap, plaque, { width: '84%', marginLeft: '8%', marginTop: '-18px' });
    wrap.addEventListener('click', (e) => { e.stopPropagation(); TG.Sfx.play('tap'); onTap(); });
    return wrap;
  }

  function idleTalker(L, key) {
    let id = null;
    const reset = () => { clearTimeout(id); id = setTimeout(() => L.say(line(key)), IDLE_TALK); };
    reset();
    return { reset, stop: () => clearTimeout(id) };
  }

  // ---------- 시작 화면 ----------
  TG.Scenes.title = (rootEl, p, app) => {
    const L = app.life();
    UI.background(rootEl, 'bg_title.webp');
    let unlocked = false;
    const unlock = () => {
      if (unlocked) return;
      unlocked = true;
      TG.Sfx.unlock();
      TG.Voice.unlock();
    };
    const enter = async (g) => {
      if (TG.Outside.isInApp()) { TG.Outside.openOutside(); return; }   // 카톡 등에서는 바깥 브라우저로
      unlock();
      await L.say(line(g.say));
      L.go(app.timeUp ? 'sleep' : g.id);
    };
    UI.sprite(rootEl, 'title_logo.webp', { left: '470px', top: '6px', width: '340px' }).classList.add('soft-shadow', 'no-hit');
    UI.h('div', 'copyright', rootEl).textContent = '© 2026 alicemom80. All rights reserved.';
    // 마을 고르기: 화면 가운데 큰 카드 두 개(그림 + 마을 간판)
    gameCard(rootEl, 'gicon_inset.webp', 'sign_shape.webp', { x: 190, y: 285, w: 290 }, 0, () => enter(GATES[0])).classList.add('village');
    gameCard(rootEl, 'gicon_mix.webp', 'sign_paint.webp', { x: 800, y: 285, w: 290 }, 1.2, () => enter(GATES[1])).classList.add('village');
    app.elephant.place({ left: 470, bottom: 8, scale: 0.36 });
    return { repeat() { L.say(line('title.pick')); } };
  };

  // ---------- 도형 마을: 도형 틀·그림자 퍼즐·자유 도형 놀이, 구석에 그림 도감 ----------
  TG.Scenes.shapeTown = (rootEl, p, app) => {
    const L = app.life();
    UI.background(rootEl, 'bg_shape.webp');
    const idle = idleTalker(L, 'shapeTown.pick');
    const goGame = (key, next) => async () => {
      idle.stop();
      await L.say(line('shapeTown.' + key));
      L.go(next === 'book' || next === 'freeplay' ? next : 'age', { next, town: 'shapeTown' });
    };
    gameCard(rootEl, 'gicon_inset.webp', 'plaque_inset.webp', { x: 110, y: 170, w: 270 }, 0, goGame('inset', 'inset'));
    gameCard(rootEl, 'gicon_puzzle.webp', 'plaque_puzzle.webp', { x: 505, y: 170, w: 270 }, 1.2, goGame('shadow', 'forest'));
    gameCard(rootEl, 'gicon_free.webp', 'plaque_free.webp', { x: 900, y: 170, w: 270 }, 2.4, goGame('free', 'freeplay'));
    // 그림 도감: 오른쪽 아래 작은 아이콘
    prop(rootEl, 'gicon_album.webp', { x: 1135, y: 650, w: 120 }, 0.6, goGame('book', 'book')).setAttribute('data-go', 'book');
    L.say(line('shapeTown.pick'));
    return { isTown: true, exit: idle.stop, repeat() { L.say(line('shapeTown.pick')); } };
  };

  // ---------- 색깔 마을: 색 알아보기·물감 섞기·색칠 놀이 ----------
  TG.Scenes.paintTown = (rootEl, p, app) => {
    const L = app.life();
    UI.background(rootEl, 'bg_paint.webp');
    const idle = idleTalker(L, 'paintTown.pick');
    const goGame = (key, scene, params) => async () => {
      idle.stop();
      await L.say(line('paintTown.' + key));
      L.go(scene, params);
    };
    gameCard(rootEl, 'gicon_colors.webp', 'plaque_colors.webp', { x: 110, y: 170, w: 270 }, 0, goGame('colors', 'colors'));
    gameCard(rootEl, 'gicon_mix.webp', 'plaque_mix.webp', { x: 505, y: 170, w: 270 }, 1.2, goGame('mix', 'age', { next: 'paint', town: 'paintTown' }));
    gameCard(rootEl, 'gicon_coloring.webp', 'plaque_coloring.webp', { x: 900, y: 170, w: 270 }, 2.4, goGame('coloring', 'coloring'));
    L.say(line('paintTown.pick'));
    return { isTown: true, exit: idle.stop, repeat() { L.say(line('paintTown.pick')); } };
  };

  // ---------- 나이 카드: 새싹(3~4세)=하, 꽃(5~6세)=중, 열매(7세)=상 ----------
  const CARDS = [
    { lv: '하', file: 'level_sprout.webp', plaque: 'plaque_sprout.webp', x: 250, w: 190 },
    { lv: '중', file: 'level_flower.webp', plaque: 'plaque_flower.webp', x: 545, w: 200 },
    { lv: '상', file: 'level_tree.webp', plaque: 'plaque_fruit.webp', x: 850, w: 230 },
  ];
  const GAME_OF = { inset: 'inset', forest: 'shadow', paint: 'paint' };
  TG.Scenes.age = (rootEl, p, app) => {
    const L = app.life();
    const town = p.town === 'paintTown' ? 'paintTown' : 'shapeTown';
    UI.background(rootEl, town === 'paintTown' ? 'bg_paint.webp' : 'bg_shape.webp');
    UI.h('div', 'veil', rootEl);
    const game = GAME_OF[p.next] || 'inset';
    const cur = TG.Store.levelOf(game);   // 이 게임에서 마지막에 고른 카드가 미리 선택됨
    CARDS.forEach((c, i) => {
      const card = UI.h('div', 'age-card' + (cur === c.lv ? ' chosen' : ''), rootEl, { 'data-level': c.lv });
      Object.assign(card.style, { left: c.x + 'px', width: c.w + 'px', animationDelay: i * 0.15 + 's' });
      UI.sprite(card, c.file, { position: 'relative', width: '100%' });
      UI.sprite(card, c.plaque, { position: 'relative', width: '80%', marginLeft: '10%', marginTop: '-12px' });
      card.addEventListener('click', async (e) => {
        e.stopPropagation();
        TG.Sfx.play('tap');
        TG.Store.setLevel(game, c.lv);
        card.classList.add('picked');
        await L.say(line('age.' + c.lv));
        L.go(p.next || town, { town });
      });
    });
    L.say(line('age.ask'));
    return { town, repeat() { L.say(line('age.ask')); } };
  };
})(window);
