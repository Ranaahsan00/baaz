//! The app around the engine: opens the windows, passes messages, and looks
//! after everything that differs between computers and phones.

mod commands;
mod logins;
mod state;

#[cfg(desktop)]
mod cli;
#[cfg(desktop)]
mod desktop;
#[cfg(desktop)]
mod link;
#[cfg(mobile)]
mod mobile;

#[cfg(desktop)]
use baaz_engine::Event;
use baaz_engine::{Engine, EngineConfig, Login, store::Store};
use parking_lot::Mutex;
use state::{Shell, ShellExt};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Manager, RunEvent};

/// `owner/name` on GitHub and the website's address; see build.rs.
pub const REPO: &str = env!("BAAZ_REPO");
pub const SITE: &str = env!("BAAZ_SITE");

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut b = tauri::Builder::default();
    #[cfg(desktop)]
    {
        // First, so a second start only wakes up the one already running.
        b = b
            .plugin(tauri_plugin_single_instance::init(|app, args, _| desktop::obey(app, cli::parse(args.into_iter().skip(1)))))
            .plugin(tauri_plugin_autostart::Builder::new().args(["--autostart"]).build())
            .plugin(tauri_plugin_deep_link::init())
            .plugin(tauri_plugin_notification::init())
            .plugin(tauri_plugin_opener::init())
            .plugin(
                tauri_plugin_window_state::Builder::new()
                    .with_state_flags({
                        use tauri_plugin_window_state::StateFlags as F;
                        F::SIZE | F::POSITION | F::MAXIMIZED
                    })
                    .with_filter(|label| label == "main")
                    .build(),
            )
            .manage(desktop::Desk::default());
    }
    #[cfg(mobile)]
    {
        b = b.plugin(mobile::plugin());
    }
    let app = b
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            commands::snapshot, commands::add, commands::probe, commands::media, commands::cancel_lookup,
            commands::grab, commands::peek, commands::expand, commands::read_list, commands::export_list,
            commands::start, commands::pause, commands::pause_all, commands::resume_all, commands::remove,
            commands::restart, commands::relink, commands::edit, commands::reorder, commands::missing,
            commands::checksum, commands::open_file, commands::open_folder, commands::share_file, commands::open_url,
            commands::read_text_file, commands::write_text_file, commands::save_queue, commands::delete_queue,
            commands::run_queue, commands::save_settings, commands::save_login, commands::remove_login,
            commands::stats, commands::install_tools, commands::answer_pair, commands::unpair,
            commands::save_extension, commands::power, commands::check_update, commands::prompt_get,
            commands::prompt_answer, commands::show_main, commands::leave,
        ])
        .setup(|app| {
            let app = app.handle();
            let (data, downloads) = places(app)?;
            let store = Store::open(data.join("app"))?;
            let logins: Arc<Mutex<HashMap<String, String>>> = Arc::default();
            let engine = tauri::async_runtime::block_on(async {
                let logins = logins.clone();
                Engine::open(EngineConfig {
                    data_dir: data.clone(),
                    download_dir: downloads,
                    password: Arc::new(move |l: &Login| logins.lock().get(&l.host).cloned()),
                })
            })?;
            *logins.lock() = logins::load(&store, &engine.settings().logins);
            app.manage(Shell::new(
                engine,
                data,
                store,
                logins,
            ));
            tauri::async_runtime::spawn(pass_events(app.clone()));
            start(app)?;
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("Baaz could not start");

    app.run(|app, e| match e {
        #[cfg(desktop)]
        RunEvent::WindowEvent { label, event: tauri::WindowEvent::Destroyed, .. } => {
            if label == "main" {
                desktop::main_closed(app);
            } else if let Some(id) = label.strip_prefix("prompt-") {
                app.shell().prompts.lock().remove(id);
            }
        }
        #[cfg(mobile)]
        RunEvent::WindowEvent { event: tauri::WindowEvent::Destroyed, .. } => app.shell().screen_closed(),
        #[cfg(target_os = "android")]
        RunEvent::ActivityRequested { activity_id, .. } => {
            if let Err(e) = mobile::window(app, Some(activity_id)) {
                tracing::error!("window: {e}");
            }
        }
        #[cfg(target_os = "macos")]
        RunEvent::Reopen { .. } => desktop::show_main(app),
        RunEvent::ExitRequested { code, api, .. } => {
            if app.shell().quitting.load(Ordering::SeqCst) {
                return;
            }
            api.prevent_exit();
            if code.is_none() {
                return; // The last window closed; Baaz lives on in the tray.
            }
            app.shell().quitting.store(true, Ordering::SeqCst);
            let app = app.clone();
            tauri::async_runtime::spawn(async move {
                app.shell().engine.close().await;
                app.exit(0);
            });
        }
        _ => {}
    });
}

/// Where our own files and the user's downloads go.
fn places(app: &AppHandle) -> tauri::Result<(PathBuf, PathBuf)> {
    #[cfg(mobile)]
    return Ok((app.path().app_data_dir()?, mobile::downloads(app)));
    #[cfg(desktop)]
    {
        let downloads = app.path().download_dir().or_else(|_| app.path().home_dir())?.join("Baaz");
        // A folder named "baaz-data" beside the program makes it portable.
        let beside = std::env::current_exe().ok().and_then(|p| Some(p.parent()?.join("baaz-data"))).filter(|p| p.is_dir());
        let data = match std::env::var_os("BAAZ_HOME").map(PathBuf::from).or(beside) {
            Some(d) => d,
            None => app.path().app_local_data_dir()?,
        };
        Ok((data, downloads))
    }
}

#[cfg(desktop)]
fn start(app: &AppHandle) -> tauri::Result<()> {
    use tauri_plugin_deep_link::DeepLinkExt;
    let settings = app.shell().engine.settings();
    desktop::tray(app)?;
    desktop::apply(app, &settings);
    desktop::refresh_extension(app);
    tauri::async_runtime::spawn(link::serve(app.clone()));
    tauri::async_runtime::spawn(desktop::watch_clipboard(app.clone()));
    // Windows and Linux hand us baaz:// links on the command line.
    let handle = app.clone();
    app.deep_link().on_open_url(move |e| {
        if cfg!(target_os = "macos") {
            desktop::obey(&handle, cli::parse(e.urls().into_iter().map(String::from)));
        }
    });
    let mut ask = cli::parse(std::env::args().skip(1));
    ask.hidden |= settings.start_hidden && std::env::args().any(|a| a == "--autostart");
    desktop::obey(app, ask);
    Ok(())
}

#[cfg(mobile)]
fn start(app: &AppHandle) -> tauri::Result<()> {
    mobile::start(app)
}

/// Forwards what the engine says to the windows and to the system around them.
async fn pass_events(app: AppHandle) {
    use tokio::sync::broadcast::error::RecvError;
    let mut events = app.shell().engine.subscribe();
    loop {
        match events.recv().await {
            Ok(e) => {
                #[cfg(desktop)]
                desktop::on_event(&app, &e);
                #[cfg(mobile)]
                mobile::on_event(&app, &e);
                // Numbers nobody can see are not worth waking a window for.
                #[cfg(desktop)]
                if matches!(e, Event::Tick { .. }) && !desktop::window_visible(&app) {
                    continue;
                }
                app.tell(e);
            }
            Err(RecvError::Lagged(_)) => app.tell(serde_json::json!({ "type": "reload" })),
            Err(RecvError::Closed) => break,
        }
    }
}
