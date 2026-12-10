/* 튜토리얼 도우미(튜토리얼.md): 손 그림 시범 → 아이가 따라 하기. 건너뛰기(닫기 아이콘)·다시 보기(재생 아이콘) */
(function (root) {
  'use strict';
  const TG = root.TG;
  const UI = TG.UI;
  const IDLE_REDEMO = 5000;
  const POLL = 150;

  const seen = (key) => !!(TG.Store.load().tut || {})[key];
  function markSeen(key) { TG.Store.update((s) => { s.tut = Object.assign({}, s.tut, { [key]: true }); }); }
  /** 처음 한 번만. 디버그 주소에서는 ?tut=1일 때만(자동 확인이 튜토리얼에 막히지 않게) */
  function shouldRun(app, key) {
    if (app.debug) return app.params.get('tut') === '1';
    return !seen(key);
  }

  /** 튜토리얼 하나: script(t)를 실행. t.say/t.hand/t.waitFor 사용. 끝나거나 건너뛰면 resolve */
  function run(app, rootEl, key, script) {
    const L = app.life();
    const hand = UI.makeHand(rootEl);
    let skipped = false, lastTouch = Date.now();
    const onTouch = () => { lastTouch = Date.now(); };
    rootEl.addEventListener('pointerdown', onTouch, true);
    let finish;
    const ended = new Promise((r) => { finish = r; });
    const skipBtn = UI.iconButton(rootEl, 'close', () => { skipped = true; TG.Voice.stop(); end(); }, { left: UI.POS.help + 'px', top: UI.POS.top + 'px' });   // 도움 버튼 자리에 건너뛰기
    skipBtn.classList.add('pin-r', 'pin-stack1');
    skipBtn.style.setProperty('--dx', `${UI.POS.settings - UI.POS.help}px`);
    skipBtn.classList.add('tut-skip');
    app.tutorRunning = true;
    app.chromeSync();   // 도움 버튼은 튜토리얼 중 숨김
    function end() {
      if (!hand.el.isConnected) return;
      hand.remove(); skipBtn.remove();
      rootEl.removeEventListener('pointerdown', onTouch, true);
      app.tutorRunning = false;
      app.chromeSync();
      markSeen(key);
      finish(!skipped);
    }
    const t = {
      hand,
      get skipped() { return skipped || !L.alive(); },
      async say(k, pose) {
        if (t.skipped) return;
        if (pose === 'happy') app.elephant.cheer();
        else if (pose) app.elephant.anim(pose === 'think' ? 'tilt' : pose, 1600);
        await L.say(UI.line('tutorial.' + k));
      },
      wait: (ms) => (t.skipped ? Promise.resolve() : UI.wait(ms)),
      /** 아이 동작 기다리기: check()가 참이 될 때까지. 5초 가만히 있으면 demo()를 한 번 더(대사 없음) */
      waitFor(check, demo) {
        lastTouch = Date.now();
        return new Promise((res) => {
          let busy = false;
          const id = setInterval(async () => {
            if (t.skipped || check()) { clearInterval(id); res(); return; }
            if (!busy && demo && Date.now() - lastTouch > IDLE_REDEMO) {
              busy = true; lastTouch = Date.now();
              try { await demo(); } catch (e) { TG.Store.lastError = String(e && e.message); }
              busy = false;
            }
          }, POLL);
        });
      },
    };
    (async () => {
      try { await script(t); } catch (e) { TG.Store.lastError = String(e && e.message); }
      end();
    })();
    return ended;
  }

  /** 게임 화면 오른쪽 위 [도움][듣기]: 도움=튜토리얼 다시 보기, 듣기=지금 문제 다시 듣기(app.js chrome 버튼) */
  function replayButton(app, rootEl, onReplay) {
    app.helpFn = () => { if (!app.tutorRunning) onReplay(); };
    app.chromeSync();
  }

  TG.Tutor = { run, shouldRun, seen, markSeen, replayButton };
})(window);
