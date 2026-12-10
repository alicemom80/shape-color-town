/*
 * 카카오톡·인스타 같은 앱 안 브라우저에서는 폰·태블릿의 기본 브라우저로 연다.
 * 자동으로 안 열리면(아이폰 등) 주소를 복사하고, 브라우저에 붙여 넣도록 알려 준다.
 */
(function (root) {
  'use strict';
  const TG = root.TG = root.TG || {};
  const INAPP_UA = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|everytimeApp/i;
  const KAKAO_UA = /KAKAOTALK/i;
  const OPEN_WAIT_MS = 1500;   // 이 뒤에도 화면이 그대로면 주소 복사로 바꿈
  const TOAST_MS = 6000;       // 어른이 읽을 시간
  const COPIED = '주소를 복사했어요. 사파리나 크롬을 열고 주소창에 붙여 넣어 주세요.';
  const COPY_FAIL = '주소창을 길게 눌러 주소를 복사한 뒤, 사파리나 크롬에서 열어 주세요.';

  const isInApp = (ua = navigator.userAgent) => INAPP_UA.test(ua);

  /** 기본 브라우저를 여는 주소. 자동으로 열 방법이 없으면 null */
  function outsideUrl(ua, page) {
    if (KAKAO_UA.test(ua)) return `kakaotalk://web/openExternal?url=${encodeURIComponent(page.href)}`;
    if (/android/i.test(ua)) return `intent://${page.host}${page.pathname}${page.search}#Intent;scheme=https;end`;
    return null;
  }

  function toast(text) {
    const old = document.querySelector('.outside-toast');
    if (old) old.remove();
    const t = document.createElement('div');
    t.className = 'outside-toast';
    t.setAttribute('role', 'status');
    t.textContent = text;
    t.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);width:min(88vw,560px);padding:16px 20px;'
      + 'background:#fff;color:#5a3716;border:3px solid #c98d45;border-radius:18px;font-size:18px;text-align:center;z-index:9999';
    document.body.appendChild(t);
    setTimeout(() => t.remove(), TOAST_MS);
  }

  function copyByTextarea(text) {
    const box = document.createElement('textarea');
    box.value = text;
    box.setAttribute('readonly', '');
    box.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(box);
    box.select();
    box.setSelectionRange(0, text.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { console.warn('[open-outside] 주소를 복사할 수 없습니다.', e); }
    box.remove();
    return ok;
  }

  function copyAddress() {
    const url = location.href;
    const done = (ok) => toast(ok ? COPIED : COPY_FAIL);
    if (!navigator.clipboard || !navigator.clipboard.writeText) { done(copyByTextarea(url)); return; }
    navigator.clipboard.writeText(url).then(() => done(true), () => done(copyByTextarea(url)));
  }

  function openOutside() {
    const target = outsideUrl(navigator.userAgent, location);
    if (!target) { copyAddress(); return; }
    location.href = target;
    setTimeout(() => { if (!document.hidden) copyAddress(); }, OPEN_WAIT_MS);
  }

  TG.Outside = { isInApp, outsideUrl, openOutside };
})(window);
