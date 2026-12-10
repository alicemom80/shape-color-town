/* 시작 화면과 마을 지도 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  TG.Scenes = TG.Scenes || {};

  // 지도 그림(bg_map, 16:10로 좌우를 잘라 냄) 위 장소 위치. 그림을 보고 맞춤.
  const PLACES = [
    { id: 'forest', name: '퍼즐 숲!', x: 262, y: 160, r: 160 },
    { id: 'restaurant', name: '괴물 식당!', x: 1005, y: 215, r: 135 },
    { id: 'workshop', name: '물감 공방!', x: 1050, y: 570, r: 145 },
    { id: 'garden', name: '상상 정원!', x: 232, y: 590, r: 160 },
  ];

  TG.Scenes.start = (rootEl, p, app) => {
    const L = app.life();
    UI.background(rootEl, 'bg_map.webp');
    const veil = UI.h('div', '', rootEl);
    Object.assign(veil.style, { position: 'absolute', inset: 0, background: 'rgba(255,250,235,.45)' });
    UI.sprite(rootEl, 'el_idle.webp', { left: '470px', top: '90px', width: '340px' });
    const play = UI.button(rootEl, 'play-btn', 'play', async () => {
      TG.Sfx.unlock();
      TG.Voice.unlock();
      play.disabled = true;
      const st = TG.Store.load();
      if (!st.diagnosis.done) {
        await L.say('안녕! 나는 코끼리야.');
        await L.say('도형 마을에 온 걸 환영해!');
        L.go('forest', { diagnostic: '1' });
      } else {
        L.say('또 왔구나! 반가워!');
        L.go(app.timeUp ? 'sleep' : 'map');
      }
    });
    play.classList.add('glow');
    return {};
  };

  TG.Scenes.map = (rootEl, p, app) => {
    const L = app.life();
    UI.background(rootEl, 'bg_map.webp');
    if (app.timeUp) { setTimeout(() => L.go('sleep'), 0); return {}; }
    app.elephant.place({ left: 540, bottom: 300, scale: 0.3 });
    app.jar.place(600, 14);
    let idle = null;
    const resetIdle = () => { clearTimeout(idle); idle = setTimeout(() => L.say('어디 가 볼까?'), 10000); };
    PLACES.forEach((pl) => {
      const hot = UI.h('div', 'place-hot' + (p.hot === '1' ? ' debug' : ''), rootEl);
      Object.assign(hot.style, { left: pl.x - pl.r + 'px', top: pl.y - pl.r + 'px', width: pl.r * 2 + 'px', height: pl.r * 2 + 'px' });
      hot.dataset.place = pl.id;
      // 눌러 볼 수 있는 곳 표시: 장소마다 차례로 살짝 튐(코드로 그린 버튼 틀)
      const mark = UI.h('div', 'place-mark', rootEl);
      Object.assign(mark.style, { left: pl.x - 32 + 'px', top: pl.y - pl.r * 0.55 - 32 + 'px', animationDelay: PLACES.indexOf(pl) + 's' });
      mark.innerHTML = '<svg viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="28" r="22" fill="#fff8e1" stroke="#f0b93a" stroke-width="4"/>' +
        '<path d="M22 24 L32 36 L42 24" fill="none" stroke="#e0703a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      hot.addEventListener('click', async () => {
        clearTimeout(idle);
        TG.Sfx.play('tap');
        L.say(pl.name);
        L.go(pl.id);
      });
    });
    resetIdle();
    return { exit() { clearTimeout(idle); }, repeat() { L.say('어디 가 볼까?'); } };
  };
})(window);
