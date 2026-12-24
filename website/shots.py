"""Rendered preview pictures for the website (assets/shots/scene-*.webp and the menu mock-ups): our own viewer, worlds and house skin.
python3 website/shots.py [names]   needs playwright"""
import base64, functools, http.server, io, os, pathlib, sys, threading
from PIL import Image
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).parent; out = root / "assets/shots"
# world, what is worn, emote + its second, camera: side (0 = in front), up, distance, how far the player stands off the middle
SCENES = {
    "scene-winter": ("taiga", dict(wings="opal_glass", hat="nordic_beanie", follower="reindeer", orbit="orbit_snowflakes"), None, 3.75, 11, 80, .12),
    "scene-newyear": ("autumn", dict(hat="midnight_top_hat", face="glasses_2027", follower="lucky_pig", pet="midnight_clock", orbit="orbit_rockets"), None, .6, 8, 74, -.1),
    "scene-rocket": ("meadow", dict(hat="cowboy_hat", face="sunglasses"), ("rocket_launch", 3.75), .45, 8, 116, .12),
    "scene-pets": ("cherry", dict(cape="cc_cherry_bridge", hat="daisy_bucket_hat", follower="mini_you", pet="boba_pal"), None, .55, 8, 70, -.12),
    "scene-dance": ("jungle", dict(hat="crown", face="heart_glasses", neck="gold_chain"), ("gangnam_style", 1.6), -.35, 6, 72, .1),
    "scene-galaxy": ("end", dict(wings="moon_phases", overlay="glint_galaxy", orbit="orbit_planets"), None, 2.75, 8, 98, .1),
}
NONE = {k: "none" for k in "cape wings halo hat aura trail face back neck follower overlay orbit pet shield nametag icon".split()} | dict(haloColor=0xffe07a, hatColor=0xededed, auraColor=0xa77bff, petLeft=False, petName="", petColor=-1, faceX=0, faceY=0, faceFlip=False)


class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path == "/__s": b = b'<!doctype html><body style="margin:0"><canvas id=c></canvas><script src="/assets/viewer.js"></script>'; self.send_response(200); self.send_header("content-type", "text/html"); self.end_headers(); self.wfile.write(b); return
        super().do_GET()

# mock-ups of three screens of the game (names are made up), drawn over a rendered world: file -> (what stands behind, blurred?, html)
CSS = """@font-face{font-family:P;src:url(/assets/fonts/poppins_medium.ttf);font-weight:500}@font-face{font-family:P;src:url(/assets/fonts/poppins_bold.ttf);font-weight:700}
*{box-sizing:border-box;margin:0}body{width:1600px;height:880px;font:500 19px P;color:#fff;overflow:hidden;background:#0b0b10}.bg{position:absolute;inset:0;background-size:cover;background-position:center}
.bg.b{filter:blur(16px) brightness(.45);inset:-40px}.g{background:rgba(12,12,16,.72);border:1px solid rgba(255,255,255,.14);border-radius:22px;box-shadow:0 12px 50px rgba(0,0,0,.45)}.abs{position:absolute}
.row{display:flex;align-items:center;gap:14px}.b{font-weight:700}.m{color:rgba(255,255,255,.6)}.s{font-size:15px}.k{font-size:13px;letter-spacing:3px;color:rgba(255,255,255,.5)}.btn{height:52px;padding:0 20px;border-radius:14px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.1)}
.on{background:#fff;color:#000}.pill{padding:9px 24px;border-radius:99px}.f{width:48px;height:48px;border-radius:11px;image-rendering:pixelated;background-size:384px 384px;background-position:-48px -48px}.dot{width:11px;height:11px;border-radius:9px;background:#4ade80}"""
def face(hue): return '<div class="f" style="background-image:url(/assets/house-skin.png);filter:hue-rotate(%ddeg)"></div>' % hue
def item(t): return f'<div class="btn row">{t}</div>'
def friend(h, n, w, on=True): return f'<div class="btn row" style="height:76px">{face(h)}<div style="flex:1"><div class="b">{n}</div><div class="m s">{w}</div></div>' + ('<div class="dot"></div><div class="pill on b s" style="padding:7px 18px">Join</div>' if on else "") + "</div>"
def post(h, n, t, txt, likes): return f'<div class="btn" style="height:auto;padding:20px"><div class="row">{face(h)}<div style="flex:1"><div class="b">{n}</div><div class="m s">{t}</div></div></div><div style="margin-top:12px">{txt}</div><div class="m s" style="margin-top:10px">\u2665 {likes}</div></div>'
def tabs(on): return '<div class="g row abs" style="right:60px;top:40px;padding:7px;border-radius:99px;gap:4px">' + "".join(f'<div class="pill{" on b" if t == on else ""}">{t}</div>' for t in ("Overview", "Stats", "Friends", "Social")) + '</div><div class="abs" style="left:60px;top:38px"><div class="b" style="font-size:34px">Profile</div><div class="m s">Your story, your friends</div></div>'
MOCKS = {
    "menu": ("cherry", dict(wings="blossom_drake", hat="ram_horns", follower="fox"), 2.55, 8, 78, .2, False,
             '<div class="g abs" style="left:90px;top:96px;width:430px;padding:30px;display:grid;gap:11px"><div class="row" style="margin-bottom:10px"><img src="/assets/logo.png" width="58"><div><div class="b" style="font-size:28px">Com Client</div><div class="m s">26.3 \u00b7 1.21.11 \u00b7 1.21.4 \u00b7 1.8.9</div></div></div><div class="k">PLAY</div>' + item("Singleplayer") + item("Multiplayer") + '<div class="k" style="margin-top:6px">CLIENT</div>' + item("Accounts") + item("Profile &amp; Friends") + item("Locker") + item("Configs") + item("Gallery") + "</div>"),
    "friends": ("meadow", dict(), .5, 8, 80, .2, True, tabs("Friends") + '<div class="g abs" style="left:250px;right:250px;top:140px;padding:26px;display:grid;gap:12px"><div class="b" style="font-size:23px">Friends <span class="m s">4 friends \u00b7 3 online</span></div>' + friend(0, "MossyLantern", "Singleplayer, Minecraft 26.3") + friend(120, "PixelOtter", "On a server, Minecraft 1.8.9") + friend(210, "CloudBaker", "In the launcher") + friend(300, "TinyComet", "Last seen 2 h ago", False) + "</div>"),
    "feed": ("autumn", dict(), .5, 8, 80, .2, True, tabs("Social") + '<div class="g abs" style="left:250px;right:250px;top:140px;padding:26px;display:grid;gap:14px"><div class="b" style="font-size:23px">Feed <span class="m s">posts disappear after 24 hours</span></div>' + post(120, "PixelOtter", "5 min ago", "Finally got the Opal Glass wings!", 12) + post(0, "MossyLantern", "1 h ago", "Building a winter village tonight, who joins?", 7) + "</div>"),
}


def main():
    names = sys.argv[1:] or [*SCENES, *MOCKS]
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8127), functools.partial(H, directory=str(root))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
        for n in names:
            biome, look, emote, side, up, dist, off = SCENES[n] if n in SCENES else (*MOCKS[n][:2], None, *MOCKS[n][2:6])
            g = b.new_page(viewport=dict(width=1600, height=900)); g.on("pageerror", lambda e: print("error", e)); g.goto("http://127.0.0.1:8127/__s")
            wing = f"/assets/cosmetics/wings/{look['wings']}.png" if "wings" in look else None; cape = f"/assets/cosmetics/capes/{look['cape'][3:]}.png" if "cape" in look else None
            g.evaluate("""async ([biome, look, wing, cape, emote, side, up, dist, off]) => {
                const W = 1600, H = 900, api = CCViewer.create(document.getElementById("c"), { width: W, height: H, rotate: false, fromBehind: false }), v = api.viewer;
                window.api = api; v.pixelRatio = 1; v.playerWrapper.rotation.y = 0; api.setSkin(["/assets/house-skin.png", "classic"], false); v.controls.target.set(0, 1.5, 0);
                await api.world(biome); api.setLook(look, cape, wing);
                v.camera.setViewOffset(W, H, -W * off, 0, W, H); const at = () => { v.camera.position.set(Math.sin(side) * dist, 1.5 + up, Math.cos(side) * dist); v.controls.update(); }; at();
                window.began = performance.now(); }""", [biome, NONE | look, wing, cape, emote, side, up, dist, off])
            g.wait_for_timeout(5000)
            if emote:  # a clock that stands still at the wanted moment
                g.evaluate("(s) => { const t = performance.now() - 0; performance.now = () => t; return api.emote(null).then(() => 0); }", emote[1])
                g.evaluate("([id, s]) => api.emote(id, false).then(() => { const t = performance.now(); performance.now = () => t + s * 1000; })", list(emote)); g.wait_for_timeout(2500)
            im = Image.open(io.BytesIO(g.screenshot())).convert("RGB")
            if n in MOCKS:
                o = io.BytesIO(); im.save(o, "JPEG", quality=92); url = "data:image/jpeg;base64," + base64.b64encode(o.getvalue()).decode(); g.set_viewport_size(dict(width=1600, height=880))
                g.evaluate("([css, url, blur, html]) => { document.documentElement.innerHTML = `<head><style>${css}</style></head><body><div class='bg${blur ? ' b' : ''}'></div>${html}</body>`; document.querySelector('.bg').style.backgroundImage = `url(${url})`; }", [CSS, url, *MOCKS[n][6:]])
                g.wait_for_timeout(1500); im = Image.open(io.BytesIO(g.screenshot())).convert("RGB"); im.resize((960, 528), Image.LANCZOS).save(out / f"{n}-sm.webp", quality=84, method=6); im.save(out / f"{n}.webp", quality=84, method=6); g.close(); print(n); continue
            im.save(out / f"{n}.webp", quality=84, method=6); im.resize((960, 540), Image.LANCZOS).save(out / f"{n}-sm.webp", quality=82, method=6); g.close(); print(n)
        b.close()


if __name__ == "__main__": main()
