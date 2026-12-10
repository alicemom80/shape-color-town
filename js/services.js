/* 저장(localStorage), 음성(edge-tts 파일 → 없으면 Web Speech), 효과음(WebAudio 합성) */
(function (root) {
  'use strict';
  const TG = root.TG;

  // ---------------- 저장 ----------------
  const KEY = 'tangram.v1';
  const LOG_MAX = 300;
  const ART_MAX = 60;

  function today() {
    const d = new Date();
    const z = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  }

  function freshState() {
    return {
      schema: 1, createdAt: today(),
      diagnosis: { done: false, result: null, date: null },
      places: {
        forest: Object.assign(TG.Rules.initPlace('하'), { solved: [] }),
        restaurant: Object.assign(TG.Rules.initPlace('하'), { round: 0, maxCount: 3, confusions: {} }),
        workshop: Object.assign(TG.Rules.initPlace('하'), {}),
        garden: { artCount: 0 },
      },
      stars: 0, madeColors: [], everSolvedHa: false,
      levels: {},   // 게임별 카드(inset·shadow·paint): 새싹=하, 꽃=중, 열매=상
      playTime: { date: today(), usedSec: 0, limitMin: 15, extraMin: 0, warn: true },
      settings: { voice: true, sfx: true, music: true, volume: 0.8 },
      art: [], log: [],
    };
  }

  let memory = null;
  const Store = {
    load() {
      if (memory) return memory;
      let s = null;
      try {
        const raw = root.localStorage.getItem(KEY);
        if (raw) s = JSON.parse(raw);
      } catch (e) {
        s = null;   // 저장소를 못 쓰면(사생활 모드 등) 메모리로만 진행
      }
      memory = s && s.schema === 1 ? Object.assign(freshState(), s) : freshState();
      if (memory.playTime.date !== today()) {
        memory.playTime = Object.assign({}, memory.playTime, { date: today(), usedSec: 0, extraMin: 0 });
      }
      return memory;
    },
    save() {
      if (!memory) return false;
      memory.log = memory.log.slice(-LOG_MAX);
      try {
        root.localStorage.setItem(KEY, JSON.stringify(memory));
        return true;
      } catch (e) {
        Store.lastError = String(e && e.name);
        return false;
      }
    },
    update(fn) { fn(Store.load()); return Store.save(); },
    reset() {
      memory = freshState();
      try { root.localStorage.removeItem(KEY); } catch (e) { Store.lastError = String(e && e.name); }
      Store.save();
    },
    /** 작품 저장: 'saved' | 'full'(앨범 60개) | 'failed'(기기 저장 실패, 메모리에서도 되돌림) */
    addArt(art) {
      const s = Store.load();
      if (s.art.length >= ART_MAX) return 'full';
      s.art.push(art);
      s.places.garden.artCount = s.art.length;
      if (Store.save()) { delete s.saveFailedAt; Store.save(); return 'saved'; }
      s.art.pop();
      s.places.garden.artCount = s.art.length;
      s.saveFailedAt = new Date().toISOString();
      return 'failed';
    },
    /** 게임별 난이도(없으면 예전 age, 그것도 없으면 null) */
    levelOf(game) {
      const s = Store.load();
      return (s.levels && s.levels[game]) || s.age || null;
    },
    setLevel(game, lv) {
      Store.update((s) => { s.levels = Object.assign({}, s.levels, { [game]: lv }); s.age = lv; });
    },
    addLog(entry) {
      Store.update((s) => { s.log.push(Object.assign({ t: new Date().toISOString() }, entry)); });
    },
    ART_MAX, today,
  };

  // ---------------- 음성 ----------------
  const manifest = root.VOICE_MANIFEST || {};
  // 목록 값: "파일" 또는 [파일, 말 시작(초), 말 끝(초)] — 앞뒤 무음은 건너뜀
  const entryFile = (v) => (Array.isArray(v) ? v[0] : v);
  const entryTrim = (v) => (Array.isArray(v) && v[2] > v[1] ? [v[1], v[2]] : null);
  let current = null;       // {audio|utter, speaker, resolve}
  const listeners = [];

  function settings() { return Store.load().settings; }

  // 소리 요소 하나를 계속 다시 씀: 시작 버튼을 누를 때 한 번 풀어 두면(태블릿 자동 재생 제한) 이후 대사도 나옴
  let shared = null;
  function audioEl() {
    if (!shared) { shared = new Audio(); shared.preload = 'auto'; }
    return shared;
  }

  function stopCurrent() {
    if (!current) return;
    const c = current;
    current = null;
    try {
      if (c.audio) { c.audio.onended = null; c.audio.onerror = null; c.audio.onplaying = null; c.audio.pause(); }
      clearTimeout(c.endTimer);
      if (c.utter && root.speechSynthesis) root.speechSynthesis.cancel();
    } catch (e) { /* 이미 멈춘 소리 */ }
    c.resolve();
  }

  function estimate(text) { return Math.min(4000, 500 + text.length * 110); }

  const Voice = {
    missing: new Set(),
    played: 0,
    _el: () => audioEl(),
    /** 시작 버튼(사용자 손길) 안에서 불러 소리 요소를 풀어 둠 */
    unlock() {
      const first = entryFile(Object.values(manifest)[0]);
      if (!first) return;
      const a = audioEl();
      a.muted = true;
      a.src = first;
      const pr = a.play();
      const done = () => { if (!current) { a.pause(); } a.muted = false; };
      if (pr && pr.then) pr.then(done, done); else done();
      try { if (root.speechSynthesis) root.speechSynthesis.getVoices(); } catch (e) { /* 음성 합성 없음 */ }
    },
    onSpeak(fn) { listeners.push(fn); },
    isBusy() { return !!current; },
    stop: stopCurrent,
    /**
     * 말하기. speaker: el(코끼리) pc(조각·색 이름) mong ppul wagl
     * 조각 이름(pc)은 코끼리·괴물 말을 끊지 않는다(코끼리 대사가 우선).
     */
    say(text, speaker) {
      const sp = speaker || 'el';
      if (!text) return Promise.resolve();
      if (current && sp === 'pc' && current.speaker !== 'pc') return Promise.resolve();
      stopCurrent();
      listeners.forEach((fn) => fn(sp, text));
      const st = settings();
      if (!st.voice) return new Promise((r) => setTimeout(r, Math.min(900, estimate(text))));
      const item = manifest[sp + '|' + text];
      const file = item && entryFile(item);
      const trim = item && entryTrim(item);
      return new Promise((resolve) => {
        const entry = { speaker: sp, resolve };
        current = entry;
        const done = () => { if (current === entry) current = null; resolve(); };
        entry.resolve = done;
        // 소리가 끝났다는 신호를 못 받을 때를 대비한 안전 시간(파일은 길이를 안 뒤에 다시 맞춤)
        let fallbackTimer = setTimeout(done, file ? 12000 : estimate(text) + 2500);
        const finish = () => { clearTimeout(fallbackTimer); done(); };
        if (file) {
          const a = audioEl();
          entry.audio = a;
          a.muted = false;
          a.src = trim ? file + '#t=' + trim[0] : file;
          a.volume = st.volume;
          const ended = () => { Voice.played++; if (current === entry) a.pause(); finish(); };
          a.onended = ended;
          a.onerror = finish;
          a.onloadedmetadata = () => {
            if (current !== entry || !isFinite(a.duration)) return;
            clearTimeout(fallbackTimer);
            fallbackTimer = setTimeout(finish, a.duration * 1000 + 1500);
          };
          // 말이 끝난 시각에 바로 다음으로(뒤 무음 건너뜀)
          a.onplaying = () => {
            if (current !== entry || !trim) return;
            clearTimeout(entry.endTimer);
            entry.endTimer = setTimeout(() => { if (current === entry) ended(); }, Math.max(200, (trim[1] - a.currentTime) * 1000));
          };
          const pr = a.play();
          if (pr && pr.catch) pr.catch(() => finish());
          return;
        }
        Voice.missing.add(sp + '|' + text);
        if (!root.speechSynthesis || !root.SpeechSynthesisUtterance) { setTimeout(finish, estimate(text)); return; }
        try {
          const u = new root.SpeechSynthesisUtterance(text);
          u.lang = 'ko-KR';
          u.rate = 1.0;
          u.pitch = sp === 'el' || sp === 'mong' ? 1.4 : 1.0;
          u.volume = st.volume;
          u.onend = finish; u.onerror = finish;
          entry.utter = u;
          root.speechSynthesis.speak(u);
        } catch (e) { setTimeout(finish, estimate(text)); }
      });
    },
    async sayAll(lines, speaker) {
      for (const l of lines) await Voice.say(l, speaker);
    },
  };

  // ---------------- 효과음(코드로 합성, 외부 음원 없음) ----------------
  let ctx = null;
  function ac() {
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function tone(freq, dur, type, vol, slideTo, delay) {
    const c = ac();
    if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const v = (vol || 0.2) * settings().volume;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(c.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
  const SFX_DEF = {
    pick: () => tone(520, 0.09, 'sine', 0.15, 760),
    drop: () => tone(300, 0.12, 'sine', 0.15, 220),
    snap: () => { tone(1200, 0.05, 'square', 0.08); tone(1800, 0.06, 'sine', 0.12, null, 0.03); },
    boing: () => tone(260, 0.35, 'triangle', 0.18, 130),
    rotate: () => tone(640, 0.08, 'sine', 0.1, 900),
    flip: () => tone(420, 0.16, 'triangle', 0.12, 840),
    yum: () => { tone(330, 0.1, 'triangle', 0.2, 260); tone(392, 0.1, 'triangle', 0.2, 300, 0.15); },
    swirl: () => tone(300, 0.8, 'sine', 0.12, 900),
    star: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.22, 'sine', 0.13, null, i * 0.08)),
    tap: () => tone(700, 0.05, 'sine', 0.08),
  };
  const Sfx = {
    play(name) {
      if (!settings().sfx || !SFX_DEF[name]) return;
      try { SFX_DEF[name](); } catch (e) { /* 소리 장치 없음 */ }
    },
    unlock() { ac(); },
  };

  TG.Store = Store;
  TG.Voice = Voice;
  TG.Sfx = Sfx;
})(window);
