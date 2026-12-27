//! The phone's side: a small Kotlin plugin (gen/android/…/DevicePlugin.kt)
//! keeps downloads alive in the background, opens and shares files, receives
//! links from other apps, and unpacks the video tools inside the app.

use crate::state::{ShellExt, incoming, say};
use baaz_engine::{Event, Fault, FaultCode, Result, Settings, tools::ToolSet};
use jni::{JNIEnv, JavaVM, objects::{GlobalRef, JObject}};
use parking_lot::Mutex;
use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{Duration, Instant};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::plugin::{Builder, PluginHandle, TauriPlugin};
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, Wry};

#[cfg(target_os = "ios")]
compile_error!("Baaz for iPhone is not written yet; docs/STRUCTURE.md says what it would need");

struct Device(PluginHandle<Wry>);

/// What the notification last said, so it changes at most once a second.
#[derive(Default)]
struct Shown(Mutex<Option<Instant>>);

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new("device")
        .setup(|app, api| {
            app.manage(Device(api.register_android_plugin("app.baaz.dm", "DevicePlugin")?));
            app.manage(Shown::default());
            Ok(())
        })
        .build()
}

fn call(app: &AppHandle, command: &str, args: Value) -> Result<Value> {
    let answer = app.state::<Device>().0.run_mobile_plugin::<Value>(command, args);
    answer.map_err(|e| Fault::new(FaultCode::Unsupported, e.to_string()))
}

pub fn run(app: &AppHandle, command: &str, args: Value) -> Result<()> {
    call(app, command, args).map(drop)
}

pub fn file(app: &AppHandle, command: &str, path: &Path, mime: Option<String>) -> Result<()> {
    run(app, command, json!({ "path": path, "mime": mime }))
}

/// Kotlin's `Background` object, once the app has started.
static BACKGROUND: OnceLock<(JavaVM, GlobalRef)> = OnceLock::new();

#[unsafe(no_mangle)]
pub extern "system" fn Java_app_baaz_dm_Background_attach(env: JNIEnv, me: JObject) {
    if let (Ok(vm), Ok(me)) = (env.get_java_vm(), env.new_global_ref(me)) {
        let _ = BACKGROUND.set((vm, me));
    }
}

/// Reaches the phone even when the app has been swiped away and has no window,
/// which `run` cannot.
fn tell(message: Value) {
    let Some((vm, me)) = BACKGROUND.get() else { return };
    let told = vm.attach_current_thread().and_then(|mut env| {
        let text = env.new_string(message.to_string())?;
        env.call_method(me, "tell", "(Ljava/lang/String;)V", &[(&text).into()]).map(drop)
    });
    if let Err(e) = told {
        tracing::warn!("background: {e}");
    }
}

/// The public Downloads folder, where every other app can find the files.
pub fn downloads(app: &AppHandle) -> PathBuf {
    let folder = call(app, "places", json!({})).ok().and_then(|v| v["downloads"].as_str().map(PathBuf::from));
    folder.unwrap_or_else(|| "/storage/emulated/0/Download/Baaz".into())
}

/// The screens. Android names an activity when the app is opened again after it
/// was swiped away while a download kept it alive.
#[allow(unused_mut, unused_variables)]
pub fn window(app: &AppHandle, activity: Option<i32>) -> tauri::Result<()> {
    let mut b = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()));
    #[cfg(target_os = "android")]
    if let Some(id) = activity {
        b = b.activity_id(id);
    }
    b.build().map(drop)
}

pub fn start(app: &AppHandle) -> tauri::Result<()> {
    window(app, None)?;
    bars(app, &app.shell().engine.settings());

    let handle = app.clone();
    let told: Channel<Value> = Channel::new(move |body| {
        if let InvokeResponseBody::Json(text) = body
            && let Ok(v) = serde_json::from_str::<Value>(&text)
        {
            match v["type"].as_str() {
                Some("share") => handle.ask(incoming(v["text"].as_str().unwrap_or_default(), "share")),
                Some("pause") => handle.shell().engine.pause_all(),
                Some("back") => handle.tell(json!({ "type": "back" })),
                _ => {}
            }
        }
        Ok(())
    });
    run(app, "listen", json!({ "channel": told })).map_err(broken)?;

    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        // A few seconds after installing or updating, nothing on later starts.
        match app.state::<Device>().0.run_mobile_plugin_async::<ToolSet>("prepareTools", json!({})).await {
            Ok(set) => app.shell().engine.use_bundled_tools(set),
            Err(e) => tracing::error!("video tools: {e}"),
        }
    });
    Ok(())
}

fn broken(f: Fault) -> tauri::Error {
    tauri::Error::Io(std::io::Error::other(f.message))
}

/// The system's bars follow the app's own light or dark look.
fn bars(app: &AppHandle, s: &Settings) {
    let _ = run(app, "bars", json!({ "theme": s.theme }));
}

pub fn on_event(app: &AppHandle, e: &Event) {
    match e {
        Event::Tick { speed, items, .. } => {
            let shown = app.state::<Shown>();
            let mut last = shown.0.lock();
            if items.is_empty() {
                if last.take().is_some() {
                    tell(json!({ "type": "rest" }));
                }
                return;
            }
            if last.is_some_and(|t| t.elapsed() < Duration::from_millis(950)) {
                return;
            }
            *last = Some(Instant::now());
            let (mut done, mut total) = (0, Some(0));
            for i in items {
                done += i.downloaded;
                total = total.zip(i.total).map(|(a, b)| a + b);
            }
            let names: Vec<_> = items.iter().filter_map(|i| app.shell().engine.get(&i.id)).map(|d| d.name).collect();
            tell(json!({
                "type": "work",
                "title": match names.as_slice() { [one] => one.clone(), many => format!("{} {}", many.len(), say(app, "downloads", "downloads")) },
                "speed": speed,
                "percent": total.filter(|t| *t > 0).map(|t| (done * 100 / t).min(100)),
                "pause": say(app, "Pause", "Rokein"),
            }));
        }
        Event::Settings { settings } => bars(app, settings),
        Event::Finished { download } => tell(json!({
            "type": "finished", "title": download.name, "text": say(app, "Download finished", "Download mukammal"),
            "path": download.path, "mime": download.mime, "notify": app.shell().engine.settings().notify,
        })),
        Event::Failed { download } => tell(json!({
            "type": "finished", "title": download.name, "text": say(app, "Download failed", "Download nakaam"),
            "path": null, "mime": null, "notify": app.shell().engine.settings().notify,
        })),
        _ => {}
    }
}
