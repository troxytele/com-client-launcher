// Everything the window asks the launcher core (Rust) to do.
import { invoke } from "@tauri-apps/api/core";
import { listen, UnlistenFn } from "@tauri-apps/api/event";

export type Account = { uuid: string; name: string; skin_url: string; active: boolean };

export type Settings = {
  after_launch: "hide" | "minimize" | "keep" | "close";
  discord_rpc: boolean;
  custom_client_jar: string;
  active_profile: string;
  open_logs: boolean;
};

export type Profile = {
  id: string;
  name: string;
  game_dir: string;
  ram_mb: number;
  java_args: string;
  width: number;
  height: number;
  fullscreen: boolean;
  created: number;
  last_played: number;
  replay_mod: boolean;
  performance_mods: boolean;
  version: string;
  icon: string;
  servers: PinnedServer[];
  playtime_secs: number;
  sessions: Session[];
};

export type PinnedServer = { name: string; address: string };
export type Session = { start: number; secs: number; server: string };
export type LogEntry = { profile: string; start: number; secs: number };

export type CrashFile = { path: string; name: string; profile: string; kind: "crash" | "jvm" | "log"; modified: number; size: number };

export type ImportSource = {
  launcher: string;
  name: string;
  dir: string;
  modified: number;
  servers: boolean;
  keybinds: number;
  packs: number;
  packs_bytes: number;
  version: string;
  loader: string;
  mods: number;
  mods_ok: boolean;
  shaders: number;
  worlds: number;
  worlds_bytes: number; from_zip: boolean;
};
export type ImportParts = { settings: boolean; keybinds: boolean; servers: boolean; packs: boolean; shaders: boolean; worlds: boolean; mods: boolean };
export type ImportProgress = { done: number; total: number; name: string };

export type Info = {
  version: string;
  mc_version: string;
  data_dir: string;
  total_ram: number;
  accounts: Account[];
  settings: Settings;
  profiles: Profile[];
  client: { client_version: string; client_file: string; fabric_api_version: string; fabric_api_file: string };
  running: boolean;
  /** every game running now (several can run at once) */
  games: GameInfo[];
  client_repo_set: boolean;
};

/** One running game. */
export type GameInfo = { id: number; pid: number; profile: string; profile_id: string; account: string; started: number };

/** A problem with a profile's mods, found before playing, with a one-click fix. */
export type ModProblem = { kind: "missing" | "duplicate" | "version" | "loader"; text: string; fix: "install" | "disable"; target: string; fix_label: string };

export type InstallResult = { profile: string; name: string; files: string[]; error: string };

export type StoragePart = { key: string; label: string; bytes: number; path: string };
export type StorageReport = {
  total: number;
  free: number;
  profiles: { id: string; name: string; icon: string; version: string; bytes: number; path: string; parts: StoragePart[]; worlds: { name: string; bytes: number; path: string }[] }[];
  shared: StoragePart[];
  cleanups: { key: string; label: string; detail: string; bytes: number; files: number }[];
};

export type Progress = { stage: string; done: number; total: number };
export type GameExit = { id: number; profile: string; left: number; code: number | null; crashed: boolean; killed: boolean; crash_report: string | null };
export type DeviceCode = { user_code: string; device_code: string; verification_uri: string; interval: number; expires_in: number };
export type NewsItem = { title: string; body: string; date: string; tag: string; url: string };
export type Friend = { uuid: string; name: string; username: string; online: boolean; activity: string; server: string; last_seen: number; level: number };
export type Social = { friends: Friend[]; requests: number; level: number; title: string; username: string; unread: number };
export type Kind = "mod" | "resourcepack" | "shader" | "modpack";
export type CarryMod = { file: string; name: string; icon: string; sha1: string; project: string; status: "ok" | "none" | "unknown"; version: string; enabled: boolean };
export type CarryPlan = { mods: CarryMod[]; packs: number; shaders: number; settings: boolean };

export type Installed = {
  file: string; id: string; name: string; version: string; description: string; authors: string; icon: string;
  enabled: boolean; size: number; sha1: string;
  /** an unzipped pack (a folder); problem says why Minecraft won't load it ("" = fine) */
  folder: boolean; problem: string;
};
export type Hit = { id: string; slug: string; title: string; description: string; icon: string; author: string; downloads: number; follows: number; categories: string[] };
export type SearchResult = { hits: Hit[]; total: number };
export type Update = { file: string; version: string; url: string; filename: string; sha1: string; size: number };

/** link: the comclient.xyz link it already has (made in the launcher or in game), while it still works */
export type Shot = { path: string; name: string; profile: string; profile_name: string; modified: number; size: number; link?: string | null };
export type Clip = Shot & { duration_ms: number; frames: number; fps: number; width: number; height: number };
export type Replay = Shot & { duration_ms: number; server: string; mc_version: string };

export type PackInfo = { kind: "mrpack" | "ccprofile"; name: string; version: string; minecraft: string; loader: string; mods: number; files: number; size: number; icon: string; problem: string };
export type ModrinthPack = { id: string; slug: string; title: string; description: string; icon: string; downloads: number; version: string; problem: string };
export type CosmeticItem = { id: string; name: string };
export type Catalog = { capes: CosmeticItem[]; wings: CosmeticItem[]; halos: CosmeticItem[]; hats: CosmeticItem[]; auras: CosmeticItem[]; trails: CosmeticItem[]; faces: CosmeticItem[]; backs: CosmeticItem[]; necks: CosmeticItem[]; overlays: CosmeticItem[]; orbits: CosmeticItem[]; followers: CosmeticItem[]; pets: CosmeticItem[]; nametags: CosmeticItem[]; icons: CosmeticItem[]; shields: CosmeticItem[] };
export type ShopKind = "cape" | "wings" | "halo" | "hat" | "aura" | "trail" | "face" | "back" | "neck" | "follower" | "overlay" | "orbit" | "pet" | "nametag" | "icon" | "shield";
/** only: "advent" = only from the advent calendar (can't be bought), "limited" = a limited drop. */
export type ShopItem = {
  kind: ShopKind; id: string; name: string; price: number; owned: boolean; full_price?: number; deal?: boolean; gift_from?: string;
  season?: { name?: string; start: number; end: number; only?: string } | null; only?: "advent" | "limited";
};
export type AdventReward = { kind: "points" | ShopKind; id?: string; amount?: number; name: string };
export type AdventDoor = { day: number; open: boolean; claimed: boolean; today: boolean; reward?: AdventReward };
export type Advent = { year: number; start: number; end: number; active: boolean; today: number; doors: AdventDoor[]; claimable: number };
export type LimitedDrop = { kind: ShopKind; id: string; name: string; price: number; start: number; end: number };
export type GiftFriend = { uuid: string; name: string; username: string; avatar: number; has: boolean };
export type Deal = { kind: ShopKind; id: string; name: string; price: number; full_price: number; off: number; ends: number };
export type CalendarDay = { day: number; points: number; claimed: boolean; today: boolean };
export type Calendar = { streak: number; best: number; claimed_today: boolean; today_reward: number; week: number; days: CalendarDay[]; next_at: number };
export type Quest = { id: string; text: string; have: number; need: number; unit: "time" | "count"; points: number; done: boolean };
export type Wallet = {
  quests?: { ends: number; tasks: Quest[] }; // this week's tasks; missing on an older server
  points: number;
  everything: boolean;
  today: number;
  today_cap: number;
  per_minutes: number;
  streak: number;
  streak_bonus_next: number;
  streak_claimed_today: boolean;
  invite_link: string;
  invited: number;
  invites_paid: number;
  invite_reward: number;
  invite_welcome: number;
  referred_by: { uuid: string; name: string } | null;
  can_claim_invite: boolean;
  history: { at: number; n: number; why: string }[];
  calendar?: Calendar;
  deal?: Deal;
  show_shop?: boolean;
  advent?: { active: boolean; today: number; claimable: number; start: number; end: number };
  limited?: LimitedDrop[];
};
export type Shop = { wallet: Wallet; items: ShopItem[] };
/** Same fields as the mod's config. auraColor -1 = rainbow. */
export type Outfit = { name: string; look: Look };
export type ShopSet = {
  id: string; name: string; items: { kind: ShopKind; id: string; name: string; owned: boolean }[];
  full_price: number; price: number; off: number; owned: boolean; why: string | null;
  colors?: { haloColor?: number; hatColor?: number; auraColor?: number };
};
export type Look = { cape: string; wings: string; halo: string; haloColor: number; hat: string; hatColor: number; aura: string; auraColor: number; pet: string; petLeft: boolean; nametag: string; icon: string; petName?: string; petColor?: number; plainTag?: boolean; shield?: string; trail?: string; face?: string; back?: string; neck?: string; follower?: string; overlay?: string; orbit?: string; faceX?: number; faceY?: number; faceFlip?: boolean; statusIcon?: string; statusText?: string; miniWear?: boolean };

export type OptimisePlan = {
  ram_total_mb: number; cpu: string; cores: number; gpu: string; gpu_kind: "dedicated" | "integrated" | "unknown";
  tier: "low" | "medium" | "high"; ram_mb: number; video: [string, string][];
};

/** /state on the Com Client server. */
export type ServerFriend = {
  uuid: string; name: string; username: string; online: boolean; activity: string | null; server: string | null;
  last_seen: number; level: number;
};
export type ServerState = {
  friends: ServerFriend[];
  incoming: { uuid: string; name: string; created: number }[];
  outgoing: { uuid: string; name: string; created: number }[];
};
export type ChatSummary = {
  uuid: string; name: string; username: string; unread: number; at: number; request: boolean;
  last: { text: string; at: number; mine: boolean } | null;
};
export type ChatMessage = { id: string; from: string; text: string; at: number; hidden?: boolean };
export type Chat = { uuid: string; name: string; username: string; friend: boolean; request: boolean; pending: boolean; declined: boolean; messages: ChatMessage[]; other_read: number };

export type Skin = { id: string; name: string; variant: "classic" | "slim"; data: string; active: boolean };
export type McCape = { id: string; name: string; data: string; active: boolean }; // an official Minecraft cape the account owns
export type CurrentSkin = { data: string; variant: "classic" | "slim"; name: string; cape?: string }; // cape: the account's own Minecraft cape ("" = none)

export const api = {
  info: () => invoke<Info>("get_info"),
  playLog: () => invoke<LogEntry[]>("play_log"),
  login: () => invoke<Account[]>("login_microsoft"),
  deviceStart: () => invoke<DeviceCode>("device_start"),
  devicePoll: (deviceCode: string) => invoke<Account[] | null>("device_poll", { deviceCode }),
  selectAccount: (uuid: string) => invoke<Account[]>("select_account", { uuid }),
  removeAccount: (uuid: string) => invoke<Account[]>("remove_account", { uuid }),
  saveSettings: (settings: Settings) => invoke<void>("save_settings", { settings }),
  saveProfile: (profile: Profile) => invoke<Profile[]>("save_profile", { profile }),
  deleteProfile: (id: string) => invoke<Profile[]>("delete_profile", { id }),
  launch: (server?: string, profile?: string, replay?: string) =>
    invoke<void>("launch", { server: server ?? null, profile: profile ?? null, replay: replay ?? null }),
  shots: () => invoke<Shot[]>("shots_list"),
  replays: () => invoke<Replay[]>("replays_list"),
  clips: () => invoke<Clip[]>("clips_list"),
  galleryDelete: (path: string) => invoke<void>("gallery_delete", { path }),
  shotCopy: (path: string) => invoke<void>("shot_copy", { path }),
  /** saves the screenshot editor's result next to the original; returns the new file */
  shotSaveEdit: (path: string, png: string) => invoke<string>("shot_save_edit", { path, png }),
  shotShare: (path: string) => invoke<void>("shot_share", { path }),
  shotLink: (path: string) => invoke<string>("shot_link", { path }),
  serverGet: <T,>(path: string) => invoke<T>("server_get", { path }),
  serverPost: <T,>(path: string, body?: unknown) => invoke<T>("server_post", { path, body: body ?? null }),
  catalog: () => invoke<Catalog>("cosmetics_catalog"),
  cosmeticTexture: (kind: "cape" | "wings", id: string) => invoke<string>("cosmetic_texture", { kind, id }),
  lookGet: () => invoke<Look>("cosmetics_get"),
  lookSave: (look: Look) => invoke<Look>("cosmetics_save", { look }),
  shop: () => invoke<Shop>("server_get", { path: "/shop" }),
  shopBuy: (kind: ShopKind, id: string) => invoke<{ ok: boolean; wallet: Wallet }>("server_post", { path: "/shop/buy", body: { kind, id } }),
  giftable: (kind: ShopKind, id: string) =>
    invoke<{ friends: GiftFriend[]; price: number; points: number }>("server_get", { path: `/shop/giftable?kind=${kind}&id=${encodeURIComponent(id)}` }),
  gift: (to: string, kind: ShopKind, id: string, note: string) => invoke<{ ok: boolean; wallet: Wallet }>("server_post", { path: "/shop/gift", body: { to, kind, id, note } }),
  advent: () => invoke<Advent>("server_get", { path: "/advent" }),
  outfits: () => invoke<{ outfits: Outfit[] }>("server_get", { path: "/outfits" }),
  outfitsSave: (outfits: Outfit[]) => invoke<{ ok: boolean; outfits: Outfit[] }>("server_post", { path: "/outfits", body: { outfits } }),
  sets: () => invoke<{ sets: ShopSet[]; wallet: Wallet }>("server_get", { path: "/shop/sets" }),
  setBuy: (id: string) => invoke<{ ok: boolean; wallet: Wallet }>("server_post", { path: "/shop/buy_set", body: { id } }),
  adventOpen: (day: number) => invoke<{ ok: boolean; got: AdventReward; advent: Advent; wallet: Wallet }>("server_post", { path: "/advent/open", body: { day } }),
  inviteClaim: (who: string) => invoke<{ ok: boolean; wallet: Wallet }>("server_post", { path: "/ref/claim", body: { who } }),
  modpackInstall: (project: string, title: string, icon: string) => invoke<string>("modpack_install", { project, title, icon }),
  openLogsWindow: () => invoke<void>("open_logs_window"),
  optimiseScan: () => invoke<OptimisePlan>("optimise_scan"),
  optimiseApply: (profile: string, video: boolean) => invoke<Profile[]>("optimise_apply", { profile, video }),
  iconNames: () => invoke<string[]>("icon_names"),
  icons: (names: string[]) => invoke<Record<string, string>>("icons", { names }),
  iconUpload: (file: string) => invoke<string>("icon_upload", { file }),
  profileDuplicate: (id: string) => invoke<Profile[]>("profile_duplicate", { id }),
  profileExport: (id: string, dest: string) => invoke<void>("profile_export", { id, dest }),
  profileImport: (file: string) => invoke<Profile[]>("profile_import", { file }),
  /** shares a profile as a short code (kept 30 days) */
  profileShare: (id: string) => invoke<{ code: string; url: string }>("profile_share", { id }),
  /** imports a profile someone shared with a code or a comclient.xyz/p/<code> link */
  profileImportCode: (code: string, allowMods = false) => invoke<Profile[]>("profile_import_code", { code, allowMods }),
  packInspect: (file: string) => invoke<PackInfo>("pack_inspect", { file }),
  modpackLookup: (input: string) => invoke<ModrinthPack>("modpack_lookup", { input }),
  modpackInstallFile: (file: string) => invoke<string>("modpack_install_file", { file }),
  prewarm: () => invoke<boolean>("prewarm"),
  /** stops one game, or every game without an id */
  kill: (id?: number) => invoke<void>("kill_game", { id: id ?? null }),
  createShortcut: (profile: string, png?: string) => invoke<string>("create_shortcut", { profile, png: png ?? null }),
  takeStartupPlay: () => invoke<string | null>("take_startup_play"),
  modsCheck: (profile?: string) => invoke<ModProblem[]>("mods_check", { profile: profile ?? null }),
  modsCheckFix: (profile: string | undefined, fix: string, target: string) => invoke<string>("mods_check_fix", { profile: profile ?? null, fix, target }),
  installTo: (project: string, kind: Kind, profiles: string[]) => invoke<InstallResult[]>("modrinth_install_to", { project, kind, profiles }),
  storageReport: () => invoke<StorageReport>("storage_report"),
  storageClean: (key: string) => invoke<number>("storage_clean", { key }),
  storageOpen: (path: string) => invoke<void>("storage_open", { path }),
  repair: () => invoke<number>("repair"),
  news: () => invoke<NewsItem[]>("news"),
  releaseNotes: (version: string) => invoke<string[]>("release_notes", { version }),
  social: () => invoke<Social>("social"),
  modsList: (kind: Kind) => invoke<Installed[]>("mods_list", { kind }),
  /** the mods of any profile, and switching one on or off there */
  profileMods: (id: string) => invoke<Installed[]>("profile_mods", { id }),
  profileModToggle: (id: string, file: string) => invoke<string>("profile_mod_toggle", { id, file }),
  modToggle: (kind: Kind, file: string) => invoke<string>("mod_toggle", { kind, file }),
  modDelete: (kind: Kind, file: string) => invoke<void>("mod_delete", { kind, file }),
  packFixNested: (kind: Kind, file: string) => invoke<void>("pack_fix_nested", { kind, file }),
  /** Modrinth project ids of what is installed (to mark search results) */
  carryPlan: (from: string, to: string) => invoke<CarryPlan>("carry_plan", { from, to }),
  carryApply: (from: string, to: string, projects: string[], packs: boolean, shaders: boolean, settings: boolean) =>
    invoke<string>("carry_apply", { from, to, projects, packs, shaders, settings }),
  modrinthInstalled: (kind: Kind) => invoke<string[]>("modrinth_installed", { kind }),
  modsUpdates: (kind: Kind) => invoke<Update[]>("mods_updates", { kind }),
  modUpdate: (kind: Kind, update: Update) => invoke<void>("mod_update", { kind, update }),
  search: (query: string, kind: Kind, sort: string, offset: number) =>
    invoke<SearchResult>("modrinth_search", { query, kind, sort, offset }),
  install: (project: string, kind: Kind) => invoke<string[]>("modrinth_install", { project, kind }),
  openFolder: (which: string) => invoke<void>("open_folder", { which }),
  openFile: (path: string) => invoke<void>("open_file", { path }),
  skins: () => invoke<Skin[]>("skins_list"),
  skinAdd: (file: string, name: string, variant: string) => invoke<void>("skin_add", { file, name, variant }),
  skinImport: (player: string) => invoke<void>("skin_import", { player }),
  skinUpdate: (id: string, name: string, variant: string) => invoke<void>("skin_update", { id, name, variant }),
  skinDelete: (id: string) => invoke<void>("skin_delete", { id }),
  skinApply: (id: string) => invoke<Account[]>("skin_apply", { id }),
  mcCapes: () => invoke<McCape[]>("capes_list"),
  /** "" takes the cape off */
  mcCapeApply: (id: string) => invoke<McCape[]>("cape_apply", { id }),
  skinCurrent: () => invoke<CurrentSkin>("skin_current"),
  crashes: () => invoke<CrashFile[]>("crash_list"),
  crashRead: (path: string) => invoke<string>("crash_read", { path }),
  importScan: () => invoke<ImportSource[]>("import_scan"),
  /** a folder someone picked or typed in (an instance, a .minecraft folder, or options.txt) as an import source */
  importFolder: (path: string) => invoke<ImportSource>("import_folder", { path }),
  importInstance: (source: string, name: string, parts: ImportParts) => invoke<{ id: string; notes: string[] }>("import_instance", { source, name, parts }),
  importApply: (source: string, profile: string, settings: boolean, keybinds: boolean, servers: boolean, packs: boolean) =>
    invoke<string>("import_apply", { source, profile, settings, keybinds, servers, packs }),
};

export const on = {
  progress: (f: (p: Progress) => void): Promise<UnlistenFn> => listen<Progress>("progress", (e) => f(e.payload)),
  log: (f: (line: string) => void): Promise<UnlistenFn> => listen<string>("game-log", (e) => f(e.payload)),
  started: (f: (g: GameInfo) => void): Promise<UnlistenFn> => listen<GameInfo>("game-started", (e) => f(e.payload)),
  /** a desktop shortcut asked to start this profile */
  shortcutPlay: (f: (profile: string) => void): Promise<UnlistenFn> => listen<string>("shortcut-play", (e) => f(e.payload)),
  exit: (f: (e: GameExit) => void): Promise<UnlistenFn> => listen<GameExit>("game-exit", (e) => f(e.payload)),
  modpackProgress: (f: (p: Progress) => void): Promise<UnlistenFn> => listen<Progress>("modpack-progress", (e) => f(e.payload)),
};

/** Errors from Rust come as plain strings. */
export function msg(e: unknown): string {
  if (typeof e === "string") return e;
  if (e instanceof Error) return e.message;
  return String(e);
}

export function fmtNum(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1) + "M";
  if (n >= 1_000) return (n / 1_000).toFixed(n >= 10_000 ? 0 : 1) + "k";
  return String(n);
}

export function fmtBytes(n: number): string {
  if (n >= 1 << 30) return (n / (1 << 30)).toFixed(1) + " GB";
  if (n >= 1 << 20) return (n / (1 << 20)).toFixed(1) + " MB";
  if (n >= 1 << 10) return Math.round(n / (1 << 10)) + " KB";
  return n + " B";
}

export function ago(unix: number): string {
  if (!unix) return "never";
  const s = Math.max(0, Date.now() / 1000 - unix);
  if (s < 60) return "just now";
  if (s < 3600) return Math.floor(s / 60) + " min ago";
  if (s < 86400) return Math.floor(s / 3600) + " h ago";
  return Math.floor(s / 86400) + " d ago";
}

/** 3725 -> "1 h 2 min" */
export function fmtTime(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  if (h >= 100) return `${h} h`;
  if (h) return `${h} h ${m} min`;
  if (m) return `${m} min`;
  return secs > 0 ? "< 1 min" : "0 min";
}
