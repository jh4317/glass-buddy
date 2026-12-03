"""Browser dev server for Glass Buddy (the packaged app uses the Tauri backend instead).

- Serves web/ with caching disabled, so edited JS/CSS always shows up on refresh.
- /api/model/<provider>: adds the API key to a request the page built (web/js/llm.js) and forwards it.
  Keys stay here (env vars or a local .env file) and never reach the browser.

Run:  python dev-server.py
Keys: ANTHROPIC_API_KEY (Claude), GEMINI_API_KEY (Gemini) - as env vars or in .env next to this file.
"""
import http.server
import json
import os
import urllib.error
import urllib.parse
import urllib.request

PORT = 5174
ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "web")


def load_dotenv(path=os.path.join(ROOT, ".env")):
    """Minimal .env reader: KEY=VALUE lines; real env vars win."""
    try:
        with open(path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
    except FileNotFoundError:
        pass


load_dotenv()

try:
    import anthropic
except ImportError:
    anthropic = None

_claude = None


def claude_key():
    return bool(os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN"))


def gemini_key():
    return os.environ.get("GEMINI_API_KEY") or os.environ.get("GOOGLE_API_KEY") or ""


class UpstreamError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def call_claude(req):
    """req = {"betas": [...], "body": {...Messages API body...}}; returns the response JSON text."""
    global _claude
    if anthropic is None:
        raise UpstreamError(500, "anthropic SDK not installed (pip install anthropic)")
    _claude = _claude or anthropic.Anthropic()
    try:
        resp = _claude.beta.messages.create(**req["body"], betas=req.get("betas") or [])
    except anthropic.APIStatusError as e:
        raise UpstreamError(e.status_code, e.message)
    except anthropic.APIConnectionError:
        raise UpstreamError(502, "network error reaching the Claude API")
    except TypeError as e:  # no credentials, or a body field this SDK version doesn't know
        raise UpstreamError(401 if "authentication" in str(e) else 400, str(e))
    return resp.to_json()


def call_gemini(req):
    """req = {"model": "...", "body": {...generateContent REST body...}}; returns the response JSON text."""
    key = gemini_key()
    if not key:
        raise UpstreamError(401, "GEMINI_API_KEY is not set")
    model = urllib.parse.quote(req.get("model") or "gemini-flash-latest", safe="-._")
    http_req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        data=json.dumps(req["body"]).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
        method="POST",
    )
    try:
        with urllib.request.urlopen(http_req, timeout=120) as r:
            return r.read().decode("utf-8")
    except urllib.error.HTTPError as e:
        try:
            msg = json.loads(e.read()).get("error", {}).get("message") or e.reason
        except Exception:
            msg = e.reason
        raise UpstreamError(e.code, str(msg))
    except urllib.error.URLError:
        raise UpstreamError(502, "network error reaching the Gemini API")


# Optional local voice server (tools/tts_server.py, MeloTTS). Without it the page uses the
# browser's own voice, so every failure here is quiet.
TTS_URL = os.environ.get("GLASSBUDDY_TTS_URL", "http://127.0.0.1:5176")
TTS_MAX_BODY = 16 * 1024  # a spoken line is a few hundred characters at most


def tts_health():
    try:
        with urllib.request.urlopen(f"{TTS_URL}/health", timeout=1.5) as r:
            return json.loads(r.read()).get("ok") is True
    except Exception:
        return False


def tts_wav(body):
    """Forward a {"text", "lang", "speed"} request; returns WAV bytes or raises UpstreamError."""
    req = urllib.request.Request(f"{TTS_URL}/tts", data=body, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read()
    except urllib.error.HTTPError as e:
        raise UpstreamError(e.code, "voice server error")
    except urllib.error.URLError:
        raise UpstreamError(503, "voice server is not running")


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=WEB, **kw)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send(self, code, text):
        body = text.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _json(self, code, obj):
        self._send(code, json.dumps(obj))

    def do_GET(self):
        if self.path == "/api/status":
            return self._json(200, {"claude": claude_key(), "gemini": bool(gemini_key())})
        if self.path == "/api/tts/status":
            return self._json(200, {"ok": tts_health()})
        return super().do_GET()

    def do_POST(self):
        # only this page may use the model keys or the voice server: no cross-site posts
        origin = self.headers.get("Origin")
        if origin and origin not in (f"http://localhost:{PORT}", f"http://127.0.0.1:{PORT}"):
            return self._json(403, {"error": "forbidden origin"})
        if "application/json" not in (self.headers.get("Content-Type") or ""):
            return self._json(415, {"error": "expected JSON"})
        if self.path == "/api/tts":
            return self._tts()
        provider = self.path.removeprefix("/api/model/")
        if provider not in ("claude", "gemini"):
            return self.send_error(404)
        try:
            req = json.loads(self.rfile.read(int(self.headers.get("Content-Length") or 0)) or b"{}")
            text = call_claude(req) if provider == "claude" else call_gemini(req)
            return self._send(200, text)
        except UpstreamError as e:
            msg = str(e)
            for k in ("ANTHROPIC_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY"):
                if os.environ.get(k):
                    msg = msg.replace(os.environ[k], "***")
            print(f"[model] {provider}: {e.status} {msg}")
            return self._json(e.status if 400 <= e.status < 600 else 502, {"error": msg[:400]})
        except Exception as e:
            print(f"[model] {provider}: {type(e).__name__}: {e}")
            return self._json(500, {"error": f"{type(e).__name__}"})

    def _tts(self):
        try:
            size = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            return self._json(400, {"error": "bad Content-Length"})
        if size > TTS_MAX_BODY:
            return self._json(413, {"error": "request too large"})
        try:
            wav = tts_wav(self.rfile.read(size) or b"{}")
        except UpstreamError as e:
            return self._json(e.status if 400 <= e.status < 600 else 502, {"error": str(e)})
        self.send_response(200)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(wav)))
        self.end_headers()
        self.wfile.write(wav)


if __name__ == "__main__":
    print(f"Glass Buddy dev server: http://localhost:{PORT}")
    print(f"  Claude key: {claude_key()}  Gemini key: {bool(gemini_key())}  Voice server: {tts_health()}")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
