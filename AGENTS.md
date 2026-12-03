# Glass Buddy — 작업 규칙 (모든 AI 코딩 도우미 공통)

이 저장소는 Claude Code와 Gemini가 함께 작업합니다. Claude는 `CLAUDE.md`, Gemini는 `GEMINI.md`를 읽는데, 둘 다 이 파일을 따릅니다. 규칙을 바꿀 때는 이 파일만 고치세요.

사용자는 한국어로 대화합니다. 답변과 설명은 한국어로 해 주세요. 코드 주석과 커밋 메시지는 영어로 씁니다.

## 프로젝트

세로 화면 전용 개인용 팀 일정 앱입니다. 팀, 팀을 가로지르는 마감 버킷, 작업(상태와 의존성), 자동 계산되는 일정 충돌을 다룹니다. 캐릭터(버디)가 화면에 있고, 에이전트 콘솔이 Claude나 Gemini로 일정을 고칩니다.

| 위치 | 하는 일 |
| --- | --- |
| `web/index.html`, `web/css/retro.css` | 화면 골격, 스타일 |
| `web/js/app.js` | 시작점. store, UI, 캐릭터, 반응, 에이전트를 연결 |
| `web/js/schedule.js` | 데이터 저장소 (localStorage `glassbuddy.data.v3`). 충돌·지연은 저장하지 않고 계산 |
| `web/js/ui.js` | 화면 5개(home, bucket, folders, lanes, dots), 편집 창, 설정, 토스트 |
| `web/js/agent.js` | 에이전트 콘솔과 도구들. 도구는 브라우저에서 실행 |
| `web/js/llm.js` | Claude / Gemini 요청 생성과 응답 해석. API 키는 다루지 않음 |
| `web/js/character/` | 캐릭터: `sprite.js`(SVG), `live2d.js`(Haru, CDN), `index.js`(선택, 실패 시 스프라이트) |
| `web/js/reactions.js`, `web/js/i18n.js` | 일정에 따른 캐릭터 반응, 한/영 문자열 |
| `dev-server.py` | 브라우저 개발 서버 (포트 5174). `.env`의 키를 붙여 모델 요청을 중계 |
| `src-tauri/` | Tauri 2 앱 (Rust). 키 보관 + 모델 REST 호출 |
| `tools/build_standalone.py` | `web/`을 `dist/glass-buddy.html` 한 파일로 묶음 (file://로 실행). `web/` 소스는 건드리지 않음 |
| `web/js/speech.js`, `tools/tts_server.py` | 버디 음성. 음성 서버(MeloTTS, 포트 5176, `dev-server.py`의 `/api/tts`)가 있으면 그걸, 없으면 브라우저 음성. 서버는 저장소 밖 Python 3.10 환경에서 실행 (`README.md` 1-2) |

## 지켜야 할 것

1. **브랜치**: `main`에 직접 커밋하지 않습니다. Claude는 `cloud-dev`, Gemini는 `gemini-dev`에서 작업합니다. 상대 브랜치에는 push하지 않고, 합칠 때는 사용자에게 먼저 묻습니다.
2. **시작 전과 끝난 뒤**: 작업 전에 `git pull`로 최신 상태를 받고, 끝나면 커밋하고 push합니다. 다른 AI가 바꾼 파일을 되돌리거나 덮어쓰지 마세요.
3. **API 키**: 절대 커밋하지 않고(`.env`는 gitignore됨), 웹 화면 쪽(JS)으로 보내지도 않습니다. 키는 `dev-server.py`나 Tauri 백엔드만 다룹니다.
4. **빌드 단계 없음**: `web/`은 순수 ES 모듈입니다. 번들러, 프레임워크, npm 런타임 의존성을 추가하지 마세요. 단일 파일 버전은 `tools/build_standalone.py`가 만들므로, 모듈 import는 `./x.js` 같은 상대 경로로 쓰고, 로컬 파일을 새로 fetch하면 그 스크립트도 확인하세요.
5. **디자인**: 레트로 코발트(#1f3bff)/검정/흰색, 딱딱한 그림자. 이모지는 쓰지 않고, 아이콘은 인라인 SVG로 그립니다. 세로 휴대폰 화면 기준입니다.
6. **두 언어**: 화면 문구는 한국어와 영어를 모두 넣습니다 (`i18n.js`, 또는 `agent.js`의 `S`).
7. **모델 설정**: Claude 모델 id와 요청 형식은 `web/js/llm.js`, Anthropic API 버전은 `src-tauri/src/lib.rs`에 있습니다. 이유 없이 바꾸지 마세요.
8. **데이터 형식**: 저장 형식을 바꾸면 기존 사용자 데이터가 깨지지 않게 하세요 (키 버전을 올리거나 변환 코드를 넣기).

## 확인 방법

```
python dev-server.py          # http://localhost:5174
node --input-type=module --check < web/js/<파일>.js
```

PC 앱: `npm run app` (개발), `npm run build` (설치 파일). 자세한 건 `README.md`.
