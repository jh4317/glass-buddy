# Glass Buddy

A team schedule app with a desk-buddy character and an AI agent console. Ask the buddy in plain language ("move the LED test to Friday", "what is blocking Design?") and the agent edits your schedule through tool calls. Runs in the browser, as a Windows app, and on Android from one web codebase.

<!-- TODO: add a screenshot or GIF here, e.g. ![Glass Buddy](docs/screenshot.png) -->

**What it does**

- **Schedule across teams**: tasks with dates, times, status, and cross-team dependencies (waiting on / handing off to another team). Five views: home briefing, deadline buckets, team folders, team-by-day lanes, and a dot calendar. Time clashes and late tasks are flagged.
- **Agent console**: Claude or Gemini runs a tool-use loop over the schedule (`get_schedule`, `add_task`, `update_task`, `delete_task`, `add_bucket`, `open_view`, `buddy_emote`). Every tool call is validated and shown in the console as OK/FAIL.
- **Buddy character**: a Live2D character (or a lightweight 2D sprite) that reacts to what happens, briefs you on the day, and reads its lines aloud, optionally with a local [MeloTTS](https://github.com/myshell-ai/MeloTTS) voice server.
- **Keys stay out of the web view**: in the desktop app, API keys live in the OS credential store and model calls go through the Rust backend; in the browser, a local dev server adds the key.
- **Korean and English** UI.

**Stack**: vanilla JS/HTML/CSS, Tauri 2 (Rust), Python dev server, PixiJS + Live2D Cubism, MeloTTS.

Personal project. The rest of this README (setup and build) is in Korean.

---

팀 일정 관리 앱 + 캐릭터 + 에이전트 콘솔(Claude / Gemini). 개인용.

## 폴더

| 경로 | 내용 |
| --- | --- |
| `web/` | 앱 화면 전체 (HTML/CSS/JS). 브라우저, PC 앱, 휴대폰 앱이 모두 이걸 씀 |
| `web/js/llm.js` | 모델 요청을 만드는 곳. 키는 다루지 않음 |
| `src-tauri/` | PC·휴대폰 앱 껍데기 (Tauri 2, Rust). 키 보관 + 모델 호출 |
| `dev-server.py` | 브라우저 개발용 서버. 키는 `.env`에서 읽음 |
| `tools/build_standalone.py` | `web/`을 HTML 파일 하나로 묶음 (서버 없이 더블클릭으로 실행) |
| `tools/tts_server.py` | 버디 음성 서버 (MeloTTS, 선택). 켜 두면 자연스러운 목소리로 말함 |

## 1. 브라우저로 개발

```
python dev-server.py
```

`.env.example`을 `.env`로 복사해서 `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`를 넣고 서버를 다시 시작하면 에이전트가 동작합니다.

## 1-1. 서버 없이 파일로 실행

```
python tools/build_standalone.py
```

`dist/glass-buddy.html`이 만들어집니다. 이 파일 하나만 있으면 더블클릭으로 Chrome/Edge/Firefox에서 열립니다 (다른 PC로 복사해도 됨).

- `web/`을 고친 뒤에는 다시 실행해야 반영됩니다. `dist/`는 git에 올리지 않습니다.
- 에이전트는 키를 가진 서버나 앱이 필요해서 이 파일에서는 꺼져 있습니다.
- 일정 데이터는 브라우저마다, 그리고 열어 둔 방식(파일 / dev 서버)마다 따로 저장됩니다.

## 1-2. 버디 음성 (MeloTTS, 선택)

설정 → 음성 피드백을 켜면 버디가 대사를 소리 내어 읽습니다. 기본은 브라우저 음성이고, 아래 음성 서버를 켜 두면 오픈소스 [MeloTTS](https://github.com/myshell-ai/MeloTTS)(MIT)의 자연스러운 한국어/영어 목소리로 바뀝니다. 서버가 꺼져 있으면 자동으로 브라우저 음성을 씁니다. 음성은 이 PC에서 만들어지고 밖으로 나가지 않습니다.

MeloTTS는 PyTorch가 필요해서 저장소 밖에 Python 3.10 환경을 따로 만듭니다 (처음 한 번, 약 4GB):

```
python -m pip install --user uv
uv python install 3.10
mkdir C:\Users\<사용자>\tools\melotts
cd C:\Users\<사용자>\tools\melotts
git clone https://github.com/myshell-ai/MeloTTS.git src
git -C src checkout 2091453
uv venv --python 3.10 .venv
uv pip install --python .venv\Scripts\python.exe torch torchaudio --index-url https://download.pytorch.org/whl/cu128
uv pip install --python .venv\Scripts\python.exe -e src
uv pip uninstall --python .venv\Scripts\python.exe mecab-python3 unidic
uv pip install --python .venv\Scripts\python.exe python-mecab-ko
```

- NVIDIA 그래픽카드가 없으면 torch 줄에서 `--index-url ...`을 빼세요 (CPU로도 돌아가지만 느립니다).
- `mecab-python3`(일본어)를 지우는 이유: Windows에서 한국어 분석기(`python-mecab-ko`)와 폴더 이름이 겹칩니다. 서버는 일본어를 쓰지 않습니다.
- `2091453`(2024-12-24)은 `tools/tts_server.py`의 Windows 우회를 시험한 MeloTTS 버전입니다. 더 새 버전을 쓰다가 서버가 시작할 때 `ImportError`가 나면, `melo/text/japanese.py`에서 다른 파일이 가져다 쓰는 함수가 늘었는지 보고 `tts_server.py`의 스텁에 추가하세요.

실행 (개발 서버와 함께 켜 두기):

```
C:\Users\<사용자>\tools\melotts\.venv\Scripts\python.exe tools\tts_server.py
```

처음 실행하면 한국어 모델(약 0.6GB)을 Hugging Face에서 받습니다. 그 뒤로는 한 문장에 0.3초 정도 걸립니다 (RTX 5080 기준). 포트는 5176이고, `dev-server.py`가 `/api/tts`로 중계합니다.

PC 앱은 음성 서버를 알아서 켜고 끕니다. 앱을 켤 때 서버가 없고 아래 두 파일이 있으면 창 없이 같이 띄우고, 메인 창을 닫으면 같이 끕니다 (직접 켜 둔 서버는 건드리지 않음). 모델을 불러오는 십몇 초 동안은 시스템 음성으로 말합니다.

- Python: `%USERPROFILE%\tools\melotts\.venv\Scripts\python.exe` (환경 변수 `GLASSBUDDY_TTS_PYTHON`으로 변경)
- 서버: 앱을 빌드한 저장소의 `tools\tts_server.py` (`GLASSBUDDY_TTS_SCRIPT`로 변경)

## 2. PC 앱 (Windows)

준비물: Rust (`winget install Rustlang.Rustup`), Visual Studio Build Tools(C++), WebView2 — 이 PC에는 모두 있음 (Rust 1.100, 2026-12 확인). `npm run app`은 PowerShell에서 실행하세요 (Git Bash에서는 `cargo`를 못 찾을 수 있음).

```
npm install
npm run app      # 개발 실행
npm run build    # 설치 파일 생성 → src-tauri/target/release/bundle/
```

키는 앱의 에이전트 콘솔 → 열쇠 버튼에서 입력합니다. Windows 자격 증명 관리자에 저장됩니다.

## 3. Android 앱

준비물: Android Studio (SDK, NDK, Command-line Tools), `JAVA_HOME`(JDK 17), `ANDROID_HOME`, `NDK_HOME` 환경 변수, Rust Android 타깃:

```
rustup target add aarch64-linux-android armv7-linux-androideabi i686-linux-android x86_64-linux-android
npm run android:init     # 처음 한 번 (src-tauri/gen/android 생성)
npm run android          # 연결된 폰/에뮬레이터에서 실행
npm run android:build    # APK 생성
```

키는 앱 전용 저장소에 저장됩니다.

## iOS

macOS + Xcode가 있어야 빌드할 수 있습니다 (Windows에서는 불가).

## 알아둘 것

- Live2D(PixiJS, Cubism Core, Haru 모델)와 폰트는 아직 CDN에서 받아옵니다. 인터넷이 없으면 캐릭터는 스프라이트로 바뀝니다. 에이전트도 인터넷이 필요합니다.
- 음성 입력(마이크)은 Chrome/Edge 계열에서만 동작합니다. Android 앱 웹뷰에서는 지원되지 않습니다.
- 일정 데이터는 기기마다 따로 저장됩니다 (PC와 휴대폰이 자동으로 같아지지 않음).
