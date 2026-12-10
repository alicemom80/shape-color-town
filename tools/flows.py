"""처음부터 끝까지 흐름 확인(실제 마우스, 자동 재생 허용 플래그 없음).
- 시작 → 진단 3문제(물고기·토끼·새) → 지도, 음성 재생 수
- 괴물 식당(틀린 색 → 맞는 색), 물감 공방(주황 만들기), 식당 → 공방 → 식당 왕복
- 상상 정원: 완성 → 이름 → 저장 → 그림자 → 부모가 풀기
사용: python flows.py
"""
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parents[1]
URL = (APP / "index.html").as_uri()
EXE = os.path.expanduser(r"~/AppData/Local/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-win64/chrome-headless-shell.exe")


class Runner:
    def __init__(self, page):
        self.page = page

    def ev(self, js):
        return self.page.evaluate(js)

    def px(self, board_expr, ux, uy):
        return self.ev(f"""() => {{ const b = {board_expr}; const r = TG.App.stage.getBoundingClientRect(); const s = r.width / 1280;
            const [x, y] = b.toPx({ux}, {uy}); return [r.left + x*s, r.top + y*s]; }}""")

    def drag(self, a, b, steps=14):
        pg = self.page
        pg.mouse.move(*a)
        pg.mouse.down()
        for k in range(1, steps + 1):
            pg.mouse.move(a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps)
            pg.wait_for_timeout(16)
        pg.wait_for_timeout(180)
        pg.mouse.move(b[0] + 1, b[1])
        pg.wait_for_timeout(40)
        pg.mouse.up()
        self.page.wait_for_timeout(450)

    def piece(self, board_expr, pid):
        return self.ev(f"() => {{ const p = {board_expr}.pieces.find(q => q.id === '{pid}'); return {{cx: p.cx, cy: p.cy, rot: p.rot, flip: p.flip, state: p.state}}; }}")

    def tap_piece(self, board_expr, pid, n):
        for _ in range(n):
            p = self.piece(board_expr, pid)
            self.page.mouse.click(*self.px(board_expr, p["cx"], p["cy"]))
            self.page.wait_for_timeout(320)

    def drag_piece_to(self, board_expr, pid, tx, ty):
        p = self.piece(board_expr, pid)
        self.drag(self.px(board_expr, p["cx"], p["cy"]), self.px(board_expr, tx, ty + 1))


def solve_forest(r, wait_after=9000):
    """지금 퍼즐 숲 문제를 기본 정답으로 풀기(톡 수만큼 돌리고 끌기)."""
    B = "TG.App.current.inst.game.board"
    info = r.ev("""() => { const g = TG.App.current.inst.game; return { id: g.puzzle.id, level: g.level,
        pieces: g.puzzle.pieces.filter(p => !p.preplaced).map(p => ({ id: p.id, type: p.type, rot: p.rot, flip: p.flip,
          c: TG.TangramCore.centroid(p.vertices), tray: p.tray })) }; }""")
    for p in info["pieces"]:
        if info["level"] == "상":
            if p["flip"]:
                r.tap_piece(B, p["id"], 1)  # 선택
                r.page.click(".btn-flip")
                r.page.wait_for_timeout(400)
                cur = r.piece(B, p["id"])["rot"]
            else:
                cur = 0
            taps = ((p["rot"] - cur) % 360) // 45
            # 네모·기울어진 네모·세모는 대칭이 있어도 기본 정답 각도까지 돌림
            r.tap_piece(B, p["id"], taps)
        elif info["level"] == "중":
            r.tap_piece(B, p["id"], p["tray"]["taps"])
        r.drag_piece_to(B, p["id"], p["c"][0], p["c"][1])
    r.page.wait_for_timeout(wait_after)
    return info["id"]


def main():
    out = {}
    errors = []
    with sync_playwright() as pw:
        kw = {"executable_path": EXE} if os.path.exists(EXE) else {}
        browser = pw.chromium.launch(**kw)          # 자동 재생 허용 플래그 없이
        ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))
        page.on("console", lambda m: errors.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
        r = Runner(page)

        # 1) 시작 → 진단 3문제 → 지도
        page.goto(URL)
        page.wait_for_timeout(700)
        page.click(".play-btn")
        for _ in range(40):
            page.wait_for_timeout(500)
            if r.ev("() => TG.App.current.name") == "forest":
                break
        solved = []
        for _ in range(3):
            if r.ev("() => TG.App.current.name") != "forest":
                break
            page.wait_for_timeout(1500)
            solved.append(solve_forest(r, wait_after=1000))
            for _ in range(40):   # 완성 연출·칭찬·별이 끝나 다음 문제(또는 지도)로 갈 때까지
                page.wait_for_timeout(500)
                if r.ev("() => TG.App.current.name") != "forest" or r.ev("() => !TG.App.current.inst.game.done"):
                    break
        out["diagnosis"] = {"solved": solved, "scene": r.ev("() => TG.App.current.name"),
                            "store": r.ev("() => ({ d: TG.Store.load().diagnosis, forest: TG.Store.load().places.forest.level, rest: TG.Store.load().places.restaurant.level, stars: TG.Store.load().stars })"),
                            "voicePlayed": r.ev("() => TG.Voice.played"), "voiceMissing": r.ev("() => Array.from(TG.Voice.missing)")}
        print("diagnosis", out["diagnosis"])

        # 2) 괴물 식당 하: 틀린 색 → 맞는 색
        stars0 = r.ev("() => TG.Store.load().stars")
        page.goto(URL + "?debug=1&scene=restaurant&level=하&order=1")
        page.wait_for_timeout(3500)
        RB = "TG.App.current.inst.board"
        mouth = [500 / 96, 520 / 96]
        yellow = r.ev(f"() => {RB}.pieces.find(p => p.colorName === '노랑').id")
        r.drag_piece_to(RB, yellow, *mouth)
        page.wait_for_timeout(2500)
        miss = r.ev("() => TG.App.current.inst.customer.misses")
        red = r.ev(f"() => {RB}.pieces.find(p => p.colorName === '빨강').id")
        r.drag_piece_to(RB, red, *mouth)
        page.wait_for_timeout(6000)
        out["restaurant"] = {"missAfterYellow": miss, "scene": r.ev("() => TG.App.current.name"), "starsGained": r.ev("() => TG.Store.load().stars") - stars0}
        print("restaurant", out["restaurant"])

        # 3) 식당 상(주황 없음) → 공방에서 주황 → 식당으로 돌아와 두 개 주기
        stars0 = r.ev("() => TG.Store.load().stars")
        page.goto(URL + "?debug=1&scene=restaurant&level=상&order=15&fast=1")
        page.wait_for_timeout(7000)
        pot_visible = r.ev("() => !document.querySelector('.btn.glow') ? false : true")
        page.click(".btn.glow")
        page.wait_for_timeout(2500)
        in_ws = r.ev("() => TG.App.current.name")

        def jelly_xy(name):
            return r.ev(f"""() => {{ const j = TG.App.current.inst.jellies.find(x => x.paint.name === '{name}' && x.where === 'tray');
                const b = j.el.getBoundingClientRect(); return [b.left + b.width/2, b.top + b.height/2]; }}""")
        pot = r.ev("() => { const r = TG.App.stage.getBoundingClientRect(); const s = r.width/1280; return [r.left + 500*s, r.top + 380*s]; }")
        r.drag(jelly_xy("빨강"), pot)
        page.wait_for_timeout(600)
        r.drag(jelly_xy("노랑"), pot)
        page.wait_for_timeout(9000)
        back = r.ev("() => TG.App.current.name")
        oranges = r.ev(f"() => {RB}.pieces.filter(p => p.colorName === '주황' && p.shape === '세모').map(p => p.id)")
        for oid in oranges[:2]:
            r.drag_piece_to(RB, oid, *mouth)
            page.wait_for_timeout(3500)
        page.wait_for_timeout(4000)
        out["paintRoundTrip"] = {"potButton": pot_visible, "wentTo": in_ws, "cameBack": back, "orangeJellies": len(oranges),
                                 "scene": r.ev("() => TG.App.current.name"), "starsGained": r.ev("() => TG.Store.load().stars") - stars0,
                                 "madeColors": r.ev("() => TG.Store.load().madeColors")}
        print("paint", out["paintRoundTrip"])

        # 4) 물감 공방 중: 초록 만들기(틀리게 한 번 섞고 → 맞게)
        page.goto(URL + "?debug=1&scene=workshop&level=중&task=초록")
        page.wait_for_timeout(2500)
        r.drag(jelly_xy("빨강"), pot); page.wait_for_timeout(500)
        r.drag(jelly_xy("파랑"), pot); page.wait_for_timeout(4500)
        wrong = r.ev("() => ({ misses: TG.App.current.inst.task.misses, shelf: TG.App.current.inst.jellies.filter(j => j.where === 'shelf').map(j => j.paint.name) })")
        r.drag(jelly_xy("노랑"), pot); page.wait_for_timeout(500)
        r.drag(jelly_xy("파랑"), pot); page.wait_for_timeout(7000)
        out["workshop"] = {"afterWrong": wrong, "scene": r.ev("() => TG.App.current.name")}
        print("workshop", out["workshop"])

        # 5) 상상 정원: 완성 → 이름 → 저장 → 그림자 → 풀기
        arts0 = r.ev("() => TG.Store.load().art.length")
        page.goto(URL + "?debug=1&scene=garden&state=built")
        page.wait_for_timeout(1500)
        page.click(".btn:has(svg circle[fill='#43a047'])")
        page.wait_for_timeout(2500)
        page.click(".icon-cell >> nth=3")
        page.wait_for_timeout(9000)
        saved = r.ev("() => { const a = TG.Store.load().art; return { n: a.length, last: a[a.length-1] && { name: a[a.length-1].nameIcon, ready: a[a.length-1].shadowReady, pieces: a[a.length-1].pieces.length } }; }")
        page.click(".btn.glow")
        page.wait_for_timeout(2500)
        GB = "TG.App.current.inst.board"
        slots = r.ev("""() => { const c = TG.App.current.inst.challenge; return c.art.pieces.map((p, i) => ({ id: p.id, rot: p.rot, flip: p.flip,
            c: TG.TangramCore.centroid(c.slots[i].vertices) })); }""")
        for s in slots:
            if s["flip"]:
                r.tap_piece(GB, s["id"], 0)
                p = r.piece(GB, s["id"])
                page.mouse.click(*r.px(GB, p["cx"], p["cy"]))   # 선택(톡 = 45°)
                page.wait_for_timeout(300)
                page.click(".btn:has(svg path[stroke-dasharray='5 4'])")
                page.wait_for_timeout(400)
            cur = r.piece(GB, s["id"])["rot"]
            r.tap_piece(GB, s["id"], ((s["rot"] - cur) % 360) // 45)
            r.drag_piece_to(GB, s["id"], s["c"][0], s["c"][1])
        page.wait_for_timeout(6000)
        out["garden"] = {"artBefore": arts0, "saved": saved, "solved": r.ev("() => TG.App.current.name === 'map' || !!(TG.App.current.inst.challenge && TG.App.current.inst.challenge.solved)"),
                         "states": r.ev(f"() => TG.App.current.name === 'garden' ? {GB}.pieces.map(p => p.state) : 'left'")}
        print("garden", out["garden"])
        browser.close()
    out["errors"] = errors
    (APP.parent / "감수" / "캡처" / "제작-1차" / "흐름확인결과.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
