"""The pictures chat apps show under a link (assets/og-*.jpg, 1200x630), made from the real screenshots.
python3 website/og.py   needs playwright. New picture = new file name, chat apps remember the old one."""
import functools, http.server, pathlib, threading
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).parent
# file -> (screenshot, zoom, x, y of the screenshot in the picture, dark side color, headline, line)
PICS = {
    "og-home": ("scene-galaxy", .8, 178, -62, "8,6,20", "Com Client", "The free Minecraft client"),
    "og-cosmetics": ("scene-angel", .82, 190, -70, "30,22,44", "Cosmetics", "Wear them. Everyone sees them."),
    "og-invite": ("scene-newyear", .86, 210, -60, "14,8,26", "You're invited", "Play Com Client with your friends"),
}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


def page(shot, zoom, x, y, dark, head, line):
    w, h = 1600 * zoom, 900 * zoom
    img = f"background:url(/assets/shots/{shot}.webp) 0 0/100% 100%"
    return f"""<!doctype html><style>
@font-face{{font-family:P;src:url(/assets/fonts/poppins_medium.ttf);font-weight:500}}@font-face{{font-family:P;src:url(/assets/fonts/poppins_bold.ttf);font-weight:700}}
*{{box-sizing:border-box;margin:0}}body{{width:1200px;height:630px;overflow:hidden;position:relative;background:rgb({dark});font:500 34px P;color:#fff}}
.i{{position:absolute;width:{w}px;height:{h}px;top:{y}px;{img}}}
.d{{position:absolute;inset:0;background:linear-gradient(90deg,rgba({dark},.94) 0,rgba({dark},.8) 30%,rgba({dark},.28) 50%,rgba({dark},0) 64%)}}
.t{{position:absolute;left:64px;top:0;bottom:0;width:560px;display:flex;flex-direction:column;justify-content:center}}
.t img{{width:96px;margin-bottom:26px}}h1{{font-size:78px;line-height:1.02;letter-spacing:-2.5px;white-space:nowrap}}p{{margin-top:16px;font-size:33px;line-height:1.3;color:#e6e3f2}}
.u{{margin-top:34px;align-self:flex-start;background:#fff;color:#000;font-weight:700;font-size:28px;padding:12px 26px;border-radius:16px}}</style>
<div class="i" style="left:{x - w}px;transform:scaleX(-1)"></div><div class="i" style="left:{x}px"></div><div class="d"></div>
<div class="t"><img src="/assets/logo.png"><h1>{head}</h1><p>{line}</p><div class="u">comclient.xyz</div></div>"""


def main():
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8131), functools.partial(Quiet, directory=str(root)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch(); g = b.new_page(viewport={"width": 1200, "height": 630})
        g.goto("http://127.0.0.1:8131/robots.txt")
        for name, spec in PICS.items():
            g.set_content(page(*spec), wait_until="networkidle"); g.evaluate("document.fonts.ready"); g.wait_for_timeout(300)
            g.screenshot(path=str(root / f"assets/{name}.jpg"), type="jpeg", quality=88)
        b.close()


if __name__ == "__main__":
    main()
