//! Skin library: your saved skins (in the launcher folder), switch the skin of the Minecraft account in one click.

use anyhow::{anyhow, bail, Context, Result};
use base64::Engine;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;

use crate::net::client;
use crate::paths::Paths;
use crate::store::{self, Accounts};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Saved {
    pub id: String,
    pub name: String,
    /// "classic" (Steve, 4 px arms) or "slim" (Alex, 3 px arms)
    pub variant: String,
    pub added: i64,
}

#[derive(Serialize, Deserialize, Default, Debug)]
struct Library {
    skins: Vec<Saved>,
    /// account uuid -> the saved skin it wears
    #[serde(default)]
    applied: std::collections::HashMap<String, String>,
    /// account uuid -> skin url we already imported (so "My skin" isn't added twice)
    #[serde(default)]
    imported: std::collections::HashMap<String, String>,
}

#[derive(Serialize, Clone, Debug)]
pub struct SkinView {
    pub id: String,
    pub name: String,
    pub variant: String,
    /// data:image/png;base64,…
    pub data: String,
    pub active: bool,
}

fn dir(paths: &Paths) -> PathBuf {
    paths.root.join("skins")
}

fn load(paths: &Paths) -> Library {
    std::fs::read_to_string(dir(paths).join("skins.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

fn save(paths: &Paths, lib: &Library) -> Result<()> {
    std::fs::create_dir_all(dir(paths))?;
    std::fs::write(dir(paths).join("skins.json"), serde_json::to_string_pretty(lib)?)?;
    Ok(())
}

fn data_url(png: &[u8]) -> String {
    format!("data:image/png;base64,{}", base64::engine::general_purpose::STANDARD.encode(png))
}

/// A Minecraft skin is a PNG of 64x64 (or the old 64x32).
fn check_png(png: &[u8]) -> Result<()> {
    if png.len() < 24 || &png[..8] != b"\x89PNG\r\n\x1a\n" {
        bail!("That isn't a PNG picture");
    }
    let w = u32::from_be_bytes([png[16], png[17], png[18], png[19]]);
    let h = u32::from_be_bytes([png[20], png[21], png[22], png[23]]);
    if !(w == 64 && (h == 64 || h == 32)) {
        bail!("A skin has to be 64x64 pixels (this one is {w}x{h})");
    }
    if png.len() > 200_000 {
        bail!("That skin file is too big");
    }
    Ok(())
}

fn new_id() -> String {
    uuid::Uuid::new_v4().simple().to_string()[..12].to_string()
}

fn add_png(paths: &Paths, lib: &mut Library, png: &[u8], name: &str, variant: &str) -> Result<Saved> {
    check_png(png)?;
    let s = Saved {
        id: new_id(),
        name: clean_name(name),
        variant: if variant == "slim" { "slim".into() } else { "classic".into() },
        added: crate::auth::now(),
    };
    std::fs::create_dir_all(dir(paths))?;
    std::fs::write(dir(paths).join(format!("{}.png", s.id)), png)?;
    lib.skins.insert(0, s.clone());
    Ok(s)
}

fn clean_name(n: &str) -> String {
    let n = n.trim();
    let n: String = n.chars().filter(|c| !c.is_control()).take(32).collect();
    if n.is_empty() {
        "Skin".into()
    } else {
        n
    }
}

/// All saved skins. The first time, the account's current skin is added as "My skin".
pub async fn list(paths: &Paths) -> Result<Vec<SkinView>> {
    let mut lib = load(paths);
    let accounts = Accounts::load(paths);
    let active = accounts.active.clone().unwrap_or_default();
    if let Some(acc) = accounts.list.iter().find(|a| a.uuid == active) {
        if !acc.skin_url.is_empty() && lib.imported.get(&acc.uuid) != Some(&acc.skin_url) {
            if let Ok(png) = download(&acc.skin_url).await {
                let variant = current_variant(&acc.mc_token).await.unwrap_or_else(|_| "classic".into());
                if let Ok(s) = add_png(paths, &mut lib, &png, &acc.name, &variant) {
                    lib.applied.insert(acc.uuid.clone(), s.id);
                }
                lib.imported.insert(acc.uuid.clone(), acc.skin_url.clone());
                save(paths, &lib)?;
            }
        }
    }
    let applied = lib.applied.get(&active).cloned().unwrap_or_default();
    Ok(lib
        .skins
        .iter()
        .filter_map(|s| {
            let png = std::fs::read(dir(paths).join(format!("{}.png", s.id))).ok()?;
            Some(SkinView { id: s.id.clone(), name: s.name.clone(), variant: s.variant.clone(), data: data_url(&png), active: s.id == applied })
        })
        .collect())
}

pub fn add_file(paths: &Paths, file: &str, name: &str, variant: &str) -> Result<()> {
    let png = std::fs::read(file).context("Couldn't read that file")?;
    let mut lib = load(paths);
    let name = if name.trim().is_empty() {
        std::path::Path::new(file).file_stem().and_then(|s| s.to_str()).unwrap_or("Skin").to_string()
    } else {
        name.to_string()
    };
    add_png(paths, &mut lib, &png, &name, variant)?;
    save(paths, &lib)
}

/// Copies the skin of any Minecraft player by name.
pub async fn import_player(paths: &Paths, player: &str) -> Result<()> {
    let player = player.trim();
    let r = client().get(format!("https://api.mojang.com/users/profiles/minecraft/{}", urlencoding::encode(player))).send().await?;
    if !r.status().is_success() {
        bail!("There is no Minecraft player called \"{player}\"");
    }
    let p: Value = r.json().await?;
    let id = p["id"].as_str().ok_or_else(|| anyhow!("Unknown player"))?;
    let real_name = p["name"].as_str().unwrap_or(player).to_string();
    let prof: Value = client().get(format!("https://sessionserver.mojang.com/session/minecraft/profile/{id}")).send().await?.json().await?;
    let encoded = prof["properties"]
        .as_array()
        .and_then(|a| a.iter().find(|x| x["name"] == "textures"))
        .and_then(|x| x["value"].as_str())
        .ok_or_else(|| anyhow!("{real_name} has no skin"))?;
    let tex: Value = serde_json::from_slice(&base64::engine::general_purpose::STANDARD.decode(encoded)?)?;
    let skin = &tex["textures"]["SKIN"];
    let url = skin["url"].as_str().ok_or_else(|| anyhow!("{real_name} uses the default skin"))?;
    let variant = if skin["metadata"]["model"] == "slim" { "slim" } else { "classic" };
    let png = download(url).await?;
    let mut lib = load(paths);
    add_png(paths, &mut lib, &png, &real_name, variant)?;
    save(paths, &lib)
}

pub fn update(paths: &Paths, id: &str, name: &str, variant: &str) -> Result<()> {
    let mut lib = load(paths);
    let s = lib.skins.iter_mut().find(|s| s.id == id).ok_or_else(|| anyhow!("That skin is gone"))?;
    s.name = clean_name(name);
    s.variant = if variant == "slim" { "slim".into() } else { "classic".into() };
    save(paths, &lib)
}

pub fn delete(paths: &Paths, id: &str) -> Result<()> {
    let mut lib = load(paths);
    lib.skins.retain(|s| s.id != id);
    lib.applied.retain(|_, v| v != id);
    let _ = std::fs::remove_file(dir(paths).join(format!("{id}.png")));
    save(paths, &lib)
}

/// Puts the saved skin on the active Minecraft account (works right away, also in the game after rejoining).
pub async fn apply(paths: &Paths, id: &str) -> Result<()> {
    let lib = load(paths);
    let s = lib.skins.iter().find(|s| s.id == id).cloned().ok_or_else(|| anyhow!("That skin is gone"))?;
    let png = std::fs::read(dir(paths).join(format!("{id}.png")))?;
    let acc = store::fresh_account(paths).await?;
    let form = reqwest::multipart::Form::new()
        .text("variant", s.variant.clone())
        .part("file", reqwest::multipart::Part::bytes(png).file_name("skin.png").mime_str("image/png")?);
    let r = client()
        .post("https://api.minecraftservices.com/minecraft/profile/skins")
        .bearer_auth(&acc.mc_token)
        .multipart(form)
        .send()
        .await
        .map_err(|_| anyhow!("Couldn't reach Minecraft"))?;
    match r.status().as_u16() {
        200..=299 => {}
        429 => bail!("Minecraft only allows a few skin changes per minute. Try again in a moment."),
        401 => bail!("Your sign-in expired. Remove the account and add it again."),
        s => bail!("Minecraft refused the skin ({s})"),
    }
    let v: Value = r.json().await.unwrap_or(Value::Null);
    let url = v["skins"]
        .as_array()
        .and_then(|a| a.iter().find(|x| x["state"] == "ACTIVE"))
        .and_then(|x| x["url"].as_str())
        .unwrap_or_default()
        .replace("http://", "https://");
    // remember it on the account (faces in the launcher) and in the library
    let mut accounts = Accounts::load(paths);
    if let Some(a) = accounts.list.iter_mut().find(|a| a.uuid == acc.uuid) {
        if !url.is_empty() {
            a.skin_url = url.clone();
        }
    }
    accounts.save(paths)?;
    let mut lib = load(paths);
    lib.applied.insert(acc.uuid.clone(), id.to_string());
    if !url.is_empty() {
        lib.imported.insert(acc.uuid.clone(), url);
    }
    save(paths, &lib)
}

// ------------------------------------------------------------------ Minecraft's own capes (Migrator, Vanilla, Minecon ...)

#[derive(Serialize, Clone, Debug)]
pub struct CapeView {
    pub id: String,
    pub name: String,
    /// data:image/png;base64,… or "" when the picture couldn't be loaded
    pub data: String,
    pub active: bool,
}

/// The cape chosen last: (account, texture or None for no cape, when). Mojang's public profile can be a minute or two
/// behind, so the previews would show the old cape without this.
static CHOSEN: std::sync::Mutex<Option<(String, Option<String>, std::time::Instant)>> = std::sync::Mutex::new(None);

fn chosen_cape(uuid: &str) -> Option<Option<String>> {
    let c = CHOSEN.lock().ok()?;
    c.as_ref().filter(|(u, _, at)| u == uuid && at.elapsed().as_secs() < 180).map(|(_, url, _)| url.clone())
}

const CAPE_URL: &str = "https://api.minecraftservices.com/minecraft/profile/capes/active";

/// (id, name, texture, active) of every cape in the account's profile.
fn read_capes(profile: &Value) -> Vec<(String, String, String, bool)> {
    profile["capes"]
        .as_array()
        .map(|a| {
            a.iter()
                .filter_map(|c| {
                    let id = c["id"].as_str()?.to_string();
                    let name = c["alias"].as_str().filter(|n| !n.trim().is_empty()).unwrap_or("Cape").to_string();
                    let url = c["url"].as_str().unwrap_or_default().replace("http://", "https://");
                    Some((id, name, url, c["state"] == "ACTIVE"))
                })
                .collect()
        })
        .unwrap_or_default()
}

/// A cape's texture. Its address is a checksum of the picture, so a downloaded one is good forever.
async fn cape_png(paths: &Paths, url: &str) -> Result<Vec<u8>> {
    let hash = url.rsplit('/').next().unwrap_or_default();
    if !url.starts_with("https://textures.minecraft.net/") || hash.is_empty() || !hash.chars().all(|c| c.is_ascii_hexdigit()) {
        bail!("Unknown cape picture");
    }
    let file = dir(paths).join("capes").join(format!("{hash}.png"));
    if let Ok(png) = std::fs::read(&file) {
        if png.starts_with(b"\x89PNG") {
            return Ok(png);
        }
    }
    let png = download(url).await?;
    let _ = std::fs::create_dir_all(dir(paths).join("capes"));
    let _ = std::fs::write(&file, &png);
    Ok(png)
}

async fn cape_views(paths: &Paths, profile: &Value) -> Vec<CapeView> {
    futures::future::join_all(read_capes(profile).into_iter().map(|(id, name, url, active)| async move {
        let png = tokio::time::timeout(std::time::Duration::from_secs(15), cape_png(paths, &url)).await;
        CapeView { id, name, data: png.ok().and_then(|r| r.ok()).map(|p| data_url(&p)).unwrap_or_default(), active }
    }))
    .await
}

async fn cape_request(r: reqwest::RequestBuilder, token: &str) -> Result<Value> {
    let r = r
        .bearer_auth(token)
        .timeout(std::time::Duration::from_secs(20))
        .send()
        .await
        .map_err(|_| anyhow!("Couldn't reach Minecraft"))?;
    match r.status().as_u16() {
        200..=299 => Ok(r.json().await.unwrap_or(Value::Null)),
        429 => bail!("Minecraft only allows a few changes per minute. Try again in a moment."),
        401 => bail!("Your sign-in expired. Remove the account and add it again."),
        s => bail!("Minecraft didn't answer as expected ({s})"),
    }
}

/// The Minecraft capes the active account owns.
pub async fn capes(paths: &Paths) -> Result<Vec<CapeView>> {
    let acc = store::fresh_account(paths).await?;
    let profile = cape_request(client().get("https://api.minecraftservices.com/minecraft/profile"), &acc.mc_token).await?;
    if profile["id"].is_null() {
        bail!("Minecraft sent something strange. Try again in a moment.");
    }
    Ok(cape_views(paths, &profile).await)
}

/// Puts on one of the account's Minecraft capes, or none ("").
pub async fn cape_apply(paths: &Paths, id: &str) -> Result<Vec<CapeView>> {
    let acc = store::fresh_account(paths).await?;
    let request = if id.is_empty() { client().delete(CAPE_URL) } else { client().put(CAPE_URL).json(&serde_json::json!({ "capeId": id })) };
    let mut profile = cape_request(request, &acc.mc_token).await?;
    if profile["id"].is_null() {
        // changed, but without the new profile in the answer
        profile = cape_request(client().get("https://api.minecraftservices.com/minecraft/profile"), &acc.mc_token).await?;
    }
    let url = read_capes(&profile).into_iter().find(|c| c.3).map(|c| c.2);
    if let Ok(mut c) = CHOSEN.lock() {
        *c = Some((acc.uuid.clone(), url, std::time::Instant::now()));
    }
    Ok(cape_views(paths, &profile).await)
}

/// The active account's skin as a data URL + its model (for the 3D model on the Play page).
#[derive(Serialize, Clone, Debug, Default)]
pub struct Current {
    pub data: String,
    pub variant: String,
    pub name: String,
    /// the account's own Minecraft cape (Migrator, Minecon ...) as a data URL, "" when it has none: the 3D previews
    /// show it when no Com Client cape is worn, like the game does
    pub cape: String,
}

pub async fn current(paths: &Paths) -> Result<Current> {
    let accounts = Accounts::load(paths);
    let Some(acc) = accounts.list.iter().find(|a| Some(&a.uuid) == accounts.active.as_ref()).cloned() else {
        // not signed in: show Steve
        return Ok(steve(paths, String::new()).await);
    };
    // What the account wears right now, asked from Mojang every time: a skin or cape changed on minecraft.net or
    // in another launcher shows up here too (the skin saved at sign-in, or the last one applied from here, can be
    // old). Only when Mojang can't be reached do we fall back to those.
    let cape_file = dir(paths).join(format!("cape-{}.png", acc.uuid.replace('-', "")));
    if let Ok(Ok(live)) = tokio::time::timeout(std::time::Duration::from_secs(8), live_textures(&acc.uuid)).await {
        let cape = match &chosen_cape(&acc.uuid).unwrap_or(live.cape_url) {
            Some(u) => match download(u).await {
                Ok(png) => {
                    let _ = std::fs::create_dir_all(dir(paths));
                    let _ = std::fs::write(&cape_file, &png);
                    data_url(&png)
                }
                Err(_) => cached_cape(&cape_file),
            },
            None => {
                let _ = std::fs::remove_file(&cape_file);
                String::new()
            }
        };
        if let Some(u) = &live.skin_url {
            if let Ok(png) = download(u).await {
                return Ok(Current { data: data_url(&png), variant: live.variant, name: acc.name, cape });
            }
        } else {
            // no skin set on the account: Minecraft shows Steve
            let mut c = steve(paths, acc.name).await;
            c.cape = cape;
            return Ok(c);
        }
    }
    // offline / Mojang slow: the skin we applied from here, else the one from sign-in
    let cape = cached_cape(&cape_file);
    let lib = load(paths);
    if let Some(id) = lib.applied.get(&acc.uuid) {
        if let (Some(s), Ok(png)) = (lib.skins.iter().find(|s| &s.id == id), std::fs::read(dir(paths).join(format!("{id}.png")))) {
            return Ok(Current { data: data_url(&png), variant: s.variant.clone(), name: acc.name, cape });
        }
    }
    if acc.skin_url.is_empty() {
        let mut c = steve(paths, acc.name).await;
        c.cape = cape;
        return Ok(c);
    }
    let png = download(&acc.skin_url).await?;
    let variant = current_variant(&acc.mc_token).await.unwrap_or_else(|_| "classic".into());
    Ok(Current { data: data_url(&png), variant, name: acc.name, cape })
}

fn cached_cape(file: &std::path::Path) -> String {
    std::fs::read(file).ok().filter(|p| !p.is_empty()).map(|p| data_url(&p)).unwrap_or_default()
}

struct Live {
    skin_url: Option<String>,
    variant: String,
    cape_url: Option<String>,
}

/// The account's skin, arm model and cape as Mojang has them now (public profile, no sign-in token needed).
async fn live_textures(uuid: &str) -> Result<Live> {
    let id = uuid.replace('-', "");
    let r = client().get(format!("https://sessionserver.mojang.com/session/minecraft/profile/{id}?unsigned=true")).send().await?;
    if !r.status().is_success() {
        bail!("Mojang answered {}", r.status());
    }
    let prof: Value = r.json().await?;
    let encoded = prof["properties"]
        .as_array()
        .and_then(|a| a.iter().find(|x| x["name"] == "textures"))
        .and_then(|x| x["value"].as_str())
        .ok_or_else(|| anyhow!("no textures"))?;
    let tex: Value = serde_json::from_slice(&base64::engine::general_purpose::STANDARD.decode(encoded)?)?;
    let skin = &tex["textures"]["SKIN"];
    Ok(Live {
        skin_url: skin["url"].as_str().map(String::from),
        variant: if skin["metadata"]["model"] == "slim" { "slim" } else { "classic" }.into(),
        cape_url: tex["textures"]["CAPE"]["url"].as_str().map(String::from),
    })
}

/// Minecraft's default skin, Steve, from Mojang (downloaded once, then kept next to the skin library).
const STEVE_URL: &str = "https://textures.minecraft.net/texture/1a4af718455d4aab528e7a61f86fa25e6a369d1768dcb13f7df319a713eb810b";

async fn steve(paths: &Paths, name: String) -> Current {
    let file = dir(paths).join("steve.png");
    let png = match std::fs::read(&file) {
        Ok(png) if !png.is_empty() => Some(png),
        _ => match download(STEVE_URL).await {
            Ok(png) => {
                let _ = std::fs::create_dir_all(dir(paths));
                let _ = std::fs::write(&file, &png);
                Some(png)
            }
            Err(_) => None, // offline: the 3D model shows no skin rather than failing
        },
    };
    Current { data: png.map(|p| data_url(&p)).unwrap_or_default(), variant: "classic".into(), name, cape: String::new() }
}

async fn current_variant(token: &str) -> Result<String> {
    if token.is_empty() {
        bail!("no token");
    }
    let v: Value = client().get("https://api.minecraftservices.com/minecraft/profile").bearer_auth(token).send().await?.json().await?;
    let slim = v["skins"]
        .as_array()
        .and_then(|a| a.iter().find(|x| x["state"] == "ACTIVE"))
        .map(|x| x["variant"].as_str().unwrap_or("").eq_ignore_ascii_case("slim"))
        .unwrap_or(false);
    Ok(if slim { "slim" } else { "classic" }.into())
}

async fn download(url: &str) -> Result<Vec<u8>> {
    let r = client().get(url.replace("http://", "https://")).send().await?;
    if !r.status().is_success() {
        bail!("Couldn't download the skin ({})", r.status());
    }
    Ok(r.bytes().await?.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn capes_from_profile() {
        let p = serde_json::json!({ "id": "x", "capes": [
            { "id": "a", "state": "INACTIVE", "url": "http://textures.minecraft.net/texture/ab12", "alias": "Migrator" },
            { "id": "b", "state": "ACTIVE", "url": "https://textures.minecraft.net/texture/cd34" },
            { "state": "ACTIVE" }
        ]});
        let c = read_capes(&p);
        assert_eq!(c.len(), 2);
        assert_eq!(c[0], ("a".into(), "Migrator".into(), "https://textures.minecraft.net/texture/ab12".into(), false));
        assert_eq!((c[1].1.as_str(), c[1].3), ("Cape", true));
        assert!(read_capes(&serde_json::json!({ "id": "x" })).is_empty());
    }

    #[test]
    fn chosen_cape_belongs_to_one_account() {
        *CHOSEN.lock().unwrap() = Some(("me".into(), None, std::time::Instant::now()));
        assert_eq!(chosen_cape("me"), Some(None));
        assert_eq!(chosen_cape("other"), None);
    }
}
