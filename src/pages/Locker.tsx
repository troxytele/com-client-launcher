import { useEffect, useMemo, useState } from "react";
import { Advent, api, Catalog, CosmeticItem, CurrentSkin, Deal, Look, msg, Outfit, Shop, ShopItem, ShopKind, Wallet } from "../api";
import { toast } from "../stores";
import Icon from "../components/Icon";
import Coin from "../components/Coin";
import LockerPreview from "../components/LockerPreview";
import EmotesPanel from "../components/EmotesPanel";
import { AuraArt, HaloArt, OutfitArt, WornArt } from "../components/CosmeticArt";
import { Empty, Modal, Spinner } from "../components/Ui";
import GiftDialog from "../components/GiftDialog";
import NameTag from "../components/NameTag";
import { CUSTOM_CAPES, ownColour } from "../../website-src/helpers.js";
import { WING_SHAPES, wingShape } from "../../website-src/wings.js";
import { SHAPED_SHIELDS } from "../../website-src/helpers.js";
import { groupOf, isExtraColor, titleOf, shownColor, idsOf } from "../../website-src/variants.js";

// Com Client's own voxel pets and hats (the card picture is a rendered PNG)
// the advent calendar's items: hidden until you have them (they're a surprise)
const ADVENT_ITEMS = new Set(["cape:cc_northpole", "wings:snowflake", ...["tree", "snowman", "present", "candy_cane", "gingerbread", "bell", "xmas_star", "santa_hat", "snowflake", "reindeer"].map((i) => "icon:" + i)]);
const VOXEL_HATS = new Set(["bunny_hat", "axolotl_hat", "frog_hat", "fire_horns", "headband_com", "headband_gg", "headband_pvp", "headband_ez", "headband_mvp", "headband_rainbow", "headband_ninja", "bow_white", "bow_pink", "bow_black", "bow_red", "bow_blue", "bow_purple", "double_bow_white", "double_bow_pink", "double_bow_black", "double_bow_red", "double_bow_blue", "double_bow_purple", "koala_hat", "bandana_fire_white", "bandana_fire_black", "bandana_fire_red", "bandana_fire_blue", "bandana_fire_toxic", "bandana_fire_purple", "bandana_galaxy", "bandana_stars", "bandana_aurora", "bandana_lava", "bandana_ocean", "bandana_lightning", "bandana_matrix", "bandana_neon", "bandana_sakura", "bandana_frost", "bandana_gg", "bandana_ez", "bandana_pvp", "bandana_mvp", "bandana_toxic", "bandana_king", "bandana_glitch", "bandana_noob", "bandana_rainbow", "bandana_camo", "bandana_ice", "bandana_sunset", "bandana_ender", "bandana_candy", "bandana_gold", "bandana_hearts", "bow_green", "double_bow_green", "bow_yellow", "double_bow_yellow", "bow_orange", "double_bow_orange", "bow_cyan", "double_bow_cyan", "bandana_checker", "bandana_zebra", "bandana_aqua", "bandana_snow", "bow_gold", "double_bow_gold", "bow_lavender", "double_bow_lavender", "bow_mint", "double_bow_mint", "bow_brown", "double_bow_brown", "top_hat", "witch_hat", "viking_helmet", "chef_hat", "propeller_cap", "party_hat", "headphones", "flower_crown", "cowboy_hat", "grad_cap", "mushroom_cap", "antennae", "star_orbit", "elf_hat", "tree_hat", "present_hat", "winter_beanie", "earmuffs", "holly_headband", "candle_crown", "bandana_xmas", "bandana_lights", "wizard_hat", "pirate_hat", "neon_visor", "beret", "floating_candle", "dino_hood", "ice_crown", "fox_ears", "bunny_ears", "elf_ears", "demon_ears"]);

type Tab = "capes" | "wings" | "halos" | "hats" | "auras" | "trails" | "faces" | "backs" | "necks" | "overlays" | "orbits" | "followers" | "pets" | "shields" | "nametags" | "icons";
const TABS: { id: Tab; label: string; field: ShopKind }[] = [
  { id: "capes", label: "Capes", field: "cape" },
  { id: "wings", label: "Wings", field: "wings" },
  { id: "halos", label: "Halos", field: "halo" },
  { id: "hats", label: "Hats", field: "hat" },
  { id: "faces", label: "Face items", field: "face" },
  { id: "backs", label: "Back items", field: "back" },
  { id: "necks", label: "Necklaces", field: "neck" },
  { id: "auras", label: "Auras", field: "aura" },
  { id: "trails", label: "Trails", field: "trail" },
  { id: "overlays", label: "Overlays", field: "overlay" },
  { id: "orbits", label: "Orbits", field: "orbit" },
  { id: "followers", label: "Pets", field: "follower" },
  { id: "pets", label: "Buddies", field: "pet" },
  { id: "shields", label: "Shields", field: "shield" },
  { id: "nametags", label: "Name tags", field: "nametag" },
  { id: "icons", label: "Icons", field: "icon" },
];
const CAPE_DEFAULT_PRICE = 300; // capes the server has no price for
const HALO_COLORS = [0xffe07a, 0xffffff, 0x8fd8ff, 0xb98cff, 0xff7ab6, 0xff5a5a, 0x7dff9a, 0xffa048];
// ears come in real fur colors: white, cream, golden, ginger, brown, dark brown, grey, black
const HAT_COLORS = [0xededed, 0xefddb8, 0xd9a55b, 0xd07a33, 0x7b4a2d, 0x4a2e1c, 0x8c8782, 0x1e1a19];
const PET_COLORS = [-1, 0xffd24a, 0x6fd3ff, 0xff7ab8, 0x8cff9e, 0xb48cff, 0x3a3a48, -2];
const AURA_COLORS = [0xa77bff, 0x8fd8ff, 0xff5aa8, 0xffd36b, 0x6bffb0, 0xff6b4a, 0xffffff, 0x4f7bff];

const hex = (c: number) => "#" + (c & 0xffffff).toString(16).padStart(6, "0");
const NONE: Look = { cape: "none", wings: "none", halo: "none", haloColor: 0xffe07a, hat: "none", hatColor: 0xededed, aura: "none", auraColor: 0xa77bff, pet: "none", petLeft: false, nametag: "none", icon: "none", petName: "", petColor: -1, plainTag: false, shield: "none", trail: "none", face: "none", back: "none", neck: "none", follower: "none", overlay: "none", orbit: "none", statusIcon: "none", statusText: "", miniWear: false };

// what you're trying on, kept while you look at other pages (cleared once it's saved). An unsaved pick survives leaving the page, but only while the server still has the look it was made from:
// if you changed something in game (or on another device) since, the newer look wins
let draft: { account: string; base: string; look: Look } | null = null;

// Locker + shop: everything you can wear on Com Client, tried on your own skin in 3D. Most items cost points
// (earned by playing, daily streaks and invites); staff own everything. Saving wears it in game for everyone.
export default function Locker({ signedIn, account, onAccounts, skinKey }: { signedIn: boolean; account: string; onAccounts: () => void; skinKey: number }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [saved, setSaved] = useState<Look | null>(null);
  const [look, setLook] = useState<Look>(NONE);
  const [tab, setTab] = useState<Tab>("capes");
  const [query, setQuery] = useState("");
  const [skin, setSkin] = useState<CurrentSkin | null>(null);
  const [textures, setTextures] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [shop, setShop] = useState<Shop | null>(null);
  const [buying, setBuying] = useState("");
  const [earnOpen, setEarnOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [adventOpen, setAdventOpen] = useState(false);
  const [view, setView] = useState<"shop" | "outfits" | "emotes" | "status">("shop");
  const [emote, setEmote] = useState<string | null>(null); // the emote the 3D player is doing (Emotes tab)

  useEffect(() => {
    api.catalog().then(setCatalog).catch((e) => toast(msg(e), "error"));
  }, []);
  useEffect(() => {
    if (!signedIn) return;
    api
      .lookGet()
      .then((l) => {
        setSaved(l);
        setLook(draft && draft.account === account && draft.base === JSON.stringify(l) ? draft.look : l);
        draft = null;
      })
      .catch((e) => toast(msg(e), "error"));
    api.shop().then(setShop).catch(() => setShop(null));
  }, [signedIn]);

  // price and ownership of one item ("none" is always yours)
  const itemOf = (kind: ShopKind, id: string): ShopItem | undefined => shop?.items.find((i) => i.kind === kind && i.id === id);
  const priceOf = (kind: ShopKind, id: string) => shop?.items.find((i) => i.kind === kind && i.id === id)?.price ?? (kind === "cape" ? CAPE_DEFAULT_PRICE : 0);
  const ownsIt = (kind: ShopKind, id: string) => {
    if (id === "none" || !shop || shop.wallet.everything) return true;
    return idsOf(kind, id).some((x) => !!shop.items.find((i) => i.kind === kind && i.id === x && i.owned));
  };
  const locked = TABS.filter((x) => !ownsIt(x.field, (look[x.field] ?? "none") as string));
  const setWallet = (w: Wallet) => setShop((s) => (s ? { ...s, wallet: w } : s));
  async function buy(kind: ShopKind, id: string) {
    setBuying(kind + ":" + id);
    try {
      const r = await api.shopBuy(kind, id);
      setShop((s) => (s ? { wallet: r.wallet, items: s.items.map((i) => (i.kind === kind && i.id === id ? { ...i, owned: true } : i)) } : s));
      if (kind === "cape" && !shop?.items.some((i) => i.kind === kind && i.id === id))
        setShop((s) => (s ? { ...s, items: [...s.items, { kind, id, name: "Cape", price: CAPE_DEFAULT_PRICE, owned: true }] } : s));
      toast("Unlocked! It's yours to wear", "ok");
    } catch (e) {
      toast(msg(e), "error");
    } finally {
      setBuying("");
    }
  }
  useEffect(() => {
    api.skinCurrent().then(setSkin).catch(() => setSkin({ data: "", variant: "classic", name: "" }));
  }, [skinKey]);

  // textures for the cards and the 3D model, loaded once each
  // every cape and wing comes with the launcher; a design newer than the launcher is read from the Com Client jar
  const texture = (kind: "cape" | "wings", id: string) =>
    id === "none" ? null : textures[kind + ":" + id] || (kind === "wings" ? `/cosmetics/wings/${id}.png` : `/cosmetics/capes/${id.slice(3)}.png`);
  const [asked] = useState(() => new Set<string>());
  function want(kind: "cape" | "wings", ids: string[]) {
    for (const id of ids) {
      const key = kind + ":" + id;
      if (id === "none" || asked.has(key) || (kind === "wings" ? KNOWN_WINGS.has(id) : CUSTOM_CAPES[id])) continue;
      asked.add(key);
      api
        .cosmeticTexture(kind, id)
        .then((url) => setTextures((t) => ({ ...t, [key]: url })))
        .catch(() => {});
    }
  }
  // no Com Client cape: your own Minecraft cape shows, like in game
  const capeTex = look.cape !== "none" ? texture("cape", look.cape) : skin?.cape || null;
  const wingTex = look.wings !== "none" ? texture("wings", look.wings) : null;

  const dirty = saved !== null && JSON.stringify(saved) !== JSON.stringify(look);
  useEffect(() => {
    draft = dirty && saved ? { account, base: JSON.stringify(saved), look } : null;
  }, [look, dirty]);
  // what you change in game shows up here too: check again when the launcher comes back to the front, and now and then
  useEffect(() => {
    if (!signedIn || dirty || saving) return;
    const again = () =>
      api
        .lookGet()
        .then((l) => {
          setSaved((old) => {
            if (old && JSON.stringify(old) === JSON.stringify(l)) return old;
            setLook(l);
            return l;
          });
        })
        .catch(() => {});
    const onFocus = () => document.visibilityState !== "hidden" && again();
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    const t = setInterval(again, 20000);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
      clearInterval(t);
    };
  }, [signedIn, dirty, saving]);
  // everything you own is worn as soon as you pick it (in game too, within half a minute)
  useEffect(() => {
    if (!dirty || saving || !shop || locked.length > 0) return;
    const t = setTimeout(() => save(true), 700);
    return () => clearTimeout(t);
  }, [look, dirty, shop]); // eslint-disable-line react-hooks/exhaustive-deps
  async function save(quiet = false) {
    setSaving(true);
    try {
      const want = look;
      const kept = await api.lookSave(want);
      setSaved(kept);
      setLook((l) => (l === want ? kept : l));
      if (!quiet) toast("Saved: everyone with Com Client sees it next time you play", "ok");
    } catch (e) {
      toast(msg(e), "error");
    } finally {
      setSaving(false);
    }
  }

  const t = TABS.find((x) => x.id === tab)!;
  const items: CosmeticItem[] = useMemo(() => {
    // advent calendar items only show once they're yours
    const owned = (id: string) => !!shop?.items.find((x) => x.kind === t.field && x.id === id && x.owned);
    // things the server doesn't sell yet (this launcher can be newer) stay out of the list
    const sold = new Set(shop?.items.filter((x) => x.kind === t.field).map((x) => x.id));
    const list = (catalog?.[tab] ?? [])
      .filter((i) => !shop || sold.has(i.id))
      .filter((i) => !ADVENT_ITEMS.has(t.field + ":" + i.id) || owned(i.id))
      .filter((i) => !isExtraColor(t.field, i.id))
      .map((i) => ({ ...i, name: titleOf(t.field, i.id, i.name) }));
    const q = query.trim().toLowerCase();
    const found = q ? list.filter((i) => i.name.toLowerCase().includes(q) || (groupOf(t.field, i.id)?.colors ?? []).some((c) => c.label.toLowerCase().includes(q))) : list;
    // what's yours comes first (when you own everything the order stays)
    if (!shop || shop.wallet.everything) return found;
    const mine = (id: string) => idsOf(t.field, id).some(owned);
    return [...found.filter((i) => mine(i.id)), ...found.filter((i) => !mine(i.id))];
  }, [catalog, tab, query, shop]);
  // the same search in the other tabs: how many there are
  const elsewhere = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !catalog) return [];
    return TABS.filter((x) => x.id !== tab)
      .map((x) => ({ id: x.id, label: x.label, n: (catalog[x.id] ?? []).filter((i) => !isExtraColor(x.field, i.id) && i.name.toLowerCase().includes(q) && (!shop || shop.items.some((s) => s.kind === x.field && s.id === i.id))).length }))
      .filter((x) => x.n > 0);
  }, [catalog, tab, query, shop]);
  const current = (look[t.field] ?? "none") as string;
  useEffect(() => {
    want("cape", [look.cape]);
    want("wings", [look.wings]);
    if (tab === "capes") want("cape", items.slice(0, 80).map((i) => i.id));
    if (shop?.wallet.deal?.kind === "cape") want("cape", [shop.wallet.deal.id]);
    if (tab === "wings") want("wings", items.map((i) => i.id));
  }, [look.cape, look.wings, tab, items, shop?.wallet.deal?.id]);
  const pick = (id: string) => setLook({ ...look, [t.field]: id });
  // what can be gifted from this tab: the item picked here, if it costs points
  const giftName = catalog?.[tab].find((i) => i.id === current)?.name;
  const canGift = !!shop && current !== "none" && !!giftName && priceOf(t.field, current) > 0 && !itemOf(t.field, current)?.only;
  const advent = shop?.wallet.advent;
  const adventSeason = !!advent && (advent.active || advent.start - Date.now() / 1000 < 16 * 86400);

  // the picture of an item, for its card and today's deal
  function art(kind: ShopKind, id: string) {
    switch (kind) {
      case "cape":
        return <CapeFront url={texture("cape", id)} />;
      case "wings":
        return <img className="voxel-art" src={`/cosmetics/wings_card/${id}.png`} alt="" />;
      case "halo":
        return <HaloArt id={id} color={look.haloColor} />;
      case "hat":
        // on your own head, like the game's Locker cards
        return <WornArt kind="hat" id={id} color={["cat_ears", "dog_ears", "antlers"].includes(id) ? look.hatColor : 0} skin={skin?.data ?? ""} slim={skin?.variant === "slim"} fallback={`/cosmetics/hats/${id}.png`} />;
      case "overlay":
      case "orbit":
        return <WornArt kind={kind} id={id} color={0} skin={skin?.data ?? ""} slim={skin?.variant === "slim"} fallback={`/cosmetics/wear/${id}.png`} />;
      case "follower":
        // the Mini You is you: in your skin
        if (id.startsWith("mini_you")) return <WornArt kind="mini" id={id} color={0} skin={skin?.data ?? ""} slim={skin?.variant === "slim"} fallback={`/cosmetics/followers/${id}.png`} />;
        return <img className="voxel-art" src={`/cosmetics/followers/${id}.png`} alt="" />;
      case "pet":
        if (id.startsWith("mini_you")) return <WornArt kind="mini" id={id} color={0} skin={skin?.data ?? ""} slim={skin?.variant === "slim"} fallback={`/cosmetics/pets/${id}.png`} />;
        return <img className="voxel-art" src={`/cosmetics/pets/${id}.png`} alt="" />;
      case "shield":
        return <img className="voxel-art" src={`/cosmetics/shields/${id}.${SHAPED_SHIELDS.has(id) ? "png" : "webp"}`} alt="" />; // animated, like in game
      case "nametag":
        return <NameTag style={id} name={skin?.name || "Name"} className="nametag-art" />;
      case "icon":
        return <img className="icon-art" src={`/cosmetics/icons/${id}.png`} alt="" />;
      case "face":
        return <WornArt kind="face" id={id} color={0} skin={skin?.data ?? ""} slim={skin?.variant === "slim"} fallback={`/cosmetics/faces/${id}.png`} />;
      case "back":
        return <WornArt kind="back" id={id} color={0} skin={skin?.data ?? ""} slim={skin?.variant === "slim"} fallback={`/cosmetics/backs/${id}.png`} />;
      case "neck":
        return <WornArt kind="neck" id={id} color={0} skin={skin?.data ?? ""} slim={skin?.variant === "slim"} fallback={`/cosmetics/necks/${id}.png`} />;
      case "aura":
      case "trail":
        return <AuraArt id={id} color={look.auraColor} skin={skin?.data ?? ""} slim={skin?.variant === "slim"} />;
      default:
        return <Icon name="sparkle" size={22} />;
    }
  }

  if (!signedIn)
    return (
      <div className="page">
        <Empty icon="sparkle" title="Sign in to use the Locker" text="Cosmetics are tied to your Minecraft account, so other players see them.">
          <button className="btn primary" onClick={onAccounts}>
            <Icon name="user" size={15} /> Sign in
          </button>
        </Empty>
      </div>
    );

  return (
    <div className="page locker-page">
      <div className="page-head">
        <div>
          <h1>Locker</h1>
          <p className="muted">Capes, wings, halos, hats, auras, pets, buddies, name tags and name icons. Try anything on, unlock it with points (or gift it to a friend), then save.</p>
        </div>
        <div className="row-gap">
          {adventSeason && (
            <button className={"btn" + (advent!.claimable > 0 ? " primary" : "")} onClick={() => setAdventOpen(true)} title="One door a day, December 1 to 24">
              <Icon name="gift" size={15} /> Advent calendar{advent!.claimable > 0 ? ` (${advent!.claimable})` : ""}
            </button>
          )}
          {shop && (
            <button
              className="btn"
              title="Copy your invite link: you both get points once they've played an hour"
              onClick={() => navigator.clipboard.writeText(shop.wallet.invite_link).then(() => toast("Invite link copied", "ok"))}
            >
              <Icon name="share" size={15} /> Invite
            </button>
          )}
          {shop?.wallet.quests && !shop.wallet.everything && (
            <button className="points-pill" onClick={() => setEarnOpen(true)} title="This week's tasks">
              <Icon name="check" size={14} /> {`Tasks ${shop.wallet.quests.tasks.filter((q) => q.done).length} / ${shop.wallet.quests.tasks.length}`}
            </button>
          )}
          {shop && (
            <button className="points-pill" onClick={() => setEarnOpen(true)} title="How to earn points">
              <Coin size={17} />
              {shop.wallet.everything ? "Everything unlocked" : `${shop.wallet.points.toLocaleString()} points`}
            </button>
          )}
          {canGift && (
            <button className="btn" onClick={() => setGiftOpen(true)} title={`Buy ${giftName} for a friend`}>
              <Icon name="gift" size={15} /> Gift
            </button>
          )}
          {dirty && (
            <button className="btn" onClick={() => saved && setLook(saved)}>
              <Icon name="refresh" size={15} /> Undo
            </button>
          )}
          <button className="btn primary" disabled={!dirty || saving || locked.length > 0} title={locked.length ? "Unlock what you're trying on first" : undefined} onClick={() => save()}>
            {saving ? <Spinner size={13} /> : <Icon name="check" size={15} />} {dirty ? "Save & wear" : "Saved"}
          </button>
        </div>
      </div>
      <div className="locker-layout">
        <div className="locker-stage glass">
          <LockerPreview skin={skin?.data ?? ""} slim={skin?.variant === "slim"} look={look} cape={capeTex} wings={wingTex} emote={view === "emotes" ? emote : null} zoom={0.66} worlds />
          {(look.nametag !== "none" || look.icon !== "none" || (look.statusIcon ?? "none") !== "none" || look.statusText) && (
            <span className="locker-nametag">
              <StatusLine icon={look.statusIcon} text={look.statusText} />
              {look.icon !== "none" && <img className="nametag-icon before" src={`/cosmetics/icons/${look.icon}.png`} alt="" />}
              {look.nametag !== "none" ? <NameTag style={look.nametag} name={skin?.name || "You"} /> : skin?.name || "You"}
            </span>
          )}
          <div className="locker-wearing">
            {TABS.map((x) => {
              const v = (look[x.field] ?? "none") as string;
              if (v === "none") return null;
              const name = catalog?.[x.id].find((i) => i.id === v)?.name ?? x.label;
              return (
                <span key={x.id} className="chip" onClick={() => setTab(x.id)}>
                  {name}
                  <button title="Take off" onClick={(e) => (e.stopPropagation(), setLook({ ...look, [x.field]: "none" }))}>
                    <Icon name="x" size={11} />
                  </button>
                </span>
              );
            })}
          </div>
          {locked.length > 0 && shop && (
            <div className="locker-unlock">
              {locked.map((x) => {
                const id = (look[x.field] ?? "none") as string;
                const price = priceOf(x.field, id);
                const name = catalog?.[x.id].find((i) => i.id === id)?.name ?? x.label;
                const short = Math.max(0, price - shop.wallet.points);
                const it = itemOf(x.field, id);
                const notYet = it?.season && (Date.now() / 1000 < it.season.start || Date.now() / 1000 >= it.season.end);
                if (it?.only === "advent" || notYet)
                  return (
                    <div key={x.id} className="unlock-row">
                      <Icon name="lock" size={14} />
                      <span>
                        <b>{name}</b> <span className="muted">{x.label.replace(/s$/, "").toLowerCase()}</span>
                      </span>
                      {it?.only === "advent" ? (
                        <button className="btn small" disabled={!adventSeason} onClick={() => setAdventOpen(true)}>
                          <Icon name="gift" size={13} /> Only in the advent calendar
                        </button>
                      ) : (
                        <span className="muted small">Back {new Date(it!.season!.start * 1000).toLocaleDateString("en", { month: "short", day: "numeric" })}</span>
                      )}
                    </div>
                  );
                return (
                  <div key={x.id} className="unlock-row">
                    <Icon name="lock" size={14} />
                    <span>
                      <b>{name}</b> <span className="muted">{x.label.replace(/s$/, "").toLowerCase()}</span>
                    </span>
                    {short > 0 ? (
                      <button className="btn small" onClick={() => setEarnOpen(true)} title="How to earn points">
                        {short.toLocaleString()} more points needed
                      </button>
                    ) : (
                      <button className="btn small primary" disabled={buying !== ""} onClick={() => buy(x.field, id)}>
                        {buying === x.field + ":" + id ? <Spinner size={12} /> : <Coin size={15} />} Unlock for {price.toLocaleString()}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          <p className="muted small locker-tip">Drag to turn</p>
        </div>
        <div className="locker-shop">
          <div className="toolbar">
            <div className="seg">
              <button className={view === "outfits" ? "on" : ""} onClick={() => setView("outfits")}>
                <Icon name="sparkle" size={13} /> Outfits
              </button>
              {TABS.filter((x) => !shop || shop.items.some((i) => i.kind === x.field)).map((x) => (
                <button key={x.id} className={view === "shop" && x.id === tab ? "on" : ""} onClick={() => (setView("shop"), setTab(x.id))}>
                  {x.label}
                </button>
              ))}
              <button className={view === "status" ? "on" : ""} onClick={() => setView("status")}>
                Status
              </button>
              <button className={view === "emotes" ? "on" : ""} onClick={() => setView("emotes")}>
                Emotes
              </button>
            </div>
            {(view === "shop" || view === "emotes") && (
              <div className="search small">
                <Icon name="search" size={15} />
                <input placeholder={`Search ${view === "emotes" ? "Emotes" : TABS.find((t) => t.id === tab)?.label ?? tab}`} value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            )}
          </div>
          {view === "emotes" ? (
            <EmotesPanel query={query} skin={skin?.data ?? ""} slim={skin?.variant === "slim"} shop={shop} playing={emote} onPlay={setEmote} buying={buying} onBuy={(id) => buy("emote" as unknown as ShopKind, id)} />
          ) : view === "outfits" ? (
            <OutfitsPanel
              look={look}
              catalog={catalog}
              onWear={(l) => setLook({ ...l })}
              cape={skin?.cape || ""}
              skin={skin?.data ?? ""}
              slim={skin?.variant === "slim"}
            />
          ) : view === "status" ? (
            <StatusPanel look={look} onChange={(l) => setLook((o) => ({ ...o, ...l }))} />
          ) : (
            <>
          {tab === "pets" && (
            <div className="colour-bar">
              <span className="muted small">Side</span>
              <div className="seg small">
                <button className={look.petLeft ? "on" : ""} onClick={() => setLook({ ...look, petLeft: true })}>
                  Left shoulder
                </button>
                <button className={!look.petLeft ? "on" : ""} onClick={() => setLook({ ...look, petLeft: false })}>
                  Right shoulder
                </button>
              </div>
            </div>
          )}
          {tab === "pets" && (
            <div className="colour-bar">
              <span className="muted small">Color</span>
              {PET_COLORS.map((c) => (
                <button
                  key={c}
                  className={"swatch" + (c === -2 ? " rainbow" : "") + ((look.petColor ?? -1) === c ? " on" : "")}
                  style={c >= 0 ? { background: hex(c) } : c === -1 ? { background: "rgba(255,255,255,.12)" } : undefined}
                  title={c === -1 ? "Its own colors" : c === -2 ? "Rainbow" : hex(c)}
                  onClick={() => setLook({ ...look, petColor: c })}
                >
                  {c === -1 && <Icon name="x" size={10} />}
                </button>
              ))}
            </div>
          )}
          {((tab === "pets" && look.pet.startsWith("mini_you")) || (tab === "followers" && look.follower?.startsWith("mini_you"))) && (
            <label className="plain-tag">
              <input type="checkbox" checked={!!look.miniWear} onChange={(e) => setLook({ ...look, miniWear: e.target.checked })} />
              <span>
                <b>Mini You wears your cosmetics</b>
                <small className="muted">Your hat, cape, wings and more, in small. Everyone sees it. Off: only your skin.</small>
              </span>
            </label>
          )}
          {view === "shop" && tab === "nametags" && (
            <label className="plain-tag">
              <input type="checkbox" checked={!!look.plainTag} onChange={(e) => setLook({ ...look, plainTag: e.target.checked })} />
              <span>
                <b>Plain name tag for others</b>
                <small className="muted">Other Com Client players see your normal Minecraft name tag (no style, icon or glass tag).</small>
              </span>
            </label>
          )}
          {((tab === "halos" && look.halo !== "wreath" && look.halo !== "thorns") || (tab === "hats" && !["crown", "santa", "antlers"].includes(look.hat) && !VOXEL_HATS.has(look.hat)) || (tab === "auras" && !ownColour(look.aura))) && (
            <ColourBar
              colors={tab === "halos" ? HALO_COLORS : tab === "hats" ? HAT_COLORS : AURA_COLORS}
              value={tab === "halos" ? look.haloColor : tab === "hats" ? look.hatColor : look.auraColor}
              rainbow={tab === "auras"}
              custom={tab !== "hats"}
              onChange={(c) => setLook({ ...look, ...(tab === "halos" ? { haloColor: c } : tab === "hats" ? { hatColor: c } : { auraColor: c }) })}
            />
          )}
          {shop?.wallet.deal && !ownsIt(shop.wallet.deal.kind, shop.wallet.deal.id) && (
            <button
              className="deal-banner"
              onClick={() => {
                const d = shop.wallet.deal!;
                const tb = TABS.find((x) => x.field === d.kind);
                if (tb) {
                  setTab(tb.id);
                  setQuery("");
                  setLook((l) => ({ ...l, [tb.field]: d.id }));
                }
              }}
            >
              <span className="deal-off">-{shop.wallet.deal.off}%</span>
              <div className="deal-art">{art(shop.wallet.deal.kind, shop.wallet.deal.id)}</div>
              <span>
                Today's deal: <b>{shop.wallet.deal.name}</b> <span className="muted">({shop.wallet.deal.kind === "wings" ? "wings" : shop.wallet.deal.kind})</span>
              </span>
              <span className="deal-price">
                <s>{shop.wallet.deal.full_price}</s> <Coin size={14} /> {shop.wallet.deal.price}
              </span>
            </button>
          )}
          {shop?.wallet.limited && shop.wallet.limited.length > 0 && (
            <div className="limited-bar">
              {shop.wallet.limited.map((d) => (
                <button
                  key={d.kind + d.id}
                  className="limited-drop"
                  onClick={() => {
                    const tb = TABS.find((x) => x.field === d.kind);
                    if (tb) {
                      setTab(tb.id);
                      setQuery("");
                      setLook((l) => ({ ...l, [tb.field]: d.id }));
                    }
                  }}
                >
                  <span className="limited-tag">Limited</span>
                  <div className="deal-art">{art(d.kind, d.id)}</div>
                  <span>
                    <b>{d.name}</b> <span className="muted">({d.kind}) · {timeLeft(d.end)} left</span>
                  </span>
                  <span className="deal-price">
                    <Coin size={14} /> {d.price.toLocaleString()}
                  </span>
                </button>
              ))}
            </div>
          )}
          {!catalog ? (
            <div className="center pad">
              <Spinner />
            </div>
          ) : (
            <>
            {elsewhere.length > 0 && (
              <div className="found-in">
                <span className="muted small">Also in</span>
                {elsewhere.map((x) => (
                  <button key={x.id} className="chip" onClick={() => setTab(x.id)}>
                    <span>{x.label}</span> <b>{x.n}</b>
                  </button>
                ))}
              </div>
            )}
            {query && !items.length && <p className="muted small">Nothing found.</p>}
            <div className="shop-grid">
              {!query && (
                <button className={"shop-card" + (current === "none" ? " on" : "")} onClick={() => pick("none")}>
                  <div className="shop-art none">
                    <Icon name="x" size={22} />
                  </div>
                  <b>Nothing</b>
                </button>
              )}
              {items.map((main) => {
                // an item with colors: the card shows (and puts on) the color you have on, else its first one
                const id = shownColor(t.field, main.id, current);
                const group = groupOf(t.field, main.id);
                const i = { ...main, id };
                return (
                <button key={main.id} className={"shop-card" + (current === i.id ? " on" : "") + (ownsIt(t.field, i.id) ? "" : " locked")} onClick={() => pick(i.id)}>
                  <div className="shop-art">
                    {art(t.field, i.id)}
                  </div>
                  <b>{i.name}</b>
                  {tab === "wings" && <small className="muted wing-type">{WING_SHAPES[wingShape(i.id)].label}</small>}
                  {group && (
                    <span className="color-dots" title={group.colors.find((c) => c.id === id)?.label}>
                      {group.colors.map((c) => (
                        <span
                          key={c.id}
                          role="button"
                          aria-label={c.label}
                          title={c.label}
                          className={"color-dot" + (c.id === id ? " on" : "")}
                          style={{ background: c.hex }}
                          onClick={(e) => {
                            e.stopPropagation();
                            pick(c.id);
                          }}
                        />
                      ))}
                    </span>
                  )}
                  <PriceTag
                    item={shop?.items.find((x) => x.kind === t.field && x.id === main.id)}
                    giftFrom={shop?.items.find((x) => x.kind === t.field && x.id === main.id)?.gift_from}
                    wearing={saved?.[t.field] === i.id}
                    owned={ownsIt(t.field, i.id)}
                    free={priceOf(t.field, main.id) === 0}
                    price={priceOf(t.field, main.id)}
                    deal={shop?.wallet.deal && shop.wallet.deal.kind === t.field && shop.wallet.deal.id === main.id ? shop.wallet.deal : undefined}
                  />
                </button>
                );
              })}
            </div>
            </>
          )}
            </>
          )}
        </div>
      </div>
      {giftOpen && canGift && (
        <GiftDialog kind={t.field} id={current} name={giftName!} onClose={() => setGiftOpen(false)} onSent={setWallet} />
      )}
      {earnOpen && shop && <EarnPoints wallet={shop.wallet} onWallet={setWallet} onClose={() => setEarnOpen(false)} />}
      {adventOpen && (
        <AdventDialog
          onClose={() => setAdventOpen(false)}
          onGot={(w, kind, id) => {
            setShop((s) => (s ? { wallet: w, items: s.items.map((i) => (i.kind === kind && i.id === id ? { ...i, owned: true } : i)) } : s));
          }}
        />
      )}
    </div>
  );
}

const KNOWN_WINGS = new Set(Object.keys({ heaven: 1, purple: 1, dragon: 1, devil: 1, blue_dragon: 1, frost: 1, candy_cane: 1, snowflake: 1, golden: 1, celestial: 1, seraph: 1, void: 1, phoenix: 1, monarch: 1, morpho: 1, pixie: 1, bat: 1, emerald: 1, crystal: 1, flame: 1, leaf: 1, bone: 1, peacock: 1, ribbon: 1, rose_fairy: 1, lilac_fairy: 1, mint_fairy: 1, angel_mini: 1, cherub: 1, dragonling: 1, imp: 1, ladybug: 1, luna_moth: 1, raven: 1, snowy_owl: 1, neon: 1, venom: 1, sakura_wings: 1, glasswing: 1, archangel: 1, nebula_wings: 1, storm: 1, elder_dragon: 1, sunfire: 1, emperor: 1, sparrow: 1, baby_bat: 1, honeybee: 1, sky_fairy: 1, flamingo: 1, autumn: 1, galaxy_drake: 1, jade: 1, ocean_wings: 1, thunderbird: 1, abyss: 1, aurora_butterfly: 1, amethyst_shards: 1, ruby_shards: 1, soul_flame: 1, void_flame: 1, inferno: 1, cherry_leaf: 1, maple_leaf: 1, golden_peacock: 1, frost_ribbon: 1, sun_fairy: 1, ocean_fairy: 1, royal_fairy: 1, xmas_angel: 1, gingerbread_wings: 1, cardinal: 1, northern_lights: 1, holly_moth: 1, snow_drake: 1, ice_crystal: 1, holly_leaf: 1, frosted_fairy: 1, tinsel_ribbon: 1, glow_pixie: 1, ember_moth: 1, prism_mini: 1, frost_sprite: 1, neon_imp: 1, pocket_galaxy: 1, goldfinch: 1, bumblebee: 1, dewdrop: 1, lava_bat: 1, aurora_glass: 1, phantom: 1, solar_flare: 1, starborn: 1, void_monarch: 1, thunder_drake: 1 }));

function timeLeft(end: number) {
  const s = Math.max(0, end - Date.now() / 1000);
  return s >= 86400 ? `${Math.floor(s / 86400)}d ${Math.floor((s % 86400) / 3600)}h` : `${Math.max(1, Math.floor(s / 3600))}h`;
}

function PriceTag({ item, wearing, owned, free, price, deal, giftFrom }: { item?: ShopItem; wearing: boolean; owned: boolean; free: boolean; price: number; deal?: Deal; giftFrom?: string }) {
  if (wearing) return <span className="price">Wearing</span>;
  if (!owned && item?.only === "advent")
    return (
      <span className="price advent" title="Only behind a door of the advent calendar (December 1 to 24)">
        <Icon name="gift" size={12} /> Advent calendar
      </span>
    );
  if (!owned && item?.season) {
    const now = Date.now() / 1000;
    const open = now >= item.season.start && now < item.season.end;
    const when = new Date((open ? item.season.end : item.season.start) * 1000).toLocaleDateString("en", { month: "short", day: "numeric" });
    if (!open)
      return (
        <span className="price" title={`${item.season.name ?? "Seasonal"}: back in the shop on ${when}`}>
          <Icon name="clock" size={12} /> Back {when}
        </span>
      );
    if (item.only === "limited")
      return (
        <span className="price cost limited" title={`A limited drop: in the shop until ${when}`}>
          <Coin size={13} /> {price.toLocaleString()} · {timeLeft(item.season.end)}
        </span>
      );
  }
  if (free) return <span className="price">Free</span>;
  if (owned && giftFrom)
    return (
      <span className="price gift-from" title={`A gift from ${giftFrom}`}>
        <Icon name="gift" size={12} /> From {giftFrom}
      </span>
    );
  if (owned) return <span className="price">Owned</span>;
  if (deal)
    return (
      <span className="price cost deal">
        <s>{deal.full_price.toLocaleString()}</s> <Coin size={13} /> {deal.price.toLocaleString()}
      </span>
    );
  return (
    <span className="price cost">
      <Coin size={13} /> {price.toLocaleString()}
    </span>
  );
}

/** How to earn points: play time today, the streak bonus, your invite link and "who invited you". */
function EarnPoints({ wallet: w, onWallet, onClose }: { wallet: Wallet; onWallet: (w: Wallet) => void; onClose: () => void }) {
  const [who, setWho] = useState("");
  const [busy, setBusy] = useState(false);
  async function claim() {
    setBusy(true);
    try {
      const r = await api.inviteClaim(who.trim());
      onWallet(r.wallet);
      toast("Thanks! You both get points once you've played an hour", "ok");
    } catch (e) {
      toast(msg(e), "error");
    } finally {
      setBusy(false);
    }
  }
  const copy = () => navigator.clipboard.writeText(w.invite_link).then(() => toast("Invite link copied", "ok"));
  return (
    <Modal title="Earn points" onClose={onClose} width={480}>
      <div className="earn">
        <div className="earn-balance">
          <Coin size={22} />
          <b>{w.points.toLocaleString()}</b>
          <span className="muted">points{w.everything ? " · you have everything unlocked" : ""}</span>
        </div>
        <div className="earn-row">
          <Icon name="clock" size={17} />
          <div>
            <b>Play</b>
            <p className="muted small">
              1 point for every {w.per_minutes} minutes in game, up to {w.today_cap} a day.
            </p>
            <div className="earn-bar">
              <span style={{ width: `${Math.min(100, (w.today / w.today_cap) * 100)}%` }} />
            </div>
            <p className="muted small">
              {w.today} / {w.today_cap} today
            </p>
          </div>
        </div>
        <div className="earn-row">
          <Icon name="bolt" size={17} />
          <div>
            <b>Daily reward</b>
            <p className="muted small">
              {w.streak_claimed_today
                ? `Claimed today (${w.streak} day streak). Come back tomorrow for +${w.streak_bonus_next}.`
                : `Claim +${w.streak_bonus_next} in the game's main menu today. Grows every day up to 25, and higher every week you keep it. Miss a day and it starts over.`}
            </p>
            {w.calendar && (
              <div className="cal-row">
                {w.calendar.days.map((d) => (
                  <span key={d.day} className={"cal-day" + (d.claimed ? " done" : "") + (d.today ? " today" : "")}>
                    <small>D{d.day}</small>
                    {d.claimed ? <Icon name="check" size={12} /> : <b>+{d.points}</b>}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
        {w.quests && (
          <div className="earn-row">
            <Icon name="check" size={17} />
            <div>
              <b>This week's tasks</b>
              <p className="muted small">New ones every Monday. Finished tasks pay by themselves.</p>
              {w.quests.tasks.map((q) => (
                <div key={q.id} className={"quest" + (q.done ? " done" : "")}>
                  <span className="quest-text">{q.text}</span>
                  <span className="quest-points">{q.done ? <Icon name="check" size={13} /> : `+${q.points}`}</span>
                  <div className="earn-bar">
                    <span style={{ width: `${Math.min(100, (q.have / q.need) * 100)}%` }} />
                  </div>
                  <small className="muted">
                    {q.unit === "time" ? `${Math.floor(q.have / 60)} / ${q.need / 60} min` : `${q.have} / ${q.need}`}
                  </small>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="earn-row">
          <Icon name="users" size={17} />
          <div>
            <b>Invite friends</b>
            <p className="muted small">
              +{w.invite_reward} for you and +{w.invite_welcome} for them once they've played an hour.
              {w.invited > 0 && ` ${w.invited} joined with your link so far.`}
            </p>
            <div className="earn-link">
              <code>{w.invite_link.replace("https://", "")}</code>
              <button className="btn small" onClick={copy}>
                <Icon name="copy" size={13} /> Copy
              </button>
            </div>
          </div>
        </div>
        {w.referred_by ? (
          <p className="muted small">Invited by {w.referred_by.name}</p>
        ) : (
          w.can_claim_invite && (
            <div className="earn-row">
              <Icon name="user" size={17} />
              <div>
                <b>Did a friend invite you?</b>
                <div className="earn-link">
                  <input placeholder="Their name or Com ID" value={who} onChange={(e) => setWho(e.target.value)} maxLength={40} />
                  <button className="btn small primary" disabled={busy || !who.trim()} onClick={claim}>
                    {busy ? <Spinner size={12} /> : "Add"}
                  </button>
                </div>
              </div>
            </div>
          )
        )}
        {w.history.length > 0 && (
          <details className="earn-history">
            <summary className="muted small">Recent</summary>
            {w.history.map((h, i) => (
              <div key={i} className="small">
                <span className={h.n >= 0 ? "plus" : "minus"}>{h.n >= 0 ? "+" + h.n : h.n}</span> {h.why}
              </div>
            ))}
          </details>
        )}
      </div>
    </Modal>
  );
}

/** The front of a cape (texture pixels 1..11 x 1..17 of a 64x32 cape). */
function CapeFront({ url }: { url: string | null }) {
  const s = 4;
  if (!url) return <span className="cape-front loading" style={{ width: 10 * s, height: 16 * s }} />;
  return (
    <span
      className="cape-front"
      style={{ width: 10 * s, height: 16 * s, backgroundImage: `url("${url}")`, backgroundSize: `${64 * s}px auto`, backgroundPosition: `-${s}px -${s}px` }}
    />
  );
}

function ColourBar({ colors, value, rainbow, custom = true, onChange }: { colors: number[]; value: number; rainbow: boolean; custom?: boolean; onChange: (c: number) => void }) {
  return (
    <div className="colour-bar">
      <span className="muted small">Color</span>
      {colors.map((c) => (
        <button key={c} className={"swatch" + (value === c ? " on" : "")} style={{ background: hex(c) }} onClick={() => onChange(c)} title={hex(c)} />
      ))}
      {rainbow && (
        <button className={"swatch rainbow" + (value === -1 ? " on" : "")} onClick={() => onChange(-1)} title="Rainbow" />
      )}
      {custom && (
        <label className="swatch custom" title="Any color">
          <input type="color" value={hex(value === -1 ? 0xa77bff : value)} onChange={(e) => onChange(parseInt(e.target.value.slice(1), 16))} />
          <Icon name="plus" size={12} />
        </label>
      )}
    </div>
  );
}


/** The advent calendar: 24 doors, one a day in December. Behind them: points and Christmas items you can't buy. */
function AdventDialog({ onClose, onGot }: { onClose: () => void; onGot: (w: Wallet, kind: string, id: string) => void }) {
  const [cal, setCal] = useState<Advent | null>(null);
  const [busy, setBusy] = useState(0);
  const [got, setGot] = useState("");
  useEffect(() => {
    api.advent().then(setCal).catch((e) => toast(msg(e), "error"));
  }, []);
  async function open(day: number) {
    setBusy(day);
    try {
      const r = await api.adventOpen(day);
      setCal(r.advent);
      setGot(r.got.name);
      onGot(r.wallet, r.got.kind, r.got.id ?? "");
      toast(`Door ${day}: ${r.got.name}!`, "ok");
    } catch (e) {
      toast(msg(e), "error");
    } finally {
      setBusy(0);
    }
  }
  const startText = cal ? new Date(cal.start * 1000).toLocaleDateString("en", { month: "long", day: "numeric" }) : "";
  return (
    <Modal title="Advent calendar" onClose={onClose} width={620}>
      {!cal ? (
        <div className="center pad">
          <Spinner />
        </div>
      ) : (
        <div className="advent">
          <p className="muted small">
            {cal.active
              ? "One door a day until Christmas. Missed a door? You can still open it until December 26."
              : `The calendar opens on ${startText}.`}{" "}
            Behind the doors: points and Christmas cosmetics you can't get anywhere else. Every door is a surprise!
          </p>
          <div className="advent-grid">
            {cal.doors.map((d) => (
              <button
                key={d.day}
                className={"advent-door" + (d.claimed ? " done" : d.open ? " ready" : "") + (d.today ? " today" : "")}
                disabled={!d.open || d.claimed || busy !== 0}
                onClick={() => open(d.day)}
                title={d.claimed && d.reward ? d.reward.name : d.open ? "Open it" : `Opens on December ${d.day}`}
              >
                {d.claimed && d.reward ? (
                  <>
                    {d.reward.kind === "icon" ? (
                      <img className="icon-art" src={`/cosmetics/icons/${d.reward.id}.png`} alt="" />
                    ) : d.reward.kind === "points" ? (
                      <Coin size={22} />
                    ) : (
                      <Icon name="sparkle" size={22} />
                    )}
                    <small>{d.reward.name}</small>
                  </>
                ) : (
                  <>
                    <b>{d.day}</b>
                    {busy === d.day ? <Spinner size={12} /> : !d.open ? <Icon name="lock" size={12} /> : <small>Open</small>}
                  </>
                )}
              </button>
            ))}
          </div>
          {got && <p className="advent-got">You got: <b>{got}</b></p>}
        </div>
      )}
    </Modal>
  );
}


/** What belongs to an outfit: everything you wear, not your status or how your Mini You behaves. */
function outfitOf(l: Look): Look {
  const { statusIcon: _a, statusText: _b, miniWear: _c, ...rest } = l;
  return Object.fromEntries(Object.entries({ ...NONE, ...rest }).filter(([k, v]) => v != null && !["statusIcon", "statusText", "miniWear"].includes(k))) as unknown as Look;
}

/** Your own outfits: saved looks with a picture of you in them, the same ones as in game. */
function OutfitsPanel({ look, catalog, onWear, cape, skin, slim }: { look: Look; catalog: Catalog | null; onWear: (l: Look) => void; cape: string; skin: string; slim: boolean }) {
  const [outfits, setOutfits] = useState<Outfit[] | null>(null);
  const [renaming, setRenaming] = useState(-1);
  const [failed, setFailed] = useState("");
  // Saving sends the whole list. So a list that couldn't be loaded must never look like an empty one: the next save would
  // delete the outfits on the server.
  function load() {
    setFailed("");
    api.outfits().then((r) => setOutfits(r.outfits)).catch((e) => setFailed(msg(e)));
  }
  useEffect(load, []);
  async function store(list: Outfit[]) {
    setOutfits(list);
    try {
      const r = await api.outfitsSave(list);
      setOutfits(r.outfits);
    } catch (e) {
      toast(msg(e), "error");
    }
  }
  const same = (a: Look, b: Look) => TABS.every((t) => ((a[t.field] ?? "none") as string) === ((b[t.field] ?? "none") as string));
  const nameOf = (kind: ShopKind, id: string) => {
    const tab = TABS.find((x) => x.field === kind);
    return (tab && catalog?.[tab.id].find((i) => i.id === id)?.name) || id.replace(/^cc_/, "").replace(/_/g, " ");
  };
  const wearsNow = outfitOf(look);
  const saved = !!outfits?.some((o) => same(o.look, look));
  return (
    <div className="outfits">
      <div className="outfits-head">
        <b>Your outfits</b>
        <span className="muted small">{outfits?.length ?? 0} / 12 · the same in game (Locker → Outfits)</span>
      </div>
      {!outfits ? (
        <div className="center pad">
          {failed ? (
            <div>
              <p className="error small">{failed}</p>
              <button className="btn" onClick={load}>
                Try again
              </button>
            </div>
          ) : (
            <Spinner />
          )}
        </div>
      ) : (
        <div className="outfit-grid">
          {outfits.length < 12 && (
            <button
              className="outfit-card glass new"
              onClick={() => {
                store([...outfits, { name: `Outfit ${outfits.length + 1}`, look: wearsNow }]);
                setRenaming(outfits.length); // give it a name right away
              }}
            >
              <OutfitArt look={wearsNow} cape={cape} skin={skin} slim={slim} />
              <span className="outfit-plus">
                <Icon name="plus" size={18} />
              </span>
              <b>Save this outfit</b>
              <small className="muted">{saved ? "You have this one already" : "What you wear right now"}</small>
            </button>
          )}
          {outfits.map((o, i) => {
            const parts = TABS.map((t) => t.field).filter((k) => ((o.look[k] ?? "none") as string) !== "none");
            const l = outfitOf(o.look);
            return (
              <div key={i} className={"outfit-card glass" + (same(o.look, look) ? " on" : "")} onClick={() => renaming !== i && onWear({ ...look, ...l })} title={parts.map((k) => nameOf(k, o.look[k] as string)).join(" · ")}>
                <OutfitArt look={l} cape={cape} skin={skin} slim={slim} />
                {renaming === i ? (
                  <input
                    autoFocus
                    defaultValue={o.name}
                    maxLength={24}
                    onFocus={(e) => e.currentTarget.select()}
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") (e.currentTarget as HTMLInputElement).blur();
                    }}
                    onBlur={(e) => {
                      setRenaming(-1);
                      const v = e.currentTarget.value.trim();
                      if (v && v !== o.name) store(outfits.map((x, j) => (j === i ? { ...x, name: v } : x)));
                    }}
                  />
                ) : (
                  <b>{o.name}</b>
                )}
                <small className="muted">{same(o.look, look) ? "Wearing it" : parts.length === 0 ? "Nothing on" : parts.length === 1 ? "1 item" : `${parts.length} items`}</small>
                <div className="outfit-actions" onClick={(e) => e.stopPropagation()}>
                  <button title="Rename" onClick={() => setRenaming(i)}>
                    <Icon name="edit" size={13} />
                  </button>
                  <button title="Save what you wear now into this outfit" onClick={() => (store(outfits.map((x, j) => (j === i ? { ...x, look: wearsNow } : x))), toast("Outfit updated", "ok"))}>
                    <Icon name="refresh" size={13} />
                  </button>
                  <button title="Delete" onClick={() => store(outfits.filter((_, j) => j !== i))}>
                    <Icon name="trash" size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const STATUS_ICONS: [string, string][] = [["st_tiktok", "TikTok"], ["st_twitch", "Twitch"], ["st_youtube", "YouTube"], ["st_kick", "Kick"], ["st_instagram", "Instagram"], ["st_snapchat", "Snapchat"], ["st_x", "X"], ["st_discord", "Discord"], ["st_spotify", "Spotify"], ["st_soundcloud", "SoundCloud"], ["st_steam", "Steam"], ["st_roblox", "Roblox"], ["st_reddit", "Reddit"], ["st_telegram", "Telegram"], ["st_github", "GitHub"], ["st_sleep", "Away"], ["trophy", "Winning"]];
const STATUS_LENGTH = 28;

/** The line above the name, the way others see it. */
function StatusLine({ icon, text }: { icon?: string; text?: string }) {
  const known = STATUS_ICONS.some(([id]) => id === icon);
  if (!known && !text) return null;
  return (
    <span className={"status-line" + (/^live\b/i.test(text ?? "") ? " live" : "")}>
      {known && <img src={`/cosmetics/icons/${icon}.png`} alt="" />}
      {text && <span data-no-i18n>{text}</span>}
    </span>
  );
}

/** One click: the platform's picture and a text that says where. The text can be changed afterwards. */
const QUICK_STATUS: [string, string][] = [
  ["st_tiktok", "Live on TikTok"],
  ["st_twitch", "Live on Twitch"],
  ["st_youtube", "Live on YouTube"],
  ["st_kick", "Live on Kick"],
  ["st_youtube", "New video out"],
  ["st_discord", "Join my Discord"],
];

/** Status: a picture and a short text above your name, seen by everyone with Com Client. */
function StatusPanel({ look, onChange }: { look: Look; onChange: (l: Partial<Look>) => void }) {
  const [text, setText] = useState(look.statusText ?? "");
  useEffect(() => setText(look.statusText ?? ""), [look.statusText]);
  const keep = () => {
    const t = text.replace(/\s+/g, " ").trim();
    if (t !== (look.statusText ?? "")) onChange({ statusText: t });
  };
  const icon = look.statusIcon ?? "none";
  return (
    <div className="status-panel">
      <div className="outfits-head">
        <b>Your status</b>
        <span className="muted small">A line above your name that everyone with Com Client sees. Free for everyone.</span>
      </div>
      <form className="status-form" onSubmit={(e) => (e.preventDefault(), keep())}>
        <input placeholder="Your text, for example: Live now" value={text} maxLength={STATUS_LENGTH} onChange={(e) => setText(e.target.value)} onBlur={keep} />
        <span className="muted small">{STATUS_LENGTH - text.length}</span>
        <button type="button" className="btn small" disabled={icon === "none" && !text} onClick={() => (setText(""), onChange({ statusIcon: "none", statusText: "" }))}>
          <Icon name="x" size={13} /> Clear
        </button>
      </form>
      <p className="muted small">No links or bad words: texts like that aren't shown.</p>
      <div className="status-quick">
        {QUICK_STATUS.map(([id, t]) => (
          <button key={t} type="button" className="btn small" onClick={() => (setText(t), onChange({ statusIcon: id, statusText: t }))}>
            <img src={`/cosmetics/icons/${id}.png`} alt="" />
            <span data-no-i18n>{t}</span>
          </button>
        ))}
      </div>
      <div className="status-grid">
        {[["none", "No picture"] as [string, string], ...STATUS_ICONS].map(([id, name]) => (
          <button key={id} className={"shop-card" + (icon === id ? " on" : "")} onClick={() => onChange({ statusIcon: id })}>
            <div className={"shop-art" + (id === "none" ? " none" : "")}>{id === "none" ? <Icon name="x" size={20} /> : <img className="icon-art" src={`/cosmetics/icons/${id}.png`} alt="" />}</div>
            <b>{name}</b>
          </button>
        ))}
      </div>
    </div>
  );
}
