/* 공통 화면 요소: 아이콘 버튼(코드), 그림 넣기(없으면 회색 자리), 코끼리 종이 인형, 별 항아리, 3초 누르기 */
(function (root) {
  'use strict';
  const TG = root.TG;

  const ICONS = {
    home: '<svg viewBox="0 0 60 60"><path d="M8 30 L30 10 L52 30" fill="none" stroke="#e0703a" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 28 V50 H45 V28" fill="#fff6e0" stroke="#8a5a2b" stroke-width="5" stroke-linejoin="round"/><rect x="25" y="35" width="11" height="15" rx="3" fill="#8a5a2b"/></svg>',
    lock: '<svg viewBox="0 0 60 60"><rect x="14" y="27" width="32" height="24" rx="6" fill="#7b8794"/><path d="M20 27 V20 a10 10 0 0 1 20 0 V27" fill="none" stroke="#7b8794" stroke-width="6"/><circle cx="30" cy="38" r="4" fill="#fff"/></svg>',
    play: '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#5cb85c"/><path d="M40 30 L72 50 L40 70 Z" fill="#fff" stroke="#fff" stroke-width="6" stroke-linejoin="round"/></svg>',
    check: '<svg viewBox="0 0 60 60"><circle cx="30" cy="30" r="26" fill="#43a047"/><path d="M17 31 L27 41 L44 21" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    flip: '<svg viewBox="0 0 60 60"><path d="M30 8 V52" stroke="#555" stroke-width="3" stroke-dasharray="5 4"/><path d="M26 14 L8 44 H26 Z" fill="#42a5f5" stroke="#1e6fb8" stroke-width="3" stroke-linejoin="round"/><path d="M34 14 L52 44 H34 Z" fill="#bbdefb" stroke="#1e6fb8" stroke-width="3" stroke-linejoin="round" stroke-dasharray="4 3"/><path d="M18 52 Q30 60 42 52" fill="none" stroke="#e0703a" stroke-width="4" stroke-linecap="round"/><path d="M38 48 L43 52 L37 56" fill="none" stroke="#e0703a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    rotate: '<svg viewBox="0 0 60 60"><path d="M46 30 A16 16 0 1 1 38 16" fill="none" stroke="#e0703a" stroke-width="6" stroke-linecap="round"/><path d="M34 8 L42 16 L32 22" fill="none" stroke="#e0703a" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    shadow: '<svg viewBox="0 0 60 60"><path d="M10 46 L24 18 L34 32 L40 22 L52 46 Z" fill="#3c4454"/></svg>',
    eye: '<svg viewBox="0 0 60 60"><path d="M6 30 Q30 8 54 30 Q30 52 6 30 Z" fill="#fff" stroke="#444" stroke-width="4"/><circle cx="30" cy="30" r="9" fill="#5d4037"/><circle cx="33" cy="27" r="3" fill="#fff"/></svg>',
    next: '<svg viewBox="0 0 60 60"><rect x="8" y="14" width="26" height="32" rx="5" fill="#cfd8dc" stroke="#78909c" stroke-width="3"/><rect x="26" y="10" width="26" height="32" rx="5" fill="#fff" stroke="#78909c" stroke-width="3"/><path d="M34 26 H46 M41 21 L46 26 L41 31" stroke="#e0703a" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    pot: '<svg viewBox="0 0 60 60"><ellipse cx="30" cy="20" rx="20" ry="7" fill="#ffb74d"/><path d="M10 20 V44 Q30 56 50 44 V20" fill="#a1887f" stroke="#6d4c41" stroke-width="3"/><ellipse cx="30" cy="20" rx="20" ry="7" fill="#fb8c00" stroke="#6d4c41" stroke-width="3"/></svg>',
    hint: '<svg viewBox="0 0 60 60"><circle cx="30" cy="25" r="14" fill="#ffd54f" stroke="#f9a825" stroke-width="3"/><rect x="24" y="38" width="12" height="9" rx="3" fill="#90a4ae"/></svg>',
  };

  function h(tag, cls, parent, attrs) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /** 아이콘 버튼. 누르면 onTap, 소리 */
  function button(parent, cls, icon, onTap, style) {
    const b = h('button', 'btn ' + (cls || ''), parent, { type: 'button' });
    b.innerHTML = ICONS[icon] || '';
    if (style) Object.assign(b.style, style);
    b.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      if (b.classList.contains('dim')) { TG.Sfx.play('tap'); return; }
      TG.Sfx.play('tap');
      if (onTap) onTap(e);
    });
    return b;
  }

  // 아직 만들지 않은 그림(요청하지 않고 바로 회색 자리 표시)
  const NOT_YET = new Set([]);

  function placeholder(parent, file, style) {
    const ph = h('div', 'placeholder', parent);
    Object.assign(ph.style, style || {});
    if (!ph.style.width) ph.style.width = '200px';
    if (!ph.style.height) ph.style.height = '200px';
    ph.textContent = file;
    ph.dataset.file = file;
    TG.UI.missingImages.add(file);
    return ph;
  }

  /** 그림 넣기. 파일이 없으면 회색 자리 표시 + 파일 이름 */
  function sprite(parent, file, style, cls) {
    if (NOT_YET.has(file)) return placeholder(parent, file, style);
    const img = h('img', 'sprite ' + (cls || ''), parent, { src: 'assets/' + file, alt: '', draggable: 'false', 'data-file': file });
    Object.assign(img.style, style || {});
    img.addEventListener('error', () => {
      const ph = placeholder(null, file, style);
      img.replaceWith(ph);
    });
    return img;
  }

  // 화면 비율이 무대(16:10)와 달라 남는 자리: 배경 그림을 거울처럼 뒤집어 이어 붙여 끝까지 채움
  const BLEED = [['-1280px', 0, 'scaleX(-1)'], ['1280px', 0, 'scaleX(-1)'], [0, '-800px', 'scaleY(-1)'], [0, '800px', 'scaleY(-1)']];

  function background(parent, file) {
    const put = (left, top, extra) => sprite(parent, file, { left, top, width: '1280px', height: '800px', objectFit: 'cover' }, extra);
    BLEED.forEach(([left, top, flip]) => { put(left, top, 'bg').style.transform = flip; });
    return put(0, 0, 'bg');
  }

  function svgLayer(parent) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 1280 800');
    s.setAttribute('class', 'layer-svg');
    parent.appendChild(s);
    return s;
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---------------- 코끼리 ----------------
  const POSE_FILES = { smile: 'el_idle.webp', happy: 'el_happy.webp', point: 'el_point.webp', sleep: 'el_sleep.webp', think: 'el_think.webp' };
  class Elephant {
    constructor(parent) {
      const e = this.el = h('div', 'elephant', parent);
      const w = h('div', 'el-wrap', e);
      h('div', 'el-shadow', w);
      // 자세별 통그림을 바꿔 보여 준다(조각 인형 방식은 이음새가 어색해서 폐기).
      this.poses = {};
      for (const [k, f] of Object.entries(POSE_FILES)) {
        this.poses[k] = h('img', 'pose' + (k === 'smile' ? ' on' : ''), w, { src: 'assets/' + f, alt: '', draggable: 'false' });
      }
      this.mood = 'smile';
      e.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      e.addEventListener('click', (ev) => { ev.stopPropagation(); if (this.onTap) this.onTap(); });
      TG.Voice.onSpeak((sp) => { if (sp === 'el') this.anim('flap', 600); });
      this.place({ left: 0, bottom: 0, scale: 0.34 });
    }
    place({ left, bottom, scale }) {
      this.scale = scale;
      this.el.classList.toggle('at-left', left < 100);   // 왼쪽 구석이면 화면 모서리를 따라감
      Object.assign(this.el.style, { left: left + 'px', top: (800 - bottom - 620) + 'px', transform: `scale(${scale})` });
    }
    show(v) { this.el.style.display = v ? '' : 'none'; }
    face(k) {
      this.mood = k;
      this._show(k);
      this.el.classList.toggle('sleepy', k === 'sleep');
    }
    _show(k) { for (const n in this.poses) this.poses[n].classList.toggle('on', n === k); }
    anim(cls, ms) {
      const tmp = { point: 'point', tilt: 'think' }[cls];
      if (tmp) {
        this._show(tmp);
        clearTimeout(this.t_pose);
        this.t_pose = setTimeout(() => this._show(this.mood), ms || 700);
        return;
      }
      this.el.classList.remove(cls);
      void this.el.offsetWidth;
      this.el.classList.add(cls);
      clearTimeout(this['t_' + cls]);
      this['t_' + cls] = setTimeout(() => this.el.classList.remove(cls), ms || 700);
    }
    async cheer() { this.face('happy'); this.anim('hop', 650); await wait(1200); this.face('smile'); }
  }

  // ---------------- 별 항아리 ----------------
  const JAR_FULL = 30;
  function jarSvg(stars) {
    const n = stars % JAR_FULL;
    const level = stars > 0 && n === 0 ? 1 : n / JAR_FULL;
    const fillTop = 120 - 86 * level;
    let starsSvg = '';
    const shown = Math.min(n || (stars ? JAR_FULL : 0), JAR_FULL);
    for (let i = 0; i < shown; i++) {
      const x = 30 + (i * 37) % 60, y = 116 - Math.floor(i / 2) * 2.9 - (i % 3) * 2;
      starsSvg += `<path d="${starPath(x, y, 6, 2.6)}" fill="#ffd54f" stroke="#f9a825" stroke-width="1"/>`;
    }
    return `<svg viewBox="0 0 120 140" width="120" height="140">
      <defs><clipPath id="jarclip"><path d="M24 34 Q14 50 14 80 Q14 126 60 128 Q106 126 106 80 Q106 50 96 34 Z"/></clipPath></defs>
      <path d="M24 34 Q14 50 14 80 Q14 126 60 128 Q106 126 106 80 Q106 50 96 34 Z" fill="rgba(255,255,255,.55)" stroke="#8fb3c9" stroke-width="4"/>
      <g clip-path="url(#jarclip)"><rect x="0" y="${fillTop}" width="120" height="140" fill="rgba(255,213,79,.35)"/>${starsSvg}</g>
      <rect x="28" y="18" width="64" height="18" rx="8" fill="#c58b5a" stroke="#8a5a2b" stroke-width="3"/>
      <path d="M30 60 Q26 80 32 100" stroke="#fff" stroke-width="5" fill="none" opacity=".6" stroke-linecap="round"/>
    </svg>`;
  }

  function starPath(cx, cy, R, r) {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? r : R;
      d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(1) + ' ' + (cy + rr * Math.sin(a)).toFixed(1);
    }
    return d + 'Z';
  }

  class StarJar {
    constructor(parent) {
      this.el = h('div', 'star-jar', parent);
      this.place(580, 8);
      this.refresh();
    }
    place(x, y) { this.x = x; this.y = y; Object.assign(this.el.style, { left: x + 'px', top: y + 'px' }); }
    show(v) { this.el.style.display = v ? '' : 'none'; }
    refresh() {
      // 별 항아리 그림 + 모은 별만큼 따뜻한 빛(숫자 없이 차오름)
      const n = TG.Store.load().stars;
      const k = n > 0 && n % JAR_FULL === 0 ? 1 : (n % JAR_FULL) / JAR_FULL;
      this.el.innerHTML = '<div class="badge"></div>';
      const img = sprite(this.el, 'star_jar.webp', { left: '20px', top: '6px', width: '92px' });
      img.style.filter = `drop-shadow(0 0 ${4 + 14 * k}px rgba(255,200,40,${0.3 + 0.6 * k}))`;
    }
    /** 별 하나가 from(무대 좌표)에서 항아리로 날아감 */
    async fly(from, stage) {
      const s = h('div', 'fly-star', stage);
      s.innerHTML = `<svg viewBox="0 0 70 70"><path d="${starPath(35, 37, 32, 14)}" fill="#ffd54f" stroke="#f57f17" stroke-width="3" stroke-linejoin="round"/></svg>`;
      const to = [this.x + 30, this.y + 60];
      const t0 = performance.now(), dur = 900;
      TG.Sfx.play('star');
      await new Promise((res) => {
        const step = (now) => {
          const k = Math.min(1, (now - t0) / dur);
          const e = 1 - Math.pow(1 - k, 2);
          const x = from[0] + (to[0] - from[0]) * e - 35, y = from[1] + (to[1] - from[1]) * e - 120 * Math.sin(Math.PI * k) - 35;
          s.style.transform = `translate(${x}px, ${y}px) scale(${1.4 - 0.6 * k}) rotate(${k * 360}deg)`;
          if (k < 1) requestAnimationFrame(step); else res();
        };
        requestAnimationFrame(step);
      });
      s.remove();
      TG.Store.update((st) => { st.stars += 1; });
      this.refresh();
      this.el.classList.remove('shake'); void this.el.offsetWidth; this.el.classList.add('shake');
    }
  }

  /** 3초 누르기(누르는 동안 테두리가 차오름) */
  function holdButton(btn, ms, onDone) {
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    ring.setAttribute('viewBox', '0 0 92 92');
    ring.setAttribute('class', 'ring');
    ring.innerHTML = '<circle cx="46" cy="46" r="42" fill="none" stroke="rgba(0,0,0,.08)" stroke-width="6"/>' +
      '<circle class="fill" cx="46" cy="46" r="42" fill="none" stroke="#4f7d4b" stroke-width="6" stroke-linecap="round" ' +
      'stroke-dasharray="264" stroke-dashoffset="264" transform="rotate(-90 46 46)"/>';
    btn.appendChild(ring);
    const fill = ring.querySelector('.fill');
    let t0 = 0, raf = 0, pid = null;
    const stop = () => { cancelAnimationFrame(raf); pid = null; fill.setAttribute('stroke-dashoffset', 264); };
    btn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (pid !== null) return;
      pid = e.pointerId; t0 = performance.now();
      const step = (now) => {
        const k = Math.min(1, (now - t0) / ms);
        fill.setAttribute('stroke-dashoffset', 264 * (1 - k));
        if (k >= 1) { stop(); onDone(); } else raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => btn.addEventListener(ev, (e) => { if (e.pointerId === pid) stop(); }));
  }

  TG.UI = { ICONS, h, button, sprite, background, svgLayer, wait, Elephant, StarJar, holdButton, starPath, missingImages: new Set() };
})(window);
