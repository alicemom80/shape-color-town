/*
 * 휴대폰·태블릿을 세로로 들고 있어도 앱은 가로로 보인다: 화면 전체를 시계 방향 90도 돌림(다른 수학 앱과 같은 방식).
 * 안드로이드는 처음 누를 때 전체 화면 + 가로 고정을 시도. 아이폰처럼 고정이 안 되는 곳은 돌려 보여 주기로 해결.
 * 손가락 좌표는 stagePoint / fraction 으로 바꿔 써야 돌린 화면에서도 맞음.
 */
(function (root) {
  'use strict';
  const TG = root.TG = root.TG || {};
  const ROTATED_QUERY = '(orientation: portrait) and (pointer: coarse)';

  const isRotated = () => !!root.matchMedia && root.matchMedia(ROTATED_QUERY).matches;

  /** 화면의 점이 사각형 r(돌리기 전 기준 요소) 안에서 어디쯤인지 비율(0~1) [가로, 세로] */
  function fraction(r, e) {
    return isRotated()
      ? [(e.clientY - r.top) / r.height, (r.right - e.clientX) / r.width]
      : [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  }

  /** 손가락 위치를 무대 좌표(1280x800)로 */
  function stagePoint(e) {
    const [fx, fy] = fraction(document.getElementById('stage').getBoundingClientRect(), e);
    return [fx * 1280, fy * 800];
  }

  function enterFullscreen() {
    const page = document.documentElement;
    if (!page.requestFullscreen || document.fullscreenElement) return;
    if (!root.matchMedia('(pointer: coarse)').matches) return;
    if (root.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) return;
    if (TG.Outside && TG.Outside.isInApp()) return;
    page.requestFullscreen({ navigationUI: 'hide' })
      .then(() => root.screen.orientation && root.screen.orientation.lock && root.screen.orientation.lock('landscape'))
      .catch(() => {});   // 막혀도 앱은 그대로 쓸 수 있음
  }
  document.addEventListener('pointerup', enterFullscreen, { once: true });

  TG.Rotation = { isRotated, fraction, stagePoint };
})(window);
