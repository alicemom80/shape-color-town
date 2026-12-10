/* 그림 도감: 24칸(단계별 한 줄 8칸, 책 양쪽 면에 4칸씩). 푼 것은 변신 그림, 안 푼 것은 그림자 */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const line = (k) => UI.line(k);
  TG.Scenes = TG.Scenes || {};

  const BOOK = { x: 96, y: 66, w: 1100 };            // book.webp 900x588 → 1100x719
  const PAGES = [{ x0: 150, x1: 616 }, { x0: 676, x1: 1142 }];
  const ROWS = { y0: 132, y1: 716 };
  const CELL = 118;
  const LEVELS = [['하', 'level_sprout.webp'], ['중', 'level_flower.webp'], ['상', 'level_tree.webp']];
  const SHADOW = '#4B5A86';

  function silhouette(p) {
    const pts = p.pieces.map((q) => q.vertices).flat();
    const b = TG.TangramCore.bbox(pts);
    const pad = 0.15;
    const vb = [b.x0 - pad, b.y0 - pad, b.x1 - b.x0 + pad * 2, b.y1 - b.y0 + pad * 2].map((v) => v.toFixed(2)).join(' ');
    const paths = p.pieces.map((q) => `<path d="M${q.vertices.map((v) => v.join(' ')).join('L')}Z" fill="${SHADOW}" stroke="${SHADOW}" stroke-width="0.04" stroke-linejoin="round"/>`).join('');
    return `<svg viewBox="${vb}" width="${CELL}" height="${CELL}">${paths}</svg>`;
  }

  TG.Scenes.book = (rootEl, params, app) => {
    const L = app.life();
    UI.background(rootEl, 'bg_picnic.webp');
    UI.sprite(rootEl, 'book.webp', { left: BOOK.x + 'px', top: BOOK.y + 'px', width: BOOK.w + 'px' }).classList.add('soft-shadow');
    const solved = new Set((TG.Store.load().places.forest.solved || []));
    const rowH = (ROWS.y1 - ROWS.y0) / 3;
    LEVELS.forEach(([lv, icon], r) => {
      const cy = ROWS.y0 + rowH * (r + 0.5);
      UI.sprite(rootEl, icon, { left: '26px', top: cy - 40 + 'px', width: '58px' }).classList.add('book-lv');
      TG.Shadow.byLevel(lv).forEach((p, i) => {
        const page = PAGES[i < 4 ? 0 : 1];
        const colW = (page.x1 - page.x0) / 4;
        const cx = page.x0 + colW * ((i % 4) + 0.5);
        const done = solved.has(p.id);
        const cell = UI.h('div', 'book-cell' + (done ? ' solved' : ''), rootEl, { 'data-id': p.id });
        Object.assign(cell.style, { left: cx - CELL / 2 + 'px', top: cy - CELL / 2 + 'px' });
        if (done) UI.sprite(cell, TG.Shadow.morphFile(p.name), { position: 'relative', width: '100%', height: '100%', objectFit: 'contain' });
        else cell.innerHTML = silhouette(p);
        cell.addEventListener('click', (e) => {
          e.stopPropagation();
          TG.Sfx.play('tap');
          cell.classList.remove('hop'); void cell.offsetWidth; cell.classList.add('hop');
          L.say(done ? p.name + '!' : line('book.unknown'));
        });
      });
    });
    L.say(line('book.open'));
    return { town: 'shapeTown', repeat() { L.say(line('book.open')); } };
  };
})(window);
