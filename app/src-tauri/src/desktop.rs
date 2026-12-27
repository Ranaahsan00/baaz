//! Everything around the screens on a computer: windows, tray, notifications,
//! clipboard, sleep and shutdown, and the browser extension's folder.

use crate::cli::Ask;
use crate::state::{Given, ShellExt, incoming, say};
use baaz_engine::{DownloadView, Event, Fault, Live, Result, Settings, WhenDone};
use include_dir::{Dir, include_dir};
use parking_lot::Mutex;
use serde_json::json;
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use std::time::Duration;
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::utils::config::Color;
use tauri::window::{ProgressBarState, ProgressBarStatus};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use tokio_util::sync::CancellationToken;

static EXTENSION: Dir<'_> = include_dir!("$CARGO_MANIFEST_DIR/../../extension/dist/chrome");
const COUNTDOWN: u64 = 60;
const NIGHT: Color = Color(18, 23, 35, 255);

#[derive(Clone, Default)]
pub struct Now {
    pub speed: u64,
    pub items: Vec<Live>,
}

/// What the desktop side remembers between events.
#[derive(Default)]
pub struct Desk {
    now: Mutex<Now>,
    settings: Mutex<Option<Settings>>,
    opening: Mutex<()>,
    told_about_tray: std::sync::atomic::AtomicBool,
}

pub fn now(app: &AppHandle) -> Now {
    app.state::<Desk>().now.lock().clone()
}

/// The few words the app says outside its own windows.
// ------------------------------------------------------------------ windows

fn builder<'a>(app: &'a AppHandle, label: &'a str, url: &str) -> WebviewWindowBuilder<'a, tauri::Wry, AppHandle> {
    WebviewWindowBuilder::new(app, label, WebviewUrl::App(url.into()))
        .title("Baaz")
        // The screens take dropped links themselves.
        .disable_drag_drop_handler()
        .background_color(NIGHT)
        .data_directory(app.shell().data_dir.join("webview"))
}

/// Windows can only be made away from the event loop, hence the thread.
fn off_loop(app: &AppHandle, f: impl FnOnce(&AppHandle) -> tauri::Result<()> + Send + 'static) {
    let app = app.clone();
    std::thread::spawn(move || {
        if let Err(e) = f(&app) {
            tracing::error!("window: {e}");
        }
    });
}

pub fn show_main(app: &AppHandle) {
    off_loop(app, |app| {
        let desk = app.state::<Desk>();
        let _one = desk.opening.lock();
        if let Some(w) = app.get_webview_window("main") {
            w.unminimize()?;
            w.show()?;
            return w.set_focus();
        }
        let w = builder(app, "main", "index.html").inner_size(1180.0, 780.0).min_inner_size(400.0, 560.0).center().build()?;
        w.set_focus()
    });
}

/// Asks about one download in a small window of its own.
pub async fn prompt(app: &AppHandle, given: Given) -> Result<(), String> {
    let id = uuid::Uuid::new_v4().simple().to_string();
    app.shell().prompts.lock().insert(id.clone(), given);
    let (app2, id2) = (app.clone(), id.clone());
    let made = tokio::task::spawn_blocking(move || {
        let w = builder(&app2, &format!("prompt-{id2}"), &format!("index.html#prompt/{id2}"))
            .inner_size(540.0, 525.0)
            .min_inner_size(400.0, 360.0)
            .always_on_top(true)
            .center()
            .build()?;
        w.set_focus()
    })
    .await;
    match made {
        Ok(Ok(())) => Ok(()),
        other => {
            app.shell().prompts.lock().remove(&id);
            Err(format!("{other:?}"))
        }
    }
}

fn mini(app: &AppHandle, on: bool) {
    match (app.get_webview_window("mini"), on) {
        (Some(w), false) => drop(w.destroy()),
        (None, true) => off_loop(app, |app| {
            let w = builder(app, "mini", "index.html#mini")
                .inner_size(196.0, 54.0)
                .decorations(false)
                .resizable(false)
                .maximizable(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .focused(false)
                .visible(false)
                .build()?;
            if let Some(m) = w.primary_monitor()? {
                let (area, size) = (m.work_area(), w.outer_size()?);
                let gap = (24.0 * m.scale_factor()) as i32;
                w.set_position(tauri::PhysicalPosition::new(
                    area.position.x + area.size.width as i32 - size.width as i32 - gap,
                    area.position.y + area.size.height as i32 - size.height as i32 - gap,
                ))?;
            }
            w.show()
        }),
        _ => {}
    }
}

/// The main window was closed. Baaz goes on in the tray without it, which
/// also gives back the memory the window used.
pub fn main_closed(app: &AppHandle) {
    let shell = app.shell();
    shell.screen_closed();
    if shell.quitting.load(Ordering::SeqCst) {
        return;
    }
    if !shell.engine.settings().close_to_tray {
        return app.exit(0);
    }
    let desk = app.state::<Desk>();
    if shell.engine.list().iter().any(|d| d.status.is_active()) && !desk.told_about_tray.swap(true, Ordering::SeqCst) {
        notify(
            app,
            say(app, "Baaz keeps downloading", "Baaz download jari rakhega"),
            say(app, "Click its icon near the clock to open it again.", "Dobara kholne ke liye ghari ke paas wale icon par click karein."),
        );
    }
}

pub fn window_visible(app: &AppHandle) -> bool {
    app.webview_windows().values().any(|w| w.is_visible().unwrap_or(false) && !w.is_minimized().unwrap_or(false))
}

// --------------------------------------------------------------------- tray

pub fn tray(app: &AppHandle) -> tauri::Result<()> {
    TrayIconBuilder::with_id("tray")
        .icon(tauri::include_image!("icons/tray.png"))
        .tooltip("Baaz")
        .menu(&tray_menu(app)?)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, e| {
            let engine = app.shell().engine.clone();
            match e.id().as_ref() {
                "open" => show_main(app),
                "add" => app.ask(incoming("", "manual")),
                "pause" => engine.pause_all(),
                // Starting downloads needs the runtime, which menu clicks are not in.
                "resume" => drop(tauri::async_runtime::spawn(async move { engine.resume_all() })),
                "limit" => drop(tauri::async_runtime::spawn(async move {
                    let mut s = engine.settings();
                    s.speed_limit_on = !s.speed_limit_on;
                    let _ = engine.save_settings(s);
                })),
                "quit" => app.exit(0),
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, e| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                show_main(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(())
}

fn tray_menu(app: &AppHandle) -> tauri::Result<Menu<tauri::Wry>> {
    let item = |id: &str, en, ur| MenuItem::with_id(app, id, say(app, en, ur), true, None::<&str>);
    let limited = app.shell().engine.settings().speed_limit_on;
    Menu::with_items(
        app,
        &[
            &item("open", "Open Baaz", "Baaz kholein")?,
            &item("add", "Add download…", "Naya download…")?,
            &PredefinedMenuItem::separator(app)?,
            &item("resume", "Resume all", "Sab chalayein")?,
            &item("pause", "Pause all", "Sab rokein")?,
            &CheckMenuItem::with_id(app, "limit", say(app, "Speed limit", "Speed ki had"), true, limited, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &item("quit", "Quit", "Band karein")?,
        ],
    )
}

fn show_progress(app: &AppHandle, now: &Now) {
    let text = if now.items.is_empty() {
        "Baaz".to_string()
    } else {
        format!("Baaz: {} × {:.1} MB/s", now.items.len(), now.speed as f64 / 1_048_576.0)
    };
    if let Some(t) = app.tray_by_id("tray") {
        let _ = t.set_tooltip(Some(text));
    }
    if let Some(w) = app.get_webview_window("main") {
        let (got, all) = now.items.iter().filter_map(|i| Some((i.downloaded, i.total?))).fold((0, 0), |a, b| (a.0 + b.0, a.1 + b.1));
        let (status, progress) = match all {
            _ if now.items.is_empty() => (ProgressBarStatus::None, None),
            0 => (ProgressBarStatus::Indeterminate, None),
            _ => (ProgressBarStatus::Normal, Some(got * 100 / all)),
        };
        let _ = w.set_progress_bar(ProgressBarState { status: Some(status), progress });
    }
}

// ------------------------------------------------------------------- events

pub fn on_event(app: &AppHandle, e: &Event) {
    match e {
        Event::Tick { speed, items, .. } => {
            let desk = app.state::<Desk>();
            let mut now = desk.now.lock();
            // Nothing before and nothing now: leave the tray alone.
            if now.items.is_empty() && items.is_empty() {
                return;
            }
            *now = Now { speed: *speed, items: items.clone() };
            show_progress(app, &now);
        }
        Event::Settings { settings } => apply(app, settings),
        Event::Finished { download } => {
            mark_as_from_the_web(download);
            if app.shell().engine.settings().scan_files {
                scan(app, download);
            }
            away(app, say(app, "Download finished", "Download mukammal"), &download.name);
        }
        Event::Failed { download } => away(app, say(app, "Download failed", "Download nakaam"), &download.name),
        Event::QueueDone { queue } if queue.when_done != WhenDone::Nothing => countdown(app, queue.when_done),
        _ => {}
    }
}

/// Makes the computer match the settings; called at the start and on changes.
pub fn apply(app: &AppHandle, s: &Settings) {
    let desk = app.state::<Desk>();
    let old = desk.settings.lock().replace(s.clone());
    let changed = |f: fn(&Settings) -> bool| old.as_ref().map(f) != Some(f(s));
    if changed(|s| s.mini_window) {
        mini(app, s.mini_window);
    }
    // Only touch autostart when the user does, not on every start.
    if old.as_ref().is_some_and(|o| o.autostart != s.autostart) {
        let auto = app.autolaunch();
        if let Err(e) = if s.autostart { auto.enable() } else { auto.disable() } {
            tracing::warn!("autostart: {e}");
        }
    }
    if (changed(|s| s.speed_limit_on) || changed(|s| s.language == "ur"))
        && let (Some(t), Ok(menu)) = (app.tray_by_id("tray"), tray_menu(app))
    {
        let _ = t.set_menu(Some(menu));
    }
}

fn notify(app: &AppHandle, title: &str, body: &str) {
    if let Err(e) = app.notification().builder().title(title).body(body).show() {
        tracing::warn!("notification: {e}");
    }
}

/// A notification, unless the user is looking at the app anyway.
fn away(app: &AppHandle, title: &str, body: &str) {
    let looking = app.get_webview_window("main").is_some_and(|w| w.is_focused().unwrap_or(false));
    if app.shell().engine.settings().notify && !looking {
        notify(app, title, body);
    }
}

// -------------------------------------------------------------------- files

pub fn open(app: &AppHandle, target: &str) -> Result<()> {
    let o = app.opener();
    let r = if target.starts_with("http") { o.open_url(target, None::<&str>) } else { o.open_path(target, None::<&str>) };
    r.map_err(|e| Fault::other(e.to_string()))
}

/// Lets Windows warn before running a downloaded program, as it does for
/// files that came through a browser.
#[cfg_attr(not(windows), allow(unused_variables))]
fn mark_as_from_the_web(d: &DownloadView) {
    #[cfg(windows)]
    let _ = std::fs::write(format!("{}:Zone.Identifier", d.path), "[ZoneTransfer]\r\nZoneId=3\r\n");
}

/// Has the antivirus that is already on the computer look at the file.
fn scan(app: &AppHandle, d: &DownloadView) {
    #[cfg(windows)]
    let (program, args, bad) = {
        let base = std::env::var_os("ProgramFiles").unwrap_or_else(|| r"C:\Program Files".into());
        (PathBuf::from(base).join(r"Windows Defender\MpCmdRun.exe"), vec!["-Scan", "-ScanType", "3", "-File"], 2)
    };
    #[cfg(not(windows))]
    let (program, args, bad) = (PathBuf::from("clamscan"), vec!["--no-summary"], 1);
    let mut cmd = tokio::process::Command::new(program);
    cmd.args(args).arg(&d.path);
    #[cfg(windows)]
    cmd.creation_flags(0x0800_0000); // no console window
    let (app, name) = (app.clone(), d.name.clone());
    tauri::async_runtime::spawn(async move {
        match cmd.output().await {
            Ok(o) if o.status.code() == Some(bad) => {
                notify(&app, say(&app, "Virus found", "Virus mila"), &name);
                app.ask(json!({ "type": "notice", "tone": "bad", "text": "The virus scan found a problem in {name}. Do not open it.", "name": name }));
            }
            Ok(_) => {}
            Err(e) => tracing::info!("virus scan not possible: {e}"),
        }
    });
}

fn extension_dir(app: &AppHandle) -> Result<PathBuf> {
    let base = app.path().document_dir().or_else(|_| app.path().home_dir()).map_err(|e| Fault::other(e.to_string()))?;
    Ok(base.join("Baaz").join("Browser extension"))
}

pub fn save_extension(app: &AppHandle, show: bool) -> Result<PathBuf> {
    if EXTENSION.get_file("manifest.json").is_none() {
        return Err(Fault::other("This copy of Baaz was built without the browser extension"));
    }
    let dir = extension_dir(app)?;
    std::fs::create_dir_all(&dir)?;
    EXTENSION.extract(&dir)?;
    if show {
        open(app, &dir.to_string_lossy())?;
    }
    Ok(dir)
}

/// After an update, brings the copy the browser uses up to date as well.
pub fn refresh_extension(app: &AppHandle) {
    let ours = EXTENSION.get_file("manifest.json").map(|f| f.contents());
    let theirs = extension_dir(app).ok().and_then(|d| std::fs::read(d.join("manifest.json")).ok());
    if theirs.is_some() && theirs.as_deref() != ours && ours.is_some() {
        let _ = save_extension(app, false);
    }
}

// ------------------------------------------------------------- command line

pub fn obey(app: &AppHandle, ask: Ask) {
    if ask.quit {
        return app.exit(0);
    }
    let engine = app.shell().engine.clone();
    let list = ask.downloads();
    if ask.start_queue {
        let engine = engine.clone();
        tauri::async_runtime::spawn(async move { engine.run_queue(baaz_engine::MAIN_QUEUE, true) });
    }
    if list.is_empty() {
        if !ask.hidden && !ask.start_queue {
            show_main(app);
        }
    } else if ask.silent || ask.later {
        tauri::async_runtime::spawn(async move { engine.add_all(list) });
    } else {
        app.ask(incoming(&ask.urls.join("\n"), "manual"));
    }
}

// ---------------------------------------------------------------- clipboard

/// Changes whenever anything is copied, so the clipboard itself is only opened
/// when there is something new in it.
fn copies() -> Option<u32> {
    #[cfg(windows)]
    return Some(unsafe { windows_sys::Win32::System::DataExchange::GetClipboardSequenceNumber() });
    #[cfg(not(windows))]
    None
}

pub async fn watch_clipboard(app: AppHandle) {
    let read = |app: &AppHandle| app.clipboard().read_text().unwrap_or_default();
    let mut seen = (copies(), String::new());
    let mut on = false;
    loop {
        tokio::time::sleep(Duration::from_millis(1200)).await;
        let s = app.shell().engine.settings();
        if s.watch_clipboard != on {
            // Whatever was copied before switching this on does not count.
            on = s.watch_clipboard;
            seen = (copies(), if on { read(&app) } else { String::new() });
        }
        if !on || seen.0.is_some() && seen.0 == copies() {
            continue;
        }
        let text = read(&app);
        if text == seen.1 {
            continue;
        }
        seen = (copies(), text.clone());
        let ours = app.webview_windows().values().any(|w| w.is_focused().unwrap_or(false));
        if !ours && worth_offering(&text, &s) {
            app.ask(incoming(text.trim(), "clipboard"));
        }
    }
}

/// Only links to files we handle and video pages, and nothing around them.
fn worth_offering(text: &str, s: &Settings) -> bool {
    let words: Vec<&str> = text.split_whitespace().take(51).collect();
    let good = |w: &&str| {
        let Ok(u) = url::Url::parse(w) else { return false };
        if !baaz_engine::net::SCHEMES.contains(&u.scheme()) {
            return false;
        }
        let ext = Path::new(u.path()).extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
        s.browser.exts.contains(&ext) || is_video_page(&u)
    };
    !words.is_empty() && words.len() <= 50 && words.iter().all(good)
}

fn is_video_page(u: &url::Url) -> bool {
    let host = u.host_str().unwrap_or("").trim_start_matches("www.").trim_start_matches("m.");
    match host {
        "youtube.com" | "music.youtube.com" => ["/watch", "/shorts/", "/playlist", "/live/"].iter().any(|p| u.path().starts_with(p)),
        "youtu.be" | "fb.watch" | "vimeo.com" | "dai.ly" => u.path().len() > 1,
        "dailymotion.com" => u.path().starts_with("/video/"),
        "tiktok.com" => u.path().contains("/video/"),
        "vm.tiktok.com" | "vt.tiktok.com" => true,
        "instagram.com" => u.path().starts_with("/reel") || u.path().starts_with("/p/"),
        "facebook.com" => u.path().contains("/videos/") || u.path().starts_with("/watch") || u.path().starts_with("/reel") || u.path().starts_with("/share/"),
        _ => false,
    }
}

// -------------------------------------------------------- sleep and shutdown

fn countdown(app: &AppHandle, what: WhenDone) {
    let stop = CancellationToken::new();
    std::mem::replace(&mut *app.shell().power.lock(), stop.clone()).cancel();
    app.ask(json!({ "type": "power", "action": what, "seconds": COUNTDOWN }));
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        tokio::select! {
            _ = tokio::time::sleep(Duration::from_secs(COUNTDOWN)) => act(&app, what),
            _ = stop.cancelled() => app.tell(json!({ "type": "power", "action": "nothing", "seconds": 0 })),
        }
    });
}

pub fn act(app: &AppHandle, what: WhenDone) {
    app.tell(json!({ "type": "power", "action": "nothing", "seconds": 0 }));
    match what {
        WhenDone::Nothing => {}
        WhenDone::Quit => app.exit(0),
        WhenDone::Sleep => {
            #[cfg(windows)]
            unsafe {
                windows_sys::Win32::System::Power::SetSuspendState(false, false, false);
            }
            #[cfg(target_os = "macos")]
            run("pmset", &["sleepnow"]);
            #[cfg(target_os = "linux")]
            run("systemctl", &["suspend"]);
        }
        WhenDone::Shutdown => {
            let app = app.clone();
            tauri::async_runtime::spawn(async move {
                app.shell().engine.close().await;
                #[cfg(windows)]
                run("shutdown", &["/s", "/t", "0"]);
                #[cfg(target_os = "macos")]
                run("osascript", &["-e", "tell application \"System Events\" to shut down"]);
                #[cfg(target_os = "linux")]
                run("systemctl", &["poweroff"]);
                app.shell().quitting.store(true, Ordering::SeqCst);
                app.exit(0);
            });
        }
    }
}

fn run(program: &str, args: &[&str]) {
    let mut c = std::process::Command::new(program);
    c.args(args);
    #[cfg(windows)]
    std::os::windows::process::CommandExt::creation_flags(&mut c, 0x0800_0000);
    if let Err(e) = c.spawn() {
        tracing::error!("{program}: {e}");
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offers_files_and_videos_but_not_ordinary_pages() {
        let s = Settings::default();
        let yes = |t: &str| worth_offering(t, &s);
        assert!(yes("https://a.com/setup.EXE?x=1"));
        assert!(yes("https://www.youtube.com/watch?v=aqz-KE-bpKQ"));
        assert!(yes("https://a.com/1.zip\nhttps://a.com/2.zip"));
        assert!(!yes("https://a.com/article"));
        assert!(!yes("see https://a.com/1.zip"));
        assert!(!yes("https://www.youtube.com/"));
        assert!(!yes(""));
    }
}
