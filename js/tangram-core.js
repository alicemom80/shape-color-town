/*
 * 칠교 조작 엔진 — 계산 부분(화면과 무관, Node 테스트 가능)
 * 좌표: 1칸 = 작은 삼각형 빗변의 절반, x 오른쪽, y 아래, 각도는 화면 시계 방향,
 *       뒤집기(좌우 거울)를 돌리기보다 먼저 적용. pos = 돌리고 뒤집은 뒤 감싸는 상자 왼쪽 위.
 * 화면 조작(끌기·톡·뒤집기·붙기 연출)은 tangram-board.js. 두 파일이 한 엔진(TG.Tangram)을 이룬다.
 */
(function (root) {
  'use strict';

  const BASE = {
    L: [[0, 2], [4, 2], [2, 0]],
    M: [[0, 0], [0, 2], [2, 2]],
    S: [[0, 1], [2, 1], [1, 0]],
    Q: [[1, 0], [2, 1], [1, 2], [0, 1]],
    P: [[1, 0], [3, 0], [2, 1], [0, 1]],
  };
  const AREA = { L: 4, M: 2, S: 1, Q: 2, P: 2 };
  const SHAPE_NAME = { L: '큰 삼각형', M: '중간 삼각형', S: '작은 삼각형', Q: '정사각형', P: '평행사변형' };
  const SHORT_NAME = { L: '삼각형', M: '삼각형', S: '삼각형', Q: '정사각형', P: '평행사변형' };
  const EXACT = 0.05;

  const round = (v) => Math.round(v * 1e6) / 1e6;

  /** 기본 모양을 뒤집고(먼저) 돌린 점들(정규화 전) */
  function transform(type, rot, flip) {
    const a = (rot * Math.PI) / 180;
    const c = Math.cos(a), s = Math.sin(a);
    return BASE[type].map(([x0, y]) => {
      const x = flip ? -x0 : x0;
      return [round(x * c - y * s), round(x * s + y * c)];
    });
  }

  function bbox(pts) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  }

  /** 기획서 표 형식(type, rot, flip, pos=상자 왼쪽 위) → 꼭짓점 */
  function verticesFromPose(type, rot, flip, pos) {
    const pts = transform(type, rot, flip);
    const b = bbox(pts);
    return pts.map(([x, y]) => [round(x - b.x0 + pos[0]), round(y - b.y0 + pos[1])]);
  }

  function centroid(pts) {
    // 삼각형는 꼭짓점 평균 = 무게중심, 정사각형·평행사변형는 중심 대칭이라 평균 = 중심
    const n = pts.length;
    return [pts.reduce((s, p) => s + p[0], 0) / n, pts.reduce((s, p) => s + p[1], 0) / n];
  }

  /** 무게중심(cx, cy)에 놓인 조각의 꼭짓점 */
  function verticesAt(type, rot, flip, cx, cy) {
    const pts = transform(type, rot, flip);
    const [gx, gy] = centroid(pts);
    return pts.map(([x, y]) => [x - gx + cx, y - gy + cy]);
  }

  /** 뒤집기 버튼: 조각 가운데 세로선 기준 좌우 거울 */
  function flipPose(rot, flip) {
    return { rot: (360 - rot) % 360, flip: !flip };
  }

  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  /** 두 꼭짓점 집합이 순서와 무관하게 모두 tol 안인지(가장 먼 짝 거리도 돌려줌) */
  function matchPoints(a, b, tol) {
    if (a.length !== b.length) return false;
    let best = Infinity;
    const used = new Array(b.length).fill(false);
    (function search(i, worst) {
      if (worst >= best) return;
      if (i === a.length) { best = worst; return; }
      for (let j = 0; j < b.length; j++) {
        if (used[j]) continue;
        const d = dist(a[i], b[j]);
        if (d > tol) continue;
        used[j] = true;
        search(i + 1, Math.max(worst, d));
        used[j] = false;
      }
    })(0, 0);
    return best <= tol;
  }

  /** 정답 세트 안에서 놓인 조각들이 서로 다른 같은 종류 칸에 정확히 들어가는지 → 칸 번호 배정 또는 null */
  function assign(solution, placed) {
    const taken = new Array(solution.length).fill(false);
    const result = [];
    function go(i) {
      if (i === placed.length) return true;
      const p = placed[i];
      for (let k = 0; k < solution.length; k++) {
        const slot = solution[k];
        if (taken[k] || slot.type !== p.type || !matchPoints(p.vertices, slot.vertices, EXACT)) continue;
        taken[k] = true; result[i] = k;
        if (go(i + 1)) return true;
        taken[k] = false;
      }
      return false;
    }
    return go(0) ? { taken, result } : null;
  }

  /**
   * 판정기: 정답 세트 여러 개 + 지금 붙은 조각들.
   * placed = [{id, type, vertices}] (붙은 조각과 미리 놓인 조각)
   */
  /** 꼭짓점을 둘레 순서로(무게중심 기준 각도 정렬). 데이터가 좌표 정렬 순서여도 그림이 X자가 되지 않게 */
  function perimeterOrder(pts) {
    const c = centroid(pts);
    return pts.slice().sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0]));
  }

  class Judge {
    constructor(solutions) {
      this.solutions = solutions.map((sol) => sol.map((s) => ({ type: s.type, vertices: perimeterOrder(s.vertices) })));
    }

    /** 붙은 조각을 모두 품는 정답 세트(번호, 빈 칸) 목록. 첫 번째가 힌트에 쓰는 세트 */
    consistent(placed) {
      const out = [];
      this.solutions.forEach((sol, index) => {
        const a = assign(sol, placed);
        if (a) out.push({ index, solution: sol, free: sol.map((s, k) => (a.taken[k] ? null : s)).filter(Boolean) });
      });
      return out;
    }

    /** 놓은 조각이 붙을 칸(모든 꼭짓점이 snapDist 안) 또는 null */
    trySnap(type, vertices, placed, snapDist) {
      let best = null;
      for (const c of this.consistent(placed)) {
        for (const slot of c.free) {
          if (slot.type !== type || !matchPoints(vertices, slot.vertices, snapDist)) continue;
          const d = dist(centroid(vertices), centroid(slot.vertices));
          if (!best || d < best.d) best = { d, slot, solutionIndex: c.index };
        }
      }
      return best && { slot: best.slot, solutionIndex: best.solutionIndex };
    }

    /** 같은 종류 빈 칸 중 가운데가 가장 가까운 칸(거리 maxDist 안) */
    nearestFreeSlot(type, point, placed, maxDist) {
      let best = null;
      for (const c of this.consistent(placed)) {
        for (const slot of c.free) {
          if (slot.type !== type) continue;
          const d = dist(point, centroid(slot.vertices));
          if (d <= maxDist && (!best || d < best.d)) best = { d, slot };
        }
      }
      return best && best.slot;
    }

    /** 자리는 맞는데 각도·뒤집기만 다른지: 'rotate' | 'flip' | null */
    classifyMiss(type, rot, flip, point, placed, nearDist) {
      const slot = this.nearestFreeSlot(type, point, placed, nearDist);
      if (!slot) return null;
      const poses = posesForSlot(type, slot.vertices);
      if (!poses.length) return null;
      const r = ((rot % 360) + 360) % 360;
      const fits = (vs) => posesForSlot(type, vs).some((p) => p.flip === flip && p.rot === r);
      if (fits(slot.vertices)) return null;   // 각도·뒤집기는 맞고 위치만 다름
      // 가까운 다른 같은 종류 빈칸(큰 삼각형 두 칸 등)에 지금 자세가 맞으면 역시 위치만 다름
      for (const c of this.consistent(placed)) {
        for (const s of c.free) {
          if (s.type === type && dist(point, centroid(s.vertices)) <= nearDist * 2 && fits(s.vertices)) return null;
        }
      }
      return poses.some((p) => p.flip === flip) ? 'rotate' : 'flip';
    }

    /** 힌트에 쓸 칸: 지금 가능한 첫 정답 세트에서 그 종류의 첫 빈 칸 */
    hintSlot(type, placed) {
      const c = this.consistent(placed)[0];
      if (!c) return null;
      return c.free.find((s) => s.type === type) || null;
    }

    isComplete(placed) {
      return this.consistent(placed).some((c) => c.free.length === 0);
    }
  }

  /** 칸 꼭짓점과 같아지는 (rot, flip) 목록(안 뒤집은 것 먼저) */
  function posesForSlot(type, slotVertices) {
    const c = centroid(slotVertices);
    const out = [];
    for (const flip of [false, true]) {
      for (let rot = 0; rot < 360; rot += 45) {
        if (matchPoints(verticesAt(type, rot, flip, c[0], c[1]), slotVertices, EXACT)) out.push({ rot, flip });
      }
    }
    return out;
  }

  // ---------- 넓이·겹침(정원 문제 내기, 겹침 확인) ----------
  function polygonArea(pts) {
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
      s += x1 * y2 - x2 * y1;
    }
    return Math.abs(s) / 2;
  }

  function pointInPolygon(x, y, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  /** 격자 표본으로 조각끼리 겹친 넓이와, target 다각형들을 덮은 비율을 셈 */
  function sampleCoverage(polys, targets, step) {
    const all = polys.concat(targets || []).flat();
    if (!all.length) return { overlap: 0, covered: 0, outside: 0 };
    const b = bbox(all);
    const h = step || 0.1;
    let overlap = 0, tgt = 0, covered = 0, outside = 0;
    for (let y = b.y0 + h / 2; y < b.y1; y += h) {
      for (let x = b.x0 + h / 2; x < b.x1; x += h) {
        let n = 0;
        for (const p of polys) if (pointInPolygon(x, y, p)) n++;
        if (n > 1) overlap += h * h;
        if (targets) {
          const inT = targets.some((t) => pointInPolygon(x, y, t));
          if (inT) { tgt += h * h; if (n > 0) covered += h * h; } else if (n > 0) outside += h * h;
        }
      }
    }
    return { overlap, covered: tgt ? covered / tgt : 0, outside };
  }

  // ---------- 저장 형식 ----------
  /** 조각들 → 작품 저장 JSON(기획서 4-4). pieces: {id,type,rot,flip,cx,cy,color,colorName} */
  function serializeArt(pieces, meta) {
    const vertices = {};
    const out = pieces.map((p) => {
      const v = verticesAt(p.type, p.rot, p.flip, p.cx, p.cy).map(([x, y]) => [round2(x), round2(y)]);
      vertices[p.id] = v;
      const b = bbox(v);
      return { id: p.id, type: p.type, rot: p.rot, flip: p.flip, pos: [round2(b.x0), round2(b.y0)],
        color: p.color, colorName: p.colorName };
    });
    const polys = Object.values(vertices);
    const cov = sampleCoverage(polys, null, 0.1);
    return Object.assign({
      id: 'art_' + stamp(meta && meta.now),
      createdAt: (meta && meta.now ? new Date(meta.now) : new Date()).toISOString(),
      nameIcon: null, unit: 64, pieces: out, vertices,
      usedPieces: pieces.length,
      shadowReady: pieces.length === 7 && cov.overlap < 0.05,
      thumbnail: null,
    }, meta && meta.extra);
  }
  const round2 = (v) => Math.round(v * 100) / 100;
  function stamp(now) {
    const d = now ? new Date(now) : new Date();
    const z = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`;
  }

  /** 저장된 작품 → 문제 내기용 정답 세트 1개 */
  function artToSolution(art) {
    return art.pieces.map((p) => ({ type: p.type, vertices: art.vertices[p.id] }));
  }

  const Core = {
    BASE, AREA, SHAPE_NAME, SHORT_NAME, transform, bbox, verticesFromPose, verticesAt, centroid,
    flipPose, matchPoints, Judge, perimeterOrder, posesForSlot, polygonArea, pointInPolygon, sampleCoverage,
    serializeArt, artToSolution, dist,
  };
  root.TG = root.TG || {};
  root.TG.TangramCore = Core;
  if (typeof module !== 'undefined') module.exports = Core;
})(typeof window !== 'undefined' ? window : globalThis);
