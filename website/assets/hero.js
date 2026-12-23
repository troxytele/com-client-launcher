"use strict";
// Home page: the live hero (a player with changing cosmetics and emotes in Com Client's block worlds), the emote cards
// and the sky wall.
(() => {
  const { el } = window.CC;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saving = navigator.connection && (navigator.connection.saveData || /2g/.test(navigator.connection.effectiveType || ""));

  // ---------------------------------------------------------------- the hero
  const box = document.getElementById("hero-world");
  // where: how far the camera stands around the player (0 = in front, 3.1 = behind, so wings and capes show)
  const SCENES = [
    { biome: "cherry", name: "Cherry Grove", look: { wings: "blossom_drake", hat: "ram_horns", pet: "boba_pal", aura: "none" }, side: 2.5 },
    { biome: "meadow", name: "Meadow", look: { hat: "cowboy_hat", back: "guitar", pet: "raccoon" }, emote: "gangnam_style", side: -0.35 },
    { biome: "nether", name: "Nether", look: { wings: "blood_wings", hat: "samurai_helmet", face: "oni_mask", pet: "fire_spirit" }, side: 2.65 },
    { biome: "taiga", name: "Snowy Taiga", look: { cape: "cc_dragon_flight", hat: "ice_crown", shield: "crystal", pet: "snow_fox" }, side: 2.4 },
    { biome: "autumn", name: "Autumn Woods", look: { hat: "top_hat", face: "monocle", cape: "cc_red_strike" }, emote: "make_it_rain", side: 0.3 },
    { biome: "end", name: "The End", look: { wings: "rune_shards", halo: "orbit", haloColor: 0xb06bff, pet: "mini_planet", aura: "helix", auraColor: 0xb06bff }, side: 2.6 },
    { biome: "jungle", name: "Jungle", look: { hat: "dino_hood", back: "teddy_backpack", pet: "monkey" }, emote: "wave", side: 0.35 },
    { biome: "mushroom", name: "Mushroom Fields", look: { wings: "koi_fins", hat: "mushroom_cap", pet: "mushroom" }, side: 2.55 },
    { biome: "desert", name: "Desert", look: { hat: "sombrero", back: "katana", pet: "cactus_pal" }, emote: "popcorn", side: -0.4 },
  ];
  const NONE = { cape: "none", wings: "none", halo: "none", hat: "none", aura: "none", trail: "none", face: "none", back: "none", neck: "none", follower: "none", shoes: "none", hands: "none", tail: "none", hip: "none", overlay: "none", orbit: "none", pet: "none", shield: "none", nametag: "none", icon: "none", hatColor: 0x2a2a33 };
  const HOLD = 11000;

  function hero() {
    if (!box || !window.CCViewer) return;
    const canvas = box.querySelector("canvas");
    const picks = document.getElementById("hero-biomes");
    const title = document.getElementById("hero-now");
    let api;
    try {
      api = window.CCViewer.create(canvas, { width: box.clientWidth, height: box.clientHeight, rotate: false, fromBehind: false });
    } catch {
      return; // no WebGL: the still picture stays
    }
    const v = api.viewer;
    v.pixelRatio = Math.min(devicePixelRatio || 1, 1.5);
    v.playerWrapper.rotation.y = 0;
    v.controls.enableRotate = !matchMedia("(pointer: coarse)").matches; // on phones a swipe scrolls the page
    api.setSkin(window.CC.HOUSE, false);
    const target = { x: 0, y: 1.5, z: 0 };
    v.controls.target.set(target.x, target.y, target.z);

    let now = -1;
    let angle = 0;
    let aim = 0;
    let free = false; // somebody turned the player: leave the camera alone
    let timer = 0;
    let visible = true;
    const chips = SCENES.map((s, i) => {
      const b = el("button", "hb");
      b.type = "button";
      b.title = s.name;
      b.setAttribute("aria-label", s.name);
      const img = el("img");
      img.src = `/assets/worlds/${s.biome}.webp`;
      img.alt = "";
      img.loading = "lazy";
      b.append(img, el("i"));
      b.addEventListener("click", () => {
        free = false;
        show(i);
      });
      picks.append(b);
      return b;
    });

    function size() {
      const w = box.clientWidth;
      const h = box.clientHeight;
      api.setSize(w, h);
      // wide pages: the player stands right of the headline; narrow ones: in the middle
      const wide = w > 860;
      v.camera.setViewOffset(w, h, wide ? -w * 0.21 : 0, wide ? -h * 0.035 : h * 0.1, w, h);
      dist = wide ? 79 : 122;
    }
    let dist = 79;
    let call = 0;
    async function show(i) {
      const s = SCENES[i % SCENES.length];
      const mine = ++call;
      clearTimeout(timer);
      chips.forEach((c, k) => {
        c.classList.toggle("on", k === i % SCENES.length);
        c.setAttribute("aria-pressed", String(k === i % SCENES.length));
      });
      try {
        await api.world(s.biome);
      } catch {
        if (mine === call) queue(i + 1);
        return;
      }
      if (mine !== call) return;
      const first = now < 0;
      now = i % SCENES.length;
      aim = s.side;
      if (first) angle = aim - 0.5;
      const look = { ...NONE, ...s.look };
      api.setLook(look, null, look.wings !== "none" ? `/assets/cosmetics/wings/${look.wings}.png` : null);
      api.emote(s.emote || null, false);
      title.textContent = s.name;
      box.classList.add("ready");
      queue(now + 1);
    }
    function queue(next) {
      clearTimeout(timer);
      if (calm || saving) return;
      timer = setTimeout(() => (visible && !document.hidden && !free ? show(next % SCENES.length) : queue(next)), HOLD);
    }

    // the camera drifts around the player by itself
    let last = performance.now();
    const drift = (t) => {
      requestAnimationFrame(drift);
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      if (!visible || free || now < 0) return;
      const want = aim + (calm ? 0 : Math.sin(t / 5200) * 0.32);
      angle += (want - angle) * (1 - Math.exp(-dt * 1.1));
      const up = 8 + (calm ? 0 : Math.sin(t / 4100) * 2.2);
      v.camera.position.set(Math.sin(angle) * dist, target.y + up, Math.cos(angle) * dist);
      v.controls.update();
    };
    canvas.addEventListener("pointerdown", () => { if (v.controls.enableRotate) free = true; });
    new IntersectionObserver((e) => {
      visible = e[0].isIntersecting;
      v.renderPaused = !visible;
    }).observe(box);
    new ResizeObserver(size).observe(box);
    size();
    requestAnimationFrame(drift);
    show(0);
  }

  // ---------------------------------------------------------------- emotes: every card plays when you point at it
  function emotes() {
    const grid = document.getElementById("emote-wall");
    if (!grid || !window.CCViewer) return;
    const LIST = [["gangnam_style", "Gangnam Style"], ["breakdance_flare", "Breakdance"], ["cake", "Chocolate Cake"], ["champagne", "Champagne"], ["take_the_l", "Take the L"], ["make_it_rain", "Make It Rain"], ["popcorn", "Popcorn"], ["trophy_lift", "Trophy Lift"], ["lie_back", "Lie Back"], ["high_five", "High Five"]];
    const skin = window.CC.HOUSE[0];
    let stop = null;
    let on = -1;
    let hover = false;
    const cards = LIST.map(([id, name], i) => {
      const b = el("button", "ew-card");
      b.type = "button";
      const art = el("span", "ew-art");
      const img = el("img");
      img.alt = "";
      const cv = el("canvas");
      art.append(img, cv);
      b.append(art, el("b", null, name));
      b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hover = true; play(i); } });
      b.addEventListener("pointerleave", () => { hover = false; });
      b.addEventListener("click", () => play(i));
      b.addEventListener("focus", () => play(i));
      grid.append(b);
      return { b, img, cv, id };
    });
    function play(i) {
      if (i === on) return;
      stop?.();
      if (on >= 0) cards[on].b.classList.remove("playing");
      on = i;
      const c = cards[i];
      stop = window.CCViewer.emotePlay(c.cv, c.id, skin, false, () => c.b.classList.add("playing"));
    }
    let timer = 0;
    let begun = false;
    new IntersectionObserver((e) => {
      const seen = e[0].isIntersecting;
      clearInterval(timer);
      if (!seen) {
        stop?.();
        if (on >= 0) cards[on].b.classList.remove("playing");
        on = -1;
        return;
      }
      if (!begun) {
        begun = true;
        for (const c of cards) window.CCViewer.emotePicture(c.id, skin, false, () => true).then((u) => { if (u) { c.img.src = u; c.b.classList.add("ready"); } }).catch(() => {});
      }
      if (calm) return;
      setTimeout(() => { if (on < 0) play(0); }, 1500);
      timer = setInterval(() => { if (!hover && !document.hidden) play((on + 1) % cards.length); }, 4200);
    }, { rootMargin: "120px" }).observe(grid);
  }

  // ---------------------------------------------------------------- the sky wall: one big picture, the rest to pick from
  function skies() {
    const big = document.getElementById("sky-big");
    const strip = document.getElementById("sky-strip");
    if (!big || !strip) return;
    const [a, b] = big.querySelectorAll("img");
    const label = big.querySelector("figcaption");
    let front = a;
    let auto = 0;
    const buttons = [...strip.querySelectorAll("button")];
    const pick = (btn) => {
      const back = front === a ? b : a;
      back.onload = () => {
        back.classList.add("on");
        front.classList.remove("on");
        front = back;
        back.onload = null;
      };
      back.src = `/assets/skies/${btn.dataset.sky}.webp`;
      back.alt = btn.title;
      label.textContent = btn.title;
      buttons.forEach((x) => x.classList.toggle("on", x === btn));
    };
    buttons.forEach((x) => x.addEventListener("click", () => {
      clearInterval(auto);
      pick(x);
    }));
    if (calm) return;
    let seen = false;
    new IntersectionObserver((e) => { seen = e[0].isIntersecting; }).observe(big);
    auto = setInterval(() => {
      if (seen && !document.hidden) pick(buttons[(buttons.findIndex((x) => x.classList.contains("on")) + 1) % buttons.length]);
    }, 5000);
  }

  hero();
  emotes();
  skies();
})();
