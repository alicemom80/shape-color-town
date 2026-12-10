# 출처

## 그림
- 캐릭터·배경·아이콘·변신 그림: 사용자가 Dreamina로 만든 원본(`tangram/그림/원본/`)을 `tools/cut_assets.py`로 잘라 배경을 지움.
- 칠교 조각, 그림자, 버튼 틀, 버튼 아이콘(집·자물쇠·체크·뒤집기·그림자·눈·힌트·물감 통 버튼), 별, 별 항아리, 말풍선, 물감 젤리, 완성 얼굴(눈·입): 코드(SVG·CSS)로 그림.

## 음성
- Microsoft Edge 읽기 음성(edge-tts, `ko-KR-SunHiNeural`, `ko-KR-InJoonNeural`)으로 만든 mp3(`assets/voice/`). 대사 목록: `tools/voice_lines.json`.
- 파일이 없는 대사는 브라우저 Web Speech(ko-KR)로 임시 재생.
- 앱으로 낼 때는 edge-tts 음성의 상업적 이용 조건을 다시 확인해야 해요.

## 효과음
- 외부 음원을 쓰지 않았어요. 집기·놓기·딸깍·뾰잉·냠냠·섞기·별 소리는 모두 Web Audio API로 코드에서 합성(`js/services.js`의 `SFX_DEF`).
- 무료 라이선스 음원으로 바꿀 때 여기에 파일 이름·출처 주소·라이선스를 적어 주세요.
