# Glass Buddy

팀 일정 관리 앱 + 캐릭터 + 에이전트 콘솔(Claude / Gemini). 개인용.

## 폴더

| 경로 | 내용 |
| --- | --- |
| `web/` | 앱 화면 전체 (HTML/CSS/JS). 브라우저, PC 앱, 휴대폰 앱이 모두 이걸 씀 |
| `web/js/llm.js` | 모델 요청을 만드는 곳. 키는 다루지 않음 |
| `src-tauri/` | PC·휴대폰 앱 껍데기 (Tauri 2, Rust). 키 보관 + 모델 호출 |
| `dev-server.py` | 브라우저 개발용 서버. 키는 `.env`에서 읽음 |
| `tools/build_standalone.py` | `web/`을 HTML 파일 하나로 묶음 (서버 없이 더블클릭으로 실행) |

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

## 2. PC 앱 (Windows)

준비물: Rust (`winget install Rustlang.Rustup`), Visual Studio Build Tools(C++), WebView2 — 이 PC에는 Rust만 없음.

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
