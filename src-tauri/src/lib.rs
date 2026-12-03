//! Glass Buddy app backend.
//!
//! The web UI (../web) builds each model request itself (web/js/llm.js). This backend only
//! - keeps the API keys (OS credential store on PC, app-private storage on phones),
//! - adds the key and sends the request to Anthropic or Google.
//! The keys never go back to the web view.
//!
//! Rust has no official Anthropic SDK, so both providers are called over their REST APIs.

use serde::Deserialize;
use serde_json::{json, Value};
use std::time::Duration;
use tauri::{AppHandle, State};

const SERVICE: &str = "com.lokis.glassbuddy";
const ANTHROPIC_URL: &str = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION: &str = "2026-10-21";
const GEMINI_URL: &str = "https://generativelanguage.googleapis.com/v1beta/models";

fn check_provider(p: &str) -> Result<(), String> {
    match p {
        "claude" | "gemini" => Ok(()),
        _ => Err(format!("unknown provider {p}")),
    }
}

/* ───────── key storage ───────── */

#[cfg(desktop)]
mod keys {
    use tauri::AppHandle;

    fn entry(provider: &str) -> Result<keyring::Entry, String> {
        keyring::Entry::new(super::SERVICE, &format!("{provider}-api-key")).map_err(|e| e.to_string())
    }
    pub fn get(_app: &AppHandle, provider: &str) -> Result<Option<String>, String> {
        match entry(provider)?.get_password() {
            Ok(k) => Ok(Some(k)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }
    pub fn set(_app: &AppHandle, provider: &str, key: &str) -> Result<(), String> {
        let e = entry(provider)?;
        if key.is_empty() {
            match e.delete_credential() {
                Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
                Err(err) => Err(err.to_string()),
            }
        } else {
            e.set_password(key).map_err(|e| e.to_string())
        }
    }
}

/// Phones: a JSON file in the app's private data folder (other apps can't read it).
#[cfg(mobile)]
mod keys {
    use serde_json::{Map, Value};
    use std::path::PathBuf;
    use tauri::{AppHandle, Manager};

    fn path(app: &AppHandle) -> Result<PathBuf, String> {
        let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        Ok(dir.join("keys.json"))
    }
    fn read(app: &AppHandle) -> Result<Map<String, Value>, String> {
        match std::fs::read_to_string(path(app)?) {
            Ok(s) => Ok(serde_json::from_str(&s).unwrap_or_default()),
            Err(_) => Ok(Map::new()),
        }
    }
    pub fn get(app: &AppHandle, provider: &str) -> Result<Option<String>, String> {
        Ok(read(app)?.get(provider).and_then(|v| v.as_str()).map(str::to_owned))
    }
    pub fn set(app: &AppHandle, provider: &str, key: &str) -> Result<(), String> {
        let mut m = read(app)?;
        if key.is_empty() {
            m.remove(provider);
        } else {
            m.insert(provider.to_owned(), Value::String(key.to_owned()));
        }
        std::fs::write(path(app)?, Value::Object(m).to_string()).map_err(|e| e.to_string())
    }
}

/* ───────── commands ───────── */

#[tauri::command]
fn key_status(app: AppHandle) -> Result<Value, String> {
    Ok(json!({
        "claude": keys::get(&app, "claude")?.is_some(),
        "gemini": keys::get(&app, "gemini")?.is_some(),
    }))
}

#[tauri::command]
fn set_api_key(app: AppHandle, provider: String, key: String) -> Result<(), String> {
    check_provider(&provider)?;
    keys::set(&app, &provider, key.trim())
}

#[derive(Deserialize)]
struct ModelRequest {
    /// Gemini model id (goes in the URL); Claude's model is in the body
    model: Option<String>,
    /// Claude beta flags (anthropic-beta header)
    betas: Option<Vec<String>>,
    body: Value,
}

struct Http(reqwest::Client);

/// Sends one request built by the web UI, with the stored key added. Returns the raw response JSON.
#[tauri::command]
async fn model_call(app: AppHandle, http: State<'_, Http>, provider: String, request: ModelRequest) -> Result<String, String> {
    check_provider(&provider)?;
    let key = keys::get(&app, &provider)?.ok_or_else(|| format!("{provider} API key is not set"))?;

    let req = if provider == "claude" {
        let mut r = http
            .0
            .post(ANTHROPIC_URL)
            .header("x-api-key", key)
            .header("anthropic-version", ANTHROPIC_VERSION);
        let betas = request.betas.unwrap_or_default();
        if !betas.is_empty() {
            r = r.header("anthropic-beta", betas.join(","));
        }
        r.json(&request.body)
    } else {
        let model = request.model.unwrap_or_else(|| "gemini-flash-latest".into());
        if model.is_empty() || !model.chars().all(|c| c.is_ascii_alphanumeric() || "-._".contains(c)) {
            return Err("bad model name".into());
        }
        http.0
            .post(format!("{GEMINI_URL}/{model}:generateContent"))
            .header("x-goog-api-key", key)
            .json(&request.body)
    };

    let resp = req.send().await.map_err(|e| format!("network error: {}", e.without_url()))?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| e.to_string())?;
    if status.is_success() {
        return Ok(text);
    }
    // both APIs put a readable reason in error.message
    let msg = serde_json::from_str::<Value>(&text)
        .ok()
        .and_then(|v| v["error"]["message"].as_str().map(str::to_owned))
        .unwrap_or_else(|| status.canonical_reason().unwrap_or("error").to_owned());
    Err(format!("{} {}", status.as_u16(), msg))
}

/* ───────── voice (MeloTTS server, tools/tts_server.py) ───────── */
//
// The buddy's natural voice comes from a local MeloTTS server (Python + PyTorch, outside the
// app). The web view can't reach it directly from tauri.localhost, so these commands relay.
// When the server isn't there, the web UI falls back to the system voice (web/js/speech.js).

fn tts_url() -> String {
    std::env::var("GLASSBUDDY_TTS_URL").unwrap_or_else(|_| "http://127.0.0.1:5176".into())
}

#[tauri::command]
async fn tts_status(http: State<'_, Http>) -> Result<bool, String> {
    let r = http.0.get(format!("{}/health", tts_url())).timeout(Duration::from_millis(1500)).send().await;
    Ok(matches!(r, Ok(resp) if resp.status().is_success()))
}

/// Returns the WAV bytes (an ArrayBuffer on the JS side).
#[tauri::command]
async fn tts_speak(http: State<'_, Http>, text: String, lang: String, speed: f32) -> Result<tauri::ipc::Response, String> {
    let text: String = text.chars().take(400).collect();
    let lang = if lang == "en" { "en" } else { "ko" };
    let resp = http
        .0
        .post(format!("{}/tts", tts_url()))
        .timeout(Duration::from_secs(60))
        .json(&json!({ "text": text, "lang": lang, "speed": speed }))
        .send()
        .await
        .map_err(|_| "voice server is not running".to_string())?;
    if !resp.status().is_success() {
        return Err(format!("voice server error {}", resp.status().as_u16()));
    }
    let wav = resp.bytes().await.map_err(|e| e.to_string())?;
    Ok(tauri::ipc::Response::new(wav.to_vec()))
}

/// PC only: start the voice server with the app when it's installed on this machine, and stop
/// it when the app exits. Looks for (env vars override):
///   GLASSBUDDY_TTS_PYTHON  default %USERPROFILE%\tools\melotts\.venv\Scripts\python.exe
///   GLASSBUDDY_TTS_SCRIPT  default tts_server.py next to the app; in debug builds also
///                          <repo>\tools\tts_server.py (the checkout this was built from)
/// Does nothing if a server is already listening or either file is missing.
#[cfg(desktop)]
mod voice_server {
    use std::net::{SocketAddr, TcpStream};
    use std::path::PathBuf;
    use std::process::{Child, Command, Stdio};
    use std::sync::Mutex;
    use std::time::Duration;

    /// `Stopped` closes the race where the app exits while the server is still being started:
    /// a child that arrives after that is killed right away instead of being left behind.
    pub enum Slot {
        Idle,
        Running(Child),
        Stopped,
    }
    pub struct VoiceServer(pub Mutex<Slot>);

    fn running() -> bool {
        let addr: SocketAddr = "127.0.0.1:5176".parse().unwrap();
        TcpStream::connect_timeout(&addr, Duration::from_millis(300)).is_ok()
    }

    fn python() -> Option<PathBuf> {
        let p = match std::env::var_os("GLASSBUDDY_TTS_PYTHON") {
            Some(p) => PathBuf::from(p),
            None => PathBuf::from(std::env::var_os("USERPROFILE")?).join(r"tools\melotts\.venv\Scripts\python.exe"),
        };
        p.is_file().then_some(p)
    }

    fn script() -> Option<PathBuf> {
        if let Some(p) = std::env::var_os("GLASSBUDDY_TTS_SCRIPT") {
            let p = PathBuf::from(p);
            return p.is_file().then_some(p);
        }
        let mut candidates = vec![];
        if let Some(dir) = std::env::current_exe().ok().and_then(|e| e.parent().map(PathBuf::from)) {
            candidates.push(dir.join("tts_server.py"));
        }
        // only development builds remember where the repo is; release builds don't embed it
        #[cfg(debug_assertions)]
        candidates.push(PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/../tools/tts_server.py")));
        candidates.into_iter().find(|p| p.is_file())
    }

    pub fn start() -> Option<Child> {
        if std::env::var_os("GLASSBUDDY_TTS_URL").is_some() || running() {
            return None; // someone else's server (or a custom URL): leave it alone
        }
        let (py, script) = (python()?, script()?);
        let mut cmd = Command::new(py);
        cmd.arg(script)
            .env("PYTHONUTF8", "1")
            .env("PYTHONIOENCODING", "utf-8")
            // no console in release builds: don't leave its output pipes dangling
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            cmd.creation_flags(CREATE_NO_WINDOW);
        }
        match cmd.spawn() {
            Ok(child) => Some(child),
            Err(e) => {
                eprintln!("[voice] could not start the voice server: {e}");
                None
            }
        }
    }

    fn kill(mut child: Child) {
        let _ = child.kill();
        let _ = child.wait();
    }

    /// Called from the setup thread once a server process exists.
    pub fn adopt(state: &VoiceServer, child: Child) {
        let mut slot = state.0.lock().unwrap();
        if matches!(*slot, Slot::Stopped) {
            drop(slot);
            kill(child); // the app already exited
        } else {
            *slot = Slot::Running(child);
        }
    }

    pub fn stop(state: &VoiceServer) {
        let prev = std::mem::replace(&mut *state.0.lock().unwrap(), Slot::Stopped);
        if let Slot::Running(child) = prev {
            kill(child);
        }
    }

    pub fn stopped(state: &VoiceServer) -> bool {
        matches!(*state.0.lock().unwrap(), Slot::Stopped)
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(180))
        .build()
        .expect("http client");
    let builder = tauri::Builder::default()
        .manage(Http(client))
        .invoke_handler(tauri::generate_handler![key_status, set_api_key, model_call, tts_status, tts_speak]);

    #[cfg(desktop)]
    let builder = builder
        .manage(voice_server::VoiceServer(std::sync::Mutex::new(voice_server::Slot::Idle)))
        .setup(|app| {
            // loading the model takes a while; don't hold up the window
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                use tauri::Manager;
                let state = handle.state::<voice_server::VoiceServer>();
                if voice_server::stopped(&state) {
                    return; // app closed before we got here
                }
                if let Some(child) = voice_server::start() {
                    voice_server::adopt(&state, child);
                }
            });
            Ok(())
        })
        // closing the main window ends the whole app (the desktop pet and the voice server too)
        .on_window_event(|window, event| {
            use tauri::Manager;
            if window.label() == "main" && matches!(event, tauri::WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        });

    let app = builder.build(tauri::generate_context!()).expect("error while building Glass Buddy");
    app.run(|_handle, _event| {
        #[cfg(desktop)]
        if let tauri::RunEvent::Exit = _event {
            use tauri::Manager;
            voice_server::stop(&_handle.state::<voice_server::VoiceServer>());
        }
    });
}
