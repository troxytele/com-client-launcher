"""The tile "Your colors, your background" on the home page: the main menu in four colors over four of the launcher's scenes.
python3 website/shots-look.py   needs playwright"""
import functools, http.server, io, pathlib, threading
from PIL import Image
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).parent.parent
CARDS = [("cherry", "#ff8fc0", "#3a1228", "#2a0716"), ("aurora", "#7ce0c8", "#0b2f35", "#04201f"), ("cabin", "#ffffff", "#101014", "#000"), ("village", "#a98bff", "#24164f", "#170b3a")]
CSS = """@font-face{font-family:P;src:url(/website/assets/fonts/poppins_medium.ttf);font-weight:500}@font-face{font-family:P;src:url(/website/assets/fonts/poppins_bold.ttf);font-weight:700}
*{box-sizing:border-box;margin:0}body{width:1000px;height:1000px;font:500 21px P;color:#fff;display:grid;grid-template-columns:1fr 1fr;gap:12px;background:#0b0b0f}
.c{position:relative;overflow:hidden;display:grid;place-items:center;border-radius:14px}.c>i{position:absolute;inset:0;background-size:cover;background-position:center}
.m{position:relative;width:322px;padding:24px;border-radius:24px;border:1.5px solid rgba(255,255,255,.2);box-shadow:0 14px 44px rgba(0,0,0,.5);display:grid;gap:11px}
.h{display:flex;align-items:center;gap:12px;font-weight:700;font-size:25px;margin-bottom:6px}.b{height:54px;border-radius:14px;padding:0 18px;display:flex;align-items:center;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.12)}"""
logo = lambda c: f'<svg width="42" height="42" viewBox="0 0 42 42"><path d="M33.5 11.5A16 16 0 1 0 33.5 30.5" fill="none" stroke="{c}" stroke-width="5.4" stroke-linecap="round"/><circle cx="21" cy="21" r="4.4" fill="{c}"/></svg>'
card = lambda s, a, d, t: f'<div class="c"><i style="background-image:url(/public/scenes/{s}.webp)"></i><div class="m" style="background:{d}d0"><div class="h">{logo(a)}Com Client</div><div class="b" style="background:{a};color:{t};font-weight:700">Singleplayer</div><div class="b">Multiplayer</div><div class="b">Friends</div><div class="b">Locker</div></div></div>'


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(H, directory=str(root))); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    g = p.chromium.launch().new_page(viewport=dict(width=1000, height=1000)); g.goto(f"http://127.0.0.1:{srv.server_port}/website/404.html")
    g.evaluate("([c, h]) => (document.documentElement.innerHTML = `<head><style>${c}</style></head><body>${h}</body>`)", [CSS, "".join(card(*c) for c in CARDS)]); g.wait_for_timeout(1500)
    Image.open(io.BytesIO(g.screenshot())).convert("RGB").resize((800, 800), Image.LANCZOS).save(root / "website/assets/shots/look.webp", quality=86, method=6)
