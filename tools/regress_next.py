"""(축소판) 그림자 퍼즐 연속 풀이 + 장면별 짧은 회귀(상자 조각 겹침, 변신 그림 24개, 도형 틀, 물감, 시작→마을→카드).
퍼즐 숲 연속 풀이 회귀: 3문제 이상 이어 풀 때 이전 문제 조각(정답)·얼굴·변신 그림이 새 문제에 남지 않는지.
정원·식당도 다음 문제/다시 만들기에서 조각이 쌓이지 않는지 본다. http.server로 app 폴더를 연다.
사용: python regress_next.py  → 캡처는 감수/캡처/잔상회귀/
"""
import json
import socket
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from flows import APP, EXE  # noqa: E402

OUT = APP.parent / "감수" / "캡처" / "잔상회귀"
G = "TG.App.current.inst.game"

SOLVE = f"""() => {{ const g = {G}, b = g.board, C = TG.TangramCore;
  b.pieces.filter(p => p.state === 'tray').forEach(p => {{
    const slot = g.judge.consistent(g.placed())[0].free.find(q => q.type === p.type);
    const c = C.centroid(slot.vertices), pose = C.posesForSlot(p.type, slot.vertices)[0];
    Object.assign(p, {{ cx: c[0], cy: c[1], rot: pose.rot, vrot: pose.rot, flip: pose.flip, scale: 1, state: 'snapped', movable: false }});
    p.dirty = true; }});
  g.complete(); return g.puzzle.id; }}"""

STATE = f"""() => {{ const g = {G}, b = g.board;
  const layer = b.layer;
  return {{ id: g.puzzle.id, done: g.done, expected: g.puzzle.pieces.length,
    boardPieces: b.pieces.length, domPieces: layer.querySelectorAll('.tg-piece').length,
    snapped: b.pieces.filter(p => p.state === 'snapped').length,
    morph: document.querySelectorAll('.morph').length,
    oldBoardDead: !!(window.__oldBoard && window.__oldBoard.dead) }}; }}"""


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    port = s.getsockname()[1]
    s.close()
    return port


def forest_chain(page, url, res):
    page.goto(url + "?debug=1&scene=forest")
    page.wait_for_timeout(1200)
    steps = []
    for i in range(3):
        st = page.evaluate(STATE)
        steps.append(st)
        page.screenshot(path=str(OUT / f"forest-{i + 1}-시작.png"))
        page.evaluate(f"() => {{ window.__oldBoard = {G}.board; }}")
        page.evaluate(SOLVE)
        # 다음 문제가 시작될 때까지(완성 연출 2~3초 + 칭찬)
        prev = st["id"]
        for _ in range(60):
            page.wait_for_timeout(250)
            cur = page.evaluate("() => TG.App.current.name === 'forest' && " + G + " ? " + G + ".puzzle.id : null")
            if cur is None or cur != prev:
                break
        if page.evaluate("() => TG.App.current.name") != "forest":
            break
        page.wait_for_timeout(400)
        st2 = page.evaluate(STATE)
        st2["afterOf"] = prev
        steps.append(st2)
        page.screenshot(path=str(OUT / f"forest-{i + 1}-다음문제.png"))
    starts = [s for s in steps if "afterOf" in s]
    ok = len(starts) >= 2 and all(
        s["domPieces"] == s["expected"] == s["boardPieces"] and s["morph"] == 0 and s["oldBoardDead"] and s["id"] != s["afterOf"]
        for s in starts)
    res["forest_chain"] = {"steps": steps, "ok": ok}


TRAY_OK = """() => { const b = TG.App.current.inst.game.board, T = TG.Shadow.TRAY;
  const boxes = b.pieces.filter(p => p.state === 'tray').map(p => { const v = b.vertices(p).map(([x, y]) => b.toPx(x, y));
    const xs = v.map(q => q[0]), ys = v.map(q => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; });
  const inside = boxes.every(q => q[0] >= T.x0 - 1 && q[1] >= T.y0 - 1 && q[2] <= T.x1 + 1 && q[3] <= T.y1 + 1);
  let overlap = 0; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], c = boxes[j]; if (a[0] < c[2] - 1 && c[0] < a[2] - 1 && a[1] < c[3] - 1 && c[1] < a[3] - 1) overlap++; }
  return { n: boxes.length, inside, overlap, unit: TG.App.current.inst.game.unit }; }"""


def shadow_tray(page, url, res):
    """그림자 퍼즐: 하·중·상 24문제 모두 조각이 상자 안에 겹치지 않게(줄 맞춤 상자 기준), 1칸 크기 기록"""
    bad, units = [], []
    ids = page.evaluate("() => PUZZLE_DATA.puzzles.map(p => p.id)") if page.url.startswith("http") else []
    page.goto(url + "?debug=1&scene=title")
    page.wait_for_timeout(500)
    ids = page.evaluate("() => PUZZLE_DATA.puzzles.map(p => p.id)")
    for pid in ids:
        page.goto(url + f"?debug=1&scene=forest&puzzle={pid}")
        page.wait_for_timeout(350)
        r = page.evaluate(TRAY_OK)
        units.append(r["unit"])
        if not r["inside"] or r["overlap"] or r["n"] == 0:
            bad.append({pid: r})
    res["shadow_tray"] = {"bad": bad, "unitMin": min(units), "unitMax": max(units), "ok": not bad and len(ids) == 24}


def morph_files(page, url, res):
    """24개 변신 그림 파일이 모두 열리는지 + 도감 24칸"""
    page.goto(url + "?debug=1&scene=book")
    page.wait_for_timeout(800)
    r = page.evaluate("""async () => { const names = PUZZLE_DATA.puzzles.map(p => TG.Shadow.morphFile(p.name));
      const st = await Promise.all(names.map(n => fetch('assets/' + n, { method: 'HEAD' }).then(x => x.status, () => 0)));
      return { missing: names.filter((n, i) => !n || st[i] !== 200), cells: document.querySelectorAll('.book-cell').length }; }""")
    res["morph_book"] = dict(r, ok=not r["missing"] and r["cells"] == 24)


def inset_flow(page, url, res):
    """도형 틀: 모두 눌러 보기 → 바구니 → 하나씩 실제 마우스로 끌어 같은 구멍에(틀린 구멍은 튕김) → 별"""
    page.goto(url + "?debug=1&scene=inset&reset=1")
    page.wait_for_timeout(600)
    G = "TG.App.current.inst.game"
    for pos in page.evaluate(f"() => {G}.pieces.map(p => [p.x, p.y])"):
        page.mouse.click(pos[0], pos[1])
        page.wait_for_timeout(150)
    stars0 = page.evaluate("() => TG.Store.load().stars")
    wrong_tried, fills = False, 0
    for _ in range(80):
        page.wait_for_timeout(250)
        cur = page.evaluate(f"""() => {{ const g = {G}; if (!g.current || g.current.x !== 1105) return null;
          const h = g.holes.find(x => x.shape === g.current.shape), w = g.holes.find(x => x.shape !== g.current.shape && !x.filled);
          return {{ from: [g.current.x, g.current.y], to: [h.x, h.y], wrong: w ? [w.x, w.y] : null }}; }}""")
        if not cur:
            if page.evaluate(f"() => {G}.done"):
                break
            continue
        if not wrong_tried and cur["wrong"]:
            wrong_tried = True
            page.mouse.move(*cur["from"]); page.mouse.down(); page.mouse.move(*cur["wrong"], steps=8); page.mouse.up()
            page.wait_for_timeout(600)
            continue
        page.mouse.move(*cur["from"]); page.mouse.down(); page.mouse.move(*cur["to"], steps=8); page.mouse.up()
        fills += 1
        page.wait_for_timeout(500)
    page.wait_for_timeout(2500)
    r = page.evaluate(f"() => ({{ filled: {G}.holes.filter(h => h.filled).length, holes: {G}.holes.length, done: {G}.done, learned: (TG.Store.load().inset || {{}}).learned }})")
    r["stars"] = page.evaluate("() => TG.Store.load().stars") - stars0
    page.screenshot(path=str(OUT / "inset-done.png"))
    res["inset"] = dict(r, wrongTried=wrong_tried, ok=r["done"] and r["filled"] == r["holes"] and r["stars"] >= 1)


def paint_flow(page, url, res):
    """물감: 빨+노 문지르면 주황(미션 성공), 노랑 두 번+파랑도 초록(칸마다 0/1로 셈), 색+하양+검정은 안 섞임"""
    out = {}
    page.goto(url + "?debug=1&scene=paint&mission=paint_m1")
    page.wait_for_timeout(500)
    pts = "[[450,300],[700,300],[700,360],[450,360]]"
    page.evaluate(f"() => {{ const i = TG.App.current.inst; i.paintAt('빨강', {pts}); i.paintAt('노랑', {pts}); }}")
    page.wait_for_timeout(300)
    out["orange"] = page.evaluate("() => TG.App.current.inst.state.done")
    page.goto(url + "?debug=1&scene=paint&mission=paint_m2")
    page.wait_for_timeout(500)
    page.evaluate(f"() => {{ const i = TG.App.current.inst; i.paintAt('노랑', {pts}); i.paintAt('노랑', {pts}); i.paintAt('파랑', {pts}); }}")
    out["green"] = page.evaluate("() => TG.App.current.inst.state.done")
    page.goto(url + "?debug=1&scene=paint&mission=paint_s2")
    page.wait_for_timeout(500)
    page.evaluate(f"() => {{ const i = TG.App.current.inst; i.paintAt('빨강', {pts}); i.paintAt('노랑', {pts}); i.paintAt('하양', {pts}); i.paintAt('검정', {pts}); }}")
    out["lightOrangeKept"] = page.evaluate("() => { const c = TG.App.current.inst.state.counts; return (c['살구색'] || 0) > 0 && !c['회색']; }")
    # 실제 마우스: 팔레트 빨강 → 도화지 문지르기
    page.goto(url + "?debug=1&scene=paint&mission=paint_m1")
    page.wait_for_timeout(500)
    page.mouse.click(98, 607)
    page.mouse.move(500, 300); page.mouse.down(); page.mouse.move(650, 330, steps=10); page.mouse.up()
    out["mouseRed"] = page.evaluate("() => TG.App.current.inst.state.counts['빨강'] || 0") > 20
    page.screenshot(path=str(OUT / "paint.png"))
    res["paint"] = dict(out, ok=all(out.values()))


def title_flow(page, url, res):
    page.goto(url + "?debug=1&scene=title")
    page.wait_for_timeout(400)
    page.mouse.click(230, 260)
    page.wait_for_timeout(2500)
    a = page.evaluate("() => TG.App.current.name")
    page.goto(url + "?debug=1&scene=shapeTown")
    page.wait_for_timeout(400)
    page.mouse.click(290, 420)
    page.wait_for_timeout(2500)
    b = page.evaluate("() => TG.App.current.name")
    res["title_town_age"] = {"toTown": a, "toAge": b, "ok": a == "shapeTown" and b == "age"}


def other_scenes(page, url, res):
    missing, lines = set(), set()
    for fn in (shadow_tray, morph_files, inset_flow, paint_flow, title_flow):
        try:
            fn(page, url, res)
        except Exception as exc:  # 한 검사가 깨져도 나머지는 계속
            res[fn.__name__] = {"ok": False, "error": str(exc)}
        # 음성 파일 없는 대사·목록에 없는 대사(페이지마다 새로 시작하므로 검사마다 모음)
        missing.update(page.evaluate("() => Array.from(TG.Voice.missing)"))
        lines.update(page.evaluate("() => Array.from(TG.UI.missingLines)"))
    res["voice_missing"] = {"list": sorted(missing), "lines": sorted(lines), "ok": not missing and not lines}

def main():
    OUT.mkdir(parents=True, exist_ok=True)
    port = free_port()
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(port), "--bind", "127.0.0.1"], cwd=str(APP),
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    res, errors = {}, []
    try:
        time.sleep(1.0)
        url = f"http://127.0.0.1:{port}/index.html"
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=EXE, args=["--autoplay-policy=no-user-gesture-required"])
            page = browser.new_context(viewport={"width": 1280, "height": 800}).new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
            forest_chain(page, url, res)
            other_scenes(page, url, res)
            browser.close()
    finally:
        srv.terminate()
    res["errors"] = errors
    (OUT / "결과.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    for k, v in res.items():
        if k != "errors":
            print(k, "OK" if v.get("ok") else "FAIL", "" if v.get("ok") else json.dumps(v, ensure_ascii=False))
    print("errors", errors)
    return 0 if all(v.get("ok") for k, v in res.items() if k != "errors") and not errors else 1


if __name__ == "__main__":
    sys.exit(main())
