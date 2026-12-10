/* 칠교 엔진·판정·물감 규칙 테스트. 실행: node app/tests/engine.test.js */
'use strict';
global.window = global;
require('../js/puzzle-data.js');
const C = require('../js/tangram-core.js');
const Colors = require('../js/colors.js');
const Rules = require('../js/progress-rules.js');

const DATA = global.PUZZLE_DATA;
let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + e.message); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assert'); }
const puzzle = (id) => DATA.puzzles.find((p) => p.id === id);
const placedFrom = (slots) => slots.map((s, i) => ({ id: 'x' + i, type: s.type, vertices: s.vertices }));
const shift = (verts, dx, dy) => verts.map(([x, y]) => [x + dx, y + dy]);
const poseVerts = (type, rot, flip, slot) => {
  const c = C.centroid(slot.vertices);
  return C.verticesAt(type, rot, flip, c[0], c[1]);
};

console.log('[좌표·변환]');
test('모든 조각(72개 이상) 꼭짓점이 type/rot/flip/pos로 그대로 나옴', () => {
  let n = 0;
  for (const p of DATA.puzzles) for (const pc of p.pieces) {
    const v = C.verticesFromPose(pc.type, pc.rot, pc.flip, pc.pos);
    assert(C.matchPoints(v, pc.vertices, 1e-6), `${p.id} ${pc.id} ${JSON.stringify(v)} vs ${JSON.stringify(pc.vertices)}`);
    n++;
  }
  assert(n === DATA.puzzles.reduce((t, p) => t + p.pieces.length, 0) && n >= 72, 'count ' + n);
});
test('90° 돌리기 = (x,y)→(-y,x)', () => {
  const t = C.transform('S', 90, false);
  C.BASE.S.forEach(([x, y], i) => assert(Math.abs(t[i][0] + y) < 1e-9 && Math.abs(t[i][1] - x) < 1e-9));
});
test('뒤집기 버튼 = 조각 가운데 세로선 기준 거울', () => {
  for (const type of Object.keys(C.BASE)) for (let rot = 0; rot < 360; rot += 45) for (const flip of [false, true]) {
    const a = C.verticesAt(type, rot, flip, 3, 3);
    const f = C.flipPose(rot, flip);
    const b = C.verticesAt(type, f.rot, f.flip, 3, 3);
    const mirrored = a.map(([x, y]) => [6 - x, y]);
    assert(C.matchPoints(b, mirrored, 1e-6), `${type} ${rot} ${flip}`);
  }
});
test('넓이: 7조각 합 16', () => {
  const s = Object.keys(C.BASE).reduce((t, k) => t + C.polygonArea(C.BASE[k]) * ({ L: 2, S: 2 }[k] || 1), 0);
  assert(s === 16, s);
});

console.log('[판정]');
test('12문제 모두: 모든 정답 세트를 아무 순서로 놓으면 완성', () => {
  for (const p of DATA.puzzles) {
    const j = new C.Judge(p.solutions);
    p.solutions.forEach((sol, si) => {
      let seed = 7 + si;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      const order = sol.map((_, i) => i).sort(() => rnd() - 0.5);
      const placed = [];
      for (const k of order) {
        const s = sol[k];
        const near = shift(s.vertices, 0.2, -0.1);
        const snap = j.trySnap(s.type, near, placed, 0.35);
        assert(snap, `${p.id} 세트${si} 칸${k} 안 붙음`);
        placed.push({ id: 'p' + k, type: s.type, vertices: snap.slot.vertices });
      }
      assert(j.isComplete(placed), `${p.id} 세트${si} 완성 안 됨`);
    });
  }
});
test('같은 크기 세모 바꿔 넣기: 하2 물고기 큰 세모 두 개를 서로 바꿔도 정답', () => {
  const p = puzzle('forest_h2');
  const j = new C.Judge(p.solutions);
  const L1 = p.pieces.find((x) => x.id === 'L1'), L2 = p.pieces.find((x) => x.id === 'L2');
  // L1 조각(색)을 L2 자리에: 종류만 보므로 붙어야 함
  const a = j.trySnap('L', L2.vertices, [], 1.0);
  assert(a, 'L1→L2 자리');
  const b = j.trySnap('L', L1.vertices, [{ id: 'L1', type: 'L', vertices: a.slot.vertices }], 1.0);
  assert(b, 'L2→L1 자리');
});
test('작은 세모 S1↔S2 바꾸기(하1 돛단배)', () => {
  const p = puzzle('forest_h1');
  const j = new C.Judge(p.solutions);
  const S2 = p.pieces.find((x) => x.id === 'S2');
  assert(j.trySnap('S', S2.vertices, [], 1.0), 'S1 조각을 S2 자리에');
});
test('상: 각도가 틀리면 안 붙고 "rotate"로 분류', () => {
  // v4: 정답 세트가 여러 개라 '어느 세트에도 안 맞는 각도'를 찾아서 확인
  let checked = 0;
  for (const p of DATA.puzzles.filter((x) => x.level === '상')) {
    const j = new C.Judge(p.solutions);
    const L1 = p.pieces.find((x) => x.id === 'L1');
    const c = C.centroid(L1.vertices);
    const rot = (L1.rot + 45) % 360;   // 45° 어긋난 각도는 어느 세트에도 안 맞음
    assert(!j.trySnap('L', poseVerts('L', rot, false, L1), [], 0.35), `${p.id} 틀린 각도가 붙음`);
    assert(j.classifyMiss('L', rot, false, c, [], 0.8) === 'rotate', `${p.id} L ${rot}`);
    checked++;
  }
  assert(checked >= 4, '확인한 퍼즐 수 ' + checked);
});
test('상: 뒤집기가 필요한 퍼즐(needFlip, 공룡)에는 안 뒤집은 P가 안 붙고 "flip"으로 분류', () => {
  const ids = DATA.puzzles.filter((x) => x.needFlip).map((x) => x.id);
  assert(ids.length >= 1, 'needFlip 퍼즐 없음');
  for (const id of ids) {
    const p = puzzle(id);
    const j = new C.Judge(p.solutions);
    for (const sol of p.solutions) {
      const slot = sol.find((s) => s.type === 'P');
      // 다른 정답 세트 중에는 안 뒤집은 P 자리도 있음(거북이 세트3·5 등) → 그런 자리는 건너뜀
      if (C.posesForSlot('P', slot.vertices).some((q) => !q.flip)) continue;
      for (let rot = 0; rot < 360; rot += 45) {
        assert(!j.trySnap('P', poseVerts('P', rot, false, slot), [], 0.35), `${id} 안 뒤집은 P(${rot})가 붙음`);
      }
    }
    const P = p.pieces.find((x) => x.type === 'P');
    if (C.posesForSlot('P', P.vertices).some((q) => !q.flip)) throw new Error('전제: 기본 P는 뒤집기 필요');
    assert(j.classifyMiss('P', 0, false, C.centroid(P.vertices), [], 0.8) === 'flip', id + ' flip 분류');
    const right = poseVerts('P', P.rot, P.flip, P);
    assert(j.trySnap('P', right, [], 0.35), id + ' 뒤집은 P는 붙어야 함');
  }
});
test('다른 정답 세트(상2 새 세트3) 인정, 그 세트로 가면 기본 세트 전용 칸은 안 받음', () => {
  // v4: 기본 세트와 P 자리가 다른 세트를 찾아, 그 P를 붙이면 그 P와 안 맞는 세트의 Q 자리는 안 받는지
  let checked = 0;
  for (const p of DATA.puzzles.filter((x) => x.solutions.length > 1)) {
    const j = new C.Judge(p.solutions);
    const P0 = p.solutions[0].find((s) => s.type === 'P');
    const k = p.solutions.findIndex((sol) => !C.matchPoints(sol.find((s) => s.type === 'P').vertices, P0.vertices, 0.01));
    if (k < 0) continue;
    const P = p.solutions[k].find((s) => s.type === 'P');
    const snap = j.trySnap('P', P.vertices, [], 0.35);
    assert(snap, p.id + ' 다른 세트 P');
    const placed = [{ id: 'P', type: 'P', vertices: snap.slot.vertices }];
    const okSets = p.solutions.filter((sol) => sol.some((s) => s.type === 'P' && C.matchPoints(s.vertices, P.vertices, 0.01)));
    const badQ = p.solutions[0].find((s) => s.type === 'Q' && !okSets.some((sol) => sol.some((q) => q.type === 'Q' && C.matchPoints(q.vertices, s.vertices, 0.01))));
    if (!badQ) continue;
    assert(!j.trySnap('Q', badQ.vertices, placed, 0.35), p.id + ' 안 맞는 세트 Q 자리가 받음');
    checked++;
  }
  assert(checked >= 1, '확인한 퍼즐 없음');
});
test('중: 같은 종류 빈자리 1칸 안이면 머물고(각도 유지) 톡으로 돌려 맞으면 붙음', () => {
  const p = DATA.puzzles.find((x) => x.level === '중' && x.pieces.some((q) => q.preplaced) && x.pieces.some((q) => q.id === 'M' && !q.preplaced));
  const j = new C.Judge(p.solutions);
  const pre = p.pieces.filter((x) => x.preplaced).map((x) => ({ id: x.id, type: x.type, vertices: x.vertices }));
  const M = p.pieces.find((x) => x.id === 'M');
  const c = C.centroid(M.vertices);
  let rot = M.tray.rot;
  const v = C.verticesAt('M', rot, false, c[0] + 0.5, c[1] + 0.4);
  assert(!j.trySnap('M', v, pre, 0.6), '각도 다른데 붙음');
  const stay = j.nearestFreeSlot('M', [c[0] + 0.5, c[1] + 0.4], pre, 1.0);
  assert(stay, '머물기 실패');
  const sc = C.centroid(stay.vertices);
  let snapped = null;
  for (let taps = 1; taps <= 8 && !snapped; taps++) {
    rot = (rot + 45) % 360;
    snapped = j.trySnap('M', C.verticesAt('M', rot, false, sc[0], sc[1]), pre, 0.6);
    if (snapped) assert(taps === M.tray.taps, `톡 수 ${taps} != ${M.tray.taps}`);
  }
  assert(snapped, '톡으로 안 붙음');
});
test('중: 쟁반 시작 각도에서 기획서 톡 수만큼 돌리면 정답(모든 중 문제)', () => {
  for (const p of DATA.puzzles.filter((x) => x.level === '중')) {
    for (const pc of p.pieces.filter((x) => !x.preplaced)) {
      const rot = (pc.tray.rot + 45 * pc.tray.taps) % 360;
      const v = poseVerts(pc.type, rot, pc.tray.flip, pc);
      assert(C.matchPoints(v, pc.vertices, 0.01), `${p.id} ${pc.id}`);
    }
  }
});
test('칸 꼭짓점은 둘레 순서: 모든 칸 넓이 = 종류 넓이(힌트 빛이 X자가 되지 않음)', () => {
  for (const p of DATA.puzzles) {
    const j = new C.Judge(p.solutions);
    j.solutions.forEach((sol) => sol.forEach((s) => assert(Math.abs(C.polygonArea(s.vertices) - C.AREA[s.type]) < 1e-6, p.id + ' ' + s.type)));
  }
});
test('상: 각도·뒤집기가 맞고 위치만 조금 어긋나면 "rotate"/"flip"이 아님', () => {
  for (const id of ['forest_s1', 'forest_s2', 'forest_s3', 'forest_s4']) {
    const p = puzzle(id);
    const j = new C.Judge(p.solutions);
    p.pieces.forEach((pc) => {
      const c = C.centroid(pc.vertices);
      assert(j.classifyMiss(pc.type, pc.rot, pc.flip, [c[0] + 0.5, c[1]], [], 0.8) === null, id + ' ' + pc.id);
    });
  }
});
test('힌트 3단계 자세: 칸마다 맞는 (rot, flip)을 찾음', () => {
  for (const p of DATA.puzzles) for (const sol of p.solutions) for (const s of sol) {
    assert(C.posesForSlot(s.type, s.vertices).length > 0, p.id + ' ' + s.type);
  }
});
test('저장 형식: 조각별 좌표·각도·뒤집기·색 + 꼭짓점, 7조각 안 겹치면 shadowReady', () => {
  const p = puzzle('forest_s3');
  const pieces = p.pieces.map((x) => {
    const c = C.centroid(x.vertices);
    return { id: x.id, type: x.type, rot: x.rot, flip: x.flip, cx: c[0], cy: c[1], color: x.hex, colorName: x.color };
  });
  const art = C.serializeArt(pieces, { now: Date.UTC(2026, 11, 8) });
  assert(art.pieces.length === 7 && art.shadowReady, 'shadowReady');
  art.pieces.forEach((q) => {
    const src = p.pieces.find((x) => x.id === q.id);
    assert(q.pos[0] === src.pos[0] && q.pos[1] === src.pos[1], 'pos ' + q.id);
    assert(typeof q.rot === 'number' && typeof q.flip === 'boolean' && q.color, 'fields');
  });
  const j = new C.Judge([C.artToSolution(art)]);
  assert(j.trySnap('S', art.vertices.S2, [], 0.35), '문제 내기 판정');
  const overl = pieces.map((x) => Object.assign({}, x, { cx: 3, cy: 3 }));
  assert(!C.serializeArt(overl).shadowReady, '겹치면 false');
});

console.log('[물감 섞기 4-3 표]');
test('표의 모든 줄', () => {
  const P = (n) => Colors.paint(n);
  const m = (a, b) => Colors.mix(a, b);
  const 주황 = m(P('빨강'), P('노랑')), 초록 = m(P('노랑'), P('파랑')), 보라 = m(P('빨강'), P('파랑'));
  const 연두 = m(P('노랑'), 초록), 갈색 = m(주황, P('파랑'));
  const rows = [
    [주황, '주황'], [초록, '초록'], [보라, '보라'], [m(P('빨강'), P('하양')), '분홍'],
    [m(P('파랑'), P('하양')), '하늘색'], [m(P('노랑'), P('하양')), '연한 노랑'], [연두, '연두'],
    [m(주황, P('하양')), '살구색'], [m(초록, P('하양')), '연한 초록'], [m(보라, P('하양')), '연보라'],
    [m(연두, P('하양')), '연한 연두'], [m(P('하양'), P('검정')), '회색'], [m(P('빨강'), P('검정')), '진한 빨강'],
    [m(P('파랑'), P('검정')), '남색'], [m(초록, P('검정')), '진초록'], [m(보라, P('검정')), '진한 보라'],
    [m(주황, P('검정')), '진한 주황'], [m(P('노랑'), P('검정')), '카키색'], [m(연두, P('검정')), '진한 연두'],
    [갈색, '갈색'], [m(초록, P('빨강')), '갈색'], [m(보라, P('노랑')), '갈색'], [m(갈색, P('하양')), '베이지'],
    [m(갈색, P('검정')), '고동색'], [m(P('빨강'), P('빨강')), '빨강'], [m(연두, P('파랑')), '초록'],
  ];
  rows.forEach(([r, want]) => assert(r.name === want && r.hex === Colors.PALETTE[want], `${r.name} != ${want}`));
});
test('회색은 하양 + 검정만: 색 + 하양 + 검정은 섞지 않음', () => {
  const P = (n) => Colors.paint(n);
  const m = (a, b) => Colors.mix(a, b);
  assert(m(P('하양'), P('검정')).name === '회색');
  assert(m(m(P('빨강'), P('하양')), P('검정')).refused, '분홍 + 검정');
  assert(m(m(P('파랑'), P('검정')), P('하양')).refused, '남색 + 하양');
  assert(m(m(P('하양'), P('검정')), P('빨강')).refused, '회색 + 빨강');
});
test('하에서 나오는 결과는 기본 4색 + 주황·초록·보라·분홍·하늘색·연한 노랑뿐', () => {
  const base = ['빨강', '노랑', '파랑', '하양'];
  const allowed = new Set(base.concat(['주황', '초록', '보라', '분홍', '하늘색', '연한 노랑']));
  for (const a of base) for (const b of base) assert(allowed.has(Colors.mix(Colors.paint(a), Colors.paint(b)).name));
});
test('조사: 보라가 됐다 / 빨강이 됐다 / 보라야 / 빨강이야', () => {
  assert(Colors.iGa('보라') === '보라가' && Colors.iGa('빨강') === '빨강이');
  assert(Colors.iya('보라') === '보라야' && Colors.iya('초록') === '초록이야');
});

console.log('[자동 조절 7-3]');
test('처음 푼 문제 4개 중 깔끔 3번 → 올림', () => {
  let s = Rules.initPlace('하');
  ['clean', 'clean', 'help', 'clean'].forEach((r, i) => { s = Rules.record(s, { result: r, firstTime: true, id: 'a' + i }).state; });
  assert(s.level === '중', s.level);
});
test('다시 푼 문제도 셈: 같은 문제 깔끔 3번은 그대로, 4번 모두 깔끔이면 올림', () => {
  let s = Rules.initPlace('하');
  for (let i = 0; i < 3; i++) s = Rules.record(s, { result: 'clean', id: 'a' }).state;
  assert(s.level === '하', '3번');
  s = Rules.record(s, { result: 'clean', id: 'a' }).state;
  assert(s.level === '중', '4번');
});
test('처음 [깔끔, 깔끔, 도움] 뒤 다시 푼 깔끔이 이어지면 결국 올라감(막히지 않음)', () => {
  let s = Rules.initPlace('하');
  ['clean', 'clean', 'help'].forEach((r, i) => { s = Rules.record(s, { result: r, id: 'p' + i }).state; });
  for (let i = 0; i < 4 && s.level === '하'; i++) s = Rules.record(s, { result: 'clean', id: 'p0' }).state;
  assert(s.level === '중', s.level);
});
test('진단 결과는 올리기와 같음: 그 뒤 같이 성공 2번 연속이면 바로 내림', () => {
  let s = Rules.fromDiagnosis('상');
  s = Rules.record(s, { result: 'together', id: 's1' }).state;
  s = Rules.record(s, { result: 'together', id: 's3' }).state;
  assert(s.level === '중', s.level);
});
test('진단 3번(상): 힌트 1단계 이하여도 문제 전체 틀림 3번 이상이거나 자동 힌트면 중', () => {
  assert(Rules.diagnose(3, 1, 2, false).level === '상');
  assert(Rules.diagnose(3, 1, 7, false).level === '중');
  assert(Rules.diagnose(3, 0, 0, true).level === '중');
});
test('결과 판정은 문제 전체 틀림으로: 하 3번 틀리면 도움 성공', () => {
  assert(Rules.resultOf(1, { misses: 2, level: '하' }) === 'clean');
  assert(Rules.resultOf(1, { misses: 3, level: '하' }) === 'help');
  assert(Rules.resultOf(0, { misses: 0, level: '상', auto: true }) === 'help');
});
test('최근 3문제 중 같이 성공 2번 → 도움 켜기, 도움 뒤 같이 2번 → 내림', () => {
  let s = Rules.initPlace('중');
  s = Rules.record(s, { result: 'together', firstTime: true, id: 'a' }).state;
  s = Rules.record(s, { result: 'together', firstTime: true, id: 'b' }).state;
  assert(s.help && s.level === '중', 'help');
  s = Rules.record(s, { result: 'together', firstTime: false, id: 'a' }).state;
  s = Rules.record(s, { result: 'together', firstTime: false, id: 'b' }).state;
  assert(s.level === '하' && !s.help, 'down ' + s.level);
});
test('올린 직후 같이 성공 2번 연속 → 바로 내림', () => {
  let s = Rules.initPlace('하');
  ['clean', 'clean', 'clean'].forEach((r, i) => { s = Rules.record(s, { result: r, firstTime: true, id: 'a' + i }).state; });
  assert(s.level === '중');
  s = Rules.record(s, { result: 'together', firstTime: true, id: 'm1' }).state;
  s = Rules.record(s, { result: 'together', firstTime: true, id: 'm2' }).state;
  assert(s.level === '하', s.level);
});
test('도움 켠 상태에서 깔끔 2번 연속 → 도움 끔', () => {
  let s = Object.assign(Rules.initPlace('상'), { help: true, helpSince: 0 });
  s = Rules.record(s, { result: 'clean', firstTime: false, id: 'a' }).state;
  s = Rules.record(s, { result: 'clean', firstTime: false, id: 'b' }).state;
  assert(!s.help);
});

test('needFlip이 아닌 상 퍼즐은 안 뒤집고 풀 세트가 있음', () => {
  for (const p of DATA.puzzles.filter((x) => x.level === '상')) {
    const noFlip = p.solutions.filter((sol) => sol.every((s) => C.posesForSlot(s.type, s.vertices).some((q) => !q.flip)));
    if (!p.needFlip) assert(noFlip.length > 0, p.id + ' 안 뒤집는 세트 없음');
  }
  for (const id of ['forest_s1', 'forest_s6']) {
    const p = puzzle(id);
    const noFlip = p.solutions.filter((sol) => sol.every((s) => C.posesForSlot(s.type, s.vertices).some((q) => !q.flip)));
    console.log(`       ${id}: 안 뒤집는 세트 ${noFlip.length} / ${p.solutions.length}`);
  }
});

console.log(`\n${pass} 통과, ${fail} 실패`);
process.exit(fail ? 1 : 0);
