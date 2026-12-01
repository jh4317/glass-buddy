"""Bundle web/ into one HTML file that opens straight from disk (file://, double-click).

Browsers refuse to load ES module files over file://, so this inlines everything:
- each web/js module becomes a data: URL, wired together with an import map
  (the source files are not changed; relative imports are rewritten to map names),
- css/retro.css is inlined,
- local JSON files the page fetches (Live2D mappings) are served from memory.

The web/ sources stay the source of truth; re-run this after editing them.
The agent console needs the dev server or the app (it holds the API keys), so it shows
as offline in the standalone file. Schedule data is saved in that browser's localStorage.

Run:  python tools/build_standalone.py      ->  dist/glass-buddy.html
"""
import base64
import json
import os
import posixpath
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB = os.path.join(ROOT, "web")
OUT = os.path.join(ROOT, "dist", "glass-buddy.html")
ENTRY = "js/app.js"
IMPORT_RE = re.compile(r"""(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}/[^'"]+)\2""")


def read(rel):
    with open(os.path.join(WEB, rel), encoding="utf-8") as f:
        return f.read()


def spec(rel):
    """import-map name for a module path relative to web/"""
    return "gb:" + rel


def collect_modules(entry):
    """follow relative imports from the entry; returns {web-relative path: rewritten source}"""
    out, todo = {}, [entry]
    while todo:
        rel = todo.pop()
        if rel in out:
            continue
        src = read(rel)

        def repl(m):
            target = posixpath.normpath(posixpath.join(posixpath.dirname(rel), m.group(3)))
            if not os.path.isfile(os.path.join(WEB, target)):
                sys.exit(f"{rel}: import {m.group(3)!r} not found")
            todo.append(target)
            return f"{m.group(1)}{m.group(2)}{spec(target)}{m.group(2)}"

        out[rel] = IMPORT_RE.sub(repl, src)
    return out


def data_url(src):
    return "data:text/javascript;base64," + base64.b64encode(src.encode("utf-8")).decode("ascii")


def local_json():
    """JSON assets the page fetches by relative URL"""
    files = {}
    base = os.path.join(WEB, "assets")
    for dirpath, _, names in os.walk(base):
        for n in names:
            if n.endswith(".json"):
                rel = os.path.relpath(os.path.join(dirpath, n), WEB).replace(os.sep, "/")
                files[rel] = json.loads(read(rel))
    return files


def main():
    html = read("index.html")
    modules = collect_modules(ENTRY)
    import_map = {"imports": {spec(rel): data_url(src) for rel, src in sorted(modules.items())}}

    css = read("css/retro.css")
    link = '<link rel="stylesheet" href="css/retro.css">'
    if link not in html:
        sys.exit("index.html: stylesheet link not found")
    html = html.replace(link, f"<style>\n{css}\n</style>")

    # fetch() of bundled local files is answered from memory; everything else goes out as usual
    shim = (
        "<script>\n(() => {\n"
        f"  const files = {json.dumps(local_json(), ensure_ascii=False)};\n"
        "  const real = window.fetch.bind(window);\n"
        "  const base = location.href.replace(/[^/]*([?#].*)?$/, '');\n"
        "  window.fetch = (input, init) => {\n"
        "    const url = new URL(input instanceof Request ? input.url : String(input), location.href).href;\n"
        "    const rel = url.startsWith(base) ? decodeURIComponent(url.slice(base.length)) : null;\n"
        "    if (rel && Object.hasOwn(files, rel)) {\n"
        "      return Promise.resolve(new Response(JSON.stringify(files[rel]), { headers: { 'Content-Type': 'application/json' } }));\n"
        "    }\n"
        "    return real(input, init);\n"
        "  };\n"
        "})();\n</script>"
    )
    entry_tag = f'<script type="module" src="{ENTRY}"></script>'
    if entry_tag not in html:
        sys.exit("index.html: entry script tag not found")
    html = html.replace(
        entry_tag,
        f'{shim}\n  <script type="importmap">{json.dumps(import_map)}</script>\n'
        f'  <script type="module">import "{spec(ENTRY)}";</script>',
    )

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write(html)
    print(f"wrote {os.path.relpath(OUT, ROOT)} ({len(modules)} modules, {os.path.getsize(OUT) // 1024} KB)")


if __name__ == "__main__":
    main()
