"use strict";
// comclient.xyz/cosmetics: every cosmetic in 3D. Click to try it on.
(() => {
  const { API, el, get } = window.CC;
  const $ = (id) => document.getElementById(id);
  const look = { cape: "none", wings: "none", halo: "none", haloColor: 0xffe07a, hat: "none", hatColor: 0xededed, aura: "none", auraColor: 0xa77bff, trail: "none", face: "none", back: "none", neck: "none", overlay: "none", orbit: "none", follower: "none", pet: "none", shield: "none", nametag: "none", icon: "none" };
  const FIELD = { capes: "cape", wings: "wings", halos: "halo", hats: "hat", faces: "face", backs: "back", necks: "neck", overlays: "overlay", orbits: "orbit", followers: "follower", auras: "aura", trails: "trail", pets: "pet", shields: "shield", nametags: "nametag", icons: "icon" };
  // wing types (WingsFeature.Shape): which design is which
  const wingType = (id) => (["monarch", "morpho", "celestial"].includes(id) ? "Butterfly" : id === "pixie" || id.endsWith("_fairy") ? "Fairy"
    : ["dragon", "devil", "blue_dragon", "bat", "emerald"].includes(id) ? "Dragon" : "Feathered");
  let skinName = "Player"; // the name shown with a name tag style
  const COLOR = { halos: "haloColor", hats: "hatColor", auras: "auraColor" };
  const SWATCHES = [0xffe07a, 0xffffff, 0xff6fae, 0xb9a6ff, 0x5aa9ff, 0x4fe3a0, 0xff5a5a, 0xff9f43, 0x1a1a1a];
  // cat and dog ears come in real fur colours: white, cream, golden, ginger, brown, dark brown, grey, black
  const EAR_COLORS = [0xededed, 0xefddb8, 0xd9a55b, 0xd07a33, 0x7b4a2d, 0x4a2e1c, 0x8c8782, 0x1e1a19];
  const WEAR = new Set(["overlays", "orbits"]); // worn on any part of the body
  let catalog = null;
  let prices = null; // "cape:<hash>" -> points (0 = free), from the server's shop
  const SHOP_KIND = { capes: "cape", wings: "wings", halos: "halo", hats: "hat", faces: "face", backs: "back", necks: "neck", overlays: "overlay", orbits: "orbit", followers: "follower", auras: "aura", trails: "trail", pets: "pet", shields: "shield", nametags: "nametag", icons: "icon", emotes: "emote" };
  let seasons = new Map(); // seasonal items (Christmas, limited drops, advent): "kind:id" -> {name, start, end, only}
  let only = new Map(); // "kind:id" -> "advent" (can't be bought) or "limited"
  let deal = null; // today's deal: one item 30% off for a day
  get("/public/shop").then((s) => {
    prices = new Map(s.items.map((i) => [i.kind + ":" + i.id, i.price]));
    seasons = new Map(s.items.filter((i) => i.season).map((i) => [i.kind + ":" + i.id, i.season]));
    only = new Map(s.items.filter((i) => i.only).map((i) => [i.kind + ":" + i.id, i.only]));
    deal = s.deal || null;
    showDeal();
    if (catalog) render();
  }).catch(() => {});
  function priceTag(id) {
    if (me) {
      const it = me.items.get(SHOP_KIND[kind] + ":" + id);
      if (it && it.owned) return el("span", "g-price free", it.price ? "Yours" : "Free");
    }
    if (!prices) return null;
    const p = prices.get(SHOP_KIND[kind] + ":" + id) ?? null;
    if (p === null) return null;
    if (only.get(SHOP_KIND[kind] + ":" + id) === "advent") return el("span", "g-price advent", "🎄 Advent calendar only");
    if (deal && deal.kind === SHOP_KIND[kind] && deal.id === id) {
      const t = el("span", "g-price deal");
      t.append(el("s", null, deal.full_price.toLocaleString()), document.createTextNode(" "), window.CC.coins(deal.price, 13));
      return t;
    }
    if (!p) return el("span", "g-price free", "Free");
    const t = el("span", "g-price");
    t.append(window.CC.coins(p, 13));
    const season = seasons.get(SHOP_KIND[kind] + ":" + id);
    if (season) {
      const now = Date.now() / 1000;
      const open = now >= season.start && now < season.end;
      const when = new Date((open ? season.end : season.start) * 1000).toLocaleDateString("en", { month: "short", day: "numeric" });
      const wrap = el("span", "g-season" + (open ? " open" : ""));
      const sname = season.name || "Christmas";
      wrap.append(t, el("small", null, open ? `${sname} · until ${when}` : `${sname} · back ${when}`));
      return wrap;
    }
    return t;
  }
  function showDeal() {
    if (!deal) return;
    const kindTab = Object.keys(SHOP_KIND).find((k) => SHOP_KIND[k] === deal.kind);
    if (!kindTab) return;
    const b = el("button", "deal-banner");
    b.type = "button";
    const txt = el("span", "grow");
    txt.append(document.createTextNode("Today's deal: "), el("b", null, deal.name), document.createTextNode(` (${deal.kind}) · ends in ${Math.max(1, Math.round((deal.ends - Date.now() / 1000) / 3600))} h`));
    const pr = el("span", null);
    pr.append(el("s", null, String(deal.full_price)), document.createTextNode(" "), window.CC.coins(deal.price, 16));
    b.append(el("span", "off", `-${deal.off}%`), txt, pr);
    b.addEventListener("click", () => {
      document.querySelector(`.g-tabs .tab[data-kind="${kindTab}"]`)?.click();
      if (catalog) pick(deal.id);
    });
    document.querySelector(".gallery").before(b);
  }
  let kind = "capes";
  let newOnly = false; // the "New" filter
  let viewer = null;

  // Com Client's own capes come with the website (an animated strip; the first frame is the picture)
  let find = ""; // the search field
  const hit = (i) => !find || i.name.toLowerCase().includes(find);
  // shields with their own shape have a still picture, the others an animated one
  const SHAPED = new Set(["viking", "sun_disc", "knight", "kite", "tower", "hex_core", "crystal", "big_heart", "turtle_shell", "dragon_guard", "crescent", "clockwork", "cookie", "sunflower"]);
  const capeUrl = (h) => (h.startsWith("cc_") ? `/assets/cosmetics/capes/${h.slice(3)}.png` : `${API}/public/cape/${h}`);
  const hex = (n) => "#" + (n & 0xffffff).toString(16).padStart(6, "0");

  function apply() {
    showAccount();
    if (!viewer) return;
    const cape = look.cape !== "none" ? capeUrl(look.cape) : null;
    const wings = look.wings !== "none" ? `/assets/cosmetics/wings/${look.wings}.png` : null;
    viewer.setLook(look, cape, wings);
    showNametag();
    showStatus();
    showPet();
    const w = $("g-wearing");
    w.textContent = "";
    for (const [k, f] of Object.entries(FIELD)) {
      if (look[f] === "none") continue;
      const item = catalog[k].find((i) => i.id === look[f]);
      const chip = el("button", "chip", (item ? item.name : look[f]) + (k === "followers" ? " (pet)" : k === "pets" ? " (buddy)" : k === "nametags" ? " (name tag)" : k === "icons" ? " (icon)" : "") + " ✕");
      chip.title = "Take it off";
      chip.addEventListener("click", () => {
        look[f] = "none";
        apply();
        render();
      });
      w.append(chip);
    }
  }

  /** The front of a cape: its first frame, small (the animation plays on the player). */
  function capeArt(hash) {
    const img = el("img", "art cape");
    img.alt = "";
    img.loading = "lazy";
    img.src = `/assets/cosmetics/capes_card/${hash.slice(3)}.png`;
    return img;
  }

  /** The wings' card picture: a 3D render of the pair. */
  function wingArt(id) {
    const img = el("img", "art voxel");
    img.loading = "lazy";
    img.src = `/assets/cosmetics/wings_card/${id}.png`;
    img.alt = "";
    return img;
  }

  let stopName = () => {};
  function showNametag() {
    const box = $("g-nametag");
    stopName();
    const on = look.nametag && look.nametag !== "none";
    box.hidden = !on;
    box.textContent = skinName;
    if (on) stopName = window.CC.styleName(box, look.nametag);
    if (look.icon && look.icon !== "none") {
      box.hidden = false;
      box.prepend(iconImg(look.icon, "g-nameicon"));   // in place of the Com Client C, in front of the name
    }
  }
  function showPet() {
    // the pet itself is in the 3D preview now
  }
  function iconImg(id, cls, dir = "icons") {
    const img = el("img", cls);
    img.loading = "lazy";
    img.src = `/assets/cosmetics/${dir}/${id}.png`;
    img.alt = "";
    return img;
  }
  function shieldArt(id) {
    const img = el("img", "art voxel");
    img.loading = "lazy";
    img.src = `/assets/cosmetics/shields/${id}.${SHAPED.has(id) ? "png" : "webp"}`; // animated, like in game
    img.alt = "";
    return img;
  }
  function petArt(id, dir) {
    const img = el("img", "art voxel");
    img.loading = "lazy";
    img.src = `/assets/cosmetics/${dir}/${id}.png`;
    img.alt = "";
    return img;
  }
  function nametagArt(style) {
    const a = el("span", "art nametag", "Name");
    window.CC.styleName(a, style.id, true);
    return a;
  }

  // halos, hats and auras: a real 3D picture of each one on Steve (rendered once, one after another, then kept)
  const thumbs = new Map();
  let thumbViewer = null;
  let thumbSkin = "";
  let thumbQueue = Promise.resolve();
  const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  function iconArt(k, id) {
    const color = COLOR[k] ? look[COLOR[k]] : 0;
    const [urls, slim] = cardSkin;
    const key = `${k}:${id}:${color}:${urls[0]}:${slim}`;
    const img = el("img", `art thumb ${k}`);
    img.alt = "";
    if (thumbs.has(key)) {
      img.src = thumbs.get(key);
      return img;
    }
    if (!window.CCViewer) return img;
    thumbQueue = thumbQueue.then(async () => {
      if (!thumbs.has(key)) {
        if (!thumbViewer) {
          thumbViewer = window.CCViewer.create(document.createElement("canvas"), { width: 160, height: 160, rotate: false, fromBehind: false });
          thumbViewer.viewer.animation = null;
        }
        if (thumbSkin !== urls[0] + slim) {
          await thumbViewer.setSkin(urls, slim);
          thumbSkin = urls[0] + slim;
        }
        const v = thumbViewer.viewer;
        const lk = { cape: "none", wings: "none", halo: "none", haloColor: look.haloColor, hat: "none", hatColor: look.hatColor, aura: "none", auraColor: look.auraColor, trail: "none", pet: "none", nametag: "none", icon: "none" };
        lk[FIELD[k]] = id;
        thumbViewer.setLook(lk, null, null);
        const head = k !== "auras" && k !== "trails";
        v.playerWrapper.rotation.y = head ? 0.6 : 0.45;
        v.zoom = head ? 2.3 : k === "auras" ? 0.86 : 1.05; // crowns, moons and clouds float over the head
        v.camera.position.y = head ? 14 : k === "auras" ? 5 : 2;
        v.controls.target.set(0, head ? 12.5 : k === "auras" ? 3 : 0, 0);
        v.controls.update();
        await frame();
        v.render();
        thumbs.set(key, v.canvas.toDataURL("image/png"));
      }
      img.src = thumbs.get(key);
    }).catch(() => {});
    return img;
  }

  // everything you wear, shown on Steve or on your own skin (made when a card comes into view, then kept)
  const SHOT = { capes: "cape", wings: "wings", halos: "halo", hats: "hat", faces: "face", backs: "back", necks: "neck", overlays: "overlay", orbits: "orbit", shields: "shield", followers: "mini", pets: "mini" };
  const shots = new Map();
  let cardSkin = [window.CC.STEVE, false];
  const shotSeen = new IntersectionObserver((list) => {
    for (const e of list) {
      if (!e.isIntersecting) continue;
      shotSeen.unobserve(e.target);
      e.target.shoot?.();
    }
  }, { rootMargin: "250px" });
  function wornArt(k, id, plain) {
    if (!window.CCViewer?.itemPicture || !SHOT[k] || (SHOT[k] === "mini" && !id.startsWith("mini_you"))) return plain;
    const color = COLOR[k] ? look[COLOR[k]] : 0;
    const [urls, slim] = cardSkin;
    const key = [k, id, color, urls[0], slim].join("|");
    const show = (u) => {
      plain.className = "art worn";
      plain.src = u;
    };
    if (shots.has(key)) show(shots.get(key));
    else {
      plain.shoot = () => window.CCViewer.itemPicture(SHOT[k], id, color, urls, slim, () => !plain.isConnected)
        .then((u) => {
          shots.set(key, u);
          show(u);
        }).catch(() => {}); // the ready-made picture stays
      shotSeen.observe(plain);
    }
    return plain;
  }

  // ------------------------------------------------------------------ your account: signed in with a code from the launcher
  const TOKEN = "cc-web-token";
  const STATUS = [["none", "No picture"], ["st_tiktok", "TikTok"], ["st_twitch", "Twitch"], ["st_youtube", "YouTube"], ["st_kick", "Kick"], ["st_instagram", "Instagram"], ["st_snapchat", "Snapchat"], ["st_x", "X"],
    ["st_discord", "Discord"], ["st_spotify", "Spotify"], ["st_soundcloud", "SoundCloud"], ["st_steam", "Steam"], ["st_roblox", "Roblox"], ["st_reddit", "Reddit"], ["st_telegram", "Telegram"], ["st_github", "GitHub"],
    ["st_sleep", "Away"], ["trophy", "Winning"]];
  let me = null; // {name, points, items: Map "kind:id" -> item, look: as the server has it}
  let saving = false;
  let note = ""; // the last answer (an error, or what was just done)
  let asked = ""; // the item whose Buy button was pressed once
  let token = "";
  try {
    token = localStorage.getItem(TOKEN) || "";
  } catch { /* private window */ }
  function keepToken(t) {
    token = t;
    try {
      if (t) localStorage.setItem(TOKEN, t);
      else localStorage.removeItem(TOKEN);
    } catch { /* private window: signed in until the page is closed */ }
  }
  async function web(path, body) {
    const r = await fetch(API + "/web/" + path, {
      method: body === undefined ? "GET" : "POST",
      headers: { Accept: "application/json", ...(token ? { Authorization: "Bearer " + token } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const out = await r.json().catch(() => null);
    if (!r.ok) {
      if (r.status === 401 && path !== "login") signedOut();
      throw new Error((out && typeof out.detail === "string" && out.detail) || `Error ${r.status}`);
    }
    return out;
  }
  function signedOut() {
    keepToken("");
    me = null;
    document.querySelector('.g-tabs .tab[data-kind="status"]').hidden = true;
    if (kind === "status") document.querySelector('.g-tabs .tab[data-kind="capes"]').click();
  }
  const has = (f, id) => id === "none" || !!me.items.get(SHOP_KIND[f] + ":" + id)?.owned;
  /** What you try on but don't have yet. */
  const missing = () => (me ? Object.entries(FIELD).filter(([k, f]) => look[f] !== "none" && !has(k, look[f])).map(([k, f]) => me.items.get(SHOP_KIND[k] + ":" + look[f])).filter(Boolean) : []);
  const WORN = [...Object.values(FIELD), "haloColor", "hatColor", "auraColor", "statusIcon", "statusText"];
  const changed = () => me && WORN.some((f) => (look[f] ?? "") !== (me.look[f] ?? ""));

  async function loadMe(wearIt) {
    const r = await web("me");
    me = { name: r.name, points: r.wallet.points, everything: !!r.wallet.everything, items: new Map(r.items.map((i) => [i.kind + ":" + i.id, i])), look: r.look };
    document.querySelector('.g-tabs .tab[data-kind="status"]').hidden = false;
    look.statusIcon = r.look.statusIcon;
    look.statusText = r.look.statusText;
    if (wearIt) for (const f of WORN) if (r.look[f] !== undefined) look[f] = r.look[f];
    $("g-skin-name").value = r.name;
    wearSkin([`${API}/public/skin/${r.uuid}`, ...window.CC.STEVE], r.model === "slim", r.name);
    apply();
  }
  async function signIn(code) {
    note = "";
    try {
      const r = await web("login", { code });
      keepToken(r.token);
      await loadMe(true);
      note = "You're signed in. What you save here, you wear in game a few seconds later.";
    } catch (e) {
      note = e.message;
    }
    showAccount(true);
  }
  async function save() {
    if (saving || !me) return;
    saving = true;
    note = "";
    showAccount(true);
    try {
      const mine = { ...me.look, ...Object.fromEntries(WORN.map((f) => [f, look[f] ?? me.look[f]])) };
      for (const [k, f] of Object.entries(FIELD)) if (!has(k, mine[f])) mine[f] = "none"; // tried on, not bought
      const r = await web("look", mine);
      if (mine.statusText && !r.statusText) note = "Your status has a link or a bad word in it, so it isn't shown.";
      else note = "Saved. In game you wear it in a few seconds.";
      look.statusText = r.statusText;
      for (const f of Object.keys(me.look)) if (r[f] !== undefined) me.look[f] = r[f];
    } catch (e) {
      note = e.message;
    }
    saving = false;
    apply();
    if (kind === "status") render();
    showAccount(true);
  }
  async function buy(it) {
    const key = it.kind + ":" + it.id;
    if (asked !== key) {
      asked = key; // points are spent with the second press
      return showAccount(true);
    }
    asked = "";
    saving = true;
    showAccount(true);
    try {
      const r = await web("buy", { kind: it.kind, id: it.id });
      me.points = r.wallet.points;
      for (const i of me.items.values()) if (i.kind === it.kind && (i.id === it.id || (i.variant_of || i.id) === (it.variant_of || it.id))) i.owned = true;
      note = `${it.name} is yours. Press Save to wear it in game.`;
    } catch (e) {
      note = e.message;
    }
    saving = false;
    render();
    showAccount(true);
  }

  let helpOpen = false; // the explanation behind the i button
  /** How signing in works, step by step. */
  function signInHelp() {
    const h = el("div", "g-acc-help");
    const steps = el("ol");
    for (const t of ["Open the Com Client launcher and sign in there with your Minecraft account.", "Click Connect at the bottom left.", "Next to Website, press Sign in. This page opens and you're signed in."]) steps.append(el("li", null, t));
    const get = el("a", "btn ghost small", "Get the launcher");
    get.href = "/download";
    h.append(el("b", null, "How do I sign in?"), steps,
      el("p", null, "On your phone or another PC? The launcher also shows a code. Type it in here. It works once, for 5 minutes."),
      el("p", null, "Never give the code to anybody. We never ask for it, and you never need a password here."), get);
    return h;
  }

  let shownAs = "";
  /** The bar over the locker. Built again only when something in it changed, so typing a code isn't interrupted. */
  function showAccount(force) {
    const box = $("g-account");
    const need = missing();
    const state = JSON.stringify([!!me, me?.points, need.map((i) => i.id), changed(), saving, note, asked]);
    if (!force && state === shownAs) return;
    shownAs = state;
    const typed = box.querySelector("input")?.value || "";
    box.textContent = "";
    const say = (t) => t && box.append(el("p", "g-acc-note", t));
    if (!me) {
      const txt = el("div", "grow");
      txt.append(el("b", null, "Wear it in game"), el("small", null, "Sign in with the launcher. You see your points, buy cosmetics and change your outfit right here."));
      const form = el("form", "g-acc-form");
      const input = el("input");
      Object.assign(input, { placeholder: "Your code", maxLength: 14, autocomplete: "off", spellcheck: false, value: typed });
      input.setAttribute("aria-label", "Sign-in code from the launcher");
      const go = el("button", "btn primary small", "Sign in");
      const info = el("button", "g-acc-info", "i");
      info.type = "button";
      info.title = "How do I sign in?";
      info.setAttribute("aria-label", "How do I sign in?");
      info.setAttribute("aria-expanded", String(helpOpen));
      info.addEventListener("click", () => {
        helpOpen = !helpOpen;
        showAccount(true);
        box.querySelector(".g-acc-info").focus();
      });
      form.append(input, go, info);
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        if (!input.value.trim()) return input.focus();
        go.disabled = true;
        signIn(input.value);
      });
      box.append(txt, form);
      say(note);
      if (helpOpen) box.append(signInHelp());
      return;
    }
    const who = el("div", "grow");
    const name = el("b", "notranslate", me.name);
    const pts = el("small");
    pts.append(window.CC.coins(me.points, 14));
    who.append(name, pts);
    const btn = el("button", "btn primary small g-save", saving ? "Saving…" : changed() ? "Save" : "Saved");
    btn.type = "button";
    btn.disabled = saving || !changed();
    btn.addEventListener("click", save);
    const out = el("button", "btn ghost small", "Sign out");
    out.type = "button";
    out.addEventListener("click", async () => {
      await web("logout", {}).catch(() => {});
      signedOut();
      note = "";
      render();
      showAccount(true);
    });
    box.append(who, btn, out);
    for (const it of need) {
      const row = el("div", "g-buy");
      const cant = it.only === "advent" ? "Advent calendar only" : it.season && !(Date.now() / 1000 >= it.season.start && Date.now() / 1000 < it.season.end) ? "Not in the shop right now" : me.points < it.price ? `${(it.price - me.points).toLocaleString()} points missing` : "";
      row.append(el("span", "grow", it.name));
      if (cant) row.append(el("small", null, cant));
      else {
        row.append(window.CC.coins(it.price, 14));
        const b = el("button", "btn primary small" + (asked === it.kind + ":" + it.id ? " sure" : ""), asked === it.kind + ":" + it.id ? "Really buy?" : "Buy");
        b.type = "button";
        b.disabled = saving;
        b.addEventListener("click", () => buy(it));
        row.append(b);
      }
      box.append(row);
    }
    say(note);
  }

  function showStatus() {
    const tag = $("g-nametag");
    $("g-status")?.remove();
    if (!me || (!look.statusText && (look.statusIcon || "none") === "none")) return;
    const s = el("div", "g-status");
    s.id = "g-status";
    if (look.statusIcon && look.statusIcon !== "none") s.append(iconImg(look.statusIcon, ""));
    if (look.statusText) s.append(el("span", "notranslate", look.statusText));
    tag.before(s);
  }
  function renderStatus(box) {
    const f = el("div", "g-status-form");
    f.append(el("b", null, "Your status"), el("small", null, "A line above your name that everyone with Com Client sees. No links or bad words."));
    const input = el("input");
    Object.assign(input, { placeholder: "For example: Live now", maxLength: 28, value: look.statusText || "", spellcheck: false });
    input.setAttribute("aria-label", "Your status");
    input.addEventListener("input", () => {
      look.statusText = input.value.replace(/\s+/g, " ").trimStart();
      showStatus();
      showAccount();
    });
    f.append(input);
    box.append(f);
    for (const [id, name] of STATUS) {
      const b = el("button", "g-item" + ((look.statusIcon || "none") === id ? " on" : ""));
      b.append(id === "none" ? el("span", "art none", "✕") : iconImg(id, "art nameicon"), el("small", null, name));
      b.addEventListener("click", () => {
        look.statusIcon = id;
        apply();
        render();
      });
      box.append(b);
    }
  }

  /** Puts a skin on the big player and on every card. */
  function wearSkin(urls, slim, name) {
    viewer?.setSkin(urls, slim);
    skinNow = [urls[0], slim];
    cardSkin = [name ? urls : window.CC.STEVE, slim];
    skinName = name || "Player";
    try {
      if (name) localStorage.setItem("cc-skin-name", name);
      else localStorage.removeItem("cc-skin-name");
    } catch { /* private window */ }
    if (catalog) render();
    showNametag();
  }

  // items that come in colours (wings, pets): one card, the colours as dots on it
  function groupOf(k, id) {
    for (const g of (catalog.variants && catalog.variants[k]) || []) if (g.colors.some((c) => c.id === id)) return g;
    return null;
  }

  // emotes aren't worn: click one and the player does it (Steve, or the skin you tried on), like in the game's wheel
  let playing = null;
  let skinNow = [window.CC.HOUSE[0], false]; // the skin on the player, for the emote cards
  let stopCard = null;
  function playEmote(id) {
    playing = id;
    viewer?.emote(id);
  }

  /** Each card shows this skin doing the emote; it plays when you point at it. */
  function renderEmotes(box) {
    box.append(el("p", "g-emote-note", "Point at one to see it, click to play it on the big player. In game: hold the emote key and point at one."));
    const seen = new IntersectionObserver((list) => {
      for (const e of list) {
        if (!e.isIntersecting) continue;
        seen.unobserve(e.target);
        const [url, slim] = skinNow;
        window.CCViewer?.emotePicture(e.target.dataset.id, url, slim, () => e.target.isConnected)
          .then((u) => { if (u) e.target.querySelector("img").src = u; }).catch(() => {});
      }
    }, { root: null, rootMargin: "200px" });
    for (const e of mineFirst("emotes", catalog.emotes || [])) {
      if ((newOnly && !e.new) || !hit(e)) continue;
      const b = el("button", "g-item g-emote" + (e.new ? " is-new" : "") + (playing === e.id ? " on" : ""));
      b.dataset.id = e.id;
      b.addEventListener("click", () => {
        playEmote(playing === e.id ? null : e.id);
        box.querySelectorAll(".g-emote").forEach((x) => x.classList.toggle("on", x.dataset.id === playing));
      });
      if (e.new) b.append(el("span", "g-new", "New"));
      b.title = e.desc || e.name;
      const art = el("span", "art emote-live");
      const img = el("img");
      img.alt = "";
      const cv = el("canvas");
      art.append(img, cv);
      const start = () => {
        if (!window.CCViewer) return;
        stopCard = window.CCViewer.emotePlay(cv, e.id, skinNow[0], skinNow[1], () => b.classList.add("playing"));
      };
      const stop = () => {
        stopCard?.();
        stopCard = null;
        b.classList.remove("playing");
      };
      b.addEventListener("pointerenter", (ev) => { if (ev.pointerType === "mouse") start(); });
      b.addEventListener("pointerleave", stop);
      b.append(art, el("small", null, e.name), el("small", "g-type", e.desc || ""));
      const p = prices && prices.get("emote:" + e.id);
      if (p) b.append(priceTag(e.id));
      box.append(b);
      seen.observe(b);
    }
  }

  /** What's yours first; the order stays when you aren't logged in or own everything. */
  function mineFirst(k, list) {
    if (!me || me.everything) return list;
    const yours = (i) => (groupOf(k, i.id)?.colors || [i]).some((c) => me.items.get(SHOP_KIND[k] + ":" + c.id)?.owned);
    return [...list.filter(yours), ...list.filter((i) => !yours(i))];
  }

  function render() {
    showAccount();
    const box = $("g-items");
    stopCard?.();
    stopCard = null;
    box.textContent = "";
    $("g-colors").hidden = true;
    document.querySelector(".g-filter").hidden = kind === "status";
    if (kind === "emotes") {
      renderEmotes(box);
      return;
    }
    if (kind === "status") {
      renderStatus(box);
      return;
    }
    const field = FIELD[kind];
    const none = el("button", "g-item" + (look[field] === "none" ? " on" : ""));
    none.append(el("span", "art none", "✕"), el("small", null, "None"));
    none.addEventListener("click", () => pick("none"));
    if (!find) box.append(none);
    for (const main of mineFirst(kind, catalog[kind])) {
      if (newOnly && !main.new) continue;
      const group = groupOf(kind, main.id);
      if (group && group.id !== main.id) continue; // shown as a colour on its item's card
      if (!hit(main) && !(group && hit(group))) continue;
      const shown = group && group.colors.some((c) => c.id === look[field]) ? look[field] : main.id;
      const item = { ...main, id: shown, name: group ? group.name : main.name };
      const b = el("button", "g-item" + (look[field] === item.id ? " on" : "") + (item.new ? " is-new" : ""));
      if (item.new) b.append(el("span", "g-new", "New"));
      b.title = item.name;
      const art = kind === "capes" ? capeArt(item.id) : kind === "wings" ? wingArt(item.id) : kind === "pets" || kind === "followers" ? petArt(item.id, kind) : WEAR.has(kind) ? petArt(item.id, "wear")
        : kind === "shields" ? shieldArt(item.id)
        : kind === "hats" || kind === "faces" || kind === "backs" || kind === "necks" ? iconImg(item.id, "art voxel", kind)
        : kind === "nametags" ? nametagArt(item) : kind === "icons" ? iconImg(item.id, "art nameicon") : kind === "halos" ? el("img", "art worn") : iconArt(kind, item.id);
      b.append(wornArt(kind, item.id, art), el("small", null, item.name));
      if (kind === "wings") b.append(el("small", "g-type", wingType(item.id)));
      if (group) {
        const dots = el("span", "g-dots");
        for (const c of group.colors) {
          const d = el("span", "g-dot" + (c.id === shown ? " on" : ""));
          d.style.background = c.hex;
          d.title = c.label;
          d.addEventListener("click", (e) => {
            e.stopPropagation();
            pick(c.id);
          });
          dots.append(d);
        }
        b.append(dots);
      }
      const tag = priceTag(main.id);
      if (tag) b.append(tag);
      b.addEventListener("click", () => pick(item.id));
      box.append(b);
    }
    if (box.children.length === 0) box.append(el("p", "g-emote-note", "Nothing found."));
    // colours for halos, hats (not the gold crown) and auras
    const cbox = $("g-colors");
    cbox.textContent = "";
    const cf = COLOR[kind];
    cbox.hidden = !cf || (kind === "hats" && !["cat_ears", "dog_ears"].includes(look.hat)) || (kind === "auras" && (window.CCViewer?.ownColour?.(look.aura) ?? look.aura === "snow")) || (kind === "halos" && look.halo === "wreath");
    if (cf) {
      for (const c of kind === "hats" ? EAR_COLORS : SWATCHES) {
        const s = el("button", "swatch" + (look[cf] === c ? " on" : ""));
        s.style.background = hex(c);
        s.title = hex(c);
        s.addEventListener("click", () => {
          look[cf] = c;
          apply();
          render();
        });
        cbox.append(s);
      }
      if (kind === "auras") {
        const r = el("button", "swatch rainbow" + (look.auraColor === -1 ? " on" : ""));
        r.title = "Rainbow";
        r.addEventListener("click", () => {
          look.auraColor = -1;
          apply();
          render();
        });
        cbox.append(r);
      }
    }
  }

  function pick(id) {
    note = asked = "";
    look[FIELD[kind]] = id;
    apply();
    render();
  }

  document.querySelectorAll(".g-tabs .tab").forEach((t) =>
    t.addEventListener("click", () => {
      document.querySelectorAll(".g-tabs .tab").forEach((x) => x.classList.toggle("on", x === t));
      kind = t.dataset.kind;
      if (kind !== "emotes" && playing) playEmote(null);
      find = $("g-search").value = "";
      if (location.hash.slice(1) !== kind) history.replaceState(null, "", location.pathname + location.search + "#" + kind);
      newOnly = false;
      syncNewFilter();
      render();
    }),
  );

  // any Minecraft name: see how your own skin looks with the cosmetics
  $("g-skin").addEventListener("submit", (e) => {
    e.preventDefault();
    const input = $("g-skin-name");
    const name = input.value.trim().replace(/^@/, "");
    if (!name) {
      wearSkin(window.CC.HOUSE, false, "");
      return;
    }
    const btn = $("g-skin").querySelector("button");
    btn.disabled = true;
    btn.textContent = "Loading…";
    get("/public/mc/" + encodeURIComponent(name))
      .then((p) => {
        input.value = p.name;
        wearSkin([p.skin, ...window.CC.STEVE], p.model === "slim", p.name);
      })
      .catch((err) => {
        input.value = "";
        input.placeholder = err.message;
      })
      .finally(() => {
        btn.disabled = false;
        btn.textContent = "Try on";
      });
  });

  // the advent calendar: which doors are open, and what is only in there
  get("/public/advent").then((a) => {
    const box = $("advent");
    const start = new Date(a.start * 1000).toLocaleDateString("en", { month: "long", day: "numeric" });
    $("advent-text").textContent = (a.active
      ? `Door ${a.today} is open! Open the doors in the launcher's Locker or in game (main menu). Missed doors stay open until December 26.`
      : `Opens on ${start}: one door a day until Christmas, in the launcher's Locker or in game.`) +
      " Behind the doors: points and Christmas cosmetics you can't get anywhere else. What's inside is a surprise!";
    const grid = $("advent-grid");
    for (const d of a.doors) {
      const door = el("div", "advent-web-door" + (d.open ? " open" : ""));
      door.append(el("b", null, String(d.day)));
      door.append(el("small", null, d.open ? "Open" : "🔒"));
      grid.append(door);
    }
    box.hidden = false;
  }).catch(() => {});

  // ---- search, a random outfit, a link to this look
  $("g-search").addEventListener("input", (e) => {
    find = e.target.value.trim().toLowerCase();
    if (catalog) render();
  });
  const refresh = () => {
    apply();
    render();
  };
  $("g-clear").addEventListener("click", () => {
    if (!catalog) return;
    for (const f of Object.values(FIELD)) look[f] = "none";
    asked = "";
    playEmote(null);
    refresh();
  });
  $("g-random").addEventListener("click", () => {
    if (!catalog) return;
    const any = (k) => catalog[k][Math.floor(Math.random() * catalog[k].length)].id;
    const maybe = (k, chance) => (Math.random() < chance ? any(k) : "none");
    for (const f of Object.values(FIELD)) look[f] = "none";
    // wings, a cape or something on the back: together they'd cover each other
    const behind = ["wings", "wings", "capes", "backs"][Math.floor(Math.random() * 4)];
    look[FIELD[behind]] = any(behind);
    look.hat = maybe("hats", 0.85);
    look.face = maybe("faces", 0.3);
    look.neck = maybe("necks", 0.25);
    look.follower = maybe("followers", 0.6);
    look.overlay = maybe("overlays", 0.12);
    look.orbit = maybe("orbits", 0.2);
    look.pet = maybe("pets", 0.4);
    look.shield = maybe("shields", 0.25);
    if (look.hat === "none") look.halo = maybe("halos", 0.7);
    look.aura = maybe("auras", 0.2);
    refresh();
  });
  $("g-share").addEventListener("click", (e) => {
    const q = new URLSearchParams();
    for (const f of Object.values(FIELD)) if (look[f] !== "none") q.set(f, look[f]);
    const url = `${location.origin}/cosmetics?${q}`;
    const b = e.currentTarget;
    const say = (t) => {
      b.textContent = t;
      setTimeout(() => { b.textContent = "Copy link to this look"; }, 1800);
    };
    navigator.clipboard.writeText(url).then(() => say("Copied"), () => {
      history.replaceState(null, "", "/cosmetics?" + q);
      say("It's in the address bar");
    });
  });

  // ---- what's new: a dot on tabs with new items, a "New only" filter, and the strip of new things at the top
  const newBtn = $("g-new-only");
  function syncNewFilter() {
    const has = catalog && catalog[kind]?.some((i) => i.new);
    newBtn.hidden = !has;
    newBtn.classList.toggle("on", newOnly);
    newBtn.setAttribute("aria-pressed", String(newOnly));
  }
  newBtn.addEventListener("click", () => {
    newOnly = !newOnly;
    syncNewFilter();
    render();
  });
  function markNewTabs() {
    document.querySelectorAll(".g-tabs .tab").forEach((t) => t.classList.toggle("has-new", !!catalog[t.dataset.kind]?.some((i) => i.new)));
    syncNewFilter();
  }
  fetch("/assets/cosmetics/catalog.json")
    .then((r) => r.json())
    .then((c) => {
      catalog = c;
      // a shared look (?wings=...), or something to start with
      const q = new URLSearchParams(location.search);
      let shared = false;
      for (const [k, f] of Object.entries(FIELD)) {
        const id = q.get(f);
        if (id && c[k].some((i) => i.id === id)) {
          look[f] = id;
          shared = true;
        }
      }
      if (!shared) Object.assign(look, { wings: "blossom_drake", hat: "ice_crown", pet: "snow_fox" });
      const tab = document.querySelector(`.g-tabs .tab[data-kind="${CSS.escape(location.hash.slice(1))}"]`);
      if (tab) {
        document.querySelectorAll(".g-tabs .tab").forEach((x) => x.classList.toggle("on", x === tab));
        kind = tab.dataset.kind;
      }
      const canvas = $("g-canvas");
      const box = canvas.closest(".g-stage");
      const view = $("g-view"); // the player gets what the search box and the chips leave over
      if (window.CCViewer) {
        viewer = window.CCViewer.create(canvas, { width: view.clientWidth, height: view.clientHeight, zoom: 0.62 });
        new ResizeObserver(() => viewer.setSize(view.clientWidth, view.clientHeight)).observe(view);
        viewer.setSkin(window.CC.HOUSE, false);
        viewer.worlds?.(box);
      }
      markNewTabs();
      apply();
      render();
      // signed in: your own skin and outfit. The launcher opens the page with the code after the #, which never reaches a server log
      const code = /^#login=([\w-]{8,14})$/.exec(location.hash)?.[1];
      if (code) history.replaceState(null, "", location.pathname + location.search);
      if (code && !token) return void signIn(code);
      if (token) return void loadMe(!shared).catch((e) => ((note = token ? e.message : ""), showAccount(true)));
      // the name you typed in last time: your skin is back on everything
      let mine = "";
      try {
        mine = localStorage.getItem("cc-skin-name") || "";
      } catch { /* private window */ }
      if (/^\w{1,16}$/.test(mine) && !$("g-skin-name").value) {
        $("g-skin-name").value = mine;
        $("g-skin").requestSubmit();
      }
    });
})();
