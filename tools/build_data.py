"""퍼즐데이터.json → js/puzzle-data.js (file:// 로 열어도 읽히게 전역 변수로)."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = os.path.join(os.path.dirname(ROOT), "퍼즐데이터.json")
with open(src, encoding="utf-8") as f:
    data = json.load(f)
with open(os.path.join(ROOT, "js", "puzzle-data.js"), "w", encoding="utf-8") as f:
    f.write("// 자동 생성: tools/build_data.py (원본: tangram/퍼즐데이터.json)\n")
    f.write("window.PUZZLE_DATA = " + json.dumps(data, ensure_ascii=False) + ";\n")
    f.write("if (typeof module !== 'undefined') module.exports = window.PUZZLE_DATA;\n")
print("ok", len(data["puzzles"]))

# 물감 마을 미션(물감미션.json → js/paint-missions.js)
with open(os.path.join(os.path.dirname(ROOT), "물감미션.json"), encoding="utf-8") as f:
    paint = json.load(f)
with open(os.path.join(ROOT, "js", "paint-missions.js"), "w", encoding="utf-8") as f:
    f.write("// 자동 생성: tools/build_data.py (원본: tangram/물감미션.json)\n")
    f.write("window.PAINT_MISSIONS = " + json.dumps(paint, ensure_ascii=False) + ";\n")
print("paint", len(paint["missions"]))
