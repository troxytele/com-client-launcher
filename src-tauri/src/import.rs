//! Other launchers' instances (Minecraft Launcher, Modrinth App, Prism, CurseForge, Lunar, NoRisk ...):
//! copy their settings, keybinds and server list into a profile, or bring a whole instance over as a new profile
//! (with its packs, shaders, worlds, and its mods when they are Fabric mods for the launcher's Minecraft version).

use serde::Serialize;
use std::collections::HashSet;
use std::path::{Path, PathBuf};

#[derive(Serialize, Clone, Debug)]
pub struct Source {
    /// "Minecraft Launcher", "Modrinth App", "Prism Launcher", "CurseForge", "Lunar Client", "NoRisk Client" ...
    pub launcher: String,
    pub name: String,
    /// The game folder (where options.txt is).
    pub dir: String,
    pub modified: i64,
    pub servers: bool,
    pub keybinds: usize,
    /// resource packs in its resourcepacks folder, and their size in bytes
    pub packs: usize,
    pub packs_bytes: u64,
    /// Minecraft version and mod loader when we can tell ("" when not)
    pub version: String,
    pub loader: String,
    pub mods: usize,
    /// its mods would run in Com Client (Fabric, a Minecraft version the launcher runs)
    pub mods_ok: bool,
    pub shaders: usize,
    pub worlds: usize,
    pub worlds_bytes: u64,
    /// unpacked from a zip somebody may have sent
    pub from_zip: bool,
}

/// Does `f` for every item on a few threads at once; the results stay in order. Reading folders and small files is mostly
/// waiting for Windows, so several at a time are a lot faster.
fn at_once<T: Sync, R: Send>(items: &[T], f: impl Fn(&T) -> R + Sync) -> Vec<R> {
    use std::sync::atomic::{AtomicUsize, Ordering};
    let next = AtomicUsize::new(0);
    let threads = workers().min(items.len());
    if threads < 2 {
        return items.iter().map(f).collect();
    }
    let mut all: Vec<(usize, R)> = std::thread::scope(|sc| {
        let hands: Vec<_> = (0..threads)
            .map(|_| {
                sc.spawn(|| {
                    let mut out = Vec::new();
                    loop {
                        let i = next.fetch_add(1, Ordering::Relaxed);
                        let Some(item) = items.get(i) else { return out };
                        out.push((i, f(item)));
                    }
                })
            })
            .collect();
        hands.into_iter().flat_map(|h| h.join().unwrap_or_else(|e| std::panic::resume_unwind(e))).collect()
    });
    all.sort_by_key(|(i, _)| *i);
    all.into_iter().map(|(_, r)| r).collect()
}

fn workers() -> usize {
    std::thread::available_parallelism().map(|n| n.get()).unwrap_or(4).clamp(4, 8)
}

fn count_dir(p: &Path, f: impl Fn(&Path) -> bool) -> usize {
    std::fs::read_dir(p).map(|rd| rd.flatten().filter(|e| f(&e.path())).count()).unwrap_or(0)
}

fn jars_in(dir: &Path) -> Vec<PathBuf> {
    std::fs::read_dir(dir)
        .map(|rd| rd.flatten().map(|e| e.path()).filter(|p| p.is_file() && p.extension().is_some_and(|x| x.eq_ignore_ascii_case("jar"))).collect())
        .unwrap_or_default()
}

/// The mod jars of an instance: its mods folder, and for NoRisk also the places NoRisk keeps them.
fn jars(dir: &Path) -> Vec<PathBuf> {
    let mut out = jars_in(&dir.join("mods"));
    if let Some((_, extra)) = norisk(dir) {
        for j in extra {
            if !out.iter().any(|o| o.file_name() == j.file_name()) {
                out.push(j);
            }
        }
    }
    out
}

/// NoRisk Client (V3) keeps a profile's mods outside its mods folder: one subfolder per Minecraft version
/// (mods/nrc-1.21.11-fabric), custom_mods, and the mods its launcher downloaded, in a shared meta/mod_cache that a list
/// in meta/runtime points to. Returns the Minecraft version picked (the one Com Client runs, if NoRisk has it) and
/// those jars, without NoRisk's own client mods (nrc-*). None when `dir` isn't a NoRisk profile.
fn norisk(dir: &Path) -> Option<(String, Vec<PathBuf>)> {
    let root = dir.ancestors().find(|a| a.join("meta").join("runtime").is_dir() && a.join("data").join("profiles").is_dir())?;
    // the Minecraft versions this profile folder has mods for
    let mut versions: Vec<String> = std::fs::read_dir(dir.join("mods"))
        .map(|rd| {
            rd.flatten()
                .filter_map(|e| {
                    let n = e.file_name().to_string_lossy().to_string();
                    n.strip_prefix("nrc-").and_then(|r| r.strip_suffix("-fabric")).map(String::from)
                })
                .collect()
        })
        .unwrap_or_default();
    // which NoRisk profiles use this folder, and their versions (from its profile list)
    let rel = dir.strip_prefix(root.join("data").join("profiles")).ok()?.to_string_lossy().replace('\\', "/");
    let listed: Vec<(String, String)> = std::fs::read_to_string(root.join("profiles.json.migrated"))
        .ok()
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| v.as_array().cloned())
        .unwrap_or_default()
        .iter()
        .filter(|p| p["path"].as_str().map(|x| x.replace('\\', "/")) == Some(rel.clone()))
        .filter_map(|p| Some((p["id"].as_str()?.to_string(), p["game_version"].as_str()?.to_string())))
        .collect();
    for (_, v) in &listed {
        if !versions.contains(v) {
            versions.push(v.clone());
        }
    }
    let supported = |v: &str| crate::config::supported(v);
    let version = if versions.iter().any(|v| v == crate::config::MC_VERSION) {
        crate::config::MC_VERSION.to_string()
    } else {
        versions.iter().find(|v| supported(v)).cloned().or_else(|| versions.first().cloned())?
    };
    let mut out = jars_in(&dir.join("mods").join(format!("nrc-{version}-fabric")));
    out.extend(jars_in(&dir.join("custom_mods")));
    // the downloaded ones: the newest launch list of a profile in this folder with that version
    let runtime = root.join("meta").join("runtime");
    let newest = listed
        .iter()
        .filter(|(_, v)| *v == version)
        .map(|(id, v)| runtime.join(format!("nrc_fabric_mods_{id}_{v}.txt")))
        .filter(|f| f.is_file())
        .max_by_key(|f| modified(f));
    if let Some(list) = newest {
        for line in std::fs::read_to_string(list).unwrap_or_default().lines() {
            let p = PathBuf::from(line.trim());
            if p.is_file() && p.extension().is_some_and(|x| x.eq_ignore_ascii_case("jar")) {
                out.push(p);
            }
        }
    }
    out.retain(|p| {
        let n = p.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
        !n.starts_with("nrc-") && !n.starts_with("norisk")
    });
    let mut seen = HashSet::new();
    out.retain(|p| seen.insert(p.file_name().map(|n| n.to_os_string())));
    Some((version, out))
}

/// A mod jar's fabric.mod.json (None for non-Fabric jars).
fn fabric_meta(jar: &Path) -> Option<serde_json::Value> {
    use std::io::Read;
    let mut z = zip::ZipArchive::new(std::io::BufReader::new(std::fs::File::open(jar).ok()?)).ok()?;
    let mut e = z.by_name("fabric.mod.json").ok()?;
    let mut t = String::new();
    e.read_to_string(&mut t).ok()?;
    serde_json::from_str(&t).ok()
}

/// Minecraft version and loader of an instance: from the launcher's own instance file when there is one, otherwise
/// guessed from its mods.
fn detect(dir: &Path) -> (String, String) {
    let read = |p: PathBuf| std::fs::read_to_string(p).ok().and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok());
    let parent = dir.parent().unwrap_or(dir).to_path_buf();
    // Prism / MultiMC: mmc-pack.json next to the .minecraft folder
    if let Some(v) = read(parent.join("mmc-pack.json")).filter(|v| v["components"].is_array()) {
        let comps = v["components"].as_array().cloned().unwrap_or_default();
        let ver = comps.iter().find(|c| c["uid"] == "net.minecraft").and_then(|c| c["version"].as_str()).unwrap_or_default();
        let loader = comps.iter().find_map(|c| match c["uid"].as_str()? {
            "net.fabricmc.fabric-loader" => Some("Fabric"),
            "org.quiltmc.quilt-loader" => Some("Quilt"),
            "net.minecraftforge" => Some("Forge"),
            "net.neoforged" => Some("NeoForge"),
            _ => None,
        });
        return (ver.to_string(), loader.unwrap_or("Vanilla").to_string());
    }
    // CurseForge: minecraftinstance.json in the instance folder
    if let Some(v) = read(dir.join("minecraftinstance.json")) {
        let ver = v["gameVersion"].as_str().unwrap_or_default().to_string();
        let name = v["baseModLoader"]["name"].as_str().unwrap_or_default().to_lowercase();
        let loader = if name.starts_with("fabric") { "Fabric" } else if name.starts_with("neoforge") { "NeoForge" } else if name.starts_with("forge") { "Forge" } else if name.starts_with("quilt") { "Quilt" } else { "Vanilla" };
        return (ver, loader.to_string());
    }
    // Modrinth App (older versions): profile.json in the profile folder
    if let Some(v) = read(dir.join("profile.json")) {
        let m = &v["metadata"];
        if let Some(ver) = m["game_version"].as_str() {
            let l = m["loader"].as_str().unwrap_or("vanilla");
            let loader = match l { "fabric" => "Fabric", "quilt" => "Quilt", "forge" => "Forge", "neoforge" => "NeoForge", _ => "Vanilla" };
            return (ver.to_string(), loader.to_string());
        }
    }
    // ATLauncher, GDLauncher and XMCL: instance.json in the instance folder or the one above
    for v in [read(dir.join("instance.json")), read(parent.join("instance.json"))].into_iter().flatten() {
        if let Some(found) = instance_json(&v) {
            return found;
        }
    }
    // NoRisk: the version folder its mods are in
    if let Some((v, _)) = norisk(dir) {
        return (v, "Fabric".into());
    }
    // otherwise: what the mods say
    let list = jars(dir);
    // the last time it ran, the game wrote down what it was
    let logged = from_log(dir);
    if list.is_empty() {
        return logged.unwrap_or_else(|| (old_options(dir), String::new()));
    }
    // a version the launcher runs, straight from the log: surer than guessing from the mods (and no need to open them
    // all: one Fabric mod is enough to know the log is right)
    if let Some((v, l)) = &logged {
        if crate::config::supported(v) && (l == "Fabric" || l == "Quilt") && list.iter().take(120).any(|j| fabric_meta(j).is_some()) {
            return (v.clone(), l.clone());
        }
    }
    let some = &list[..list.len().min(120)];
    let deps: Vec<serde_json::Value> = at_once(some, |j| fabric_meta(j).map(|m| m["depends"]["minecraft"].clone())).into_iter().flatten().collect();
    let fabric = deps.len();
    if fabric == 0 {
        return logged.filter(|(_, l)| l != "Fabric" && l != "Vanilla").unwrap_or((String::new(), "Not Fabric".into()));
    }
    // the Minecraft version (one the launcher runs) that most of the mods are made for
    let mut best = (0, String::new());
    for mc in std::iter::once(crate::config::MC_VERSION)
        .chain(crate::config::OTHER_VERSIONS.iter().copied())
        .chain(crate::config::LEGACY_VERSIONS.iter().copied()) {
        let fits = deps.iter().filter(|d| !d.is_null() && crate::modcheck::version_fits(d, mc)).count();
        if fits > best.0 {
            best = (fits, mc.to_string());
        }
    }
    (if best.0 * 2 >= fabric.min(10) && best.0 > 0 { best.1 } else { String::new() }, "Fabric".into())
}

/// Version and loader from an ATLauncher, GDLauncher or XMCL instance.json.
fn instance_json(v: &serde_json::Value) -> Option<(String, String)> {
    // GDLauncher
    let g = &v["game_configuration"]["version"];
    if let Some(ver) = g["release"].as_str() {
        let l = g["modloaders"].as_array().and_then(|a| a.first()).and_then(|m| m["type"].as_str()).unwrap_or("vanilla");
        return Some((ver.to_string(), loader_name(l).to_string()));
    }
    // XMCL
    if let Some(ver) = v["runtime"]["minecraft"].as_str() {
        let l = ["fabricLoader", "quiltLoader", "neoForged", "forge"].into_iter().find(|k| v["runtime"][*k].as_str().is_some_and(|x| !x.is_empty()));
        return Some((ver.to_string(), loader_name(l.unwrap_or("vanilla")).to_string()));
    }
    // ATLauncher
    if v["launcher"].is_object() {
        if let Some(ver) = v["id"].as_str() {
            return Some((ver.to_string(), loader_name(v["launcher"]["loaderVersion"]["type"].as_str().unwrap_or("vanilla")).to_string()));
        }
    }
    None
}

fn loader_name(l: &str) -> &'static str {
    let l = l.to_lowercase();
    if l.starts_with("fabric") {
        "Fabric"
    } else if l.starts_with("quilt") {
        "Quilt"
    } else if l.starts_with("neo") {
        "NeoForge"
    } else if l.starts_with("forge") {
        "Forge"
    } else {
        "Vanilla"
    }
}

/// "Loading Minecraft 1.21.11 with Fabric Loader 0.18.1" in the newest log of a game folder.
fn from_log(dir: &Path) -> Option<(String, String)> {
    use std::io::Read;
    let mut b = Vec::new();
    std::fs::File::open(dir.join("logs").join("latest.log")).ok()?.take(60_000).read_to_end(&mut b).ok()?;
    let t = String::from_utf8_lossy(&b);
    let word = |s: &str| s.split(|c: char| c.is_whitespace() || c == ',' || c == ']').next().unwrap_or_default().to_string();
    if let Some(i) = t.find("Loading Minecraft ") {
        let rest = &t[i + 18..];
        let line = rest.lines().next().unwrap_or_default();
        if let Some(w) = line.find(" with ") {
            return Some((word(rest), loader_name(&line[w + 6..]).to_string()));
        }
    }
    for (key, loader) in [("--fml.neoForgeVersion", "NeoForge"), ("--fml.mcVersion", "Forge")] {
        if t.contains(key) {
            let i = t.find("--fml.mcVersion")?;
            return Some((word(t[i + 15..].trim_start_matches([',', ' '])), loader.to_string()));
        }
    }
    None
}

/// "1.8.9" when the keybinds are the numbers old Minecraft versions wrote, else "".
fn old_options(dir: &Path) -> String {
    let t = std::fs::read_to_string(dir.join("options.txt")).unwrap_or_default();
    if old_keys(&t) { "1.8.9".into() } else { String::new() }
}

/// Keybinds are numbers in this options.txt (1.12 and older) instead of names like key.keyboard.w.
fn old_keys(options: &str) -> bool {
    options.lines().filter_map(|l| l.strip_prefix("key_")).filter_map(|l| l.split_once(':')).any(|(_, v)| v.trim().parse::<i32>().is_ok())
}

/// Keyboard and mouse: the number old versions write and the name new ones do.
const KEYS: &[(i32, &str)] = &[
    (0, "unknown"), (1, "escape"), (2, "1"), (3, "2"), (4, "3"), (5, "4"), (6, "5"), (7, "6"), (8, "7"), (9, "8"), (10, "9"), (11, "0"),
    (12, "minus"), (13, "equal"), (14, "backspace"), (15, "tab"), (16, "q"), (17, "w"), (18, "e"), (19, "r"), (20, "t"), (21, "y"), (22, "u"),
    (23, "i"), (24, "o"), (25, "p"), (26, "left.bracket"), (27, "right.bracket"), (28, "enter"), (29, "left.control"), (30, "a"), (31, "s"),
    (32, "d"), (33, "f"), (34, "g"), (35, "h"), (36, "j"), (37, "k"), (38, "l"), (39, "semicolon"), (40, "apostrophe"), (41, "grave.accent"),
    (42, "left.shift"), (43, "backslash"), (44, "z"), (45, "x"), (46, "c"), (47, "v"), (48, "b"), (49, "n"), (50, "m"), (51, "comma"),
    (52, "period"), (53, "slash"), (54, "right.shift"), (55, "keypad.multiply"), (56, "left.alt"), (57, "space"), (58, "caps.lock"),
    (59, "f1"), (60, "f2"), (61, "f3"), (62, "f4"), (63, "f5"), (64, "f6"), (65, "f7"), (66, "f8"), (67, "f9"), (68, "f10"), (69, "num.lock"),
    (70, "scroll.lock"), (71, "keypad.7"), (72, "keypad.8"), (73, "keypad.9"), (74, "keypad.subtract"), (75, "keypad.4"), (76, "keypad.5"),
    (77, "keypad.6"), (78, "keypad.add"), (79, "keypad.1"), (80, "keypad.2"), (81, "keypad.3"), (82, "keypad.0"), (83, "keypad.decimal"),
    (87, "f11"), (88, "f12"), (156, "keypad.enter"), (157, "right.control"), (181, "keypad.divide"), (184, "right.alt"), (199, "home"),
    (200, "up"), (201, "page.up"), (203, "left"), (205, "right"), (207, "end"), (208, "down"), (209, "page.down"), (210, "insert"), (211, "delete")];

/// A keybind's value in the other notation (None when that one has no such key).
fn key_for(value: &str, old: bool) -> Option<String> {
    let v = value.trim();
    if let Ok(n) = v.parse::<i32>() {
        if old {
            return Some(v.to_string());
        }
        return match n {
            -100 => Some("key.mouse.left".into()),
            -99 => Some("key.mouse.right".into()),
            -98 => Some("key.mouse.middle".into()),
            -97..=-80 => Some(format!("key.mouse.{}", n + 101)),
            _ => KEYS.iter().find(|(k, _)| *k == n).map(|(_, name)| format!("key.keyboard.{name}")),
        };
    }
    if !old {
        return Some(v.to_string());
    }
    // mods add ":modifier" behind the key
    let name = v.split(':').next().unwrap_or(v);
    if let Some(m) = name.strip_prefix("key.mouse.") {
        return match m {
            "left" => Some("-100".into()),
            "right" => Some("-99".into()),
            "middle" => Some("-98".into()),
            n => n.parse::<i32>().ok().map(|n| (n - 101).to_string()),
        };
    }
    let k = name.strip_prefix("key.keyboard.")?;
    KEYS.iter().find(|(_, n)| *n == k).map(|(c, _)| c.to_string())
}

/// Settings that mean the same in old (1.12 and older) and new versions; the others would be misread.
fn same_in_both(key: &str) -> bool {
    matches!(key, "invertYMouse" | "mouseSensitivity" | "fov" | "gamma" | "renderDistance" | "guiScale" | "bobView" | "maxFps" | "fullscreen"
        | "enableVsync" | "chatOpacity" | "chatScale" | "chatWidth" | "chatHeightFocused" | "chatHeightUnfocused" | "chatColors" | "chatLinks"
        | "chatLinksPrompt" | "advancedItemTooltips" | "pauseOnLostFocus" | "touchscreen" | "reducedDebugInfo")
        || key.starts_with("soundCategory_") || key.starts_with("modelPart_")
}

/// Size of a file or a whole folder.
fn size_of(p: &Path) -> u64 {
    let mut n = 0;
    walk(p, Path::new(""), 0, &mut |_, _, size| n += size.unwrap_or(0), &mut |_| {});
    n
}

/// Every file (its size) and folder (size None, before what's in it) in `p`, with the path below `p`; `bad` gets the
/// folders that can't be read. The sizes come with the folder listing, so the files themselves aren't touched. Folders
/// linked into themselves (junctions) end at some depth instead of going round forever.
fn walk(p: &Path, rel: &Path, depth: usize, each: &mut dyn FnMut(&Path, &Path, Option<u64>), bad: &mut dyn FnMut(&Path)) {
    match std::fs::metadata(p) {
        Ok(m) if m.is_dir() => walk_dir(p, rel, depth, each, bad),
        Ok(m) => each(p, rel, Some(m.len())),
        Err(_) => bad(p),
    }
}

fn walk_dir(p: &Path, rel: &Path, depth: usize, each: &mut dyn FnMut(&Path, &Path, Option<u64>), bad: &mut dyn FnMut(&Path)) {
    if depth > MAX_DEPTH {
        return;
    }
    each(p, rel, None);
    let Ok(rd) = std::fs::read_dir(p) else { return bad(p) };
    for e in rd.flatten() {
        let (path, below) = (e.path(), rel.join(e.file_name()));
        match e.metadata() {
            Ok(m) if m.is_dir() => walk_dir(&path, &below, depth + 1, each, bad),
            Ok(m) if m.is_file() => each(&path, &below, Some(m.len())),
            _ => walk(&path, &below, depth + 1, each, bad), // a link: what it points to
        }
    }
}

const MAX_DEPTH: usize = 24;

/// The packs (zip files and unpacked folders) in a game folder.
fn packs_in(dir: &Path) -> Vec<PathBuf> {
    std::fs::read_dir(dir.join("resourcepacks"))
        .map(|rd| {
            rd.flatten()
                .map(|e| e.path())
                .filter(|p| p.is_dir() || p.extension().is_some_and(|x| x.eq_ignore_ascii_case("zip")))
                .collect()
        })
        .unwrap_or_default()
}

fn home() -> PathBuf {
    std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME")).map(PathBuf::from).unwrap_or_default()
}

fn appdata() -> PathBuf {
    std::env::var_os("APPDATA").map(PathBuf::from).unwrap_or_else(|| home().join(".config"))
}

fn modified(p: &Path) -> i64 {
    std::fs::metadata(p)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

/// A folder that is a game folder even before Minecraft wrote its options.txt (an instance that was never started
/// yet, or a launcher that keeps its settings elsewhere): it has mods, worlds or packs, or its launcher's instance file.
fn looks_like_game_dir(d: &Path) -> bool {
    d.join("options.txt").is_file()
        || d.join("mods").is_dir()
        || d.join("saves").is_dir()
        || d.join("resourcepacks").is_dir()
        || d.join("minecraftinstance.json").is_file()
        || d.join("profile.json").is_file()
        || d.parent().is_some_and(|p| p.join("mmc-pack.json").is_file())
}

/// Every folder below `root` (up to `depth` levels) that has an options.txt (or, with `loose`, that looks like an
/// instance: launchers that keep one folder per instance, where a new one has no options.txt yet).
fn find(root: &Path, depth: usize, loose: bool, out: &mut Vec<PathBuf>) {
    if !root.is_dir() || out.len() > 120 {
        return;
    }
    if root.join("options.txt").is_file() || (loose && looks_like_game_dir(root)) {
        out.push(root.to_path_buf());
        if loose {
            return; // an instance's own subfolders are not instances
        }
    }
    if depth == 0 {
        return;
    }
    if let Ok(rd) = std::fs::read_dir(root) {
        for e in rd.flatten() {
            let p = e.path();
            let n = e.file_name().to_string_lossy().to_lowercase();
            // big folders that never hold an instance (a link counts as what it points to)
            let folder = e.file_type().map(|t| t.is_dir() || (t.is_symlink() && p.is_dir())).unwrap_or(false);
            if folder && !matches!(n.as_str(), "mods" | "saves" | "assets" | "libraries" | "versions" | "logs" | "crash-reports"
                | "resourcepacks" | "shaderpacks" | "screenshots" | "cache" | "natives" | "jre" | "java" | "runtime")
            {
                find(&p, depth - 1, loose, out);
            }
        }
    }
}

/// The game folder inside a folder someone picked: the folder itself, or its ".minecraft" / "minecraft" folder
/// (Prism, MultiMC and the Minecraft Launcher's installs keep it one level down).
pub fn game_dir_of(dir: &Path) -> Option<PathBuf> {
    for d in [dir.join(".minecraft"), dir.join("minecraft"), dir.to_path_buf()] {
        if d.is_dir() && looks_like_game_dir(&d) {
            return Some(d);
        }
    }
    None
}

/// Which launcher a folder belongs to, from where it is (for a folder someone picked).
fn launcher_of(dir: &Path) -> &'static str {
    let s = dir.to_string_lossy().to_lowercase().replace('\\', "/");
    if dir.parent().is_some_and(|p| p.join("mmc-pack.json").is_file()) || s.contains("prismlauncher") {
        "Prism Launcher"
    } else if dir.join("minecraftinstance.json").is_file() || s.contains("curseforge") {
        "CurseForge"
    } else if s.contains("modrinth") {
        "Modrinth App"
    } else if s.contains("lunarclient") {
        "Lunar Client"
    } else if s.contains("multimc") {
        "MultiMC"
    } else if s.contains("atlauncher") {
        "ATLauncher"
    } else if s.contains("gdlauncher") {
        "GDLauncher"
    } else if s.contains("technic") {
        "Technic"
    } else if s.contains("feather") {
        "Feather"
    } else if s.contains("norisk") {
        "NoRisk Client"
    } else if dir.join("launcher_profiles.json").is_file() {
        "Minecraft Launcher"
    } else {
        "Folder"
    }
}

/// What's in one game folder.
fn source_for(launcher: &str, d: &Path) -> Source {
    let opts = d.join("options.txt");
    let text = std::fs::read_to_string(&opts).unwrap_or_default();
    // instance name: the folder above ".minecraft"/"minecraft", else the folder itself
    let named = if matches!(d.file_name().and_then(|n| n.to_str()), Some(".minecraft") | Some("minecraft")) && launcher != "Minecraft Launcher" {
        d.parent().unwrap_or(d)
    } else {
        d
    };
    let packs = packs_in(d);
    let (version, loader) = detect(d);
    let mods = jars(d).len();
    let saves = d.join("saves");
    let worlds = count_dir(&saves, |p| p.join("level.dat").is_file());
    Source {
        mods_ok: mods > 0 && (loader == "Fabric" || loader == "Quilt") && crate::config::supported(&version),
        version,
        loader,
        mods,
        shaders: count_dir(&d.join("shaderpacks"), |p| p.is_dir() || p.extension().is_some_and(|x| x.eq_ignore_ascii_case("zip"))),
        worlds,
        worlds_bytes: if worlds > 0 { size_of(&saves) } else { 0 },
        packs: packs.len(),
        packs_bytes: at_once(&packs, |p| size_of(p)).into_iter().sum(),
        from_zip: false,
        launcher: launcher.to_string(),
        name: named.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| launcher.to_string()),
        dir: d.to_string_lossy().to_string(),
        modified: if opts.is_file() { modified(&opts) } else { modified(d) },
        servers: d.join("servers.dat").is_file(),
        keybinds: text.lines().filter(|l| l.starts_with("key_")).count(),
    }
}

/// A folder someone picked or typed in: its game folder, as an import source.
pub fn source_from_folder(dir: &Path) -> anyhow::Result<Source> {
    let dir = PathBuf::from(dir.to_string_lossy().trim().trim_matches('"'));
    if dir.is_file() {
        // options.txt (or any file in the game folder) picked instead of the folder
        if let Some(p) = dir.parent() {
            return source_from_folder(p);
        }
    }
    if !dir.is_dir() {
        anyhow::bail!("Can't find the folder {}", dir.display());
    }
    if std::fs::read_dir(&dir).is_err() {
        anyhow::bail!("Windows doesn't let the launcher read {} (it may be open in another program, or need admin rights). Close that launcher and try again.", dir.display());
    }
    let d = game_dir_of(&dir).ok_or_else(|| anyhow::anyhow!("No Minecraft game folder in {} (no options.txt, mods, saves or resource packs).", dir.display()))?;
    Ok(source_for(launcher_of(&d), &d))
}

/// Game folders the Minecraft Launcher's installations use when they're set to their own folder.
fn launcher_install_dirs(mc: &Path) -> Vec<PathBuf> {
    let Ok(t) = std::fs::read_to_string(mc.join("launcher_profiles.json")) else { return vec![] };
    let Ok(v) = serde_json::from_str::<serde_json::Value>(&t) else { return vec![] };
    v["profiles"]
        .as_object()
        .map(|o| o.values().filter_map(|p| p["gameDir"].as_str()).map(PathBuf::from).filter(|p| p.is_dir()).collect())
        .unwrap_or_default()
}

/// Prism / PolyMC keep instances where their settings say (InstanceDir), relative to their data folder.
fn instance_dir_from_cfg(data: &Path, cfg: &str) -> Option<PathBuf> {
    let t = std::fs::read_to_string(data.join(cfg)).ok()?;
    let v = t.lines().find_map(|l| l.strip_prefix("InstanceDir="))?.trim();
    if v.is_empty() {
        return None;
    }
    let p = PathBuf::from(v);
    Some(if p.is_absolute() { p } else { data.join(p) })
}

/// The other drives of this PC (D:, E: ...).
fn drives() -> Vec<PathBuf> {
    if cfg!(windows) {
        // a network drive that isn't there makes Windows wait for many seconds: all are asked at once, and one that
        // doesn't answer quickly is left out
        let (tx, rx) = std::sync::mpsc::channel();
        for c in 'C'..='Z' {
            let tx = tx.clone();
            std::thread::spawn(move || {
                let d = PathBuf::from(format!("{c}:\\"));
                let there = d.is_dir();
                let _ = tx.send(there.then_some(d));
            });
        }
        drop(tx);
        let until = std::time::Instant::now() + std::time::Duration::from_millis(1500);
        let mut out = Vec::new();
        while let Ok(d) = rx.recv_timeout(until.saturating_duration_since(std::time::Instant::now())) {
            out.extend(d);
        }
        out.sort();
        out
    } else {
        vec![]
    }
}

/// Where the CurseForge app keeps its instances when that was changed in its settings.
fn curseforge_root(appdata: &Path) -> Option<PathBuf> {
    let t = std::fs::read_to_string(appdata.join("CurseForge").join("storage.json")).ok()?;
    let v: serde_json::Value = serde_json::from_str(&t).ok()?;
    // the settings are JSON inside a JSON string
    let inner: serde_json::Value = match &v["minecraft-settings"] {
        serde_json::Value::String(s) => serde_json::from_str(s).ok()?,
        o => o.clone(),
    };
    inner["minecraftRoot"].as_str().map(PathBuf::from).filter(|p| p.is_dir())
}

const MAX_UNPACKED: u64 = 40_000_000_000;

/// An exported instance (a .zip from Prism, MultiMC or ATLauncher, or just a zipped game folder): unpacked, ready to import.
pub fn source_from_zip(file: &Path, cache: &Path) -> anyhow::Result<Source> {
    let z = zip::ZipArchive::new(std::io::BufReader::new(std::fs::File::open(file)?)).map_err(|_| anyhow::anyhow!("That zip file can't be opened"))?;
    let marks = |n: &str| n.ends_with("mmc-pack.json") || n.ends_with("options.txt") || n.ends_with("instance.json") || n.contains("mods/") || n.contains("saves/");
    if !z.file_names().any(marks) {
        anyhow::bail!("There's no Minecraft instance in that zip");
    }
    let name = file.file_stem().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "Imported".into());
    let _ = std::fs::remove_dir_all(cache); // the last one
    let out = cache.join(crate::store::folder_name(&name));
    std::fs::create_dir_all(&out)?;
    let all: Vec<usize> = (0..z.len()).collect();
    drop(z);
    let size = std::sync::atomic::AtomicU64::new(0);
    let parts: Vec<&[usize]> = all.chunks(all.len().div_ceil(workers() * 4).max(1)).collect();
    let results = at_once(&parts, |part| unpack(file, &out, part, &size));
    if let Some(e) = results.into_iter().find_map(|r| r.err()) {
        let _ = std::fs::remove_dir_all(cache);
        return Err(e);
    }
    // the instance may be a folder inside the zip
    let mut at = out.clone();
    for _ in 0..3 {
        if let Some(d) = game_dir_of(&at) {
            return Ok(Source { from_zip: true, ..source_for(launcher_of(&d), &d) });
        }
        let Some(next) = std::fs::read_dir(&at)?.flatten().map(|e| e.path()).find(|p| p.is_dir()) else { break };
        at = next;
    }
    anyhow::bail!("There's no Minecraft instance in that zip")
}

/// Unpacks some of a zip's files (each thread reads the zip on its own).
fn unpack(file: &Path, out: &Path, which: &[usize], size: &std::sync::atomic::AtomicU64) -> anyhow::Result<()> {
    use std::io::{Read, Write};
    use std::sync::atomic::Ordering;
    let mut z = zip::ZipArchive::new(std::io::BufReader::new(std::fs::File::open(file)?))?;
    let mut buf = vec![0u8; 1 << 18];
    for &i in which {
        let mut e = z.by_index(i)?;
        let Some(rel) = e.enclosed_name() else { continue }; // never outside the folder
        let to = out.join(&rel);
        if e.is_dir() {
            std::fs::create_dir_all(&to)?;
            continue;
        }
        if let Some(p) = to.parent() {
            std::fs::create_dir_all(p)?;
        }
        // someone else's sign-ins never come along
        if crate::profiles::has_logins(&rel.to_string_lossy()) {
            continue;
        }
        let mut w = std::fs::File::create(&to).map_err(|x| no_space(&x, &to))?;
        loop {
            let n = e.read(&mut buf).map_err(|x| no_space(&x, &to))?;
            if n == 0 {
                break;
            }
            // counted while unpacking: the size written in the zip can be a lie
            if size.fetch_add(n as u64, Ordering::Relaxed) + n as u64 > MAX_UNPACKED {
                anyhow::bail!("That zip is too big");
            }
            w.write_all(&buf[..n]).map_err(|x| no_space(&x, &to))?;
        }
    }
    Ok(())
}

pub fn scan(own_root: &Path) -> Vec<Source> {
    let ad = appdata();
    let h = home();
    let local = std::env::var_os("LOCALAPPDATA").map(PathBuf::from).unwrap_or_else(|| h.join("AppData").join("Local"));
    let docs = h.join("Documents");
    let onedrive_docs = std::env::var_os("OneDrive").map(|o| PathBuf::from(o).join("Documents"));
    // (launcher, folder, how deep to look, loose = one folder per instance, which may not have an options.txt yet)
    let mut roots: Vec<(&str, PathBuf, usize, bool)> = vec![
        ("Minecraft Launcher", ad.join(".minecraft"), 0, false),
        ("Minecraft Launcher", local.join("Packages").join("Microsoft.4297127D64EC6_8wekyb3d8bbwe").join("LocalCache").join("Roaming").join(".minecraft"), 0, false),
        ("Modrinth App", ad.join("ModrinthApp").join("profiles"), 1, true),
        ("Modrinth App", ad.join("com.modrinth.theseus").join("profiles"), 1, true),
        ("Prism Launcher", ad.join("PrismLauncher").join("instances"), 2, true),
        ("PolyMC", ad.join("PolyMC").join("instances"), 2, true),
        ("MultiMC", h.join("MultiMC").join("instances"), 2, true),
        ("CurseForge", h.join("curseforge").join("minecraft").join("Instances"), 1, true),
        ("CurseForge", docs.join("Curseforge").join("Minecraft").join("Instances"), 1, true),
        ("CurseForge", docs.join("Twitch").join("Minecraft").join("Instances"), 1, true),
        ("Lunar Client", h.join(".lunarclient"), 4, false),
        ("NoRisk Client", ad.join("norisk"), 5, false),
        ("Feather", ad.join(".feather"), 4, false),
        ("Badlion", ad.join("Badlion Client"), 3, false),
        ("ATLauncher", ad.join("ATLauncher").join("instances"), 1, true),
        ("GDLauncher", ad.join("gdlauncher_carbon").join("data").join("instances"), 3, true),
        ("GDLauncher", ad.join("gdlauncher_next").join("instances"), 1, true),
        ("Technic", ad.join(".technic").join("modpacks"), 1, true),
        ("LabyMod", ad.join(".minecraft").join("labymod-neo"), 3, false),
    ];
    roots.push(("XMCL", h.join(".minecraftx").join("instances"), 1, true));
    roots.push(("XMCL", ad.join("xmcl").join("instances"), 1, true));
    roots.push(("Prism Launcher", local.join("Programs").join("PrismLauncher").join("instances"), 2, true));
    roots.push(("Prism Launcher", h.join("scoop").join("persist").join("prismlauncher").join("instances"), 2, true));
    roots.push(("MultiMC", h.join("scoop").join("persist").join("multimc").join("instances"), 2, true));
    roots.push(("Technic", ad.join(".technic").join("modpacks"), 2, true));
    if let Some(root) = curseforge_root(&ad) {
        roots.push(("CurseForge", root.join("Instances"), 1, true));
    }
    // launchers people put on another drive, or run from a folder of their own
    for drive in drives() {
        for base in [drive.clone(), drive.join("Games"), drive.join("Minecraft"), drive.join("Launcher"), h.join("Desktop"), h.join("Downloads"), docs.clone()] {
            for (launcher, sub, depth) in [
                ("CurseForge", "curseforge/minecraft/Instances", 1), ("CurseForge", "CurseForge/Instances", 1), ("Prism Launcher", "PrismLauncher/instances", 2),
                ("Prism Launcher", "Prism Launcher/instances", 2), ("MultiMC", "MultiMC/instances", 2), ("ATLauncher", "ATLauncher/instances", 1),
                ("Modrinth App", "ModrinthApp/profiles", 1), ("Modrinth App", "Modrinth/profiles", 1)] {
                roots.push((launcher, base.join(sub), depth, true));
            }
            roots.push(("Minecraft Launcher", base.join(".minecraft"), 0, false));
        }
    }
    if let Some(od) = onedrive_docs {
        roots.push(("CurseForge", od.join("Curseforge").join("Minecraft").join("Instances"), 1, true));
    }
    // Prism / PolyMC with their instances moved somewhere else
    for (name, data, cfg) in [("Prism Launcher", ad.join("PrismLauncher"), "prismlauncher.cfg"), ("PolyMC", ad.join("PolyMC"), "polymc.cfg")] {
        if let Some(dir) = instance_dir_from_cfg(&data, cfg) {
            roots.push((name, dir, 2, true));
        }
    }
    // Minecraft Launcher installations with their own game folder
    for d in launcher_install_dirs(&ad.join(".minecraft")) {
        roots.push(("Minecraft Launcher", d, 0, true));
    }
    // the same place listed twice (the Desktop once per drive) is searched once
    let mut twice = HashSet::new();
    roots.retain(|(l, p, depth, _)| twice.insert((*l, p.clone(), *depth)));
    let found = at_once(&roots, |(_, root, depth, loose)| {
        let mut dirs = Vec::new();
        find(root, *depth, *loose, &mut dirs);
        dirs
    });
    let mut seen = HashSet::new();
    let mut picked: Vec<(&str, PathBuf)> = Vec::new();
    for ((launcher, _, _, loose), dirs) in roots.into_iter().zip(found) {
        for d in dirs {
            // the same folder spelled differently (case, a link) only once
            let key = std::fs::canonicalize(&d).unwrap_or_else(|_| d.clone()).to_string_lossy().to_lowercase();
            if d.starts_with(own_root) || !seen.insert(key) {
                continue;
            }
            // Prism / MultiMC: the instance folder itself holds ".minecraft"; use that
            let d = if loose { game_dir_of(&d).unwrap_or(d) } else { d };
            picked.push((launcher, d));
        }
    }
    let mut out = at_once(&picked, |(launcher, d)| source_for(launcher, d));
    out.sort_by(|a, b| b.modified.cmp(&a.modified));
    out
}

/// Settings that point at things only the other instance has: never copied.
fn skip(key: &str) -> bool {
    matches!(key, "version" | "resourcePacks" | "incompatibleResourcePacks" | "lastServer" | "tutorialStep" | "joinedFirstServer"
        | "skipMultiplayerWarning" | "onboardAccessibility")
}

/// Copies files and folders (from, to, what it is) on a few threads at once and reports the bytes for the progress bar.
/// A file that can't be read (open in the other game, only in the cloud, no rights) is in the returned list and the rest
/// goes on; a full disk stops it.
fn copy_all(todo: &[(PathBuf, PathBuf, String)], progress: &dyn Fn(u64, u64, &str)) -> anyhow::Result<Vec<String>> {
    use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
    use std::sync::Mutex;
    let label = |p: &Path| p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    // one look through all folders: what there is, how big it is, and the folders made on the other side
    let mut files: Vec<(PathBuf, PathBuf, usize)> = Vec::new();
    let mut unread = Vec::new();
    let mut total = 0u64;
    let mut stop: Option<anyhow::Error> = None;
    for (i, (from, to, _)) in todo.iter().enumerate() {
        if let Some(parent) = to.parent() {
            std::fs::create_dir_all(parent).map_err(|e| no_space(&e, parent))?;
        }
        walk(from, Path::new(""), 0, &mut |p, rel, size| {
            let there = if rel.as_os_str().is_empty() { to.clone() } else { to.join(rel) };
            match size {
                None => {
                    if stop.is_none() {
                        stop = std::fs::create_dir_all(&there).err().map(|e| no_space(&e, &there));
                    }
                }
                // a running game holds this one, and a copied world makes its own
                Some(_) if p.file_name().is_some_and(|n| n == "session.lock") => {}
                Some(n) => {
                    total += n;
                    files.push((p.to_path_buf(), there, i));
                }
            }
        }, &mut |p| unread.push(label(p)));
        if let Some(e) = stop.take() {
            return Err(e);
        }
    }
    let total = total.max(1);
    let (next, done, running) = (AtomicUsize::new(0), AtomicU64::new(0), AtomicUsize::new(0));
    let halt = AtomicBool::new(false);
    let (failed, error) = (Mutex::new(unread), Mutex::new(None::<anyhow::Error>));
    let threads = workers().min(files.len());
    running.store(threads, Ordering::SeqCst);
    /// Counts a thread as finished however it ends, so the waiting loop below always ends too.
    struct Leaves<'a>(&'a AtomicUsize, std::thread::Thread);
    impl Drop for Leaves<'_> {
        fn drop(&mut self) {
            self.0.fetch_sub(1, Ordering::SeqCst);
            self.1.unpark();
        }
    }
    let me = std::thread::current();
    std::thread::scope(|sc| {
        for _ in 0..threads {
            let me = me.clone();
            let (next, done, running, halt, failed, error, files) = (&next, &done, &running, &halt, &failed, &error, &files);
            sc.spawn(move || {
                let _leaves = Leaves(running, me);
                let mut buf = vec![0u8; 1 << 20];
                while !halt.load(Ordering::Relaxed) {
                    let Some((from, to, _)) = files.get(next.fetch_add(1, Ordering::Relaxed)) else { return };
                    match copy_file(from, to, &mut buf, done, halt) {
                        Ok(true) => {}
                        Ok(false) => failed.lock().unwrap().push(label(from)),
                        Err(e) => {
                            halt.store(true, Ordering::Relaxed);
                            error.lock().unwrap().get_or_insert(e);
                        }
                    }
                }
            });
        }
        while running.load(Ordering::SeqCst) > 0 {
            std::thread::park_timeout(std::time::Duration::from_millis(60));
            let at = next.load(Ordering::Relaxed).min(files.len().saturating_sub(1));
            // a file that grew since: never more than all of it, and "all" is only said at the end
            progress(done.load(Ordering::Relaxed).min(total - 1), total, files.get(at).map(|f| todo[f.2].2.as_str()).unwrap_or_default());
        }
    });
    if let Some(e) = error.into_inner().unwrap() {
        return Err(e);
    }
    progress(total, total, "");
    Ok(failed.into_inner().unwrap())
}

/// Ok(false): this file couldn't be read. An error: it couldn't be written (the drive is full).
fn copy_file(from: &Path, to: &Path, buf: &mut [u8], done: &std::sync::atomic::AtomicU64, halt: &std::sync::atomic::AtomicBool) -> anyhow::Result<bool> {
    use std::io::{Read, Write};
    use std::sync::atomic::Ordering;
    let Ok(mut r) = std::fs::File::open(from) else { return Ok(false) };
    let mut w = std::fs::File::create(to).map_err(|e| no_space(&e, to))?;
    loop {
        let n = match r.read(buf) {
            Ok(n) => n,
            Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
            Err(_) => {
                drop(w);
                let _ = std::fs::remove_file(to);
                return Ok(false);
            }
        };
        if n == 0 || halt.load(Ordering::Relaxed) {
            return Ok(true);
        }
        w.write_all(&buf[..n]).map_err(|e| no_space(&e, to))?;
        done.fetch_add(n as u64, Ordering::Relaxed);
    }
}

fn no_space(e: &std::io::Error, to: &Path) -> anyhow::Error {
    if matches!(e.raw_os_error(), Some(112) | Some(39) | Some(28)) {
        anyhow::anyhow!("There isn't enough free space on the drive for this import.")
    } else {
        anyhow::anyhow!("Can't write {}: {e}", to.display())
    }
}

/// "3 files couldn't be copied (a.zip, b.png)", or nothing.
fn failed_note(failed: &[String]) -> Option<String> {
    let n = failed.len();
    (n > 0).then(|| format!("{n} file{} couldn't be copied ({}{}). Close the other game and import again to get {}.",
        if n == 1 { "" } else { "s" }, failed.iter().take(3).cloned().collect::<Vec<_>>().join(", "), if n > 3 { " ..." } else { "" },
        if n == 1 { "it" } else { "them" }))
}

/// Copies the other instance's resource packs (skips ones that are already there). Returns how many were copied.
pub fn copy_packs(source: &Path, target: &Path, progress: &dyn Fn(u64, u64, &str)) -> anyhow::Result<usize> {
    let dest = target.join("resourcepacks");
    std::fs::create_dir_all(&dest)?;
    let packs = packs_in(source);
    let there = at_once(&packs, |p| {
        let there = dest.join(p.file_name().unwrap_or_default());
        there.exists() && size_of(&there) == size_of(p)
    });
    let todo: Vec<(PathBuf, PathBuf, String)> = packs
        .into_iter()
        .zip(there)
        .filter(|(_, there)| !there)
        .map(|(p, _)| {
            let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
            let to = dest.join(&name);
            (p, to, name)
        })
        .collect();
    progress(0, 1, "");
    let failed = copy_all(&todo, progress)?;
    if failed.len() >= todo.len() && !failed.is_empty() {
        anyhow::bail!("{}", failed_note(&failed).unwrap_or_default());
    }
    Ok(todo.len())
}

/// Copies the chosen parts into `target` (the profile's game folder). Returns what was done.
///
/// `old`: the profile runs 1.8.9 (None = look at its options.txt).
pub fn apply(source: &str, target: &Path, settings: bool, keybinds: bool, servers: bool, old: Option<bool>) -> anyhow::Result<String> {
    let src = PathBuf::from(source);
    if !settings && !keybinds && !servers {
        return Ok(String::new());
    }
    // an instance that was never started has no options.txt yet: then there are no settings or keybinds to bring
    let src_opts = std::fs::read_to_string(src.join("options.txt")).unwrap_or_default();
    std::fs::create_dir_all(target)?;
    let target_opts = target.join("options.txt");
    let mut lines: Vec<(String, String)> = std::fs::read_to_string(&target_opts)
        .unwrap_or_default()
        .lines()
        .filter_map(|l| l.split_once(':').map(|(k, v)| (k.to_string(), v.to_string())))
        .collect();
    let mut changed = 0;
    if settings || keybinds {
        // 1.8.9 writes keybinds as numbers, new versions as names: turned into what this profile's version reads
        let target_old = old.unwrap_or_else(|| old_keys(&lines.iter().map(|(k, v)| format!("{k}:{v}\n")).collect::<String>()));
        let source_old = old_keys(&src_opts) || (target_old && !src_opts.lines().any(|l| l.starts_with("version:")));
        let cross = target_old != source_old;
        for l in src_opts.lines() {
            let Some((k, v)) = l.split_once(':') else { continue };
            let is_key = k.starts_with("key_");
            if skip(k) || (is_key && !keybinds) || (!is_key && !settings) {
                continue;
            }
            if cross && !is_key && !same_in_both(k) {
                continue;
            }
            let v = if is_key {
                match key_for(v, target_old) {
                    Some(v) => v,
                    None => continue, // a key the other version doesn't know
                }
            } else if cross && target_old && k == "guiScale" {
                v.trim().parse::<i32>().unwrap_or(0).clamp(0, 3).to_string() // 1.8.9 knows Auto to Large only
            } else {
                v.to_string()
            };
            match lines.iter_mut().find(|(kk, _)| kk == k) {
                Some(slot) => slot.1 = v,
                None => lines.push((k.to_string(), v)),
            }
            changed += 1;
        }
        // options.txt needs a "version" line: without one (a new profile has no options.txt yet, and we never copy
        // the other launcher's line) Minecraft treats the file as ancient, its old-keybind conversion fails on
        // "key.keyboard.v", and the game throws the whole file away: every setting and keybind back to default.
        // The older of the two versions: Minecraft then converts what came from the older game, and nothing else.
        let ver = |t: &str| t.lines().find_map(|l| l.strip_prefix("version:").and_then(|v| v.trim().parse::<u32>().ok()));
        let target_ver = lines.iter().find(|(k, _)| k == "version").and_then(|(_, v)| v.trim().parse::<u32>().ok());
        let version = match (if cross { None } else { ver(&src_opts) }, target_ver) {
            // from an old version: its settings are already written the way the new one does
            (None, None) if cross && !target_old => Some(3955),
            (Some(a), Some(b)) => Some(a.min(b)),
            (a, b) => a.or(b),
        };
        if let Some(v) = version {
            match lines.iter_mut().find(|(k, _)| k == "version") {
                Some(slot) => slot.1 = v.to_string(),
                None => lines.insert(0, ("version".to_string(), v.to_string())),
            }
        }
        if target_opts.is_file() {
            let _ = std::fs::copy(&target_opts, target.join("options.txt.before-import"));
        }
        let text: String = lines.iter().map(|(k, v)| format!("{k}:{v}\n")).collect();
        std::fs::write(&target_opts, text)?;
    }
    let mut done = vec![];
    if changed > 0 {
        done.push(format!("{changed} settings"));
    }
    if servers && src.join("servers.dat").is_file() {
        if target.join("servers.dat").is_file() {
            let _ = std::fs::copy(target.join("servers.dat"), target.join("servers.dat.before-import"));
        }
        std::fs::copy(src.join("servers.dat"), target.join("servers.dat"))?;
        done.push("the server list".into());
    }
    if done.is_empty() {
        anyhow::bail!("Nothing to import");
    }
    Ok(format!("Imported {}", done.join(" and ")))
}

/// What to bring over when an instance becomes a new profile.
#[derive(serde::Deserialize, Clone, Copy)]
pub struct Parts {
    pub settings: bool,
    pub keybinds: bool,
    pub servers: bool,
    pub packs: bool,
    pub shaders: bool,
    pub worlds: bool,
    pub mods: bool,
}

/// Mods Com Client brings itself: never copied (two copies of the same mod stop the game).
const OWN_MODS: &[&str] = &["fabric-api", "fabric", "comclient", "replaymod", "fabricloader", "java", "minecraft"];
/// Speed mods the launcher can add: when the instance brings its own, the profile uses those instead.
const SPEED_MODS: &[&str] = &["sodium", "lithium", "ferritecore", "entityculling", "immediatelyfast"];

/// A finished import: the new profile, and what the player should know about it.
#[derive(Serialize, Clone, Debug)]
pub struct Imported {
    pub id: String,
    pub notes: Vec<String>,
}

/// Makes a new profile out of another launcher's instance.
pub fn instance_to_profile(paths: &crate::paths::Paths, source: &Path, name: &str, parts: Parts, progress: &dyn Fn(u64, u64, &str))
    -> anyhow::Result<Imported> {
    use crate::store::{self, Profile, Profiles};
    if !looks_like_game_dir(source) {
        anyhow::bail!("That folder isn't a Minecraft instance");
    }
    let mut p = Profile::default();
    p.id = format!("p{}", &uuid::Uuid::new_v4().simple().to_string()[..8]);
    p.name = name.trim().chars().take(40).collect::<String>();
    if p.name.is_empty() {
        p.name = "Imported".into();
    }
    p.created = crate::auth::now();
    // keep the instance's Minecraft version when Com Client runs it (a 1.8.9 instance stays 1.8.9)
    let (version, _) = detect(source);
    if crate::config::supported(version.trim()) {
        p.version = version.trim().to_string();
    }
    store::claim_folder(paths, &Profiles::load(paths).list, &mut p);
    let dir = store::game_dir(paths, &p);
    let mut notes = Vec::new();
    match fill_profile(source, &dir, &mut p, parts, &mut notes, progress) {
        Ok(()) => {}
        Err(e) => {
            // nothing half-finished stays behind
            if dir.starts_with(paths.profiles()) {
                let _ = std::fs::remove_dir_all(&dir);
            }
            return Err(e);
        }
    }

    let mut ps = Profiles::load(paths);
    let id = p.id.clone();
    ps.list.push(p);
    ps.save(paths)?;
    Ok(Imported { id, notes })
}

/// Copies the picked parts of an instance into the new profile's folder.
fn fill_profile(source: &Path, dir: &Path, p: &mut crate::store::Profile, parts: Parts, notes: &mut Vec<String>, progress: &dyn Fn(u64, u64, &str))
    -> anyhow::Result<()> {
    std::fs::create_dir_all(dir)?;
    let mc = crate::config::profile_mc(p);
    let old = crate::config::LEGACY_VERSIONS.contains(&mc.as_str());
    // settings and the server list (an instance that was never started has none: that's fine)
    if parts.settings || parts.keybinds || parts.servers {
        if let Err(e) = apply(&source.to_string_lossy(), dir, parts.settings, parts.keybinds, parts.servers, Some(old)) {
            if source.join("options.txt").is_file() && e.to_string() != "Nothing to import" {
                notes.push(format!("The settings couldn't be copied: {e}"));
            }
        }
    }
    // the folders, all counted for one progress bar
    let mut todo: Vec<(PathBuf, PathBuf, String)> = Vec::new();
    if parts.packs {
        for f in packs_in(source) {
            todo.push((f.clone(), dir.join("resourcepacks").join(f.file_name().unwrap_or_default()), "resource packs".into()));
        }
        packs_on(source, dir, old);
    }
    if parts.shaders && source.join("shaderpacks").is_dir() {
        todo.push((source.join("shaderpacks"), dir.join("shaderpacks"), "shader packs".into()));
    }
    if parts.worlds && source.join("saves").is_dir() {
        todo.push((source.join("saves"), dir.join("saves"), "worlds".into()));
    }
    if parts.mods {
        let (mut foreign, mut other_version) = (Vec::new(), Vec::new());
        let found = jars(source);
        let metas = at_once(&found, |j| fabric_meta(j));
        for (j, meta) in found.into_iter().zip(metas) {
            let file = j.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
            let Some(meta) = meta else {
                foreign.push(file); // a Forge mod (or no mod at all): it would stop the game from starting
                continue;
            };
            let id = meta["id"].as_str().unwrap_or_default().to_string();
            if OWN_MODS.contains(&id.as_str()) {
                continue;
            }
            if !meta["depends"]["minecraft"].is_null() && !crate::modcheck::version_fits(&meta["depends"]["minecraft"], &mc) {
                other_version.push(file);
                continue;
            }
            if SPEED_MODS.contains(&id.as_str()) {
                p.performance_mods = false;
            }
            todo.push((j.clone(), dir.join("mods").join(&file), "mods".into()));
        }
        let list = |l: &[String]| l.iter().take(4).cloned().collect::<Vec<_>>().join(", ") + if l.len() > 4 { " ..." } else { "" };
        if !foreign.is_empty() {
            notes.push(format!("Left out, not Fabric mods: {}", list(&foreign)));
        }
        if !other_version.is_empty() {
            notes.push(format!("Left out, not for Minecraft {mc}: {}", list(&other_version)));
        }
        if source.join("config").is_dir() {
            todo.push((source.join("config"), dir.join("config"), "mod settings".into()));
        }
    }
    let failed = copy_all(&todo, progress)?;
    notes.extend(failed_note(&failed));
    Ok(())
}

/// The packs that were switched on stay on (only the ones from the resourcepacks folder: the others belong to mods).
fn packs_on(source: &Path, dir: &Path, old: bool) {
    let src = std::fs::read_to_string(source.join("options.txt")).unwrap_or_default();
    if src.is_empty() || old_keys(&src) != old {
        return;
    }
    let file = dir.join("options.txt");
    let mut text = std::fs::read_to_string(&file).unwrap_or_default();
    if text.lines().any(|l| l.starts_with("resourcePacks:")) || (!old && !text.lines().any(|l| l.starts_with("version:"))) {
        return;
    }
    for key in ["resourcePacks", "incompatibleResourcePacks"] {
        let Some(v) = src.lines().find_map(|l| l.strip_prefix(key).and_then(|l| l.strip_prefix(':'))) else { continue };
        let Ok(list) = serde_json::from_str::<Vec<String>>(v) else { continue };
        let keep: Vec<String> = list.into_iter().filter(|p| old || p == "vanilla" || p.starts_with("file/")).collect();
        if let Ok(j) = serde_json::to_string(&keep) {
            text.push_str(&format!("{key}:{j}\n"));
        }
    }
    let _ = std::fs::write(&file, text);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn merges_only_what_was_picked() {
        let base = std::env::temp_dir().join(format!("cc-import-{}", std::process::id()));
        let src = base.join("src");
        let dst = base.join("dst");
        std::fs::create_dir_all(&src).unwrap();
        std::fs::create_dir_all(&dst).unwrap();
        std::fs::write(src.join("options.txt"), "version:3955\nrenderDistance:16\nmouseSensitivity:0.3\nkey_key.jump:key.keyboard.v\nresourcePacks:[\"file/x.zip\"]\n").unwrap();
        std::fs::write(src.join("servers.dat"), b"srv").unwrap();
        std::fs::write(dst.join("options.txt"), "version:4000\nrenderDistance:8\nkey_key.jump:key.keyboard.space\nfov:0.5\n").unwrap();

        // keybinds only
        let r = apply(src.to_str().unwrap(), &dst, false, true, false, None).unwrap();
        assert_eq!(r, "Imported 1 settings");
        let t = std::fs::read_to_string(dst.join("options.txt")).unwrap();
        assert!(t.contains("key_key.jump:key.keyboard.v"));
        assert!(t.contains("renderDistance:8")); // untouched
        assert!(t.contains("version:3955")); // the older one: Minecraft converts what came from the older game

        // settings + servers; resource packs are never copied, other lines stay
        let r = apply(src.to_str().unwrap(), &dst, true, false, true, None).unwrap();
        assert_eq!(r, "Imported 2 settings and the server list");
        let t = std::fs::read_to_string(dst.join("options.txt")).unwrap();
        assert!(t.contains("renderDistance:16") && t.contains("mouseSensitivity:0.3") && t.contains("fov:0.5"));
        assert!(t.contains("version:3955") && !t.contains("resourcePacks"));
        assert_eq!(std::fs::read(dst.join("servers.dat")).unwrap(), b"srv");
        assert!(dst.join("options.txt.before-import").is_file());
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn new_profile_keeps_a_version_line() {
        // a new profile has no options.txt: without a version line Minecraft would throw the imported file away
        let base = std::env::temp_dir().join(format!("cc-import-v-{}", std::process::id()));
        let src = base.join("src");
        let dst = base.join("dst");
        std::fs::create_dir_all(&src).unwrap();
        std::fs::write(src.join("options.txt"), "version:4671
fov:1.0
key_key.drop:key.keyboard.q
").unwrap();
        apply(src.to_str().unwrap(), &dst, true, true, false, None).unwrap();
        let t = std::fs::read_to_string(dst.join("options.txt")).unwrap();
        assert!(t.starts_with("version:4671\n"));
        assert!(t.contains("key_key.drop:key.keyboard.q") && t.contains("fov:1.0"));
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn finds_norisk_mods() {
        // NoRisk V3: mods per version in mods/nrc-<v>-fabric, custom_mods, and downloads listed in meta/runtime
        let root = std::env::temp_dir().join(format!("cc-norisk-{}", std::process::id())).join("NoRiskClientV3");
        let prof = root.join("data").join("profiles").join("noriskclient").join("new");
        let cache = root.join("meta").join("mod_cache");
        for d in [prof.join("mods").join("nrc-1.21.11-fabric"), prof.join("mods").join("nrc-1.21.4-fabric"), prof.join("custom_mods"),
                  cache.clone(), root.join("meta").join("runtime")] {
            std::fs::create_dir_all(d).unwrap();
        }
        std::fs::write(prof.join("options.txt"), "version:4671\n").unwrap();
        std::fs::write(prof.join("mods").join("nrc-1.21.11-fabric").join("mine.jar"), b"x").unwrap();
        std::fs::write(prof.join("mods").join("nrc-1.21.11-fabric").join("off.jar.disabled"), b"x").unwrap();
        std::fs::write(prof.join("mods").join("nrc-1.21.4-fabric").join("old.jar"), b"x").unwrap();
        std::fs::write(prof.join("custom_mods").join("custom.jar"), b"x").unwrap();
        std::fs::write(cache.join("sodium.jar"), b"x").unwrap();
        std::fs::write(cache.join("nrc-client-1.jar"), b"x").unwrap();
        std::fs::write(root.join("profiles.json.migrated"),
            r#"[{"id":"abc","path":"noriskclient/new","game_version":"1.21.11"},{"id":"zzz","path":"other","game_version":"1.21.11"}]"#).unwrap();
        std::fs::write(root.join("meta").join("runtime").join("nrc_fabric_mods_abc_1.21.11.txt"),
            format!("{}\n{}\n", cache.join("sodium.jar").display(), cache.join("nrc-client-1.jar").display())).unwrap();
        let (v, list) = norisk(&prof).unwrap();
        assert_eq!(v, "1.21.11");
        let mut names: Vec<String> = list.iter().map(|p| p.file_name().unwrap().to_string_lossy().to_string()).collect();
        names.sort();
        assert_eq!(names, vec!["custom.jar", "mine.jar", "sodium.jar"]);
        assert_eq!(detect(&prof).0, "1.21.11");
        let _ = std::fs::remove_dir_all(root.parent().unwrap());
    }

    #[test]
    fn copies_packs_with_progress() {
        let base = std::env::temp_dir().join(format!("cc-packs-{}", std::process::id()));
        let src = base.join("src");
        let dst = base.join("dst");
        std::fs::create_dir_all(src.join("resourcepacks").join("Folder Pack").join("assets")).unwrap();
        std::fs::write(src.join("resourcepacks").join("a.zip"), vec![1u8; 3000]).unwrap();
        std::fs::write(src.join("resourcepacks").join("Folder Pack").join("assets").join("x.png"), vec![2u8; 1000]).unwrap();
        std::fs::write(src.join("resourcepacks").join("notes.txt"), b"skip me").unwrap();
        let seen = std::sync::Mutex::new(Vec::new());
        let n = copy_packs(&src, &dst, &|d, t, _| seen.lock().unwrap().push((d, t))).unwrap();
        assert_eq!(n, 2);
        assert_eq!(std::fs::read(dst.join("resourcepacks").join("a.zip")).unwrap().len(), 3000);
        assert!(dst.join("resourcepacks").join("Folder Pack").join("assets").join("x.png").is_file());
        assert!(!dst.join("resourcepacks").join("notes.txt").exists());
        assert_eq!(*seen.lock().unwrap().last().unwrap(), (4000, 4000));
        // second time: nothing left to copy
        assert_eq!(copy_packs(&src, &dst, &|_, _, _| {}).unwrap(), 0);
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn finds_instances() {
        let base = std::env::temp_dir().join(format!("cc-scan-{}", std::process::id()));
        let inst = base.join("instances").join("PvP").join(".minecraft");
        std::fs::create_dir_all(inst.join("mods")).unwrap();
        std::fs::write(inst.join("options.txt"), "key_key.attack:key.mouse.left\n").unwrap();
        let mut out = Vec::new();
        find(&base.join("instances"), 2, false, &mut out);
        assert_eq!(out, vec![inst.clone()]);
        // an instance that was never started (no options.txt yet) is found too, in a launcher with instance folders
        let fresh = base.join("instances").join("New").join(".minecraft");
        std::fs::create_dir_all(fresh.join("mods")).unwrap();
        let mut out = Vec::new();
        find(&base.join("instances"), 2, true, &mut out);
        let found: Vec<PathBuf> = out.iter().map(|d| game_dir_of(d).unwrap_or(d.clone())).collect();
        assert!(found.contains(&inst) && found.contains(&fresh), "{found:?}");
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn a_picked_folder_becomes_a_source() {
        let base = std::env::temp_dir().join(format!("cc-pick-{}", std::process::id()));
        let mc = base.join("My Instance").join(".minecraft");
        std::fs::create_dir_all(mc.join("resourcepacks")).unwrap();
        std::fs::write(mc.join("options.txt"), "key_key.jump:key.keyboard.v\nfov:0.5\n").unwrap();
        // the instance folder, its .minecraft folder or options.txt itself: all lead to the game folder
        for pick in [base.join("My Instance"), mc.clone(), mc.join("options.txt")] {
            let src = source_from_folder(&pick).unwrap();
            assert_eq!(PathBuf::from(&src.dir), mc);
            assert_eq!(src.name, "My Instance");
            assert_eq!(src.keybinds, 1);
        }
        assert!(source_from_folder(&base.join("nope")).is_err());
        // a folder given to the modpack reader is a clear message, not "os error 5"
        let e = crate::modpacks::inspect(&base).err().expect("a folder isn't a pack").to_string();
        assert!(e.contains("folder"), "{e}");
        // settings from an instance without options.txt: nothing to copy, but no error for the server list part
        let empty = base.join("Empty").join(".minecraft");
        std::fs::create_dir_all(empty.join("mods")).unwrap();
        assert!(apply(&empty.to_string_lossy(), &base.join("target"), true, true, false, None).is_err()); // "Nothing to import"
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn whole_instance_becomes_a_profile() {
        use std::io::Write;
        let root = std::env::temp_dir().join(format!("cc-inst-{}", uuid::Uuid::new_v4().simple()));
        let inst = root.join("Prism").join("My Pack");
        let mc = inst.join(".minecraft");
        std::fs::create_dir_all(mc.join("mods")).unwrap();
        std::fs::create_dir_all(mc.join("saves").join("World").join("region")).unwrap();
        std::fs::write(mc.join("saves").join("World").join("level.dat"), b"x").unwrap();
        std::fs::write(mc.join("options.txt"), "renderDistance:20\nkey_key.jump:key.keyboard.v\n").unwrap();
        std::fs::write(inst.join("mmc-pack.json"), format!(r#"{{"components":[{{"uid":"net.minecraft","version":"{}"}},{{"uid":"net.fabricmc.fabric-loader","version":"0.16"}}]}}"#, crate::config::MC_VERSION)).unwrap();
        for (file, id) in [("sodium.jar", "sodium"), ("fabric-api.jar", "fabric-api"), ("cool.jar", "coolmod")] {
            let mut z = zip::ZipWriter::new(std::fs::File::create(mc.join("mods").join(file)).unwrap());
            z.start_file("fabric.mod.json", zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all(format!(r#"{{"id":"{id}","depends":{{"minecraft":"~{}"}}}}"#, crate::config::MC_VERSION).as_bytes()).unwrap();
            z.finish().unwrap();
        }
        let (v, l) = detect(&mc);
        assert_eq!((v.as_str(), l.as_str()), (crate::config::MC_VERSION, "Fabric"));
        let paths = crate::paths::Paths::new(root.join("launcher"));
        crate::store::Profiles::load(&paths).save(&paths).unwrap();
        let all = Parts { settings: true, keybinds: true, servers: true, packs: true, shaders: true, worlds: true, mods: true };
        let id = instance_to_profile(&paths, &mc, "My Pack", all, &|_, _, _| {}).unwrap().id;
        let p = crate::store::Profiles::load(&paths).get(&id);
        let dir = crate::store::game_dir(&paths, &p);
        assert!(dir.join("mods").join("sodium.jar").is_file());
        assert!(dir.join("mods").join("cool.jar").is_file());
        assert!(!dir.join("mods").join("fabric-api.jar").exists());
        assert!(dir.join("saves").join("World").join("level.dat").is_file());
        assert!(std::fs::read_to_string(dir.join("options.txt")).unwrap().contains("renderDistance:20"));
        assert!(!p.performance_mods);
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn keybinds_between_old_and_new_versions() {
        let base = std::env::temp_dir().join(format!("cc-keys-{}", uuid::Uuid::new_v4().simple()));
        let (a, b, c) = (base.join("a"), base.join("b"), base.join("c"));
        std::fs::create_dir_all(&a).unwrap();
        std::fs::write(a.join("options.txt"), "fov:0.5\nguiScale:2\nao:2\nkey_key.attack:-100\nkey_key.jump:57\nkey_key.sneak:42\nkey_key.x:-96\n").unwrap();
        assert_eq!(detect(&a).0, "1.8.9");
        // 1.8.9 -> new
        apply(a.to_str().unwrap(), &b, true, true, false, Some(false)).unwrap();
        let t = std::fs::read_to_string(b.join("options.txt")).unwrap();
        for l in ["version:3955", "fov:0.5", "key_key.attack:key.mouse.left", "key_key.jump:key.keyboard.space", "key_key.sneak:key.keyboard.left.shift", "key_key.x:key.mouse.5"] {
            assert!(t.contains(l), "{l} in {t}");
        }
        assert!(!t.contains("ao:"));
        // and back
        std::fs::write(b.join("options.txt"), t.replace("guiScale:2", "guiScale:5")).unwrap();
        apply(b.to_str().unwrap(), &c, true, true, false, Some(true)).unwrap();
        let t = std::fs::read_to_string(c.join("options.txt")).unwrap();
        for l in ["guiScale:3", "key_key.attack:-100", "key_key.jump:57", "key_key.sneak:42", "key_key.x:-96"] {
            assert!(t.contains(l), "{l} in {t}");
        }
        assert!(!t.contains("version:"));
        // 1.8.9 -> 1.8.9: as it is
        let d = base.join("d");
        apply(a.to_str().unwrap(), &d, true, true, false, Some(true)).unwrap();
        assert!(std::fs::read_to_string(d.join("options.txt")).unwrap().contains("ao:2"));
        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn reads_other_launchers_files_and_logs() {
        let j = |t: &str| instance_json(&serde_json::from_str(t).unwrap());
        assert_eq!(j(r#"{"game_configuration":{"version":{"release":"1.21.4","modloaders":[{"type":"fabric","version":"0.16"}]}}}"#), Some(("1.21.4".into(), "Fabric".into())));
        assert_eq!(j(r#"{"id":"1.20.1","launcher":{"loaderVersion":{"type":"Forge"}}}"#), Some(("1.20.1".into(), "Forge".into())));
        assert_eq!(j(r#"{"runtime":{"minecraft":"1.21.11","fabricLoader":"0.18","forge":""}}"#), Some(("1.21.11".into(), "Fabric".into())));
        let d = std::env::temp_dir().join(format!("cc-log-{}", uuid::Uuid::new_v4().simple()));
        std::fs::create_dir_all(d.join("logs")).unwrap();
        std::fs::write(d.join("logs").join("latest.log"), "[12:00:00] [main/INFO]: Loading Minecraft 1.21.11 with Fabric Loader 0.18.1\n").unwrap();
        assert_eq!(detect(&d), ("1.21.11".into(), "Fabric".into()));
        std::fs::write(d.join("logs").join("latest.log"), "[main/INFO]: ModLauncher running: args [--launchTarget, forgeclient, --fml.forgeVersion, 47.2.0, --fml.mcVersion, 1.20.1, --fml.forgeGroup]\n").unwrap();
        assert_eq!(detect(&d), ("1.20.1".into(), "Forge".into()));
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn only_mods_that_run_come_along() {
        use std::io::Write;
        let root = std::env::temp_dir().join(format!("cc-mix-{}", uuid::Uuid::new_v4().simple()));
        let mc = root.join("mc");
        std::fs::create_dir_all(mc.join("mods")).unwrap();
        std::fs::create_dir_all(mc.join("resourcepacks")).unwrap();
        std::fs::write(mc.join("resourcepacks").join("a.zip"), b"x").unwrap();
        std::fs::write(mc.join("options.txt"), "version:4000\nresourcePacks:[\"vanilla\",\"fabric\",\"file/a.zip\"]\n").unwrap();
        for (file, dep) in [("a.jar", "1.21.11"), ("b.jar", "1.21.11"), ("old.jar", "1.20.1")] {
            let mut z = zip::ZipWriter::new(std::fs::File::create(mc.join("mods").join(file)).unwrap());
            z.start_file("fabric.mod.json", zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all(format!(r#"{{"id":"{file}","depends":{{"minecraft":"{dep}"}}}}"#).as_bytes()).unwrap();
            z.finish().unwrap();
        }
        std::fs::write(mc.join("mods").join("forge.jar"), b"not a mod").unwrap();
        let paths = crate::paths::Paths::new(root.join("launcher"));
        crate::store::Profiles::load(&paths).save(&paths).unwrap();
        let all = Parts { settings: true, keybinds: true, servers: true, packs: true, shaders: true, worlds: true, mods: true };
        let r = instance_to_profile(&paths, &mc, "Mix", all, &|_, _, _| {}).unwrap();
        let dir = crate::store::game_dir(&paths, &crate::store::Profiles::load(&paths).get(&r.id));
        assert!(dir.join("mods").join("a.jar").is_file() && dir.join("mods").join("b.jar").is_file());
        assert!(!dir.join("mods").join("old.jar").exists() && !dir.join("mods").join("forge.jar").exists());
        assert_eq!(r.notes.len(), 2, "{:?}", r.notes);
        assert!(std::fs::read_to_string(dir.join("options.txt")).unwrap().contains(r#"resourcePacks:["vanilla","file/a.zip"]"#));
        let _ = std::fs::remove_dir_all(&root);
    }

    #[test]
    fn a_zipped_instance() {
        use std::io::Write;
        let root = std::env::temp_dir().join(format!("cc-zip-{}", uuid::Uuid::new_v4().simple()));
        std::fs::create_dir_all(&root).unwrap();
        let f = root.join("My Export.zip");
        let mut z = zip::ZipWriter::new(std::fs::File::create(&f).unwrap());
        for (n, t) in [("Pack/mmc-pack.json", r#"{"components":[{"uid":"net.minecraft","version":"1.21.4"},{"uid":"net.fabricmc.fabric-loader"}]}"#), ("Pack/.minecraft/options.txt", "key_key.jump:key.keyboard.v\n")] {
            z.start_file(n, zip::write::SimpleFileOptions::default()).unwrap();
            z.write_all(t.as_bytes()).unwrap();
        }
        z.finish().unwrap();
        let s = source_from_zip(&f, &root.join("cache")).unwrap();
        assert_eq!((s.version.as_str(), s.loader.as_str(), s.keybinds, s.name.as_str()), ("1.21.4", "Fabric", 1, "Pack"));
        let _ = std::fs::remove_dir_all(&root);
    }
}
