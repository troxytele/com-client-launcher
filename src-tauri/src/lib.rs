//! Com Client Launcher: the commands the window calls.

pub mod auth;
pub mod carry;
pub mod client;
pub mod config;
pub mod cosmetics;
pub mod discord;
pub mod gallery;
pub mod fabric;
pub mod java;
pub mod launch;
pub mod minecraft;
pub mod modpacks;
pub mod modcheck;
pub mod modrinth;
pub mod mods;
pub mod optimise;
pub mod net;
pub mod paths;
pub mod relocate;
pub mod profiles;
pub mod progress;
pub mod skins;
pub mod crashes;
pub mod import;
pub mod social;
pub mod shortcuts;
pub mod storage;
pub mod store;

use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;

use paths::Paths;
use progress::{Progress, Reporter};
use store::{AccountView, Accounts, Profile, Profiles, Settings};

pub struct AppState {
    paths: Paths,
    busy: AtomicBool,
    /// The last lines of the game log (the logs window shows them when it opens late).
    log: Mutex<std::collections::VecDeque<String>>,
    /// Every game running now (several Minecrafts can run at once), with a way to stop each.
    games: Mutex<Vec<RunningGame>>,
    /// the profile a desktop shortcut asked to start (`--play <id>`), until the window picks it up
    startup_play: Mutex<Option<String>>,
}

#[derive(Serialize, Clone, Debug)]
struct GameInfo {
    /// launcher's own number for this game (stays the same while it runs)
    id: u64,
    pid: u32,
    profile: String,
    profile_id: String,
    account: String,
    started: i64,
}

struct RunningGame {
    info: GameInfo,
    kill: Option<tokio::sync::oneshot::Sender<()>>,
}

impl AppState {
    fn any_running(&self) -> bool {
        !self.games.lock().unwrap().is_empty()
    }

    fn game_infos(&self) -> Vec<GameInfo> {
        self.games.lock().unwrap().iter().map(|g| g.info.clone()).collect()
    }
}

const LOG_KEEP: usize = 8000;

fn push_log(app: &AppHandle, line: &str) {
    let st = app.state::<AppState>();
    let mut l = st.log.lock().unwrap();
    if l.len() >= LOG_KEEP {
        l.pop_front();
    }
    l.push_back(line.to_string());
}

type Res<T> = Result<T, String>;

fn err(e: anyhow::Error) -> String {
    format!("{e:#}")
}

// ------------------------------------------------------------------ info

#[derive(Serialize)]
struct Info {
    version: String,
    mc_version: String,
    data_dir: String,
    total_ram: u32,
    accounts: Vec<AccountView>,
    settings: Settings,
    profiles: Vec<Profile>,
    client: client::Installed,
    running: bool,
    /// every game running now
    games: Vec<GameInfo>,
    client_repo_set: bool,
}

#[tauri::command]
fn crash_list(state: State<'_, AppState>) -> Vec<crashes::CrashFile> {
    crashes::list(&state.paths)
}

#[tauri::command]
fn crash_read(state: State<'_, AppState>, path: String) -> Res<String> {
    crashes::read(&state.paths, &path).map_err(err)
}

#[tauri::command]
async fn import_scan(state: State<'_, AppState>) -> Res<Vec<import::Source>> {
    let root = state.paths.root.clone();
    tokio::task::spawn_blocking(move || import::scan(&root)).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn import_folder(state: State<'_, AppState>, path: String) -> Res<import::Source> {
    let cache = state.paths.root.join("cache").join("import");
    tokio::task::spawn_blocking(move || {
        let p = std::path::Path::new(path.trim().trim_matches('"'));
        if p.is_file() && p.extension().is_some_and(|x| x.eq_ignore_ascii_case("zip")) {
            import::source_from_zip(p, &cache)
        } else {
            import::source_from_folder(p)
        }
    })
        .await
        .map_err(|e| e.to_string())?
        .map_err(err)
}

#[derive(Clone, serde::Serialize)]
struct ImportProgress {
    done: u64,
    total: u64,
    name: String,
}

#[tauri::command]
async fn import_instance(app: AppHandle, state: State<'_, AppState>, source: String, name: String, parts: import::Parts) -> Res<import::Imported> {
    let paths = state.paths.clone();
    tokio::task::spawn_blocking(move || {
        let cache = paths.root.join("cache").join("import");
        let last = std::sync::Mutex::new(std::time::Instant::now() - std::time::Duration::from_secs(1));
        let done = import::instance_to_profile(&paths, std::path::Path::new(&source), &name, parts, &|d, t, what| {
            let mut l = last.lock().unwrap();
            if d >= t || l.elapsed().as_millis() >= 50 {
                *l = std::time::Instant::now();
                let _ = app.emit("import-progress", ImportProgress { done: d, total: t, name: what.to_string() });
            }
        });
        if done.is_ok() && std::path::Path::new(&source).starts_with(&cache) {
            let _ = std::fs::remove_dir_all(&cache); // an unpacked zip isn't needed any more
        }
        done
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(err)
}

#[tauri::command]
async fn import_apply(
    app: AppHandle,
    state: State<'_, AppState>,
    source: String,
    profile: String,
    settings: bool,
    keybinds: bool,
    servers: bool,
    packs: bool,
) -> Res<String> {
    let p = Profiles::load(&state.paths).get(&profile);
    let target = store::game_dir(&state.paths, &p);
    let old = config::LEGACY_VERSIONS.contains(&config::profile_mc(&p).as_str());
    tokio::task::spawn_blocking(move || -> anyhow::Result<String> {
        let mut done = Vec::new();
        let first = import::apply(&source, &target, settings, keybinds, servers, Some(old))?;
        if !first.is_empty() {
            done.push(first.trim_start_matches("Imported ").to_string());
        }
        if packs {
            let last = std::sync::Mutex::new(std::time::Instant::now() - std::time::Duration::from_secs(1));
            let n = import::copy_packs(std::path::Path::new(&source), &target, &|d, t, name| {
                // at most ~20 updates a second
                let mut l = last.lock().unwrap();
                if d >= t || l.elapsed().as_millis() >= 50 {
                    *l = std::time::Instant::now();
                    let _ = app.emit("import-progress", ImportProgress { done: d, total: t, name: name.to_string() });
                }
            })?;
            done.push(format!("{n} resource pack{}", if n == 1 { "" } else { "s" }));
        }
        if done.is_empty() {
            anyhow::bail!("Nothing to import");
        }
        Ok(format!("Imported {}", done.join(", ")))
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(err)
}

#[tauri::command]
fn get_info(state: State<'_, AppState>) -> Info {
    let p = &state.paths;
    Info {
        version: env!("CARGO_PKG_VERSION").into(),
        mc_version: config::MC_VERSION.into(),
        data_dir: paths::native(&p.root),
        total_ram: store::total_ram_mb(),
        accounts: Accounts::load(p).views(),
        settings: Settings::load(p),
        profiles: Profiles::load(p).list,
        client: client::installed(p),
        running: state.any_running(),
        games: state.game_infos(),
        client_repo_set: !config::CLIENT_REPO.starts_with("YOUR_GITHUB_NAME"),
    }
}

// ------------------------------------------------------------------ accounts

/// WebView2 switches for every window. They must be the same for all windows (they share one browser), and match
/// `additionalBrowserArgs` in tauri.conf.json. Besides Tauri's defaults they turn off Edge's "sign in with your
/// Windows Microsoft account" features: the launcher never uses them, and their account checks look like an
/// account grabber in malware scanners.
const BROWSER_ARGS: &str =
    "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,msSingleSignOnOSForPrimaryAccountIsShared,msImplicitSignin";

/// Opens Microsoft's sign-in page in a small window and catches the code when it finishes.
#[tauri::command]
async fn login_microsoft(app: AppHandle, state: State<'_, AppState>) -> Res<Vec<AccountView>> {
    if let Some(w) = app.get_webview_window("mslogin") {
        let _ = w.destroy();
    }
    let pkce = auth::browser_start();
    let (tx, rx) = tokio::sync::oneshot::channel::<Result<String, String>>();
    let tx = Arc::new(Mutex::new(Some(tx)));
    let tx_nav = tx.clone();
    let url: tauri::Url = pkce.url.parse().map_err(|e: url::ParseError| e.to_string())?;
    let window = WebviewWindowBuilder::new(&app, "mslogin", WebviewUrl::External(url))
        .title("Sign in with Microsoft")
        .inner_size(500.0, 680.0)
        .center()
        .incognito(true) // never logged in already, so you can add a second account
        .additional_browser_args(BROWSER_ARGS)
        .on_navigation(move |u| {
            if let Some(res) = auth::code_from_redirect(u) {
                if let Some(tx) = tx_nav.lock().unwrap().take() {
                    let _ = tx.send(res.map_err(|e| e.to_string()));
                }
                return false;
            }
            true
        })
        .build()
        .map_err(|e| e.to_string())?;
    let tx_close = tx.clone();
    window.on_window_event(move |e| {
        if let tauri::WindowEvent::Destroyed = e {
            if let Some(tx) = tx_close.lock().unwrap().take() {
                let _ = tx.send(Err("Sign-in window closed".into()));
            }
        }
    });
    let code = rx.await.map_err(|_| "Sign-in window closed".to_string())?;
    if let Some(w) = app.get_webview_window("mslogin") {
        let _ = w.destroy();
    }
    let code = code?;
    let ms = auth::browser_finish(&code, &pkce.verifier).await.map_err(err)?;
    let mc = auth::minecraft(&ms).await.map_err(err)?;
    let mut accounts = Accounts::load(&state.paths);
    accounts.upsert(&ms, &mc);
    accounts.save(&state.paths).map_err(err)?;
    Ok(accounts.views())
}

#[tauri::command]
async fn device_start() -> Res<auth::DeviceCode> {
    auth::device_start().await.map_err(err)
}

#[tauri::command]
async fn device_poll(state: State<'_, AppState>, device_code: String) -> Res<Option<Vec<AccountView>>> {
    let Some(ms) = auth::device_poll(&device_code).await.map_err(err)? else { return Ok(None) };
    let mc = auth::minecraft(&ms).await.map_err(err)?;
    let mut accounts = Accounts::load(&state.paths);
    accounts.upsert(&ms, &mc);
    accounts.save(&state.paths).map_err(err)?;
    Ok(Some(accounts.views()))
}

#[tauri::command]
fn select_account(state: State<'_, AppState>, uuid: String) -> Res<Vec<AccountView>> {
    let mut a = Accounts::load(&state.paths);
    if a.list.iter().any(|x| x.uuid == uuid) {
        a.active = Some(uuid);
        a.save(&state.paths).map_err(err)?;
    }
    Ok(a.views())
}

#[tauri::command]
fn remove_account(state: State<'_, AppState>, uuid: String) -> Res<Vec<AccountView>> {
    let mut a = Accounts::load(&state.paths);
    a.list.retain(|x| x.uuid != uuid);
    if a.active.as_deref() == Some(uuid.as_str()) {
        a.active = a.list.first().map(|x| x.uuid.clone());
    }
    a.save(&state.paths).map_err(err)?;
    Ok(a.views())
}

// ------------------------------------------------------------------ settings + profiles

#[tauri::command]
fn save_settings(app: AppHandle, state: State<'_, AppState>, settings: Settings) -> Res<()> {
    settings.save(&state.paths).map_err(err)?;
    if settings.discord_rpc {
        start_discord(&state.paths);
        if !state.any_running() {
            discord::set("In the launcher", &format!("Minecraft {}", config::MC_VERSION));
        }
    } else {
        discord::clear();
    }
    let _ = app.emit("settings-changed", ());
    Ok(())
}

#[tauri::command]
fn save_profile(state: State<'_, AppState>, mut profile: Profile) -> Res<Vec<Profile>> {
    let mut ps = Profiles::load(&state.paths);
    if profile.id.trim().is_empty() {
        profile.id = format!("p{}", &uuid::Uuid::new_v4().simple().to_string()[..8]);
        profile.created = auth::now();
    }
    profile.ram_mb = profile.ram_mb.clamp(1024, store::total_ram_mb().max(2048));
    match ps.list.iter_mut().find(|p| p.id == profile.id) {
        Some(p) => {
            // play time is only written by the launcher itself (the window may hold an old copy)
            profile.playtime_secs = p.playtime_secs;
            profile.sessions = std::mem::take(&mut p.sessions);
            profile.last_played = p.last_played;
            // so is the folder's name (the window doesn't know it)
            profile.folder = std::mem::take(&mut p.folder);
            *p = profile
        }
        None => {
            store::claim_folder(&state.paths, &ps.list, &mut profile);
            ps.list.push(profile)
        }
    }
    ps.save(&state.paths).map_err(err)?;
    // a renamed profile gets its folder renamed too (not while that game is running)
    let running: Vec<String> = state.games.lock().unwrap().iter().map(|g| g.info.profile_id.clone()).collect();
    if store::sync_folders(&state.paths, &running) {
        return Ok(Profiles::load(&state.paths).list);
    }
    Ok(ps.list)
}

#[tauri::command]
fn delete_profile(state: State<'_, AppState>, id: String) -> Res<Vec<Profile>> {
    let mut ps = Profiles::load(&state.paths);
    if ps.list.len() <= 1 {
        return Err("You need at least one profile".into());
    }
    ps.list.retain(|p| p.id != id);
    ps.save(&state.paths).map_err(err)?;
    let mut s = Settings::load(&state.paths);
    if s.active_profile == id {
        s.active_profile = ps.list[0].id.clone();
        s.save(&state.paths).map_err(err)?;
    }
    Ok(ps.list)
}

#[tauri::command]
async fn icon_names(state: State<'_, AppState>) -> Res<Vec<String>> {
    let jar = profiles::client_jar(&state.paths, config::MC_VERSION).await.map_err(err)?;
    profiles::icon_names(&jar).map_err(err)
}

#[tauri::command]
async fn icons(state: State<'_, AppState>, names: Vec<String>) -> Res<std::collections::HashMap<String, String>> {
    let jar = profiles::client_jar(&state.paths, config::MC_VERSION).await.map_err(err)?;
    profiles::icons(&jar, &names).map_err(err)
}

#[tauri::command]
fn icon_upload(file: String) -> Res<String> {
    profiles::upload_icon(std::path::Path::new(&file)).map_err(err)
}

#[tauri::command]
fn profile_duplicate(state: State<'_, AppState>, id: String) -> Res<Vec<Profile>> {
    profiles::duplicate(&state.paths, &id).map_err(err)
}

#[tauri::command]
fn profile_export(state: State<'_, AppState>, id: String, dest: String) -> Res<()> {
    profiles::export(&state.paths, &id, std::path::Path::new(&dest)).map_err(err)
}

#[tauri::command]
async fn profile_import(state: State<'_, AppState>, file: String) -> Res<Vec<Profile>> {
    import_with_mods(&state.paths, std::path::Path::new(&file)).await.map_err(err)
}

/// Imports a profile file, then downloads the mods it only links to (a shared profile's mods.json).
async fn import_with_mods(paths: &Paths, file: &std::path::Path) -> anyhow::Result<Vec<Profile>> {
    let list = profiles::import(paths, file)?;
    if let Some(p) = list.last() {
        let dir = store::game_dir(paths, p);
        let mods = profiles::linked_mods(file, &dir);
        if !mods.is_empty() {
            let rep = Reporter::new(|_p: Progress| {});
            net::fetch_all("Mods", mods, &rep).await?;
        }
    }
    Ok(list)
}

#[derive(serde::Serialize)]
struct ShareCode {
    code: String,
    url: String,
}

/// Shares a profile as a short code (mods from Modrinth go as links, the rest as files; kept 30 days).
#[tauri::command]
async fn profile_share(state: State<'_, AppState>, id: String) -> Res<ShareCode> {
    use base64::Engine;
    let acc = store::fresh_account(&state.paths).await.map_err(err)?;
    let (bytes, name, version) = profiles::share_package(&state.paths, &id).await.map_err(err)?;
    if bytes.len() > 8_000_000 {
        return Err(format!(
            "This profile is {} MB (big resource packs or mods that aren't on Modrinth): too big for a code. Use Export and send the file instead.",
            bytes.len() / 1_000_000
        ));
    }
    let data = base64::engine::general_purpose::STANDARD.encode(&bytes);
    let v = social::request(&acc, "POST", "/profiles/share", Some(serde_json::json!({"name": name, "version": version, "data": data})))
        .await
        .map_err(err)?;
    Ok(ShareCode { code: v["code"].as_str().unwrap_or_default().to_string(), url: v["url"].as_str().unwrap_or_default().to_string() })
}

/// Imports a profile someone shared with a code (or a comclient.xyz/p/<code> link). Mods that aren't linked from
/// Modrinth are programs from the one who shared it: without `allow_mods` nothing is imported and the error is
/// "LOOSE_MODS:<name>|<name>", so the window can ask first.
#[tauri::command]
async fn profile_import_code(state: State<'_, AppState>, code: String, allow_mods: Option<bool>) -> Res<Vec<Profile>> {
    use base64::Engine;
    let code: String = code.trim().rsplit('/').next().unwrap_or("").chars().filter(|c| c.is_ascii_alphanumeric()).collect::<String>().to_uppercase();
    if code.len() < 4 {
        return Err("That isn't a profile code".into());
    }
    let url = format!("{}/profiles/share/{code}", config::API_URL);
    let r = net::client().get(&url).send().await.map_err(|e| e.to_string())?;
    if !r.status().is_success() {
        let v: serde_json::Value = r.json().await.unwrap_or_default();
        return Err(v["detail"].as_str().unwrap_or("No shared profile with that code").to_string());
    }
    let v: serde_json::Value = r.json().await.map_err(|e| e.to_string())?;
    let bytes = base64::engine::general_purpose::STANDARD.decode(v["data"].as_str().unwrap_or_default()).map_err(|e| e.to_string())?;
    let tmp = state.paths.root.join("cache").join(format!("shared-{code}.ccprofile"));
    if let Some(parent) = tmp.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    std::fs::write(&tmp, &bytes).map_err(|e| e.to_string())?;
    let loose = profiles::loose_mods(&tmp);
    let out = if !loose.is_empty() && allow_mods != Some(true) {
        Err(format!("LOOSE_MODS:{}", loose.join("|")))
    } else {
        import_with_mods(&state.paths, &tmp).await.map_err(err)
    };
    let _ = std::fs::remove_file(&tmp);
    out
}

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

fn set_tray_tip(app: &AppHandle, tip: &str) {
    if let Some(t) = app.tray_by_id("main") {
        let _ = t.set_tooltip(Some(tip));
    }
}

fn build_tray(app: &tauri::App) -> tauri::Result<()> {
    use tauri::menu::{Menu, MenuItem};
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
    let open = MenuItem::with_id(app, "open", "Open launcher", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "Quit launcher", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &quit])?;
    let mut b = TrayIconBuilder::with_id("main").tooltip("Com Client Launcher").menu(&menu).show_menu_on_left_click(false);
    if let Some(icon) = app.default_window_icon() {
        b = b.icon(icon.clone());
    }
    b.on_menu_event(|app, e| match e.id.as_ref() {
        "open" => show_main(app),
        "quit" => app.exit(0),
        _ => {}
    })
    .on_tray_icon_event(|tray, e| {
        if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
            show_main(tray.app_handle());
        }
    })
    .build(app)?;
    Ok(())
}

// ------------------------------------------------------------------ launching

#[derive(Serialize, Clone)]
struct GameExit {
    id: u64,
    profile: String,
    /// games still running after this one
    left: usize,
    code: Option<i32>,
    crashed: bool,
    killed: bool,
    crash_report: Option<String>,
}

/// Starts the game. `profile` = a profile other than the selected one, `replay` = open this recording right away.
#[tauri::command]
async fn launch(app: AppHandle, state: State<'_, AppState>, server: Option<String>, profile: Option<String>, replay: Option<String>) -> Res<()> {
    // several games can run at once; only one can be starting at a time
    if let Some(r) = replay.as_deref() {
        // "<file>#t=<ms>": open the replay at that moment (a clip's "Watch in 3D")
        let file = r.split("#t=").next().unwrap_or(r);
        if !gallery::allowed(&state.paths, std::path::Path::new(file)) {
            return Err("That replay isn't in a profile's replay_recordings folder".into());
        }
    }
    if state.busy.swap(true, Ordering::SeqCst) {
        return Err("Already starting".into());
    }
    let result = prepare_and_start(&app, &state, server, profile, replay).await;
    state.busy.store(false, Ordering::SeqCst);
    result.map_err(err)
}

/// One file check / download at a time (the background check and Play use the same files).
fn files_lock() -> &'static tokio::sync::Mutex<()> {
    static L: std::sync::OnceLock<tokio::sync::Mutex<()>> = std::sync::OnceLock::new();
    L.get_or_init(|| tokio::sync::Mutex::new(()))
}

/// Started by the window a few seconds after the launcher opens: checks and downloads Minecraft, Java, Fabric and
/// Com Client in the background, so pressing Play later starts the game right away. Quiet: errors are ignored
/// (Play shows them properly).
#[tauri::command]
async fn prewarm(state: State<'_, AppState>) -> Res<bool> {
    if state.any_running() || state.busy.load(Ordering::SeqCst) {
        return Ok(false);
    }
    let Ok(_files) = files_lock().try_lock() else { return Ok(false) };
    let paths = state.paths.clone();
    let settings = Settings::load(&paths);
    let profile = Profiles::load(&paths).get(&settings.active_profile);
    let rep = Reporter::new(|_p: Progress| {});
    let work = async {
        let mc = config::profile_mc(&profile);
        let vanilla = minecraft::install(&paths, &mc, &rep).await?;
        let component = vanilla.json["javaVersion"]["component"].as_str().unwrap_or("java-runtime-delta").to_string();
        java::ensure(&paths, &component, &rep).await?;
        fabric::install(&paths, &mc, None, &rep).await?;
        client::ensure(&paths, &mc, Some(&settings.custom_client_jar), profile.replay_mod, profile.performance_mods, &rep).await?;
        anyhow::Ok(())
    };
    let ok = work.await.is_ok();
    net::save_checked();
    Ok(ok)
}

async fn prepare_and_start(app: &AppHandle, state: &AppState, server: Option<String>, profile_id: Option<String>, replay: Option<String>) -> anyhow::Result<()> {
    let paths = state.paths.clone();
    let settings = Settings::load(&paths);
    let profiles = Profiles::load(&paths);
    let mut profile = profiles.get(profile_id.as_deref().unwrap_or(&settings.active_profile));
    if replay.is_some() {
        profile.replay_mod = true; // watching a replay needs ReplayMod
    }
    let game_dir = store::game_dir(&paths, &profile);
    let app_ = app.clone();
    let rep = Reporter::new(move |p: Progress| {
        let _ = app_.emit("progress", p);
    });

    rep.stage("Signing in", 0, 0);
    let account = store::fresh_account(&paths).await?;
    // start the game in what you wear right now, not in this profile's older look
    cosmetics::sync_profile(&game_dir, &account).await;
    // if the background check is still going, wait for it (it's checking the same files), then this is quick
    let _files = files_lock().lock().await;
    // each profile runs its own Minecraft version (1.21.11 with Com Client, 1.8.9 on Legacy Fabric)
    let mc = config::profile_mc(&profile);
    let vanilla = minecraft::install(&paths, &mc, &rep).await?;
    let component = vanilla.json["javaVersion"]["component"].as_str().unwrap_or("java-runtime-delta").to_string();
    let java = java::ensure(&paths, &component, &rep).await?;
    let fabric = fabric::install(&paths, &mc, None, &rep).await?;
    let jars = client::ensure(&paths, &mc, Some(&settings.custom_client_jar), profile.replay_mod, profile.performance_mods, &rep).await?;
    drop(_files);
    // don't load a second copy of something the player put in their own mods folder
    let theirs = mods::mod_ids(&game_dir);
    let mut extra_mods = Vec::new();
    for jar in jars {
        let (id, ..) = mods::inspect(&jar);
        if !theirs.contains(&id) {
            extra_mods.push(jar);
        }
    }

    rep.stage("Starting Minecraft", 0, 0);
    let _ = optimise::unlock_fps(&game_dir, &mc);
    optimise::prefer_fast_gpu(&java);
    let plan = launch::Plan { java, vanilla, fabric, extra_mods, game_dir: game_dir.clone(), profile: profile.clone(), account, join: server.clone(), replay };
    let app_log = app.clone();
    if !state.any_running() {
        state.log.lock().unwrap().clear();
    }
    let tag = profile.name.clone();
    let mut child = launch::spawn(&paths, &plan, move |line| {
        // with more than one game running, each line says which game it's from
        let several = app_log.state::<AppState>().games.lock().unwrap().len() > 1;
        let line = if several { format!("[{tag}] {line}") } else { line };
        push_log(&app_log, &line);
        let _ = app_log.emit("game-log", line);
    })?;
    let started = auth::now();
    static NEXT_GAME: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(1);
    let game_id = NEXT_GAME.fetch_add(1, Ordering::SeqCst);
    let (kill_tx, kill_rx) = tokio::sync::oneshot::channel::<()>();
    let info = GameInfo {
        id: game_id,
        pid: child.id().unwrap_or(0),
        profile: profile.name.clone(),
        profile_id: profile.id.clone(),
        account: plan.account.name.clone(),
        started,
    };
    let count = {
        let mut games = state.games.lock().unwrap();
        games.push(RunningGame { info: info.clone(), kill: Some(kill_tx) });
        games.len()
    };
    if settings.open_logs {
        let _ = open_logs(app);
    }
    let _ = app.emit("game-started", info);
    set_tray_tip(app, &if count > 1 { format!("Com Client: {count} games running") } else { format!("Com Client: playing {}", profile.name) });
    discord::clear(); // the mod shows its own Rich Presence in game

    // load again: the profiles may have changed while the game was downloading (a new or renamed profile)
    let mut fresh = Profiles::load(&paths);
    if let Some(p) = fresh.list.iter_mut().find(|p| p.id == profile.id) {
        p.last_played = started;
        let _ = fresh.save(&paths);
    }

    if let Some(w) = app.get_webview_window("main") {
        match settings.after_launch.as_str() {
            "hide" => {
                let _ = w.hide();
            }
            "minimize" => {
                let _ = w.minimize();
            }
            "close" if count == 1 => {
                // the game keeps running on its own
                std::mem::forget(child);
                app.exit(0);
                return Ok(());
            }
            _ => {}
        }
    }

    let app2 = app.clone();
    tokio::spawn(async move {
        let mut killed = false;
        let status = tokio::select! {
            s = child.wait() => s.ok(),
            _ = kill_rx => {
                killed = true;
                let _ = child.kill().await;
                child.wait().await.ok()
            }
        };
        let code = status.and_then(|s| s.code());
        let crashed = !killed && code.map(|c| c != 0).unwrap_or(false);
        let report = if crashed { launch::crash_report(&game_dir, started - 5).map(|p| paths::native(&p)) } else { None };
        let st = app2.state::<AppState>();
        let secs = (auth::now() - started).max(0) as u64;
        Profiles::record(&st.paths, &profile.id, started, secs, server.as_deref().unwrap_or_default());
        let (left, tip) = {
            let mut games = st.games.lock().unwrap();
            games.retain(|g| g.info.id != game_id);
            let tip = match games.len() {
                0 => "Com Client Launcher".to_string(),
                1 => format!("Com Client: playing {}", games[0].info.profile),
                n => format!("Com Client: {n} games running"),
            };
            (games.len(), tip)
        };
        set_tray_tip(&app2, &tip);
        // the launcher comes back when the last game closes (or when one crashes, to show why)
        if left == 0 || crashed {
            if let Some(w) = app2.get_webview_window("main") {
                let _ = w.show();
                let _ = w.unminimize();
                if crashed {
                    let _ = w.set_focus();
                }
            }
        }
        if left == 0 {
            discord::set("In the launcher", &format!("Minecraft {}", config::MC_VERSION));
        }
        let _ = app2.emit("game-exit", GameExit { id: game_id, profile: profile.name.clone(), left, code, crashed, killed, crash_report: report });
    });
    Ok(())
}

// ------------------------------------------------------------------ checking mods before playing

fn profile_or_active(paths: &Paths, profile: Option<&str>) -> Profile {
    let s = Settings::load(paths);
    Profiles::load(paths).get(profile.unwrap_or(&s.active_profile))
}

/// Problems with a profile's own mods (missing mods, the same mod twice, another Minecraft version, Forge mods).
#[tauri::command]
async fn mods_check(state: State<'_, AppState>, profile: Option<String>) -> Res<Vec<modcheck::Problem>> {
    let p = profile_or_active(&state.paths, profile.as_deref());
    let dir = store::game_dir(&state.paths, &p);
    let mc = config::profile_mc(&p);
    tokio::task::spawn_blocking(move || modcheck::check(&dir, &mc, p.performance_mods, p.replay_mod)).await.map_err(|e| e.to_string())
}

/// Does one fix from the check: "disable" a jar, or "install" a missing mod from Modrinth.
#[tauri::command]
async fn mods_check_fix(state: State<'_, AppState>, profile: Option<String>, fix: String, target: String) -> Res<String> {
    let p = profile_or_active(&state.paths, profile.as_deref());
    let dir = store::game_dir(&state.paths, &p);
    match fix.as_str() {
        "disable" => mods::toggle(&dir, "mod", &target).map(|_| format!("Switched off {target}")).map_err(err),
        "install" => {
            let mc = config::profile_mc(&p);
            std::fs::create_dir_all(mods::folder(&dir, "mod")).map_err(|e| e.to_string())?;
            // the mod id is usually its Modrinth name; if not, the best search hit for it
            let names = match modrinth::install(&target, "mod", &mc, &dir).await {
                Ok(n) => n,
                Err(first) => {
                    let hits = modrinth::search(&target, "mod", &mc, "relevance", 0).await.map_err(err)?.hits;
                    let want = target.replace(['-', '_'], "").to_lowercase();
                    let hit = hits
                        .iter()
                        .find(|h| h.slug.replace(['-', '_'], "").to_lowercase() == want || h.title.replace([' ', '-', '_'], "").to_lowercase() == want)
                        .ok_or_else(|| format!("Couldn't find \"{target}\" for Minecraft {mc} on Modrinth ({first})"))?;
                    modrinth::install(&hit.id, "mod", &mc, &dir).await.map_err(err)?
                }
            };
            Ok(format!("Installed {}", names.join(", ")))
        }
        _ => Err("Unknown fix".into()),
    }
}

// ------------------------------------------------------------------ storage

#[tauri::command]
async fn storage_report(state: State<'_, AppState>) -> Res<storage::Report> {
    let paths = state.paths.clone();
    tokio::task::spawn_blocking(move || storage::report(&paths)).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn storage_clean(state: State<'_, AppState>, key: String) -> Res<u64> {
    if key == "versions" && (state.any_running() || state.busy.load(Ordering::SeqCst)) {
        return Err("Close the game first".into());
    }
    let paths = state.paths.clone();
    tokio::task::spawn_blocking(move || storage::clean(&paths, &key)).await.map_err(|e| e.to_string())?.map_err(err)
}

/// Opens any folder the Storage page shows (only ones inside the launcher's folder or a profile's game folder).
#[tauri::command]
fn storage_open(app: AppHandle, state: State<'_, AppState>, path: String) -> Res<()> {
    let p = std::path::PathBuf::from(&path);
    let inside_launcher = p.starts_with(&state.paths.root);
    let inside_profile = Profiles::load(&state.paths).list.iter().any(|x| p.starts_with(store::game_dir(&state.paths, x)));
    if !(inside_launcher || inside_profile) || !p.exists() {
        return Err("Can't open that folder".into());
    }
    app.opener().open_path(path, None::<&str>).map_err(|e| e.to_string())
}

// ------------------------------------------------------------------ desktop shortcuts

/// Puts a shortcut on the desktop that starts this profile straight away. `png` = the profile's picture (for the icon).
#[tauri::command]
async fn create_shortcut(state: State<'_, AppState>, profile: String, png: Option<String>) -> Res<String> {
    let p = Profiles::load(&state.paths).list.into_iter().find(|p| p.id == profile).ok_or("That profile is gone")?;
    let dir = state.paths.root.join("shortcuts");
    tokio::task::spawn_blocking(move || -> anyhow::Result<String> {
        let icon = png.as_deref().and_then(|b| shortcuts::write_icon(&dir, &p.id, b).ok());
        let at = shortcuts::create(&p.id, &p.name, icon.as_deref())?;
        Ok(paths::native(&at))
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(err)
}

/// The profile a desktop shortcut asked to start, once (the window asks right after it loads).
#[tauri::command]
fn take_startup_play(state: State<'_, AppState>) -> Option<String> {
    state.startup_play.lock().unwrap().take()
}

/// Stops one game (`id`), or every game when no id is given.
#[tauri::command]
fn kill_game(state: State<'_, AppState>, id: Option<u64>) {
    for g in state.games.lock().unwrap().iter_mut() {
        if id.is_none_or(|i| i == g.info.id) {
            if let Some(tx) = g.kill.take() {
                let _ = tx.send(());
            }
        }
    }
}

/// Re-checks every file next time (and throws away broken assets now).
#[tauri::command]
async fn repair(state: State<'_, AppState>) -> Res<u32> {
    let paths = state.paths.clone();
    tokio::task::spawn_blocking(move || {
        let mut removed = 0u32;
        if let Ok(rd) = std::fs::read_dir(paths.runtime()) {
            for e in rd.flatten() {
                let _ = std::fs::remove_file(e.path().join(".installed"));
            }
        }
        let _ = std::fs::remove_file(paths.client().join("installed.json"));
        let objects = paths.assets().join("objects");
        if let Ok(rd) = std::fs::read_dir(&objects) {
            for sub in rd.flatten() {
                if let Ok(files) = std::fs::read_dir(sub.path()) {
                    for f in files.flatten() {
                        let name = f.file_name().to_string_lossy().to_string();
                        if net::sha1_file(&f.path()).map(|h| h != name).unwrap_or(true) {
                            let _ = std::fs::remove_file(f.path());
                            removed += 1;
                        }
                    }
                }
            }
        }
        removed
    })
    .await
    .map_err(|e| e.to_string())
}

// ------------------------------------------------------------------ news, friends
#[tauri::command]
async fn release_notes(version: String) -> Res<Vec<String>> {
    Ok(client::release_notes(&version).await)
}


#[tauri::command]
async fn news(state: State<'_, AppState>) -> Res<Vec<client::NewsItem>> {
    Ok(client::news(&state.paths).await)
}

#[tauri::command]
async fn social(state: State<'_, AppState>) -> Res<social::Social> {
    let acc = store::fresh_account(&state.paths).await.map_err(err)?;
    social::load(&acc).await.map_err(err)
}

// ------------------------------------------------------------------ mods

fn active_game_dir(paths: &Paths) -> std::path::PathBuf {
    let s = Settings::load(paths);
    store::game_dir(paths, &Profiles::load(paths).get(&s.active_profile))
}

/// The Minecraft version of the selected profile: mods, packs and shaders are searched and installed for it.
fn active_mc(paths: &Paths) -> String {
    let s = Settings::load(paths);
    config::profile_mc(&Profiles::load(paths).get(&s.active_profile))
}

#[tauri::command]
async fn mods_list(state: State<'_, AppState>, kind: String) -> Res<Vec<mods::InstalledItem>> {
    let dir = active_game_dir(&state.paths);
    tokio::task::spawn_blocking(move || mods::list(&dir, &kind)).await.map_err(|e| e.to_string())
}

/// The mods in one profile (not necessarily the selected one): the Profiles page lists them.
#[tauri::command]
async fn profile_mods(state: State<'_, AppState>, id: String) -> Res<Vec<mods::InstalledItem>> {
    let dir = store::game_dir(&state.paths, &Profiles::load(&state.paths).get(&id));
    tokio::task::spawn_blocking(move || mods::list(&dir, "mod")).await.map_err(|e| e.to_string())
}

/// Turns a mod in one profile on or off (not while that profile's game is running).
#[tauri::command]
fn profile_mod_toggle(state: State<'_, AppState>, id: String, file: String) -> Res<String> {
    if state.games.lock().unwrap().iter().any(|g| g.info.profile_id == id) {
        return Err("Close this profile's game first".into());
    }
    let dir = store::game_dir(&state.paths, &Profiles::load(&state.paths).get(&id));
    mods::toggle(&dir, "mod", &file).map_err(err)
}

#[tauri::command]
fn mod_toggle(state: State<'_, AppState>, kind: String, file: String) -> Res<String> {
    mods::toggle(&active_game_dir(&state.paths), &kind, &file).map_err(err)
}

#[tauri::command]
fn pack_fix_nested(state: State<'_, AppState>, kind: String, file: String) -> Res<()> {
    mods::fix_nested(&active_game_dir(&state.paths), &kind, &file).map_err(err)
}

#[tauri::command]
fn mod_delete(state: State<'_, AppState>, kind: String, file: String) -> Res<()> {
    mods::delete(&active_game_dir(&state.paths), &kind, &file).map_err(err)
}

#[tauri::command]
async fn mods_updates(state: State<'_, AppState>, kind: String) -> Res<Vec<modrinth::Update>> {
    modrinth::updates(&active_game_dir(&state.paths), &kind, &active_mc(&state.paths)).await.map_err(err)
}

#[tauri::command]
async fn mod_update(state: State<'_, AppState>, kind: String, update: modrinth::Update) -> Res<()> {
    modrinth::apply_update(&active_game_dir(&state.paths), &kind, &update).await.map_err(err)
}

/// What an older profile can bring into a new one (its mods checked against the new profile's Minecraft).
#[tauri::command]
async fn carry_plan(state: State<'_, AppState>, from: String, to: String) -> Res<carry::Plan> {
    let ps = Profiles::load(&state.paths);
    let src = store::game_dir(&state.paths, &ps.get(&from));
    let mc = config::profile_mc(&ps.get(&to));
    carry::plan(&src, &mc).await.map_err(err)
}

#[tauri::command]
async fn carry_apply(state: State<'_, AppState>, from: String, to: String, projects: Vec<String>, packs: bool, shaders: bool, settings: bool) -> Res<String> {
    let ps = Profiles::load(&state.paths);
    let src = store::game_dir(&state.paths, &ps.get(&from));
    let target = ps.get(&to);
    let dst = store::game_dir(&state.paths, &target);
    let mc = config::profile_mc(&target);
    carry::apply(&src, &dst, &mc, projects, packs, shaders, settings).await.map_err(err)
}

#[tauri::command]
async fn modrinth_installed(state: State<'_, AppState>, kind: String) -> Res<Vec<String>> {
    modrinth::installed_projects(&active_game_dir(&state.paths), &kind).await.map_err(err)
}

#[tauri::command]
async fn modrinth_search(state: State<'_, AppState>, query: String, kind: String, sort: String, offset: u32) -> Res<modrinth::SearchResult> {
    modrinth::search(&query, &kind, &active_mc(&state.paths), &sort, offset).await.map_err(err)
}

#[tauri::command]
async fn modrinth_install(state: State<'_, AppState>, project: String, kind: String) -> Res<Vec<String>> {
    let dir = active_game_dir(&state.paths);
    std::fs::create_dir_all(mods::folder(&dir, &kind)).map_err(|e| e.to_string())?;
    modrinth::install(&project, &kind, &active_mc(&state.paths), &dir).await.map_err(err)
}

#[derive(Serialize)]
struct InstallResult {
    profile: String,
    name: String,
    files: Vec<String>,
    /// "" when it worked
    error: String,
}

/// Installs a Modrinth project into several profiles at once, each in the version for its own Minecraft.
#[tauri::command]
async fn modrinth_install_to(state: State<'_, AppState>, project: String, kind: String, profiles: Vec<String>) -> Res<Vec<InstallResult>> {
    let all = Profiles::load(&state.paths);
    let mut out = Vec::new();
    for id in profiles {
        let Some(p) = all.list.iter().find(|p| p.id == id) else { continue };
        let dir = store::game_dir(&state.paths, p);
        let mc = config::profile_mc(p);
        let r = async {
            std::fs::create_dir_all(mods::folder(&dir, &kind))?;
            modrinth::install(&project, &kind, &mc, &dir).await
        }
        .await;
        out.push(match r {
            Ok(files) => InstallResult { profile: p.id.clone(), name: p.name.clone(), files, error: String::new() },
            Err(e) => InstallResult { profile: p.id.clone(), name: p.name.clone(), files: vec![], error: e.to_string() },
        });
    }
    Ok(out)
}

/// Opens a folder in Explorer: game, mods, resourcepacks, shaderpacks, screenshots, logs, crash, launcher.
#[tauri::command]
fn open_folder(app: AppHandle, state: State<'_, AppState>, which: String) -> Res<()> {
    let game = active_game_dir(&state.paths);
    let path = match which.as_str() {
        "launcher" => state.paths.root.clone(),
        "game" => game,
        "crash" => game.join("crash-reports"),
        other if other.starts_with("profile:") => store::game_dir(&state.paths, &Profiles::load(&state.paths).get(&other[8..])),
        other => game.join(other),
    };
    std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    app.opener().open_path(paths::native(&path), None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
fn open_file(app: AppHandle, state: State<'_, AppState>, path: String) -> Res<()> {
    // only what the Gallery and the Crashes page show (opening any path could start any program)
    if !gallery::allowed(&state.paths, std::path::Path::new(&path)) && !crashes::list(&state.paths).iter().any(|c| c.path == path) {
        return Err("Can't open that file".into());
    }
    app.opener().open_path(path, None::<&str>).map_err(|e| e.to_string())
}

// ------------------------------------------------------------------ skins

#[tauri::command]
async fn skins_list(state: State<'_, AppState>) -> Res<Vec<skins::SkinView>> {
    skins::list(&state.paths).await.map_err(err)
}

#[tauri::command]
fn skin_add(state: State<'_, AppState>, file: String, name: String, variant: String) -> Res<()> {
    skins::add_file(&state.paths, &file, &name, &variant).map_err(err)
}

#[tauri::command]
async fn skin_import(state: State<'_, AppState>, player: String) -> Res<()> {
    skins::import_player(&state.paths, &player).await.map_err(err)
}

#[tauri::command]
fn skin_update(state: State<'_, AppState>, id: String, name: String, variant: String) -> Res<()> {
    skins::update(&state.paths, &id, &name, &variant).map_err(err)
}

#[tauri::command]
fn skin_delete(state: State<'_, AppState>, id: String) -> Res<()> {
    skins::delete(&state.paths, &id).map_err(err)
}

#[tauri::command]
async fn skin_apply(state: State<'_, AppState>, id: String) -> Res<Vec<AccountView>> {
    skins::apply(&state.paths, &id).await.map_err(err)?;
    Ok(Accounts::load(&state.paths).views())
}

#[tauri::command]
async fn capes_list(state: State<'_, AppState>) -> Res<Vec<skins::CapeView>> {
    skins::capes(&state.paths).await.map_err(err)
}

#[tauri::command]
async fn cape_apply(state: State<'_, AppState>, id: String) -> Res<Vec<skins::CapeView>> {
    skins::cape_apply(&state.paths, &id).await.map_err(err)
}

#[tauri::command]
async fn skin_current(state: State<'_, AppState>) -> Res<skins::Current> {
    skins::current(&state.paths).await.map_err(err)
}

// ------------------------------------------------------------------ gallery (screenshots, replays)

#[tauri::command]
async fn shots_list(state: State<'_, AppState>) -> Res<Vec<gallery::Shot>> {
    let paths = state.paths.clone();
    tokio::task::spawn_blocking(move || gallery::screenshots(&paths)).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn replays_list(state: State<'_, AppState>) -> Res<Vec<gallery::Replay>> {
    let paths = state.paths.clone();
    tokio::task::spawn_blocking(move || gallery::replays(&paths)).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn clips_list(state: State<'_, AppState>) -> Res<Vec<gallery::Clip>> {
    let paths = state.paths.clone();
    tokio::task::spawn_blocking(move || gallery::clips(&paths)).await.map_err(|e| e.to_string())
}

#[tauri::command]
fn gallery_delete(state: State<'_, AppState>, path: String) -> Res<()> {
    gallery::delete(&state.paths, &path).map_err(err)
}

#[tauri::command]
async fn shot_copy(state: State<'_, AppState>, path: String) -> Res<()> {
    let paths = state.paths.clone();
    tokio::task::spawn_blocking(move || gallery::copy_image(&paths, &path)).await.map_err(|e| e.to_string())?.map_err(err)
}

#[tauri::command]
async fn shot_share(state: State<'_, AppState>, path: String) -> Res<()> {
    let paths = state.paths.clone();
    tokio::task::spawn_blocking(move || gallery::share(&paths, &path)).await.map_err(|e| e.to_string())?.map_err(err)
}

/// Saves the screenshot editor's result next to the original. Returns the new file's path.
#[tauri::command]
async fn shot_save_edit(state: State<'_, AppState>, path: String, png: String) -> Res<String> {
    let paths = state.paths.clone();
    tokio::task::spawn_blocking(move || gallery::save_edited(&paths, &path, &png)).await.map_err(|e| e.to_string())?.map_err(err)
}

/// Uploads a screenshot to the Com Client server: returns its comclient.xyz/s/<id> link.
#[tauri::command]
async fn shot_link(state: State<'_, AppState>, path: String) -> Res<String> {
    // made before (here or in game) and still working: the same link again, no second upload
    if let Some(url) = gallery::cached_link(&path) {
        return Ok(url);
    }
    let paths = state.paths.clone();
    let file = path.clone();
    let jpg = tokio::task::spawn_blocking(move || gallery::link_jpeg(&paths, &file)).await.map_err(|e| e.to_string())?.map_err(err)?;
    use base64::Engine;
    let body = serde_json::json!({ "data": base64::engine::general_purpose::STANDARD.encode(jpg) });
    let acc = store::fresh_account(&state.paths).await.map_err(err)?;
    let r = social::request(&acc, "POST", "/shots", Some(body)).await.map_err(err)?;
    let url = r["url"].as_str().map(String::from).ok_or_else(|| "The server sent no link".to_string())?;
    gallery::remember_link(&state.paths, &path, &url);
    Ok(url)
}

// ------------------------------------------------------------------ friends + chat (Com Client server)

#[tauri::command]
async fn server_get(state: State<'_, AppState>, path: String) -> Res<serde_json::Value> {
    let acc = store::fresh_account(&state.paths).await.map_err(err)?;
    social::request(&acc, "GET", &path, None).await.map_err(err)
}

#[tauri::command]
async fn server_post(state: State<'_, AppState>, path: String, body: Option<serde_json::Value>) -> Res<serde_json::Value> {
    let acc = store::fresh_account(&state.paths).await.map_err(err)?;
    social::request(&acc, "POST", &path, body).await.map_err(err)
}

// ------------------------------------------------------------------ cosmetics

#[tauri::command]
async fn cosmetics_catalog(state: State<'_, AppState>) -> Res<cosmetics::Catalog> {
    Ok(cosmetics::catalog(&state.paths).await)
}

#[tauri::command]
async fn cosmetic_texture(state: State<'_, AppState>, kind: String, id: String) -> Res<String> {
    cosmetics::texture(&state.paths, &kind, &id).await.map_err(err)
}

#[tauri::command]
async fn cosmetics_get(state: State<'_, AppState>) -> Res<cosmetics::Look> {
    let acc = store::fresh_account(&state.paths).await.map_err(err)?;
    Ok(cosmetics::get(&state.paths, &acc).await)
}

#[tauri::command]
async fn cosmetics_save(state: State<'_, AppState>, look: cosmetics::Look) -> Res<cosmetics::Look> {
    let acc = store::fresh_account(&state.paths).await.map_err(err)?;
    cosmetics::save(&state.paths, &acc, &look).await.map_err(err)
}

// ------------------------------------------------------------------ modpacks + auto-optimise

#[tauri::command]
fn pack_inspect(file: String) -> Res<modpacks::Inspect> {
    modpacks::inspect(std::path::Path::new(&file)).map_err(err)
}

#[tauri::command]
async fn modpack_lookup(input: String) -> Res<modpacks::Project> {
    modpacks::lookup(&input).await.map_err(err)
}

#[tauri::command]
async fn modpack_install_file(app: AppHandle, state: State<'_, AppState>, file: String) -> Res<String> {
    if state.busy.swap(true, Ordering::SeqCst) {
        return Err("Wait until the launcher has finished what it's doing".into());
    }
    let app_ = app.clone();
    let rep = Reporter::new(move |p: Progress| {
        let _ = app_.emit("modpack-progress", p);
    });
    let res = modpacks::install_file(&state.paths, std::path::Path::new(&file), "Modpack", "", &rep).await;
    state.busy.store(false, Ordering::SeqCst);
    res.map_err(err)
}

#[tauri::command]
async fn modpack_install(app: AppHandle, state: State<'_, AppState>, project: String, title: String, icon: String) -> Res<String> {
    if state.busy.swap(true, Ordering::SeqCst) {
        return Err("Wait until the launcher has finished what it's doing".into());
    }
    let app_ = app.clone();
    let rep = Reporter::new(move |p: Progress| {
        let _ = app_.emit("modpack-progress", p);
    });
    let res = modpacks::install(&state.paths, &project, &title, &icon, &rep).await;
    state.busy.store(false, Ordering::SeqCst);
    res.map_err(err)
}

#[tauri::command]
async fn optimise_scan() -> Res<optimise::Plan> {
    tokio::task::spawn_blocking(optimise::scan).await.map_err(|e| e.to_string())
}

#[tauri::command]
async fn optimise_apply(state: State<'_, AppState>, profile: String, video: bool) -> Res<Vec<Profile>> {
    let paths = state.paths.clone();
    tokio::task::spawn_blocking(move || -> anyhow::Result<Vec<Profile>> {
        let plan = optimise::scan();
        optimise::apply(&paths, &profile, &plan, video)?;
        Ok(Profiles::load(&paths).list)
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(err)
}

/// Pictures for the Gallery page: ccimg://localhost/<file path>, only from a profile's screenshots folder.
fn image_protocol(app: &AppHandle, uri_path: &str) -> tauri::http::Response<Vec<u8>> {
    let raw = uri_path.trim_start_matches('/');
    let path = urlencoding::decode(raw).map(|s| s.into_owned()).unwrap_or_default();
    let file = std::path::PathBuf::from(&path);
    let state = app.state::<AppState>();
    let body = if gallery::allowed(&state.paths, &file) { std::fs::read(&file).ok() } else { None };
    match body {
        Some(bytes) => {
            let lower = path.to_lowercase();
            let mime = if lower.ends_with(".png") { "image/png" } else { "image/jpeg" };
            tauri::http::Response::builder()
                .header("Content-Type", mime)
                .header("Cache-Control", "max-age=3600")
                .header("Access-Control-Allow-Origin", "*")
                .body(bytes)
                .unwrap_or_default()
        }
        None => tauri::http::Response::builder().status(404).body(Vec::new()).unwrap_or_default(),
    }
}

// ------------------------------------------------------------------ logs window

/// Opens the logs window (or brings it to the front).
fn open_logs(app: &AppHandle) -> tauri::Result<()> {
    if let Some(w) = app.get_webview_window("logs") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
        return Ok(());
    }
    WebviewWindowBuilder::new(app, "logs", WebviewUrl::App("index.html".into()))
        .title("Com Client Logs")
        .inner_size(980.0, 600.0)
        .min_inner_size(680.0, 420.0)
        .decorations(false)
        .initialization_script("window.__CC_WINDOW = 'logs';")
        .additional_browser_args(BROWSER_ARGS)
        .build()?;
    Ok(())
}

#[tauri::command]
fn open_logs_window(app: AppHandle) -> Res<()> {
    open_logs(&app).map_err(|e| e.to_string())
}

#[tauri::command]
fn log_backlog(state: State<'_, AppState>) -> Vec<String> {
    state.log.lock().unwrap().iter().cloned().collect()
}

#[tauri::command]
fn log_clear(state: State<'_, AppState>) {
    state.log.lock().unwrap().clear();
}

#[derive(Serialize)]
struct GameStats {
    running: bool,
    id: u64,
    pid: u32,
    profile: String,
    account: String,
    started: i64,
    ram_mb: u64,
    cpu: f32,
}

/// The running game's memory and CPU (measured between two calls, so call it every second or two).
/// Every game session (all profiles) for the play time graphs.
#[tauri::command]
fn play_log(state: State<'_, AppState>) -> Vec<store::LogEntry> {
    store::PlayLog::load(&state.paths).sessions
}

#[tauri::command]
fn game_stats(state: State<'_, AppState>) -> GameStats {
    static SYS: std::sync::OnceLock<Mutex<sysinfo::System>> = std::sync::OnceLock::new();
    // the newest game (the logs window shows the one that was started last)
    let game = state.game_infos().into_iter().last();
    let Some(g) = game else {
        return GameStats { running: false, id: 0, pid: 0, profile: String::new(), account: String::new(), started: 0, ram_mb: 0, cpu: 0.0 };
    };
    let mut sys = SYS.get_or_init(|| Mutex::new(sysinfo::System::new())).lock().unwrap();
    let pid = sysinfo::Pid::from_u32(g.pid);
    sys.refresh_processes(sysinfo::ProcessesToUpdate::Some(&[pid]), true);
    let cores = std::thread::available_parallelism().map(|n| n.get()).unwrap_or(1) as f32;
    let (ram_mb, cpu) = sys.process(pid).map(|p| (p.memory() / 1024 / 1024, p.cpu_usage() / cores)).unwrap_or((0, 0.0));
    GameStats { running: true, id: g.id, pid: g.pid, profile: g.profile, account: g.account, started: g.started, ram_mb, cpu }
}

/// Uploads the log to mclo.gs (hides your name and IP there) and returns the link.
#[tauri::command]
async fn upload_log(text: String) -> Res<String> {
    let r = net::client()
        .post("https://api.mclo.gs/1/log")
        .form(&[("content", text)])
        .send()
        .await
        .map_err(|e| e.to_string())?;
    let v: serde_json::Value = r.json().await.map_err(|e| e.to_string())?;
    if v["success"].as_bool() == Some(true) {
        Ok(v["url"].as_str().unwrap_or_default().to_string())
    } else {
        Err(v["error"].as_str().unwrap_or("mclo.gs didn't take the log").to_string())
    }
}

// ------------------------------------------------------------------ setup

fn start_discord(paths: &Paths) {
    let mut id = config::DISCORD_APP_ID.to_string();
    if id.is_empty() {
        // same application as the mod's Rich Presence
        let cfg = active_game_dir(paths).join("config").join("comclient").join("client.json");
        if let Some(v) = std::fs::read_to_string(cfg).ok().and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok()) {
            id = v["discordAppId"].as_str().unwrap_or_default().to_string();
        }
    }
    discord::start(id);
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            // a desktop shortcut while the launcher is already open: start that profile in this launcher
            if let Some(id) = shortcuts::play_arg(args) {
                let _ = app.emit("shortcut-play", id);
                return;
            }
            if let Some(w) = app.get_webview_window("main") {
                let _ = w.show();
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
        }))
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .register_uri_scheme_protocol("ccimg", |ctx, req| image_protocol(ctx.app_handle(), req.uri().path()))
        .setup(|app| {
            let old_root = app.path().app_data_dir().unwrap_or_else(|_| std::env::temp_dir().join("ComClientLauncher"));
            // %APPDATA%\comclient (older launchers used %APPDATA%\net.comclient.launcher: moved over here)
            let root = relocate::migrate(&old_root, &relocate::new_root(&old_root));
            let paths = Paths::new(root);
            // profile folders named after their profiles ("PvP 1.8.9" instead of "pdb2db8a7")
            store::sync_folders(&paths, &[]);
            net::init_checked(paths.root.join("cache").join("checked.json"));
            if Settings::load(&paths).discord_rpc {
                start_discord(&paths);
                discord::set("In the launcher", &format!("Minecraft {}", config::MC_VERSION));
            }
            if let Err(e) = build_tray(app) {
                eprintln!("tray: {e}");
            }
            app.manage(AppState {
                paths,
                busy: AtomicBool::new(false),
                games: Mutex::new(Vec::new()),
                startup_play: Mutex::new(shortcuts::play_arg(std::env::args())),
                log: Mutex::new(std::collections::VecDeque::new()),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            prewarm,
            get_info,
            login_microsoft,
            device_start,
            device_poll,
            select_account,
            remove_account,
            save_settings,
            save_profile,
            delete_profile,
            launch,
            kill_game,
            create_shortcut,
            mods_check,
            storage_report,
            storage_clean,
            storage_open,
            modrinth_install_to,
            mods_check_fix,
            take_startup_play,
            repair,
            news,
            release_notes,
            social,
            mods_list,
            mod_toggle,
            profile_mods,
            profile_mod_toggle,
            mod_delete,
            pack_fix_nested,
            mods_updates,
            mod_update,
            modrinth_search,
            modrinth_installed,
            carry_plan,
            carry_apply,
            modrinth_install,
            open_folder,
            open_file,
            skins_list,
            skin_add,
            skin_import,
            skin_update,
            skin_delete,
            skin_apply,
            skin_current,
            capes_list,
            cape_apply,
            crash_list,
            crash_read,
            import_scan,
            import_folder,
            import_apply,
            import_instance,
            icon_names,
            icons,
            icon_upload,
            profile_duplicate,
            profile_export,
            profile_import,
            shots_list,
            replays_list,
            profile_share,
            profile_import_code,
            clips_list,
            gallery_delete,
            shot_copy,
            shot_share,
            shot_save_edit,
            shot_link,
            server_get,
            server_post,
            cosmetics_catalog,
            cosmetic_texture,
            cosmetics_get,
            cosmetics_save,
            modpack_install,
            modpack_install_file,
            modpack_lookup,
            pack_inspect,
            optimise_scan,
            optimise_apply,
            open_logs_window,
            log_backlog,
            log_clear,
            game_stats,
            play_log,
            upload_log
        ])
        .run(tauri::generate_context!())
        .expect("error while running Com Client Launcher");
}
