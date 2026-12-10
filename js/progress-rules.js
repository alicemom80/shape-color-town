/* 자동 조절 규칙(기획서 7-3)과 진단(7-2). 화면과 무관한 순수 함수. */
(function (root) {
  'use strict';

  const LEVELS = ['하', '중', '상'];
  const KEEP = 12;

  function initPlace(level) {
    return { level, auto: true, help: false, sinceChange: 0, lastChange: null,
      recent: [], firstAtLevel: [], atLevel: [], seen: [], helpResults: [], afterChange: [] };
  }

  const push = (arr, v) => arr.concat([v]).slice(-KEEP);
  const count = (arr, v) => arr.filter((x) => x === v).length;

  function changeLevel(s, dir) {
    const i = LEVELS.indexOf(s.level) + dir;
    if (i < 0 || i >= LEVELS.length) return s;
    return Object.assign({}, s, { level: LEVELS[i], help: false, sinceChange: 0, lastChange: dir > 0 ? 'up' : 'down',
      firstAtLevel: [], atLevel: [], seen: [], helpResults: [], afterChange: [], recent: [] });
  }

  /**
   * 문제 하나 결과 기록. result: 'clean' | 'help' | 'together'
   * 돌려줌: { state(새 객체), event: 'up'|'down'|'helpOn'|'helpOff'|null }
   */
  function record(prev, { result, firstTime, id }) {
    // 이번 단계에 들어온 뒤 처음 푼 문제인지(id를 주면 여기서 셈). 진단에서 푼 문제도 셈.
    const seen = prev.seen || [];
    const first = id ? !seen.includes(id) : !!firstTime;
    let s = Object.assign({}, prev, {
      recent: push(prev.recent, result),
      firstAtLevel: first ? push(prev.firstAtLevel || [], result) : (prev.firstAtLevel || []),
      atLevel: push(prev.atLevel || [], result),
      seen: id && !seen.includes(id) ? seen.concat([id]) : seen,
      afterChange: push(prev.afterChange || [], result),
      sinceChange: prev.sinceChange + 1,
    });
    if (!s.auto) return { state: s, event: null };

    // 바로 내리기: 올린 직후 그 단계 첫 문제부터 같이 성공 2번 연속
    if (s.lastChange === 'up' && s.afterChange.length === 2 && count(s.afterChange, 'together') === 2) {
      return { state: changeLevel(s, -1), event: 'down' };
    }
    if (s.help) {
      s = Object.assign({}, s, { helpResults: push(s.helpResults, result) });
      const last2 = s.helpResults.slice(-2);
      if (last2.length === 2 && count(last2, 'clean') === 2) {
        return { state: Object.assign({}, s, { help: false, helpResults: [] }), event: 'helpOff' };
      }
      if (count(s.helpResults.slice(-3), 'together') >= 2) {
        if (s.level === LEVELS[0]) return { state: Object.assign({}, s, { helpResults: [] }), event: null };
        return { state: changeLevel(s, -1), event: 'down' };
      }
      return { state: s, event: null };
    }
    if (count(s.recent.slice(-3), 'together') >= 2) {
      return { state: Object.assign({}, s, { help: true, helpResults: [] }), event: 'helpOn' };
    }
    const f = s.firstAtLevel;
    const all4 = s.atLevel.slice(-4);
    // 처음 푼 문제 3개 이상 중 최근 4개에 깔끔 3번, 또는(처음 푸는 문제가 모자랄 때) 다시 푼 것까지 최근 4개 모두 깔끔
    const upByFirst = f.length >= 3 && count(f.slice(-4), 'clean') >= 3;
    const upByAll = all4.length === 4 && count(all4, 'clean') === 4;
    if (s.level !== LEVELS[2] && (upByFirst || upByAll)) {
      return { state: changeLevel(s, +1), event: 'up' };
    }
    return { state: s, event: null };
  }

  // 문제 전체 틀림이 이보다 많으면 깔끔이 아님(단계별)
  const MISS_LIMIT = { '하': 2, '중': 3, '상': 4 };

  /**
   * 결과 종류. maxHint: 쓴 힌트 단계, opts.misses: 문제 전체 틀림 수, opts.auto: 자동 힌트(멈춤) 받음
   */
  function resultOf(maxHint, opts) {
    const o = opts || {};
    if (maxHint >= 3) return 'together';
    if (maxHint === 2 || o.auto) return 'help';
    if (o.misses !== undefined && o.level && o.misses > MISS_LIMIT[o.level]) return 'help';
    return 'clean';
  }

  /** 진단 결과를 쓸 때: '올리기'와 똑같이(바로 내리기 적용) */
  function fromDiagnosis(level) {
    return Object.assign(initPlace(level), { lastChange: 'up', afterChange: [] });
  }

  /**
   * 진단(7-2). maxHint: 쓴 힌트 단계, misses: 문제 전체 틀림, auto: 자동 힌트 받음
   * 3번(상)은 '틀림 2번 이하 + 자동 힌트 없음'일 때만 상
   */
  function diagnose(step, maxHint, misses, auto) {
    if (step === 1) return maxHint >= 3 ? { next: null, level: '하' } : { next: 2 };
    if (step === 2) {
      if (maxHint >= 3) return { next: null, level: '하' };
      if (maxHint === 2 || auto) return { next: null, level: '중' };
      return { next: 3 };
    }
    const clean = maxHint <= 1 && !auto && (misses === undefined || misses <= 2);
    return { next: null, level: clean ? '상' : '중' };
  }

  const Rules = { LEVELS, initPlace, record, resultOf, diagnose, fromDiagnosis, MISS_LIMIT };
  root.TG = root.TG || {};
  root.TG.Rules = Rules;
  if (typeof module !== 'undefined') module.exports = Rules;
})(typeof window !== 'undefined' ? window : globalThis);
