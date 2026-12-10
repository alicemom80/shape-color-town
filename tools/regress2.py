"""1차 감수 '꼭 고칠 것' 재현 절차를 그대로 돌려 고쳐졌는지 확인(Playwright, 실제 마우스·포인터 이벤트).
사용: python regress2.py   → 결과는 감수/캡처/제작-2차/회귀확인결과.json
"""
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from flows import EXE, URL, Runner  # noqa: E402

OUT = Path(__file__).resolve().parents[2] / "감수" / "캡처" / "제작-2차"
SPY = """() => { window.__said = []; window.__go = [];
  const s = TG.Voice.say; TG.Voice.say = (t, sp) => { window.__said.push(t); return s(t, sp); };
  const g = TG.App.go; TG.App.go = (n, p) => { window.__go.push(n); return g(n, p); }; }"""
B = "TG.App.current.inst.game.board"


def main():
    res, errors = {}, []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=EXE, args=["--autoplay-policy=no-user-gesture-required"])
        ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append("page:" + page.url[-60:] + " " + str(e) + " " + (e.stack or "")[:300]))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        r = Runner(page)

        def go(q, wait=900):
            page.goto(URL + q)
            page.wait_for_timeout(wait)
            r.ev(SPY)

        # T1 장면을 떠나면 하던 흐름이 멈춤
        go("?debug=1&scene=forest&state=done", 400)
        page.click(".btn-home")
        page.wait_for_timeout(300)
        page.click("[data-place=restaurant]")
        page.wait_for_timeout(8000)
        said = r.ev("() => window.__said")
        res["T1_leave_scene"] = {"go": r.ev("() => window.__go"), "now": r.ev("() => TG.App.current.name"),
                                 "forestLinesInRestaurant": [x for x in said if x in ("와, 다 만들었다!", "같은 모양 자리에 쏙!", "어떤 조각부터 할까?")],
                                 "ok": r.ev("() => TG.App.current.name") == "restaurant"}
        # T2 힌트2 빛이 X자가 아님(빛 자리 넓이 = 조각 넓이)
        go("?debug=1&scene=forest&puzzle=forest_h1&state=hint2&piece=P", 1500)
        area = r.ev(f"() => {{ const g = TG.App.current.inst.game; return g.glow ? TG.TangramCore.polygonArea(g.glow) : -1; }}")
        res["T2_glow_area"] = {"area": area, "ok": abs(area - 2) < 1e-6}
        page.screenshot(path=str(OUT / "05-힌트2-빛-기울어진네모.png"))
        # T3 잠긴 조각을 쟁반에 놓아도 막다른 길이 아님(힌트 자리·정답 자세로 돌아오고, 끌어 넣으면 붙음)
        go("?debug=1&scene=forest&puzzle=forest_m3&state=hint3&piece=S1", 3500)
        hp = r.piece(B, "L1")
        r.drag(r.px(B, hp["cx"], hp["cy"]), r.px(B, 11.5, 4))
        page.wait_for_timeout(700)
        back = r.piece(B, "L1")
        slot = r.ev("() => TG.TangramCore.centroid(TG.App.current.inst.game.puzzle.pieces.find(p => p.id === 'L1').vertices)")
        r.drag_piece_to(B, "L1", slot[0] + 0.8, slot[1])
        res["T3_locked"] = {"afterTray": back, "final": r.piece(B, "L1")["state"],
                            "ok": abs(back["cx"] - hp["cx"]) < 0.1 and back["rot"] == hp["rot"] and r.piece(B, "L1")["state"] == "snapped"}
        # T4 튕기는 중 다시 잡아도 보이는 각도 = 판정 각도
        go("?debug=1&scene=forest&puzzle=forest_s2")
        r.tap_piece(B, "Q", 1)
        q = r.piece(B, "Q")
        a = r.px(B, q["cx"], q["cy"]); b = r.px(B, 4.2, 4.6)
        r.drag(a, b)
        page.wait_for_timeout(10)
        q2 = r.piece(B, "Q")
        c = r.px(B, q2["cx"], q2["cy"])
        page.mouse.move(*c); page.mouse.down()
        for k in range(8):
            page.mouse.move(c[0] - 10 * k, c[1] + 4 * k); page.wait_for_timeout(30)
        page.wait_for_timeout(400)
        rv = r.ev(f"() => {{ const p = {B}.pieces.find(x => x.id === 'Q'); return [p.rot, p.vrot]; }}")
        page.mouse.up(); page.wait_for_timeout(400)
        res["T4_regrab"] = {"rot_vrot": rv, "ok": abs(((rv[1] - rv[0]) % 360)) < 1}
        # T6 중: 머문 조각 자리에 같은 종류가 붙으면 머문 조각은 쟁반으로
        go("?debug=1&scene=forest&puzzle=forest_m3")
        s1 = r.ev("() => TG.TangramCore.centroid(TG.App.current.inst.game.puzzle.pieces.find(p => p.id === 'S1').vertices)")
        r.drag_piece_to(B, "S1", s1[0] + 0.4, s1[1] + 0.3)
        st1 = r.piece(B, "S1")["state"]
        taps = r.ev("() => { const t = TG.App.current.inst.game.puzzle.pieces.find(p => p.id === 'S2').tray; const s1 = TG.App.current.inst.game.puzzle.pieces.find(p => p.id === 'S1'); return ((s1.rot - t.rot + 360) % 360) / 45; }")
        r.tap_piece(B, "S2", int(taps))
        r.drag_piece_to(B, "S2", s1[0], s1[1])
        page.wait_for_timeout(600)
        res["T6_stay_overlap"] = {"S1_first": st1, "S2": r.piece(B, "S2")["state"], "S1_after": r.piece(B, "S1")["state"],
                                  "ok": st1 == "stay" and r.piece(B, "S2")["state"] == "snapped" and r.piece(B, "S1")["state"] == "tray"}
        # T7 상: 각도는 맞고 위치만 어긋남 → "빙글 돌려 볼까?"가 아님
        go("?debug=1&scene=forest&puzzle=forest_s2")
        pc = r.ev("() => { const p = TG.App.current.inst.game.puzzle.pieces.find(x => x.id === 'S1'); return { c: TG.TangramCore.centroid(p.vertices), rot: p.rot }; }")
        r.tap_piece(B, "S1", pc["rot"] // 45)
        r.ev("() => { window.__said = []; }")
        r.drag_piece_to(B, "S1", pc["c"][0] + 0.55, pc["c"][1])
        page.wait_for_timeout(700)
        said = r.ev("() => window.__said")
        res["T7_position_only"] = {"said": said, "ok": "빙글 돌려 볼까?" not in said}
        # T10 손바닥(넓은 접촉)은 무시되고, 다른 손가락이 조각을 잡음
        go("?debug=1&scene=forest&puzzle=forest_s2")
        palm = r.ev(f"""() => {{ const b = {B}; const svg = b.svg, rr = svg.getBoundingClientRect(), s = rr.width / 1280;
          const at = (p) => {{ const [x, y] = b.toPx(p.cx, p.cy); return {{ clientX: rr.left + x*s, clientY: rr.top + y*s }}; }};
          const s1 = b.pieces.find(p => p.id === 'S1'), q = b.pieces.find(p => p.id === 'Q');
          svg.dispatchEvent(new PointerEvent('pointerdown', Object.assign({{ pointerId: 5, pointerType: 'touch', width: 90, height: 90, bubbles: true }}, at(s1))));
          const palmActive = !!b.active;
          svg.dispatchEvent(new PointerEvent('pointerdown', Object.assign({{ pointerId: 6, pointerType: 'touch', width: 12, height: 12, bubbles: true }}, at(q))));
          const finger = b.active && b.active.piece.id;
          window.dispatchEvent(new PointerEvent('pointerup', Object.assign({{ pointerId: 5, pointerType: 'touch', bubbles: true }}, at(s1))));
          window.dispatchEvent(new PointerEvent('pointerup', Object.assign({{ pointerId: 6, pointerType: 'touch', bubbles: true }}, at(q))));
          return {{ palmActive, finger, s1rot: s1.rot }}; }}""")
        res["T10_palm"] = dict(palm, ok=(not palm["palmActive"]) and palm["finger"] == "Q" and palm["s1rot"] == 0)
        # T9 정원: 코끼리 위로 놓은 조각은 판에 남지 않음(다시 못 잡는 일 없음)
        go("?debug=1&scene=garden")
        GB = "TG.App.current.inst.board"
        r.drag_piece_to(GB, "S1", 190 / 60, 700 / 60 - 1)
        page.wait_for_timeout(700)
        res["T9_elephant"] = {"state": r.piece(GB, "S1")["state"], "ok": r.piece(GB, "S1")["state"] == "tray"}
        # T5 정원 문제 내기: 붙은 조각은 톡해도 안 돌아감
        go("?debug=1&scene=garden&state=built", 900)
        r.ev("""() => { const inst = TG.App.current.inst; }""")
        page.click(".btn:has(svg circle[fill='#43a047'])"); page.wait_for_timeout(2600)
        page.click(".icon-cell >> nth=0"); page.wait_for_timeout(6500)
        page.click(".btn.glow"); page.wait_for_timeout(1500)
        sl = r.ev("() => { const c = TG.App.current.inst.challenge; const i = c.art.pieces.findIndex(p => p.id === 'Q'); return TG.TangramCore.centroid(c.slots[i].vertices); }")
        r.drag_piece_to(GB, "Q", sl[0], sl[1])
        before = r.piece(GB, "Q")
        r.tap_piece(GB, "Q", 1)
        res["T5_challenge_tap"] = {"before": before["state"], "rot_after_tap": r.piece(GB, "Q")["rot"], "ok": before["state"] == "snapped" and r.piece(GB, "Q")["rot"] == before["rot"]}
        # T8 저장 실패: "앨범에 넣었어!"를 말하지 않고, 작품이 메모리에도 남지 않음
        go("?debug=1&scene=garden&state=built", 900)
        r.ev("() => { Storage.prototype.setItem = function () { const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }; }")
        n0 = r.ev("() => TG.Store.load().art.length")
        page.click(".btn:has(svg circle[fill='#43a047'])"); page.wait_for_timeout(2600)
        page.click(".icon-cell >> nth=1"); page.wait_for_timeout(6000)
        said = r.ev("() => window.__said")
        res["T8_save_fail"] = {"said": [x for x in said if "앨범" in x], "artDelta": r.ev("() => TG.Store.load().art.length") - n0,
                               "flag": bool(r.ev("() => TG.Store.load().saveFailedAt")), }
        res["T8_save_fail"]["ok"] = not res["T8_save_fail"]["said"] and res["T8_save_fail"]["artDelta"] == 0 and res["T8_save_fail"]["flag"]
        # E4 식당 물감 주문: 틀린 젤리는 틀림·헷갈림으로 안 세고 바로 공방 안내
        ctx2 = browser.new_context(viewport={"width": 1280, "height": 800}); page2 = ctx2.new_page(); r2 = Runner(page2)
        page2.on("pageerror", lambda e: errors.append(str(e)))
        page2.goto(URL + "?debug=1&scene=restaurant&level=상&order=15"); page2.wait_for_timeout(5000)
        RB = "TG.App.current.inst.board"
        red = r2.ev(f"() => {RB}.pieces.find(p => p.colorName === '빨강').id")
        r2.drag_piece_to(RB, red, 500 / 96, 520 / 96); page2.wait_for_timeout(5000)
        res["E4_paint_order"] = {"misses": r2.ev("() => TG.App.current.inst.customer.misses"),
                                 "confusionLogs": r2.ev("() => TG.Store.load().log.filter(l => l.confusion).length"),
                                 "potButton": r2.ev("() => !!document.querySelector('.btn.glow')")}
        res["E4_paint_order"]["ok"] = res["E4_paint_order"]["misses"] == 0 and res["E4_paint_order"]["confusionLogs"] == 0 and res["E4_paint_order"]["potButton"]
        # E5 시간 끝: "이것만 하고 쉬자!" → 퍼즐은 같이 끝내고 잘 가 화면
        page2.goto(URL + "?debug=1&scene=forest&puzzle=forest_m2"); page2.wait_for_timeout(900)
        r2.ev(SPY)
        r2.ev("() => { const s = TG.Store.load(); s.playTime.usedSec = s.playTime.limitMin * 60 - 1; }")
        page2.wait_for_timeout(2500)
        r2.ev("() => TG.App.finishForTime()")
        page2.wait_for_timeout(5000)
        res["E5_time_up"] = {"said": [x for x in r2.ev("() => window.__said") if x in ("이것만 하고 쉬자!", "같이 해 보자!")],
                             "now": r2.ev("() => TG.App.current.name")}
        res["E5_time_up"]["ok"] = res["E5_time_up"]["now"] == "sleep" and "이것만 하고 쉬자!" in res["E5_time_up"]["said"]
        # E5 정원 자동 저장
        page2.goto(URL + "?debug=1&scene=garden&state=built"); page2.wait_for_timeout(900)
        n0 = r2.ev("() => TG.Store.load().art.length")
        r2.ev("() => TG.App.finishForTime()"); page2.wait_for_timeout(3500)
        res["E5_garden_autosave"] = {"artDelta": r2.ev("() => TG.Store.load().art.length") - n0,
                                     "name": r2.ev("() => { const a = TG.Store.load().art; return a.length ? a[a.length-1].nameIcon : null; }"),
                                     "now": r2.ev("() => TG.App.current.name")}
        res["E5_garden_autosave"]["ok"] = res["E5_garden_autosave"]["artDelta"] == 1 and res["E5_garden_autosave"]["now"] == "sleep"
        browser.close()
    res["errors"] = errors
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "회귀확인결과.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    for k, v in res.items():
        if k != "errors":
            print(k, "OK" if v.get("ok") else "FAIL", "" if v.get("ok") else v)
    print("errors", errors)


if __name__ == "__main__":
    main()
