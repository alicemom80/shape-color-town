/* 대표 색 한 벌(기획서 3-5)과 물감 섞기 규칙(4-3), 색 이름 말 만들기 */
(function (root) {
  'use strict';

  const PALETTE = {
    '빨강': '#E53935', '주황': '#FB8C00', '노랑': '#FDD835', '초록': '#2E9E44', '파랑': '#1976D2',
    '보라': '#9C27B0', '분홍': '#F48FB1', '연두': '#9CCC2C', '갈색': '#7B4A2A', '하양': '#FFFFFF',
    '검정': '#212121', '회색': '#9E9E9E', '살구색': '#FFCC80', '연한 노랑': '#FFF59D',
    '연한 연두': '#C6E98E', '연한 초록': '#A5D6A7', '하늘색': '#81D4FA', '연보라': '#CE93D8',
    '베이지': '#C8A27E', '진한 빨강': '#9A1B1B', '진한 주황': '#B35A00', '카키색': '#8A7A12',
    '진한 연두': '#5A7A12', '진초록': '#1B5E20', '남색': '#0D3C8C', '진한 보라': '#5A1670',
    '고동색': '#4A2A16',
  };
  const BASIC7 = ['빨강', '주황', '노랑', '초록', '파랑', '보라', '분홍'];
  const ADJ = { '빨강': '빨간', '노랑': '노란', '파랑': '파란', '하양': '하얀', '검정': '까만' };

  // 물감 성분: [빨, 노, 파, 하양, 검정]
  const BASE_PAINT = { '빨강': [1, 0, 0, 0, 0], '노랑': [0, 1, 0, 0, 0], '파랑': [0, 0, 1, 0, 0],
    '하양': [0, 0, 0, 1, 0], '검정': [0, 0, 0, 0, 1] };

  const LIGHT = { '빨강': '분홍', '파랑': '하늘색', '주황': '살구색', '보라': '연보라', '갈색': '베이지' };
  const DARK = { '노랑': '카키색', '파랑': '남색', '초록': '진초록', '갈색': '고동색' };

  /** 성분 → 이름(기획서 4-3 규칙) */
  function nameOf(c) {
    const [r, y, b, w, k] = c;
    let hue;
    if (r && y && b) hue = '갈색';
    else if (r && y) hue = '주황';
    else if (y && b) hue = y > b ? '연두' : '초록';
    else if (r && b) hue = '보라';
    else if (r) hue = '빨강';
    else if (y) hue = '노랑';
    else if (b) hue = '파랑';
    else hue = null;
    if (!hue) {
      if (w && k) return '회색';
      if (w) return '하양';
      if (k) return '검정';
      return null;
    }
    if (w && k) return null;   // 색 + 하양 + 검정은 섞지 않음(회색은 하양 + 검정만)
    if (w) return LIGHT[hue] || '연한 ' + hue;
    if (k) return DARK[hue] || '진한 ' + hue;
    return hue;
  }

  const add = (a, b) => a.map((v, i) => v + b[i]);

  /** 물감 두 개 섞기. 물감 = {name, comp}. 같은 색끼리는 그대로 */
  function mix(a, b) {
    if (a.name === b.name) return { name: a.name, comp: a.comp.slice(), hex: PALETTE[a.name] };
    const comp = add(a.comp, b.comp);
    const name = nameOf(comp);
    if (!name) return { name: null, comp: null, hex: null, refused: true };   // "이건 안 섞여~"
    return { name, comp, hex: PALETTE[name] };
  }

  function paint(name) {
    return { name, comp: BASE_PAINT[name].slice(), hex: PALETTE[name] };
  }

  function hasBatchim(word) {
    const code = word.trim().charCodeAt(word.trim().length - 1) - 0xac00;
    return code >= 0 && code <= 11171 && code % 28 !== 0;
  }
  const iGa = (w) => w + (hasBatchim(w) ? '이' : '가');
  const iya = (w) => w + (hasBatchim(w) ? '이야' : '야');
  const adj = (c) => ADJ[c] || c;

  function nameOfHex(hex) {
    const h = String(hex).toUpperCase();
    return Object.keys(PALETTE).find((k) => PALETTE[k] === h) || null;
  }

  const Colors = { PALETTE, BASIC7, BASE_PAINT, nameOf, mix, paint, hasBatchim, iGa, iya, adj, nameOfHex };
  root.TG = root.TG || {};
  root.TG.Colors = Colors;
  if (typeof module !== 'undefined') module.exports = Colors;
})(typeof window !== 'undefined' ? window : globalThis);
