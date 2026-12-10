"""음성 대사 목록 → edge-tts mp3 + js/voice-manifest.js

- 대사 목록 하나(voice_lines.json)를 edge-tts·앱·Web Speech 대체가 함께 쓴다.
- 앱은 '말하는 이|문장' 키로 파일을 찾고, 없으면 Web Speech(ko-KR)로 읽는다.
사용: python make_voice.py            (목록 만들고 없는 파일만 녹음)
      python make_voice.py --lines-only
"""
import asyncio
import hashlib
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # app/
TANGRAM = os.path.normpath(os.path.join(ROOT, '..', '..', '..', '문서', '도형-색깔-마을'))   # 기획 문서 폴더(퍼즐데이터·물감미션·대사목록)
OUT_DIR = os.path.join(ROOT, "assets", "voice")
LINES_JSON = os.path.join(ROOT, "tools", "voice_lines.json")
MANIFEST_JS = os.path.join(ROOT, "js", "voice-manifest.js")
CONCURRENCY = 4

SPEAKERS = {
    "el": ("ko-KR-SunHiNeural", "+0%", "+20Hz"),
    "pc": ("ko-KR-SunHiNeural", "-5%", "+10Hz"),
    "mong": ("ko-KR-SunHiNeural", "-10%", "+45Hz"),
    "ppul": ("ko-KR-InJoonNeural", "+5%", "+15Hz"),
    "wagl": ("ko-KR-InJoonNeural", "-10%", "-10Hz"),
}

COLORS = ["빨강", "주황", "노랑", "초록", "파랑", "보라", "분홍", "연두", "갈색", "하양", "검정", "회색",
          "살구색", "연한 노랑", "연한 연두", "연한 초록", "하늘색", "연보라", "베이지",
          "진한 빨강", "진한 주황", "카키색", "진한 연두", "진초록", "남색", "진한 보라", "고동색"]
BASIC7 = COLORS[:7]
ADJ = {"빨강": "빨간", "노랑": "노란", "파랑": "파란", "하양": "하얀", "검정": "까만"}
SHAPES = ["큰 삼각형", "중간 삼각형", "작은 삼각형", "정사각형", "평행사변형"]
SHORT_SHAPES = ["삼각형", "정사각형", "평행사변형"]


def has_batchim(word):
    ch = word.strip()[-1]
    code = ord(ch) - 0xAC00
    return 0 <= code <= 11171 and code % 28 != 0


def adj(color):
    return ADJ.get(color, color)


def i_ga(word):
    return word + ("이" if has_batchim(word) else "가")


def iya(word):
    return word + ("이야" if has_batchim(word) else "야")


# ---------------- 축소판(2026-12-09) 대사: js/lines.js 하나가 원본 ----------------
LINES_JS = os.path.join(ROOT, "js", "lines.js")
LINES_MD = os.path.join(TANGRAM, "대사목록.md")
SCENE_TITLE = {"traits": "도형 특징(맞춘 뒤)", "title": "시작 화면", "shapeTown": "도형 마을", "paintTown": "색깔 마을", "age": "나이 카드", "common": "공통",
               "inset": "도형 틀 맞추기", "shapes": "도형 이름(도형 틀)", "shadow": "그림자 퍼즐", "book": "그림 도감",
               "paint": "물감 섞기", "tutorial": "튜토리얼"}
# 앱 뼈대(app.js)에 그대로 있는 대사
APP_SHELL = ["조금 있으면 쉴 시간이야.", "이것만 하고 쉬자!", "코끼리는 코 자는 중…"]
BASE = {"빨강": (1, 0, 0, 0, 0), "노랑": (0, 1, 0, 0, 0), "파랑": (0, 0, 1, 0, 0), "하양": (0, 0, 0, 1, 0), "검정": (0, 0, 0, 0, 1)}


def paint_name(c):
    """colors.js nameOf와 같은 규칙(칸마다 0/1로 셈)"""
    r, y, b, w, k = c
    if r and y and b:
        hue = "갈색"
    elif r and y:
        hue = "주황"
    elif y and b:
        hue = "연두" if y > b else "초록"
    elif r and b:
        hue = "보라"
    else:
        hue = "빨강" if r else "노랑" if y else "파랑" if b else None
    if not hue:
        return "회색" if w and k else "하양" if w else "검정" if k else None
    if w and k:
        return None
    if w:
        return {"빨강": "분홍", "파랑": "하늘색", "주황": "살구색", "보라": "연보라", "갈색": "베이지"}.get(hue, "연한 " + hue)
    if k:
        return {"노랑": "카키색", "파랑": "남색", "초록": "진초록", "갈색": "고동색"}.get(hue, "진한 " + hue)
    return hue


def reachable_colors(palette):
    """팔레트 물감 두 가지 이상이 겹쳐 나올 수 있는 모든 색"""
    from itertools import combinations
    out = set()
    for n in range(2, len(palette) + 1):
        for combo in combinations(palette, n):
            name = paint_name(tuple(min(1, sum(BASE[p][i] for p in combo)) for i in range(5)))
            if name and name not in palette:
                out.add(name)
    return out


def lint(by_scene):
    """한 번에 한 문장·10자 안팎 검사(지금 쓰는 코끼리 대사, '어? ~' 감탄은 허용)"""
    import re
    bad = []
    for k, items in by_scene.items():
        for sp, t, _ in items:
            body = t[3:] if t.startswith("어? ") else t
            if sp == "el" and k not in ("shapes", "traits") and (re.search(r"[.?!]\s+\S", body) or len(t.replace(" ", "")) > 12):
                bad.append(t)
    return bad


def load_lines_js():
    with open(LINES_JS, encoding="utf-8") as f:
        src = f.read()
    return json.loads(src[src.index("{"):src.rindex("}") + 1])


def new_lines_by_scene():
    """장면별 [(말하는 이, 문장, 쓰임)] — 코드(lines.js·데이터)와 같은 문장만 만든다."""
    lines = load_lines_js()
    out = {k: [("el", v, k2) for k2, v in d.items()] for k, d in lines.items()}
    shapes = lines["shapes"]
    out["inset"] += [("el", f"{n}!", "누르기·바구니에서 나옴") for n in shapes.values()]
    out["inset"] += [("el", f"{n} 쏙!", "맞는 구멍") for n in shapes.values()]
    out["inset"] += [("el", f"{n} 찾아 줘!", "이름 찾기 문제") for n in shapes.values()]
    out["inset"] += [("el", f"이건 {iya(n)}.", "이름 찾기 틀림") for n in shapes.values()]
    out["shapes"] = [(sp, t, "이름 원본(단독으로는 말하지 않음)") for sp, t, _ in out["shapes"]]
    with open(os.path.join(TANGRAM, "퍼즐데이터.json"), encoding="utf-8") as f:
        puzzles = json.load(f)["puzzles"]
    out["shadow"] += [("el", p["name"] + "!", f"완성·변신({p['id']})") for p in puzzles]
    out["book"] += [("el", p["name"] + "!", "푼 칸 누르기") for p in puzzles]
    pcs = []
    for p in puzzles:
        for pc in p["pieces"]:
            pcs.append(("pc", adj(pc["color"]) + " " + {"L": "삼각형", "M": "삼각형", "S": "삼각형", "Q": "정사각형", "P": "평행사변형"}[pc["type"]], "하: 조각 이름"))
            pcs.append(("pc", pc["voice"], "중·상: 조각 이름"))
    pcs.append(("pc", "파란 작은 삼각형", "연습 문제 조각"))
    out["shadow"] += pcs
    with open(os.path.join(TANGRAM, "물감미션.json"), encoding="utf-8") as f:
        missions = json.load(f)["missions"]
    made = set()
    for m in missions:
        out["paint"].append(("el", m["voiceIntro"], f"미션 시작({m['id']})"))
        made.update(reachable_colors(m["palette"]))   # 그 팔레트로 섞어 나올 수 있는 모든 색
    for c in sorted(made):
        out["paint"].append(("el", i_ga(c) + " 됐다!", "섞어서 생긴 색"))
        out["paint"].append(("el", "어? " + i_ga(c) + " 됐네!", "목표와 다른 색(틀림 아님)"))
    for c in ["빨강", "노랑", "파랑", "하양", "검정"]:
        out["paint"].append(("pc", c, "팔레트 찍기"))
    for c in sorted(made | {m["target"] for m in missions if m.get("target")}):
        out["paint"].append(("pc", c, "색 카드(swatch) 누르기: 목표·만든 색 이름"))
    out["common"] += [("el", t, "앱 뼈대") for t in APP_SHELL]
    for k in out:
        seen, uniq = set(), []
        for item in out[k]:
            if (item[0], item[1]) not in seen:
                seen.add((item[0], item[1]))
                uniq.append(item)
        out[k] = uniq
    return out


def new_lines_flat():
    return [(sp, t) for k, items in new_lines_by_scene().items() if k != "shapes" for sp, t, _ in items]


def write_md(all_lines):
    by_scene = new_lines_by_scene()
    used = {(sp, t) for items in by_scene.values() for sp, t, _ in items}
    order = ["title", "shapeTown", "paintTown", "age", "common", "inset", "shapes", "traits", "shadow", "book", "paint", "tutorial"]
    w = ["# 대사 목록(축소판, 2026-12-09)", "",
         "- 원본은 `app/js/lines.js`(문장)와 데이터(`퍼즐데이터.json` 이름·조각, `물감미션.json` 미션)예요. 이 파일은 `python app/tools/make_voice.py`가 만들어요.",
         "- 규칙: 한 번에 한 문장, 10자 안팎, 코끼리 말투(친근한 반말), 동작을 말하는 칭찬, 평행사변형은 \"평행사변형\".",
         "- 말하는 이: el=코끼리, pc=조각·물감 이름. 음성 파일: `app/assets/voice/`(edge-tts).", ""]
    files = {l["speaker"] + "|" + l["text"]: l["file"] for l in all_lines}
    for k in order:
        w += [f"## {SCENE_TITLE.get(k, k)}", "", "| 말하는 이 | 대사 | 쓰임 | 음성 |", "|---|---|---|---|"]
        for sp, t, use in by_scene.get(k, []):
            f = files.get(sp + "|" + t, "")
            ok = "있음" if f and os.path.exists(os.path.join(OUT_DIR, f)) else "없음"
            w.append(f"| {sp} | {t} | {use} | {ok} |")
        w.append("")
    w += ["## 삭제(빠진 장면: 마을 지도·괴물 식당·상상 정원·옛 물감 공방·진단·퍼즐 이야기)", "",
          "음성 파일은 지우지 않고 남겨 둬요(다시 쓸 수 있게).", "", "| 말하는 이 | 대사 | 상태 |", "|---|---|---|"]
    for l in all_lines:
        if (l["speaker"], l["text"]) not in used:
            w.append(f"| {l['speaker']} | {l['text']} | 삭제 |")
    with open(LINES_MD, "w", encoding="utf-8") as f:
        f.write("\n".join(w) + "\n")


def build_lines():
    L = []

    def add(sp, text):
        L.append({"speaker": sp, "text": text})

    for t in ["안녕! 나는 코끼리야.", "도형 마을에 온 걸 환영해!", "또 왔구나! 반가워!", "어디 가 볼까?",
              "퍼즐 숲!", "괴물 식당!", "물감 공방!", "상상 정원!", "마을로 가자!", "응? 다시 말해 줄게.",
              "별 하나 받았다!", "이번엔 조금 어려워!",
              "같은 모양 자리에 쏙!", "톡 누르면 빙글 돌아.", "그 자리에서 톡톡 돌려 봐!", "그림자만 있어. 잘 봐!",
              "이 버튼은 뒤집기야.", "딱 맞아!", "와, 다 만들었다!", "빙글 돌려서 맞췄네!", "뒤집어서 맞췄네!",
              "물고기!", "고양이!",
              "간지러워!", "히히, 거기 아니야~", "여기가 반짝반짝!", "여기 선을 그려 줄게!", "같이 해 보자!",
              "쏙 밀어 넣어 봐!", "어떤 조각부터 할까?", "빙글 돌려 볼까?", "뒤집어 볼까?",
              "없네! 물감 공방 갈까?",
              "두 개를 넣어 섞어 봐!", "빙글빙글~", "더 연하게 만들어 볼까?", "더 진하게 해 볼까?",
              "바로 이 색이야!", "정원에서 쓸 수 있어!",
              "마음대로 만들어 봐!", "물감을 누르면 색이 바뀌어.", "멋지다! 이름이 뭐야?", "앨범에 넣었어!",
              "엄마 아빠한테 문제 내 볼까?", "일곱 개를 다 쓰면 낼 수 있어!", "와, 풀었다!",
              "조금 있으면 쉴 시간이야.", "오늘 재밌었어. 또 만나!", "코끼리는 코 자는 중…",
              "집", "나무", "꽃", "고양이", "강아지", "새", "물고기", "자동차", "배", "로켓", "사람", "비밀이야!",
              "이 버튼은 그림자야.", "앨범이 꽉 찼어!", "이것만 하고 쉬자!", "앨범에 넣어 둘게!",
              "이건 안 섞여~", "빨강이랑 노랑을 섞으면?", "빨강이랑 파랑을 섞으면?", "노랑이랑 파랑을 섞으면?"]:
        add("el", t)
    with open(os.path.join(TANGRAM, "퍼즐데이터.json"), encoding="utf-8") as f:
        for p in json.load(f)["puzzles"]:
            add("el", p["story"])
    for c in COLORS:
        add("el", i_ga(c) + " 됐다!")
        add("el", "어? " + i_ga(c) + " 됐네!")
        add("el", c + " 만들어 줘!")
        add("pc", c)
        for s in SHAPES:
            add("pc", f"{adj(c)} {s}")
    for c in BASIC7:
        for s in SHORT_SHAPES:
            add("pc", f"{adj(c)} {s}")
    for n in range(1, 6):
        add("el", f"삼각형를 {['한', '두', '세', '네', '다섯'][n - 1]} 개나 썼네!")
    for n in range(1, 8):
        add("el", f"색을 {['한', '두', '세', '네', '다섯', '여섯', '일곱'][n - 1]} 가지나 썼네!")
    monsters = {"mong": "배고파~", "ppul": "뭐 맛있는 거 없나?", "wagl": "와글와글, 많이 줘!"}
    for sp, hello in monsters.items():
        add(sp, hello)
        add(sp, "냠냠!")
        add(sp, "잘 먹었습니다!")
        add(sp, "음… 모양이 달라!")
        for c in BASIC7:
            add(sp, "이건 " + iya(c) + "~")
    for c in ["주황", "보라", "초록"]:
        add("wagl", "음… " + i_ga(c) + " 아니야~")
    for t in ["하나 더!", "배불러~ 이건 돌려줄게.", "기다렸어! 냠냠!", "하나!", "둘!", "셋!", "넷!", "다섯!"]:
        add("wagl", t)
    requests = [("mong", "빨강 줘!"), ("mong", "노랑 먹고 싶어!"), ("mong", "파랑 주세요!"), ("mong", "초록 냠냠!"),
                ("mong", "분홍 줘!"), ("ppul", "빨간 삼각형 줘!"), ("ppul", "노란 정사각형 먹을래!"),
                ("ppul", "파란 평행사변형!"), ("ppul", "보라 삼각형 주세요!"), ("ppul", "주황 정사각형 줘!"),
                ("wagl", "초록 정사각형 두 개!"), ("wagl", "빨간 삼각형 세 개!"), ("wagl", "파란 평행사변형 하나!"),
                ("wagl", "노란 삼각형 네 개!"), ("wagl", "주황 삼각형 두 개!"), ("wagl", "보라 정사각형 하나!")]
    for sp, t in requests:
        add(sp, t)
    for sp, t in new_lines_flat():
        add(sp, t)
    seen, out = set(), []
    for item in L:
        key = item["speaker"] + "|" + item["text"]
        if key in seen:
            continue
        seen.add(key)
        h = hashlib.md5(key.encode("utf-8")).hexdigest()[:10]
        item["file"] = f"v_{item['speaker']}_{h}.mp3"
        out.append(item)
    return out


TRIM_JSON = os.path.join(ROOT, "tools", "voice_trim.json")
TRIMS = {}


async def synth(item, sem, edge_tts):
    """mp3를 만들고, 말이 시작·끝나는 시각(문장 경계)을 기록해 앞뒤 무음을 재생할 때 건너뜀."""
    path = os.path.join(OUT_DIR, item["file"])
    if item["file"] in TRIMS and os.path.exists(path) and os.path.getsize(path) > 500:
        return True
    voice, rate, pitch = SPEAKERS[item["speaker"]]
    async with sem:
        for attempt in range(3):
            try:
                audio, marks = bytearray(), []
                async for ch in edge_tts.Communicate(item["text"], voice, rate=rate, pitch=pitch, boundary="WordBoundary").stream():
                    if ch["type"] == "audio":
                        audio.extend(ch["data"])
                    elif ch["type"] in ("WordBoundary", "SentenceBoundary"):
                        marks.append((ch["offset"] / 1e7, (ch["offset"] + ch["duration"]) / 1e7))
                with open(path, "wb") as f:
                    f.write(audio)
                if marks:
                    TRIMS[item["file"]] = [round(max(0.0, marks[0][0] - 0.05), 3), round(marks[-1][1] + 0.12, 3)]
                return True
            except Exception as exc:  # 네트워크 오류는 다시 시도
                if attempt == 2:
                    print("FAIL", item["text"], exc)
                await asyncio.sleep(1.5)
    return False


def write_manifest(lines):
    # 값: [파일, 말 시작(초), 말 끝(초)]
    ok = {l["speaker"] + "|" + l["text"]: ["assets/voice/" + l["file"]] + TRIMS.get(l["file"], [0, 0])
          for l in lines if os.path.exists(os.path.join(OUT_DIR, l["file"]))}
    with open(MANIFEST_JS, "w", encoding="utf-8") as f:
        f.write("// 자동 생성: tools/make_voice.py — 손으로 고치지 마세요\n")
        f.write("window.VOICE_MANIFEST = " + json.dumps(ok, ensure_ascii=False, indent=0) + ";\n")
    return len(ok)


async def main():
    lines = build_lines()
    os.makedirs(OUT_DIR, exist_ok=True)
    with open(LINES_JSON, "w", encoding="utf-8") as f:
        json.dump(lines, f, ensure_ascii=False, indent=1)
    print("lines", len(lines))
    if os.path.exists(TRIM_JSON):
        with open(TRIM_JSON, encoding="utf-8") as f:
            TRIMS.update(json.load(f))
    if "--lines-only" not in sys.argv:
        import edge_tts
        sem = asyncio.Semaphore(CONCURRENCY)
        await asyncio.gather(*(synth(l, sem, edge_tts) for l in lines))
    with open(TRIM_JSON, "w", encoding="utf-8") as f:
        json.dump(TRIMS, f)
    print("manifest", write_manifest(lines), "trimmed", len(TRIMS))
    write_md(lines)
    print("lint", lint(new_lines_by_scene()))


if __name__ == "__main__":
    asyncio.run(main())
