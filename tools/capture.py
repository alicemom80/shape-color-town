"""주요 화면 캡처 + 콘솔 오류 수집 + 실제 마우스 끌기 확인(Playwright Chromium).
사용: python capture.py [출력폴더]
"""
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else APP.parent / "감수" / "캡처" / "제작-1차"
URL = (APP / "index.html").as_uri()

SHOTS = [
    ("01-시작", "", 1500, None),
    ("02-마을지도", "?debug=1&scene=map", 1200, None),
    ("확인용/02b-마을지도-장소버튼영역", "?debug=1&scene=map&hot=1", 800, None),
    ("03-퍼즐숲-하-돛단배", "?debug=1&scene=forest&puzzle=forest_h1", 1500, None),
    ("04-퍼즐숲-중-오리", "?debug=1&scene=forest&puzzle=forest_m3", 1500, None),
    ("05-퍼즐숲-상-새", "?debug=1&scene=forest&puzzle=forest_s2", 1500, None),
    ("06-힌트2-하-자리빛남", "?debug=1&scene=forest&puzzle=forest_h3&state=hint2", 1600, None),
    ("07-힌트2-중-안쪽선", "?debug=1&scene=forest&puzzle=forest_m2&state=hint2&piece=M", 1600, None),
    ("08-힌트3-같이해보자", "?debug=1&scene=forest&puzzle=forest_s3&state=hint3", 2600, None),
    ("09-정답순간-얼굴", "?debug=1&scene=forest&puzzle=forest_h4&state=done", 1500, None),
    ("10-정답순간-물고기변신", "?debug=1&scene=forest&puzzle=forest_h2&state=done", 2300, None),
    ("11-괴물식당-하", "?debug=1&scene=restaurant&level=하&order=1", 4000, None),
    ("12-괴물식당-상", "?debug=1&scene=restaurant&level=상&order=12", 4500, None),
    ("13-물감공방-중", "?debug=1&scene=workshop&level=중", 1500, None),
    ("14-상상정원-만들기", "?debug=1&scene=garden&state=built", 1500, None),
    ("15-상상정원-이름붙이기", "?debug=1&scene=garden&state=built&next=name", 3500, None),
    ("16-부모메뉴-난이도", "?debug=1&scene=map&parent=1&tab=level", 1200, None),
    ("17-부모메뉴-성장기록", "?debug=1&scene=map&parent=1&tab=growth", 1200, None),
    ("18-잘가화면", "?debug=1&scene=sleep", 1200, None),
]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    errors = []
    with sync_playwright() as p:
        exe = os.path.expanduser(r"~\AppData\Local\ms-playwright\chromium_headless_shell-1243\chrome-headless-shell-win64\chrome-headless-shell.exe")
        kw = {"executable_path": exe} if os.path.exists(exe) else {}
        browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"], **kw)
        ctx = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=1)
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(f"[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))
        for name, q, wait, _ in SHOTS:
            page.goto(URL + q)
            page.wait_for_timeout(wait)
            page.screenshot(path=str(OUT / f"{name}.png"))
            print("shot", name)

        # 실제 마우스 끌기: 하1 돛단배 쟁반 조각 하나를 제자리로
        page.goto(URL + "?debug=1&scene=forest&puzzle=forest_h1")
        page.wait_for_timeout(800)
        info = page.evaluate("""() => {
          const g = TG.App.current.inst.game, b = g.board;
          const p = b.pieces.find(q => q.state === 'tray');
          const slot = g.puzzle.pieces.find(q => q.id === p.id);
          const c = TG.TangramCore.centroid(slot.vertices);
          const r = TG.App.stage.getBoundingClientRect();
          const s = r.width / 1280;
          const from = b.toPx(p.cx, p.cy), to = b.toPx(c[0], c[1] + 1);   // 손가락 1칸 위로 뜨므로 1칸 아래를 잡음
          return { id: p.id, from: [r.left + from[0]*s, r.top + from[1]*s], to: [r.left + to[0]*s, r.top + to[1]*s] };
        }""")
        page.mouse.move(*info["from"])
        page.mouse.down()
        for k in range(1, 21):
            t = k / 20
            page.mouse.move(info["from"][0] + (info["to"][0] - info["from"][0]) * t, info["from"][1] + (info["to"][1] - info["from"][1]) * t)
            page.wait_for_timeout(16)
        page.mouse.up()
        page.wait_for_timeout(500)
        state = page.evaluate(f"() => TG.App.current.inst.game.board.pieces.find(q => q.id === '{info['id']}').state")
        print("drag result:", info["id"], state)
        # 두 번째 손가락 무시 확인(터치 두 개 동시): 첫 포인터만 추적하는지
        multi = page.evaluate("""() => {
          const b = TG.App.current.inst.game.board;
          const tray = b.pieces.filter(q => q.state === 'tray');
          if (tray.length < 2) return 'skip';
          const svg = b.svg, r = svg.getBoundingClientRect(), s = r.width / 1280;
          const pt = (p) => { const [x, y] = b.toPx(p.cx, p.cy); return { clientX: r.left + x*s, clientY: r.top + y*s }; };
          const ev = (type, id, p) => new PointerEvent(type, Object.assign({ pointerId: id, bubbles: true, pointerType: 'touch', isPrimary: id === 1 }, pt(p)));
          svg.dispatchEvent(ev('pointerdown', 1, tray[0]));
          svg.dispatchEvent(ev('pointerdown', 2, tray[1]));
          const who = b.active && b.active.piece.id;
          window.dispatchEvent(ev('pointerup', 2, tray[1]));
          const still = b.active && b.active.piece.id;
          window.dispatchEvent(ev('pointerup', 1, tray[0]));
          return { first: tray[0].id, active: who, afterSecondUp: still };
        }""")
        print("multi-touch:", multi)
        # 중: 각도가 다른 채 자리 근처에 놓으면 머물고, 톡 두 번으로 붙는지(실제 마우스)
        def stage_xy(ux, uy):
            return page.evaluate(f"""() => {{ const b = TG.App.current.inst.game.board; const r = TG.App.stage.getBoundingClientRect();
              const s = r.width / 1280; const [x, y] = b.toPx({ux}, {uy}); return [r.left + x*s, r.top + y*s]; }}""")
        def drag_piece(pid, tx, ty):
            fx, fy = page.evaluate(f"() => {{ const p = TG.App.current.inst.game.board.pieces.find(q => q.id === '{pid}'); return [p.cx, p.cy]; }}")
            a = stage_xy(fx, fy); b = stage_xy(tx, ty + 1)
            page.mouse.move(*a); page.mouse.down()
            for k in range(1, 16):
                page.mouse.move(a[0] + (b[0]-a[0])*k/15, a[1] + (b[1]-a[1])*k/15); page.wait_for_timeout(16)
            page.wait_for_timeout(200)
            page.mouse.move(b[0]+1, b[1]); page.wait_for_timeout(50)
            page.mouse.up(); page.wait_for_timeout(500)
        page.goto(URL + "?debug=1&scene=forest&puzzle=forest_m3")
        page.wait_for_timeout(800)
        drag_piece("M", 4.9, 3.6)   # 정답 무게중심 (4.67,3.33) 근처, 각도는 쟁반 그대로(270°)
        stay = page.evaluate("() => TG.App.current.inst.game.board.pieces.find(q => q.id === 'M').state")
        for _ in range(2):
            c = page.evaluate("() => { const p = TG.App.current.inst.game.board.pieces.find(q => q.id === 'M'); return [p.cx, p.cy]; }")
            page.mouse.click(*stage_xy(*c)); page.wait_for_timeout(450)
        after = page.evaluate("() => { const g = TG.App.current.inst.game; return { state: g.board.pieces.find(q => q.id === 'M').state, misses: g.misses.M || 0 }; }")
        flows = {"jung_stay": stay, "jung_after_2_taps": after}
        # 상: 각도가 틀린 채 그림자 위에 놓으면 쟁반으로 돌아가고 틀림 1번
        page.goto(URL + "?debug=1&scene=forest&puzzle=forest_s2")
        page.wait_for_timeout(800)
        drag_piece("M", 5.33, 2.67)
        page.wait_for_timeout(600)
        flows["sang_wrong"] = page.evaluate("() => { const g = TG.App.current.inst.game; return { state: g.board.pieces.find(q => q.id === 'M').state, misses: g.misses.M || 0 }; }")
        print("flows:", flows)
        missing = page.evaluate("() => Array.from(TG.Voice.missing)")
        imgs = page.evaluate("() => Array.from(TG.UI.missingImages)")

        # 세로 화면 안내
        page.set_viewport_size({"width": 800, "height": 1280})
        page.goto(URL)
        page.wait_for_timeout(600)
        page.screenshot(path=str(OUT / "19-세로화면-안내.png"))
        # 레터박스(16:9 화면)
        page.set_viewport_size({"width": 1600, "height": 900})
        page.goto(URL + "?debug=1&scene=map")
        page.wait_for_timeout(800)
        page.screenshot(path=str(OUT / "20-레터박스-16x9.png"))
        browser.close()
    report = {"console": errors, "voiceMissing": missing, "imageMissing": imgs, "drag": state, "multi": multi, "flows": flows}
    (OUT / "확인결과.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
