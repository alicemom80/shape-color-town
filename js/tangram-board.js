/*
 * 칠교 조작 엔진 — 화면 조작 부분(끌기·톡 45° 돌리기·뒤집기·붙기 연출·젤리 조작감)
 * 계산은 tangram-core.js. 모든 칠교 게임(퍼즐 숲·상상 정원·괴물 식당 젤리)이 이 보드를 함께 쓴다.
 * - 한 번에 한 손가락만: 첫 pointerId만 따르고 나머지는 무시
 * - 터치 영역: 조각보다 사방 HIT_PAD(36px) 넓게
 * - 끄는 조각은 손가락보다 1칸 위로 띄우고 그림자를 깐다
 */
(function (root) {
  'use strict';
  const C = root.TG.TangramCore;
  const NS = 'http://www.w3.org/2000/svg';
  const HIT_PAD = 36;        // px
  const TAP_MOVE = 12;       // px, 이보다 움직이면 끌기
  const LIFT = 1.0;          // 칸, 끄는 조각을 손가락 위로 띄우는 거리
  const RADIUS = 0.08;       // 칸, 모서리 둥글기
  const PALM = 45;           // px, 이보다 넓은 터치 접촉은 손바닥으로 보고 무시
  const TAP_MAX_MS = 500;    // 이보다 오래 누른 뒤 떼면 톡으로 보지 않음

  const ease = {
    out: (t) => 1 - Math.pow(1 - t, 3),
    inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    back: (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
    lin: (t) => t,
  };

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  /** 둥근 모서리 다각형 path(px 좌표) */
  function roundedPath(pts, r) {
    const n = pts.length;
    let d = '';
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
      const l1 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), l2 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const c1 = Math.min(r, l1 / 3), c2 = Math.min(r, l2 / 3);
      // 뒤집기 도중처럼 두 꼭짓점이 겹치면(길이 0) 모서리를 깎지 않음
      const a = l1 > 1e-6 ? [p1[0] + ((p0[0] - p1[0]) * c1) / l1, p1[1] + ((p0[1] - p1[1]) * c1) / l1] : p1;
      const b = l2 > 1e-6 ? [p1[0] + ((p2[0] - p1[0]) * c2) / l2, p1[1] + ((p2[1] - p1[1]) * c2) / l2] : p1;
      d += (i === 0 ? 'M' : 'L') + a[0].toFixed(1) + ' ' + a[1].toFixed(1) +
        'Q' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) + ' ' + b[0].toFixed(1) + ' ' + b[1].toFixed(1);
    }
    return d + 'Z';
  }

  function darker(hex, k) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.max(0, Math.round(v * k)).toString(16).padStart(2, '0');
    return '#' + f((n >> 16) & 255) + f((n >> 8) & 255) + f(n & 255);
  }

  function ensureDefs(svg) {
    if (svg.querySelector('#tg-gloss')) return;
    const defs = el('defs', {}, svg);
    const g = el('linearGradient', { id: 'tg-gloss', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: '0', 'stop-color': '#fff', 'stop-opacity': '0.45' }, g);
    el('stop', { offset: '0.45', 'stop-color': '#fff', 'stop-opacity': '0.12' }, g);
    el('stop', { offset: '0.6', 'stop-color': '#fff', 'stop-opacity': '0' }, g);
  }

  class TangramBoard {
    /**
     * svg: 무대 전체 svg(viewBox 0 0 1280 800), layer: 조각을 그릴 g
     * opts: origin[px], unit[px], canRotate, canFlip, onPress, onDragStart, onDrop, onTap, onLockedTap, onMove
     */
    constructor(svg, layer, opts) {
      this.svg = svg;
      this.layer = layer;
      this.o = Object.assign({ origin: [0, 0], unit: 64, canRotate: false, canFlip: false }, opts);
      this.pieces = [];
      this.active = null;          // { pointerId, piece, start, moved, grab }
      this.selected = null;        // 마지막으로 만진 조각(뒤집기 대상)
      this.enabled = true;
      this.lastSpoken = {};
      ensureDefs(svg);
      this._down = this._down.bind(this);
      this._move = this._move.bind(this);
      this._up = this._up.bind(this);
      this._cancel = this._cancel.bind(this);
      svg.addEventListener('pointerdown', this._down);
      window.addEventListener('pointermove', this._move);
      window.addEventListener('pointerup', this._up);
      window.addEventListener('pointercancel', this._cancel);
      this._raf = requestAnimationFrame(this._tick.bind(this));
    }

    destroy() {
      this.svg.removeEventListener('pointerdown', this._down);
      window.removeEventListener('pointermove', this._move);
      window.removeEventListener('pointerup', this._up);
      window.removeEventListener('pointercancel', this._cancel);
      cancelAnimationFrame(this._raf);
      this.pieces.forEach((p) => p.g.remove());
      this.pieces = [];
      this.dead = true;
    }

    // ---------- 좌표 ----------
    toPx(x, y) { return [this.o.origin[0] + x * this.o.unit, this.o.origin[1] + y * this.o.unit]; }
    toUnits(px, py) { return [(px - this.o.origin[0]) / this.o.unit, (py - this.o.origin[1]) / this.o.unit]; }
    eventToStage(e) {
      const m = this.svg.getScreenCTM();
      if (!m) return [0, 0];
      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
      return [pt.x, pt.y];
    }

    // ---------- 조각 ----------
    /** spec: {id,type,hex,colorName,rot,flip,cx,cy,scale,state,movable,data} */
    addPiece(spec) {
      const p = Object.assign({ rot: 0, flip: false, scale: 1, state: 'tray', movable: true, locked: false }, spec);
      p.vrot = p.rot; p.sx = 1; p.sy = 1; p.flipK = 1; p.lift = 0; p.wiggle = 0; p.alpha = 1;
      p.home = { cx: p.cx, cy: p.cy, rot: p.rot, flip: p.flip, scale: p.scale };
      p.g = el('g', { class: 'tg-piece' }, this.layer);
      p.shadow = el('path', { fill: 'rgba(40,40,60,0.22)' }, p.g);
      p.body = el('path', { 'stroke-width': 2, 'stroke-linejoin': 'round' }, p.g);
      p.gloss = el('path', { fill: 'url(#tg-gloss)', 'pointer-events': 'none' }, p.g);
      this.setColor(p, p.hex, p.colorName);
      p.tweens = [];
      this.pieces.push(p);
      this._draw(p);
      return p;
    }

    setColor(p, hex, name) {
      p.hex = hex; p.colorName = name;
      p.body.setAttribute('fill', hex);
      p.body.setAttribute('stroke', darker(hex, hex.toUpperCase() === '#FFFFFF' ? 0.75 : 0.7));
    }

    removePiece(p) {
      p.g.remove();
      this.pieces = this.pieces.filter((x) => x !== p);
      if (this.selected === p) this.selected = null;
    }

    setHome(p, home) { p.home = Object.assign({}, p.home, home); }

    vertices(p) { return C.verticesAt(p.type, p.rot, p.flip, p.cx, p.cy); }

    /** 화면에 보이는 꼭짓점(애니메이션·확대 포함, 칸 단위) */
    _visualVerts(p) {
      const base = C.verticesAt(p.type, p.vrot + p.wiggle, p.flip, 0, 0);
      const fk = Math.abs(p.flipK) < 0.03 ? 0.03 : p.flipK;
      return base.map(([x, y]) => [p.cx + x * p.scale * p.sx * fk, p.cy + y * p.scale * p.sy - p.lift * 0.08]);
    }

    _draw(p) {
      const r = RADIUS * this.o.unit * p.scale;
      const pts = this._visualVerts(p).map(([x, y]) => this.toPx(x, y));
      const d = roundedPath(pts, r);
      p.body.setAttribute('d', d);
      p.gloss.setAttribute('d', d);
      const off = 4 + p.lift * 10;
      p.shadow.setAttribute('d', roundedPath(pts.map(([x, y]) => [x + off * 0.3, y + off]), r));
      p.shadow.setAttribute('opacity', p.lift > 0.05 ? Math.min(1, p.lift) : 0);
      p.g.setAttribute('opacity', p.alpha);
    }

    // ---------- 애니메이션 ----------
    tween(p, to, dur, easing) {
      return new Promise((resolve) => {
        const from = {};
        for (const k in to) from[k] = p[k];
        // 겹치는 값만 새 tween이 가져감(다른 값의 애니메이션은 끝까지 감)
        p.tweens.forEach((t) => { for (const k in to) delete t.to[k]; });
        p.tweens.push({ from, to, t0: performance.now(), dur: dur * 1000, ease: ease[easing || 'out'], resolve });
      });
    }

    _tick(now) {
      if (this.dead) return;
      for (const p of this.pieces) {
        if (!p.tweens.length && !p.dirty) continue;
        p.tweens = p.tweens.filter((t) => {
          const k = Math.min(1, (now - t.t0) / Math.max(1, t.dur));
          const e = t.ease(k);
          for (const key in t.to) p[key] = t.from[key] + (t.to[key] - t.from[key]) * e;
          if (k >= 1) { t.resolve(); return false; }
          return true;
        });
        p.dirty = false;
        this._draw(p);
      }
      this._raf = requestAnimationFrame(this._tick.bind(this));
    }

    /** 누를 때 납작(5%, 0.1초) */
    async squash(p) {
      await this.tween(p, { sx: 1.04, sy: 0.95 }, 0.1);
      await this.tween(p, { sx: 1, sy: 1 }, 0.15, 'back');
    }

    /** 놓을 때 탱글(0.25초) */
    async jelly(p) {
      await this.tween(p, { sx: 1.08, sy: 0.9 }, 0.08);
      await this.tween(p, { sx: 0.97, sy: 1.04 }, 0.08);
      await this.tween(p, { sx: 1, sy: 1 }, 0.09);
    }

    async wiggle(p) {
      for (const w of [7, -7, 5, -3, 0]) await this.tween(p, { wiggle: w }, 0.06, 'inOut');
    }

    /** 무게중심·각도 이동 */
    moveTo(p, pose, dur, easing) {
      const to = {};
      if (pose.cx !== undefined) to.cx = pose.cx;
      if (pose.cy !== undefined) to.cy = pose.cy;
      if (pose.scale !== undefined) to.scale = pose.scale;
      if (pose.rot !== undefined) {
        // 가까운 방향으로 돌기
        let target = pose.rot;
        while (target - p.vrot > 180) target -= 360;
        while (p.vrot - target > 180) target += 360;
        to.vrot = target;
        p.rot = ((pose.rot % 360) + 360) % 360;
      }
      if (pose.flip !== undefined && pose.flip !== p.flip) p.flip = pose.flip;
      return this.tween(p, to, dur, easing).then(() => {
        if (!p.tweens.some((t) => 'vrot' in t.to)) p.vrot = p.rot;
        p.dirty = true;
      });
    }

    /** 톡: 시계 방향 45° */
    async rotate(p) {
      p.rot = (p.rot + 45) % 360;
      await this.tween(p, { vrot: p.vrot + 45 }, 0.2, 'inOut');
      p.vrot = p.rot; p.dirty = true;
    }

    /** 뒤집기: 종이 넘기듯 0.3초, 값은 flip = !flip, rot = (360 - rot) % 360 */
    async flip(p) {
      await this.tween(p, { flipK: 0 }, 0.15, 'inOut');
      const f = C.flipPose(p.rot, p.flip);
      p.rot = f.rot; p.flip = f.flip; p.vrot = f.rot;
      p.flipK = 0;
      await this.tween(p, { flipK: 1 }, 0.15, 'inOut');
    }

    /** 튀어 올랐다가 쟁반 제자리로(0.4초) */
    async bounceHome(p) {
      p.state = 'tray';
      await this.tween(p, { cy: p.cy - 0.18, lift: 0.6 }, 0.12);
      await Promise.all([this.moveTo(p, p.home, 0.3, 'out'), this.tween(p, { lift: 0 }, 0.3)]);
      this.jelly(p);
    }

    /** 칸에 쏙(0.15초) */
    async snapTo(p, slotVertices) {
      const pose = C.posesForSlot(p.type, slotVertices).find((q) => q.flip === p.flip) ||
        C.posesForSlot(p.type, slotVertices)[0];
      const c = C.centroid(slotVertices);
      // 같은 모양이 되는 각도 중 지금 각도에서 가장 가까운 것
      const sameShape = C.posesForSlot(p.type, slotVertices).filter((q) => q.flip === pose.flip);
      const near = sameShape.sort((a, b) => angDiff(a.rot, p.rot) - angDiff(b.rot, p.rot))[0];
      p.flip = pose.flip;
      await Promise.all([this.moveTo(p, { cx: c[0], cy: c[1], rot: near.rot, scale: 1 }, 0.15), this.tween(p, { lift: 0 }, 0.15)]);
      this.jelly(p);
    }

    bringToFront(p) { this.layer.appendChild(p.g); }

    // ---------- 입력 ----------
    hitTest(px, py) {
      const [x, y] = this.toUnits(px, py);
      const pad = HIT_PAD / this.o.unit;
      let best = null;
      for (let i = this.pieces.length - 1; i >= 0; i--) {
        const p = this.pieces[i];
        if (!p.movable || p.alpha < 0.5) continue;
        const v = this._visualVerts(p);
        if (C.pointInPolygon(x, y, v)) return p;
        const d = distToPoly(x, y, v);
        if (d <= pad && (!best || d < best.d)) best = { p, d };
      }
      return best && best.p;
    }

    _down(e) {
      if (!this.enabled || this.active) return;   // 두 번째 손가락 무시
      // 손바닥처럼 넓은 접촉은 무시(다음 손가락을 받음)
      if (e.pointerType === 'touch' && Math.max(e.width || 0, e.height || 0) > PALM) return;
      const [sx, sy] = this.eventToStage(e);
      const p = this.hitTest(sx, sy);
      if (!p) return;
      e.preventDefault();
      const [ux, uy] = this.toUnits(sx, sy);
      this.active = { pointerId: e.pointerId, piece: p, start: [sx, sy], moved: false, grab: [p.cx - ux, p.cy - uy],
        t0: performance.now(), prevState: p.state };
      this.selected = p;
      this.bringToFront(p);
      this.squash(p);
      if (this.o.onPress) this.o.onPress(p);
    }

    _move(e) {
      const a = this.active;
      if (!a || e.pointerId !== a.pointerId) return;
      const [sx, sy] = this.eventToStage(e);
      if (!a.moved && Math.hypot(sx - a.start[0], sy - a.start[1]) < TAP_MOVE) return;
      const p = a.piece;
      if (!a.moved) {
        a.moved = true;
        // 튕겨 돌아가는 중에 다시 잡아도 위치만 손가락이 가져가고, 각도 애니메이션은 끝까지 감
        p.tweens.forEach((t) => { delete t.to.cx; delete t.to.cy; });
        if (this.o.onDragStart) this.o.onDragStart(p);
        p.state = 'drag';
        this.tween(p, { scale: 1, lift: 1 }, 0.15);
        a.liftT0 = performance.now();
      }
      const [ux, uy] = this.toUnits(sx, sy);
      // 잡은 곳 → 손가락 1칸 위로 부드럽게 옮겨 감
      const k = Math.min(1, (performance.now() - a.liftT0) / 150);
      const gx = a.grab[0] * (1 - k), gy = a.grab[1] * (1 - k) - LIFT * k;
      p.cx = ux + gx; p.cy = uy + gy;
      p.dirty = true;
      if (this.o.onMove) this.o.onMove(p);
    }

    async _up(e) {
      const a = this.active;
      if (!a || e.pointerId !== a.pointerId) return;
      this.active = null;
      const p = a.piece;
      if (!a.moved) {
        // 오래 누르고 있다 뗀 것은 톡이 아님
        if (performance.now() - a.t0 <= TAP_MAX_MS && this.o.onTap) this.o.onTap(p);
        return;
      }
      this.tween(p, { lift: 0 }, 0.15);
      if (this.o.onDrop) await this.o.onDrop(p);
      else this.jelly(p);
    }

    _cancel(e) {
      const a = this.active;
      if (!a || e.pointerId !== a.pointerId) return;
      this.active = null;
      if (a.moved) this.bounceHome(a.piece);
    }
  }

  function angDiff(a, b) { const d = Math.abs(((a - b) % 360 + 360) % 360); return Math.min(d, 360 - d); }

  function distToPoly(x, y, v) {
    let best = Infinity;
    for (let i = 0; i < v.length; i++) {
      const [x1, y1] = v[i], [x2, y2] = v[(i + 1) % v.length];
      const dx = x2 - x1, dy = y2 - y1;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
      best = Math.min(best, Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)));
    }
    return best;
  }

  /** 칸 다각형 path(그림자·테두리·힌트용) */
  function slotPath(board, verts, r) {
    return roundedPath(verts.map(([x, y]) => board.toPx(x, y)), r === undefined ? 0 : r);
  }

  root.TG.TangramBoard = TangramBoard;
  root.TG.Tangram = { Core: C, Board: TangramBoard, roundedPath, slotPath, svgEl: el, darker, ease };
})(window);
