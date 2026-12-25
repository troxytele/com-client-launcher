//! Bringing things from an older profile into a new one (a new Minecraft version): its mods, in the version made for
//! the new Minecraft (looked up on Modrinth), its resource packs, shader packs and settings.

use anyhow::Result;
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::Path;

use crate::{import, modrinth, mods, net};

const API: &str = "https://api.modrinth.com/v2";
/// Fabric API: the launcher loads it itself.
const FABRIC_API: &str = "P7dR8mSH";

#[derive(Serialize, Clone, Debug)]
pub struct CarryMod {
    pub file: String,
    pub name: String,
    pub icon: String,
    pub sha1: String,
    pub project: String,
    /// "ok": there is a version for the new Minecraft, "none": the mod has none (yet), "unknown": not on Modrinth
    pub status: String,
    /// the version that would be installed (when ok)
    pub version: String,
    pub enabled: bool,
}

#[derive(Serialize, Clone, Debug)]
pub struct Plan {
    pub mods: Vec<CarryMod>,
    pub packs: usize,
    pub shaders: usize,
    pub settings: bool,
}

fn count(dir: &Path) -> usize {
    std::fs::read_dir(dir).map(|rd| rd.flatten().filter(|e| !e.file_name().to_string_lossy().starts_with('.')).count()).unwrap_or(0)
}

async fn post(path: &str, body: Value) -> Value {
    match net::client().post(format!("{API}{path}")).json(&body).send().await {
        Ok(r) if r.status().is_success() => r.json().await.unwrap_or(Value::Null),
        _ => Value::Null,
    }
}

/// What the old profile has, and which of its mods exist for `mc`.
pub async fn plan(from: &Path, mc: &str) -> Result<Plan> {
    let items = mods::list(from, "mod");
    let hashes: Vec<String> = items.iter().filter(|i| !i.sha1.is_empty()).map(|i| i.sha1.clone()).collect();
    let (known, newer) = if hashes.is_empty() {
        (Value::Null, Value::Null)
    } else {
        let loaders = crate::config::mod_loaders(mc);
        tokio::join!(
            post("/version_files", json!({"hashes": hashes, "algorithm": "sha1"})),
            post("/version_files/update", json!({"hashes": hashes, "algorithm": "sha1", "loaders": loaders, "game_versions": [mc]}))
        )
    };
    let mut out = Vec::new();
    for i in items {
        let project = known[&i.sha1]["project_id"].as_str().unwrap_or_default().to_string();
        if project == FABRIC_API {
            continue;
        }
        let up = &newer[&i.sha1];
        let fits = up.is_object() && up["game_versions"].as_array().is_some_and(|a| a.iter().any(|v| v == mc));
        let status = if project.is_empty() { "unknown" } else if fits { "ok" } else { "none" };
        out.push(CarryMod {
            file: i.file,
            name: i.name,
            icon: i.icon,
            sha1: i.sha1,
            project,
            status: status.into(),
            version: if fits { up["version_number"].as_str().unwrap_or_default().to_string() } else { String::new() },
            enabled: i.enabled,
        });
    }
    out.sort_by(|a, b| (a.status != "ok").cmp(&(b.status != "ok")).then(a.name.to_lowercase().cmp(&b.name.to_lowercase())));
    Ok(Plan {
        mods: out,
        packs: count(&from.join("resourcepacks")),
        shaders: count(&from.join("shaderpacks")),
        settings: from.join("options.txt").is_file() || from.join("config").join("comclient").is_dir(),
    })
}

/// Copies a file or folder, leaving what's already there alone.
fn copy_missing(from: &Path, to: &Path) -> std::io::Result<usize> {
    if from.is_file() {
        if to.exists() {
            return Ok(0);
        }
        if let Some(p) = to.parent() {
            std::fs::create_dir_all(p)?;
        }
        std::fs::copy(from, to)?;
        return Ok(1);
    }
    if !from.is_dir() {
        return Ok(0);
    }
    std::fs::create_dir_all(to)?;
    let mut n = 0;
    for e in std::fs::read_dir(from)?.flatten() {
        n += copy_missing(&e.path(), &to.join(e.file_name()))?;
    }
    Ok(n)
}

/// Brings the chosen parts over. `projects`: Modrinth ids of the mods to install for `mc`. Returns a summary.
pub async fn apply(from: &Path, to: &Path, mc: &str, projects: Vec<String>, packs: bool, shaders: bool, settings: bool) -> Result<String> {
    std::fs::create_dir_all(to)?;
    let mut done = Vec::new();
    let mut failed = Vec::new();
    if !projects.is_empty() {
        let mut n = 0;
        let mut seen: HashMap<String, ()> = HashMap::new();
        for p in projects {
            if seen.insert(p.clone(), ()).is_some() {
                continue;
            }
            match modrinth::install(&p, "mod", mc, to).await {
                Ok(_) => n += 1,
                Err(_) => failed.push(p),
            }
        }
        if n > 0 {
            done.push(format!("{n} mod{}", if n == 1 { "" } else { "s" }));
        }
    }
    let (from2, to2) = (from.to_path_buf(), to.to_path_buf());
    let old = crate::config::is_legacy(mc); // 1.8.9 writes its keybinds differently
    let copied = tokio::task::spawn_blocking(move || -> Result<Vec<String>> {
        let mut d = Vec::new();
        if packs {
            let n = import::copy_packs(&from2, &to2, &|_, _, _| {})?;
            if n > 0 {
                d.push(format!("{n} resource pack{}", if n == 1 { "" } else { "s" }));
            }
        }
        if shaders {
            let n = count(&from2.join("shaderpacks"));
            copy_missing(&from2.join("shaderpacks"), &to2.join("shaderpacks"))?;
            for f in ["optionsshaders.txt", "config/iris.properties"] {
                copy_missing(&from2.join(f), &to2.join(f))?;
            }
            if n > 0 {
                d.push(format!("{n} shader pack{}", if n == 1 { "" } else { "s" }));
            }
        }
        if settings {
            let _ = import::apply(&from2.to_string_lossy(), &to2, true, true, false, Some(old));
            copy_missing(&from2.join("config").join("comclient"), &to2.join("config").join("comclient"))?;
            d.push("settings".into());
        }
        Ok(d)
    })
    .await??;
    done.extend(copied);
    let mut msg = if done.is_empty() { "Nothing was brought over".to_string() } else { format!("Brought over {}", done.join(", ")) };
    if !failed.is_empty() {
        msg += &format!(" ({} mod{} failed to download)", failed.len(), if failed.len() == 1 { "" } else { "s" });
    }
    Ok(msg)
}
