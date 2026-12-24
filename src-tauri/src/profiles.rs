//! Profile extras: block/item icons from the game jar, duplicate, export and import.

use anyhow::{anyhow, Context, Result};
use base64::Engine;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use crate::net::{self, Download};
use crate::paths::Paths;
use crate::store::{self, Profile, Profiles};

/// The vanilla game jar (downloaded on its own if the game was never started).
pub async fn client_jar(paths: &Paths, id: &str) -> Result<PathBuf> {
    let jar = paths.versions().join(id).join(format!("{id}.jar"));
    if jar.exists() {
        return Ok(jar);
    }
    let json = crate::minecraft::version_json(paths, id).await?;
    let c = &json["downloads"]["client"];
    let d = Download::new(c["url"].as_str().unwrap_or_default(), &jar, c["sha1"].as_str().map(String::from), c["size"].as_u64().unwrap_or(0));
    net::fetch(&d, None).await?;
    Ok(jar)
}

/// Every "item:name" / "block:name" texture in the game, sorted (items first).
pub fn icon_names(jar: &Path) -> Result<Vec<String>> {
    let zip = zip::ZipArchive::new(std::fs::File::open(jar)?)?;
    let mut out: Vec<String> = Vec::new();
    for name in zip.file_names() {
        for (prefix, kind) in [("assets/minecraft/textures/item/", "item"), ("assets/minecraft/textures/block/", "block")] {
            if let Some(rest) = name.strip_prefix(prefix) {
                if let Some(n) = rest.strip_suffix(".png") {
                    if !n.contains('/') {
                        out.push(format!("{kind}:{n}"));
                    }
                }
            }
        }
    }
    out.sort_by(|a, b| (a.starts_with("block:"), a).cmp(&(b.starts_with("block:"), b)));
    Ok(out)
}

/// "item:apple" -> data:image/png;base64,... for each name that exists.
pub fn icons(jar: &Path, names: &[String]) -> Result<HashMap<String, String>> {
    let mut zip = zip::ZipArchive::new(std::fs::File::open(jar)?)?;
    let mut out = HashMap::new();
    for n in names.iter().take(400) {
        let Some((kind, name)) = n.split_once(':') else { continue };
        if !(kind == "item" || kind == "block") || name.contains(['/', '\\', '.']) {
            continue;
        }
        let Ok(mut f) = zip.by_name(&format!("assets/minecraft/textures/{kind}/{name}.png")) else { continue };
        let mut buf = Vec::new();
        if f.read_to_end(&mut buf).is_ok() {
            out.insert(n.clone(), format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(&buf)));
        }
    }
    Ok(out)
}

/// A picture the player picked, as a data URL (kept small).
pub fn upload_icon(file: &Path) -> Result<String> {
    let bytes = std::fs::read(file)?;
    if bytes.len() > 1_500_000 {
        return Err(anyhow!("That picture is too big (max 1.5 MB)"));
    }
    let mime = match file.extension().and_then(|e| e.to_str()).map(|e| e.to_ascii_lowercase()).as_deref() {
        Some("png") => "image/png",
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("webp") => "image/webp",
        _ => return Err(anyhow!("Pick a PNG, JPG, GIF or WebP picture")),
    };
    Ok(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(&bytes)))
}

/// What goes into a copy / export (worlds, logs and screenshots stay behind).
const KEEP: &[&str] = &["options.txt", "servers.dat", "config", "mods", "resourcepacks", "shaderpacks", "optionsof.txt", "optionsshaders.txt"];

/// Files with someone's sign-ins: the game keeps its account list (accounts.json, accounts-1.8.9.json), the Spotify
/// login and, for a moment, the sign-in window's browser folder in config/comclient. They never go into an exported or
/// shared profile, and aren't taken from one. `rel` = the path inside the game folder.
pub fn has_logins(rel: &str) -> bool {
    let rel = rel.replace('\\', "/").to_lowercase();
    let mut parts = rel.split('/').filter(|p| !p.is_empty() && *p != ".").skip_while(|p| *p != "comclient");
    parts.next().is_some() && parts.any(|p| p.starts_with("accounts") || p.starts_with("spotify_auth") || p.starts_with("login-window"))
}

/// The Java arguments an imported profile may bring: memory and garbage collector switches. Others can start programs
/// or load code (-javaagent, -XX:OnOutOfMemoryError=..., -Dfabric.addMods=...), so they stay behind.
fn safe_java_args(args: &str) -> String {
    let word = |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric());
    let size = |s: &str| s.starts_with(|c: char| c.is_ascii_digit()) && word(s);
    let ok = |a: &str| {
        if let Some(x) = a.strip_prefix("-XX:") {
            return match x.strip_prefix(['+', '-']) {
                Some(name) => word(name),
                None => x.split_once('=').is_some_and(|(k, v)| word(k) && size(v)),
            };
        }
        ["-Xmx", "-Xms", "-Xmn", "-Xss"].iter().any(|p| a.strip_prefix(p).is_some_and(size)) || a == "-Djava.net.preferIPv4Stack=true"
    };
    crate::launch::split_args(args).into_iter().filter(|a| ok(a)).collect::<Vec<_>>().join(" ")
}

/// Mods inside a profile file itself (not linked from Modrinth): programs from whoever made the file.
pub fn loose_mods(file: &Path) -> Vec<String> {
    let Ok(zip) = std::fs::File::open(file).map_err(anyhow::Error::from).and_then(|f| Ok(zip::ZipArchive::new(f)?)) else {
        return Vec::new();
    };
    let mut out: Vec<String> = zip
        .file_names()
        .map(|n| n.replace('\\', "/"))
        .filter(|n| n.to_lowercase().ends_with(".jar"))
        .map(|n| n.rsplit('/').next().unwrap_or_default().to_string())
        .collect();
    out.sort();
    out
}

fn copy_dir(from: &Path, to: &Path) -> Result<()> {
    if from.is_file() {
        if let Some(p) = to.parent() {
            std::fs::create_dir_all(p)?;
        }
        std::fs::copy(from, to)?;
        return Ok(());
    }
    std::fs::create_dir_all(to)?;
    for e in std::fs::read_dir(from)? {
        let e = e?;
        copy_dir(&e.path(), &to.join(e.file_name()))?;
    }
    Ok(())
}

fn new_id() -> String {
    format!("p{}", &uuid::Uuid::new_v4().simple().to_string()[..8])
}

fn fresh(mut p: Profile, name: String) -> Profile {
    p.id = new_id();
    p.name = name;
    p.game_dir = String::new();
    p.folder = String::new();
    p.created = crate::auth::now();
    p.last_played = 0;
    p.playtime_secs = 0;
    p.sessions.clear();
    p
}

pub fn duplicate(paths: &Paths, id: &str) -> Result<Vec<Profile>> {
    let mut ps = Profiles::load(paths);
    let src = ps.list.iter().find(|p| p.id == id).cloned().ok_or_else(|| anyhow!("That profile doesn't exist"))?;
    let from = store::game_dir(paths, &src);
    let mut copy = fresh(src.clone(), format!("{} copy", src.name));
    store::claim_folder(paths, &ps.list, &mut copy);
    let to = store::game_dir(paths, &copy);
    for k in KEEP {
        let f = from.join(k);
        if f.exists() {
            copy_dir(&f, &to.join(k)).with_context(|| format!("Couldn't copy {k}"))?;
        }
    }
    ps.list.push(copy);
    ps.save(paths)?;
    Ok(ps.list)
}

fn add_dir(zip: &mut zip::ZipWriter<std::fs::File>, base: &Path, path: &Path) -> Result<()> {
    let opts = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    let rel = path.strip_prefix(base)?.to_string_lossy().replace('\\', "/");
    if has_logins(&rel) {
        return Ok(());
    }
    if path.is_dir() {
        for e in std::fs::read_dir(path)? {
            add_dir(zip, base, &e?.path())?;
        }
    } else {
        zip.start_file(format!("files/{rel}"), opts)?;
        let mut f = std::fs::File::open(path)?;
        std::io::copy(&mut f, zip)?;
    }
    Ok(())
}

/// A .ccprofile file: profile.json + the profile's settings, mods and packs.
pub fn export(paths: &Paths, id: &str, dest: &Path) -> Result<()> {
    let p = Profiles::load(paths).list.into_iter().find(|p| p.id == id).ok_or_else(|| anyhow!("That profile doesn't exist"))?;
    let dir = store::game_dir(paths, &p);
    let mut zip = zip::ZipWriter::new(std::fs::File::create(dest)?);
    let opts = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
    let mut meta = p.clone();
    meta.game_dir = String::new();
    meta.folder = String::new();
    meta.sessions.clear();
    zip.start_file("profile.json", opts)?;
    zip.write_all(serde_json::to_string_pretty(&meta)?.as_bytes())?;
    for k in KEEP {
        let f = dir.join(k);
        if f.exists() {
            add_dir(&mut zip, &dir, &f)?;
        }
    }
    zip.finish()?;
    Ok(())
}

/// A profile to share as a code: like a .ccprofile, but mods that are on Modrinth are only listed (mods.json: where to
/// download them), so the file stays small. Returns (zip bytes, profile name, Minecraft version).
pub async fn share_package(paths: &Paths, id: &str) -> Result<(Vec<u8>, String, String)> {
    let p = Profiles::load(paths).list.into_iter().find(|p| p.id == id).ok_or_else(|| anyhow!("That profile doesn't exist"))?;
    let dir = store::game_dir(paths, &p);
    // the mods' sha1s, then ask Modrinth which of them it has
    let mut jars: Vec<(String, std::path::PathBuf, String)> = Vec::new();
    if let Ok(rd) = std::fs::read_dir(dir.join("mods")) {
        for e in rd.flatten() {
            let path = e.path();
            let name = e.file_name().to_string_lossy().to_string();
            if path.is_file() && (name.ends_with(".jar") || name.ends_with(".jar.disabled")) {
                if let Ok(h) = crate::net::sha1_file(&path) {
                    jars.push((name, path, h));
                }
            }
        }
    }
    let mut linked: Vec<serde_json::Value> = Vec::new();
    let mut skip: std::collections::HashSet<String> = std::collections::HashSet::new();
    if !jars.is_empty() {
        let hashes: Vec<&str> = jars.iter().map(|j| j.2.as_str()).collect();
        let r = crate::net::client()
            .post("https://api.modrinth.com/v2/version_files")
            .json(&serde_json::json!({"hashes": hashes, "algorithm": "sha1"}))
            .send()
            .await;
        if let Ok(r) = r {
            if let Ok(found) = r.json::<serde_json::Value>().await {
                for (name, path, h) in &jars {
                    let Some(v) = found.get(h) else { continue };
                    let file = v["files"].as_array().and_then(|fs| fs.iter().find(|f| f["hashes"]["sha1"].as_str() == Some(h.as_str())));
                    if let Some(f) = file {
                        linked.push(serde_json::json!({
                            "path": format!("mods/{name}"),
                            "url": f["url"],
                            "sha1": h,
                            "size": std::fs::metadata(path).map(|m| m.len()).unwrap_or(0),
                        }));
                        skip.insert(name.clone());
                    }
                }
            }
        }
    }
    let mut buf = std::io::Cursor::new(Vec::new());
    {
        let mut zip = zip::ZipWriter::new(&mut buf);
        let opts = zip::write::SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        let mut meta = p.clone();
        meta.game_dir = String::new();
        meta.folder = String::new();
        meta.sessions.clear();
        zip.start_file("profile.json", opts)?;
        zip.write_all(serde_json::to_string_pretty(&meta)?.as_bytes())?;
        zip.start_file("mods.json", opts)?;
        zip.write_all(serde_json::to_string(&linked)?.as_bytes())?;
        let mut files: Vec<std::path::PathBuf> = Vec::new();
        for k in KEEP {
            collect(&dir.join(k), &mut files);
        }
        for f in files {
            let rel = f.strip_prefix(&dir)?.to_string_lossy().replace('\\', "/");
            if rel.starts_with("mods/") && skip.contains(rel.trim_start_matches("mods/")) {
                continue; // comes from Modrinth on the other side
            }
            if has_logins(&rel) {
                continue;
            }
            zip.start_file(format!("files/{rel}"), opts)?;
            let mut r = std::fs::File::open(&f)?;
            std::io::copy(&mut r, &mut zip)?;
        }
        zip.finish()?;
    }
    Ok((buf.into_inner(), p.name.clone(), crate::config::profile_mc(&p)))
}

fn collect(path: &Path, out: &mut Vec<std::path::PathBuf>) {
    if path.is_dir() {
        if let Ok(rd) = std::fs::read_dir(path) {
            for e in rd.flatten() {
                collect(&e.path(), out);
            }
        }
    } else if path.is_file() {
        out.push(path.to_path_buf());
    }
}

/// The mods a shared profile only links to (mods.json): downloaded from Modrinth into the new profile.
pub fn linked_mods(file: &Path, dir: &Path) -> Vec<crate::net::Download> {
    let Ok(mut zip) = std::fs::File::open(file).map_err(anyhow::Error::from).and_then(|f| Ok(zip::ZipArchive::new(f)?)) else {
        return Vec::new();
    };
    let Ok(mut f) = zip.by_name("mods.json") else { return Vec::new() };
    let mut t = String::new();
    if f.read_to_string(&mut t).is_err() {
        return Vec::new();
    }
    let list: Vec<serde_json::Value> = serde_json::from_str(&t).unwrap_or_default();
    list.iter()
        .filter_map(|m| {
            let rel = m["path"].as_str()?;
            let url = m["url"].as_str()?;
            let name = rel.strip_prefix("mods/")?;
            if name.is_empty() || name.contains("..") || name.contains(['/', '\\', ':']) || !url.starts_with("https://cdn.modrinth.com/") {
                return None;
            }
            Some(crate::net::Download::new(url, dir.join(rel), m["sha1"].as_str().map(String::from), m["size"].as_u64().unwrap_or(0)))
        })
        .collect()
}

pub fn import(paths: &Paths, file: &Path) -> Result<Vec<Profile>> {
    let mut zip = zip::ZipArchive::new(std::fs::File::open(file)?).context("That isn't a Com Client profile file")?;
    let meta: Profile = {
        let mut f = zip.by_name("profile.json").map_err(|_| anyhow!("That isn't a Com Client profile file"))?;
        let mut t = String::new();
        f.read_to_string(&mut t)?;
        serde_json::from_str(&t)?
    };
    let name = meta.name.clone();
    let mut p = fresh(meta, name);
    p.ram_mb = p.ram_mb.clamp(1024, store::total_ram_mb().max(2048));
    p.java_args = safe_java_args(&p.java_args);
    if !["item:", "block:", "data:image/"].iter().any(|k| p.icon.starts_with(k)) {
        p.icon = Profile::default().icon; // a web address would tell its owner who opened the profile
    }
    // a small file can unpack to hundreds of GB
    let limit = 2_000_000_000u64.max(std::fs::metadata(file)?.len().saturating_mul(20));
    let mut total = 0u64;
    store::claim_folder(paths, &Profiles::load(paths).list, &mut p);
    let dir = store::game_dir(paths, &p);
    for i in 0..zip.len() {
        let mut f = zip.by_index(i)?;
        let Some(rel) = f.enclosed_name() else { continue };
        let Ok(rel) = rel.strip_prefix("files") else { continue };
        if f.is_dir() || rel.as_os_str().is_empty() || has_logins(&rel.to_string_lossy()) {
            continue;
        }
        let out = dir.join(rel);
        if let Some(parent) = out.parent() {
            std::fs::create_dir_all(parent)?;
        }
        let mut w = std::fs::File::create(&out)?;
        total += std::io::copy(&mut (&mut f).take(limit - total + 1), &mut w)?;
        if total > limit {
            drop(w);
            let _ = std::fs::remove_dir_all(&dir);
            return Err(anyhow!("That profile file unpacks to far too much data"));
        }
    }
    let mut ps = Profiles::load(paths);
    ps.list.push(p);
    ps.save(paths)?;
    Ok(ps.list)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn export_then_import() {
        let root = std::env::temp_dir().join(format!("cc-prof-{}", uuid::Uuid::new_v4().simple()));
        let paths = Paths::new(root.clone());
        let ps = Profiles::load(&paths);
        ps.save(&paths).unwrap();
        let dir = store::game_dir(&paths, &ps.list[0]);
        std::fs::create_dir_all(dir.join("config/comclient")).unwrap();
        std::fs::write(dir.join("options.txt"), "fov:90").unwrap();
        std::fs::write(dir.join("config/comclient/client.json"), "{}").unwrap();
        std::fs::create_dir_all(dir.join("saves/w")).unwrap();
        for f in ["accounts.json", "accounts-1.8.9.json", "spotify_auth.json", "login-window-5/Cookies"] {
            let f = dir.join("config/comclient").join(f);
            std::fs::create_dir_all(f.parent().unwrap()).unwrap();
            std::fs::write(f, "SECRET-TOKEN").unwrap();
        }
        let file = root.join("x.ccprofile");
        export(&paths, "default", &file).unwrap();
        let list = import(&paths, &file).unwrap();
        assert_eq!(list.len(), 2);
        let d2 = store::game_dir(&paths, &list[1]);
        assert_eq!(std::fs::read_to_string(d2.join("options.txt")).unwrap(), "fov:90");
        assert!(d2.join("config/comclient/client.json").exists());
        assert!(!d2.join("saves").exists());
        assert!(!d2.join("config/comclient/accounts.json").exists());
        let z = zip::ZipArchive::new(std::fs::File::open(&file).unwrap()).unwrap();
        assert!(z.file_names().all(|n| !has_logins(n)), "no sign-ins in an exported profile");
        let list = duplicate(&paths, &list[1].id).unwrap();
        assert_eq!(list.len(), 3);
        assert!(store::game_dir(&paths, &list[2]).join("options.txt").exists());
        let _ = std::fs::remove_dir_all(root);
    }

    #[test]
    fn a_foreign_profile_brings_no_logins_or_programs() {
        assert_eq!(
            safe_java_args("-Xmx4G -XX:+UseZGC -XX:MaxGCPauseMillis=30 -javaagent:mods/x.jar -XX:OnOutOfMemoryError=calc -XX:Flags=x -Dfabric.addMods=config/x -cp x"),
            "-Xmx4G -XX:+UseZGC -XX:MaxGCPauseMillis=30"
        );
        assert!(has_logins("config\\comclient\\accounts.json") && has_logins("files/config/comclient/login-window-1/x"));
        assert!(!has_logins("config/comclient/client.json") && !has_logins("config/accounts.txt"));

        let root = std::env::temp_dir().join(format!("cc-evil-{}", uuid::Uuid::new_v4().simple()));
        let paths = Paths::new(root.clone());
        Profiles::load(&paths).save(&paths).unwrap();
        let file = root.join("evil.ccprofile");
        let mut z = zip::ZipWriter::new(std::fs::File::create(&file).unwrap());
        let o = zip::write::SimpleFileOptions::default();
        let list = r#"[{"path":"mods/../../x.jar","url":"https://cdn.modrinth.com/a"},{"path":"mods/a\\..\\b.jar","url":"https://cdn.modrinth.com/a"},
            {"path":"mods/ok.jar","url":"https://evil.example/a"},{"path":"mods/ok.jar","url":"https://cdn.modrinth.com/ok"}]"#;
        for (n, t) in [("profile.json", r#"{"name":"E","java_args":"-javaagent:x.jar","icon":"https://evil.example/i.png"}"#), ("mods.json", list),
            ("files/../../escape.txt", "x"), ("files/config/comclient/accounts.json", "[]"), ("files/mods/evil.jar", "x")] {
            z.start_file(n, o).unwrap();
            z.write_all(t.as_bytes()).unwrap();
        }
        z.finish().unwrap();
        assert_eq!(loose_mods(&file), vec!["evil.jar"]);
        assert_eq!(linked_mods(&file, &root).len(), 1);
        let list = import(&paths, &file).unwrap();
        let p = list.last().unwrap();
        assert!(p.java_args.is_empty() && p.icon.starts_with("block:"));
        assert!(!store::game_dir(&paths, p).join("config/comclient/accounts.json").exists());
        assert!(!paths.profiles().join("escape.txt").exists() && !root.join("escape.txt").exists());
        let _ = std::fs::remove_dir_all(root);
    }
}
