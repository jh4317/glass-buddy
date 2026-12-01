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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(180))
        .build()
        .expect("http client");
    tauri::Builder::default()
        .manage(Http(client))
        .invoke_handler(tauri::generate_handler![key_status, set_api_key, model_call])
        .run(tauri::generate_context!())
        .expect("error while running Glass Buddy");
}
