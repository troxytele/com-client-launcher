"""Brings the website's cosmetics and emotes up to the launcher's: copies the pictures from public/ and rebuilds
website/assets/cosmetics/catalog.json from src-tauri/src/cosmetics.rs and src/emotes.ts.
Run after new cosmetics: python3 website/sync-cosmetics.py [--new]   (--new: everything the site didn't have yet gets the
"New" badge and the old badges go)."""
import json, pathlib, re, shutil, sys
from PIL import Image

root = pathlib.Path(__file__).parent
app = root.parent
out = root / "assets/cosmetics"
src = app / "public/cosmetics"
rs = (app / "src-tauri/src/cosmetics.rs").read_text(encoding="utf-8")
old = json.loads((out / "catalog.json").read_text(encoding="utf-8"))
fresh = "--new" in sys.argv

NAMES = dict(capes="CUSTOM_CAPES", wings="WINGS", halos="HALOS", hats="HATS", faces="FACES", backs="BACKS", necks="NECKS", shoes="SHOES", hands="HANDS", tails="TAILS", hips="HIPS", overlays="OVERLAYS", orbits="ORBITS", followers="FOLLOWERS",
             auras="AURAS", trails="TRAILS", pets="PETS", shields="SHIELDS", nametags="NAMETAGS", icons="ICONS")


def listed(const):
    body = re.search(r"const %s: [^=]+= &\[(.*?)\];" % const, rs, re.S).group(1)
    body = re.sub(r"^\s*//.*$", "", body, flags=re.M)
    return re.findall(r'\("(\w+)", "((?:[^"\\]|\\.)*)"\)', body)


cat = {}
for key, const in NAMES.items():
    before = {i["id"]: i for i in old.get(key, [])}
    items = []
    for id, name in listed(const):
        if key == "auras" and id.startswith("trail_"):
            continue  # walk trails have their own tab
        i = {**before.get(id, {}), "id": id, "name": name.removesuffix(" shield") if key == "shields" else name}
        if fresh:
            i.pop("new", None)
            if id not in before:
                i["new"] = True
        items.append(i)
    items.sort(key=lambda i: not i.get("new"))  # the new ones first
    cat[key] = items
ids = {k: {i["id"] for i in v} for k, v in cat.items()}
cat["variants"] = {k: [g | {"colors": [c for c in g["colors"] if c["id"] in ids[k]]} for g in v if g["id"] in ids[k]] for k, v in old["variants"].items()}
emotes = (app / "src/emotes.ts").read_text(encoding="utf-8")
emotes = json.loads(re.sub(r",(\s*[\]}])", r"\1", emotes[emotes.index("= [") + 2:emotes.index("];") + 1]))
cat["emotes"] = [{k: v for k, v in e.items() if k in ("id", "name", "desc", "new")} for e in emotes]
(out / "catalog.json").write_text(json.dumps(cat, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


def mirror(a, b):
    """b gets exactly the files of a (b holds nothing else)."""
    b.mkdir(parents=True, exist_ok=True)
    want = {p.relative_to(a) for p in a.rglob("*") if p.is_file()}
    for p in want:
        (b / p).parent.mkdir(parents=True, exist_ok=True)
        if not (b / p).exists() or (b / p).read_bytes() != (a / p).read_bytes():
            shutil.copyfile(a / p, b / p)
    for p in [p for p in b.rglob("*") if p.is_file() and p.relative_to(b) not in want]:
        p.unlink()


for d in ("capes", "hats", "faces", "backs", "necks", "wear", "followers", "pets", "shields", "icons", "wings", "wings_card"):
    mirror(src / d, out / d)
for d in ("anim", "fx", "tex"):
    mirror(app / "public/emotes" / d, root / "assets/emotes" / d)
# the capes' card pictures: only the front of the first frame, so the gallery doesn't load every animation
cards = out / "capes_card"
cards.mkdir(exist_ok=True)
for id, _ in listed("CUSTOM_CAPES"):
    im = Image.open(src / "capes" / f"{id[3:]}.png").convert("RGB")
    s = im.width // 64
    im.crop((s, s, 11 * s, 17 * s)).save(cards / f"{id[3:]}.png")
# the numbers in the pages: <b data-n="pets">105</b>, also sums like data-n="faces+backs"
for page in root.glob("*.html"):
    html = page.read_text(encoding="utf-8")
    def count(m):
        n = str(sum(len(cat[k]) for k in m.group(2).split("+")))
        return re.sub(r'data-count="\d+"', f'data-count="{n}"', m.group(1)) + n + m.group(4)
    new = re.sub(r'(<\w+[^<>]*data-n="([\w+]+)"[^<>]*>)(\d*)(<)', count, html)
    if new != html:
        page.write_text(new, encoding="utf-8")
print({k: (len(v), sum(1 for i in v if i.get("new"))) for k, v in cat.items() if k != "variants"})
missing = [f"{k}/{i['id']}" for k, d in dict(hats="hats", faces="faces", backs="backs", necks="necks", shoes="wear", hands="wear", tails="wear", hips="wear", overlays="wear", orbits="wear", followers="followers", pets="pets", icons="icons", wings="wings_card").items() for i in cat[k] if not (out / d / f"{i['id']}.png").exists()]
missing += [f"shields/{i['id']}" for i in cat["shields"] if not list((out / "shields").glob(i["id"] + ".*"))]
print("missing:", missing or "none")
