"""Local voice server for Glass Buddy: MeloTTS (MIT, open source) on this PC.

The app works without it (the browser's own voice is used). With it running, dev-server.py
forwards /api/tts here and the buddy speaks with a natural Korean / English voice.

Setup (once): MeloTTS needs its own Python 3.10 environment with PyTorch, so it is kept
outside this repo. See README.md, "Voice (MeloTTS)". Then:

    <melotts-venv>\\Scripts\\python.exe tools\\tts_server.py

POST /tts  {"text": "...", "lang": "ko" | "en", "speed": 1.0}  -> audio/wav
GET  /health                                                 -> {"ok": true, "loaded": [...]}

Listens on 127.0.0.1 only. Models download from Hugging Face on first use (~0.6 GB for Korean).
"""
import importlib.machinery
import io
import json
import os
import sys
import threading
import time
import types
import http.server

PORT = int(os.environ.get("GLASSBUDDY_TTS_PORT", "5176"))
DEVICE = os.environ.get("GLASSBUDDY_TTS_DEVICE", "auto")  # auto | cpu | cuda:0
MAX_CHARS = 400
MAX_BODY = 16 * 1024


# ── Windows workarounds (MeloTTS is only tested on Linux) ───────────────────────────
# MeloTTS imports every language at startup. Its Japanese module needs mecab-python3
# (`MeCab`), which collides with python-mecab-ko (`mecab`) on Windows' case-insensitive
# filesystem, and g2pkk wants the unmaintained `eunjeon` package on Windows (and runs a
# global `pip install eunjeon` if it is missing). We only speak Korean and English, so:
# stub the Japanese module and give g2pkk an `eunjeon` shim over python-mecab-ko.
def _stub(name, **attrs):
    mod = types.ModuleType(name)
    mod.__spec__ = importlib.machinery.ModuleSpec(name, None)
    mod.__dict__.update(attrs)
    sys.modules[name] = mod


def _no_japanese(*_a, **_k):
    raise RuntimeError("Japanese is disabled in Glass Buddy's MeloTTS server")


def _distribute_phone(n_phone, n_word):
    # same as melo/text/japanese.py (english.py imports it from there)
    per_word = [0] * n_word
    for _ in range(n_phone):
        per_word[per_word.index(min(per_word))] += 1
    return per_word


class _EunjeonMecab:
    """eunjeon.Mecab-compatible wrapper; g2pkk only calls .pos()."""

    def __init__(self, *_a, **_k):
        from mecab import MeCab
        self._m = MeCab()

    def pos(self, text, *_a, **_k):
        return self._m.pos(text)


_stub("melo.text.japanese", text_normalize=_no_japanese, g2p=_no_japanese,
      get_bert_feature=_no_japanese, distribute_phone=_distribute_phone)
_stub("eunjeon", Mecab=_EunjeonMecab)

import soundfile  # noqa: E402  (MeloTTS dependency)
from melo.api import TTS  # noqa: E402  (must come after the stubs)

# ── models ─────────────────────────────────────────────────────────────────────────
LANGS = {"ko": "KR", "en": "EN"}
SPEAKER = {"KR": "KR", "EN": "EN-US"}
_models = {}
_lock = threading.Lock()  # one synthesis at a time (the model is not thread-safe)


def model(lang):
    code = LANGS[lang]
    if code not in _models:
        t0 = time.time()
        _models[code] = TTS(language=code, device=DEVICE)
        print(f"[tts] loaded {code} in {time.time() - t0:.1f}s")
    return _models[code]


def synth(text, lang, speed):
    with _lock:
        m = model(lang)
        spk = m.hps.data.spk2id[SPEAKER[LANGS[lang]]]
        audio = m.tts_to_file(text, spk, None, speed=speed, quiet=True)
        buf = io.BytesIO()
        soundfile.write(buf, audio, m.hps.data.sampling_rate, format="WAV")
        return buf.getvalue()


class Handler(http.server.BaseHTTPRequestHandler):
    def _json(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            return self._json(200, {"ok": True, "loaded": sorted(_models)})
        self.send_error(404)

    def do_POST(self):
        if self.path != "/tts":
            return self.send_error(404)
        # bad input is the caller's mistake (400); only synthesis failures are ours (500)
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if size > MAX_BODY:
                return self._json(413, {"error": "request too large"})
            req = json.loads(self.rfile.read(size) or b"{}")
            text = str(req.get("text") or "").strip()[:MAX_CHARS]
            lang = req.get("lang") if req.get("lang") in LANGS else "ko"
            speed = min(1.6, max(0.6, float(req.get("speed") or 1.0)))
        except (ValueError, TypeError, AttributeError):  # bad length, JSON, or speed
            return self._json(400, {"error": "bad request"})
        if not text:
            return self._json(400, {"error": "empty text"})
        try:
            t0 = time.time()
            wav = synth(text, lang, speed)
            print(f"[tts] {lang} {len(text)} chars in {time.time() - t0:.2f}s")
        except Exception as e:  # report, but keep serving
            print(f"[tts] error: {type(e).__name__}: {e}")
            return self._json(500, {"error": type(e).__name__})
        self.send_response(200)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(wav)))
        self.end_headers()
        self.wfile.write(wav)

    def log_message(self, *_a):  # keep the console to the [tts] lines
        pass


if __name__ == "__main__":
    model("ko")  # load Korean up front so the first line isn't slow; English loads on demand
    print(f"Glass Buddy voice server (MeloTTS): http://127.0.0.1:{PORT}")
    http.server.ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
