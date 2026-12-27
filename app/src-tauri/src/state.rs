//! What the windows, the tray and the browser link share.

use baaz_engine::{Engine, Header, NewDownload, Probe, store::Store};
use parking_lot::Mutex;
use serde::Serialize;
use serde_json::{Value, json};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use tauri::{AppHandle, Emitter, Manager, State};
use tokio_util::sync::CancellationToken;

/// A download caught in the browser, waiting in its small window.
pub struct Given {
    pub download: NewDownload,
    pub probe: Probe,
}

pub struct Shell {
    pub engine: Engine,
    #[cfg_attr(mobile, allow(dead_code))]
    pub data_dir: PathBuf,
    #[cfg(mobile)]
    pub store: Store,
    /// The link check, quality list or site search the screen is waiting for.
    lookup: Mutex<CancellationToken>,
    /// Messages for the main window while it is closed or still loading.
    waiting: Mutex<Option<Vec<Value>>>,
    /// Cookies and referers of links the browser sent, so a list can be shown
    /// and edited without the screen ever holding them.
    known: Mutex<HashMap<String, Vec<Header>>>,
    pub prompts: Mutex<HashMap<String, Given>>,
    /// Passwords of the saved site logins, by host.
    pub logins: std::sync::Arc<Mutex<HashMap<String, String>>>,
    pub power: Mutex<CancellationToken>,
    pub quitting: AtomicBool,
    #[cfg(desktop)]
    pub link: crate::link::Link,
}

impl Shell {
    pub fn new(
        engine: Engine,
        data_dir: PathBuf,
        store: Store,
        logins: std::sync::Arc<Mutex<HashMap<String, String>>>,
    ) -> Self {
        Self {
            engine,
            #[cfg(desktop)]
            link: crate::link::Link::open(store),
            data_dir,
            #[cfg(mobile)]
            store,
            lookup: Mutex::default(),
            waiting: Mutex::new(Some(vec![])),
            known: Mutex::default(),
            prompts: Mutex::default(),
            logins,
            power: Mutex::default(),
            quitting: AtomicBool::new(false),
        }
    }

    /// Starts a new lookup and stops the one before it.
    pub fn new_lookup(&self) -> CancellationToken {
        let fresh = CancellationToken::new();
        std::mem::replace(&mut *self.lookup.lock(), fresh.clone()).cancel();
        fresh
    }

    pub fn cancel_lookup(&self) {
        self.lookup.lock().cancel();
    }

    /// The main window has loaded and listens.
    pub fn screen_ready(&self) -> Vec<Value> {
        self.waiting.lock().take().unwrap_or_default()
    }

    pub fn screen_closed(&self) {
        *self.waiting.lock() = Some(vec![]);
    }

    pub fn remember(&self, list: &[NewDownload]) {
        let mut known = self.known.lock();
        if known.len() > 5000 {
            known.clear();
        }
        known.extend(list.iter().filter(|d| !d.headers.is_empty()).map(|d| (d.url.clone(), d.headers.clone())));
    }

    pub fn headers_for(&self, url: &str) -> Vec<Header> {
        self.known.lock().get(url).cloned().unwrap_or_default()
    }

    /// Adds back what `remember` kept.
    pub fn complete(&self, d: &mut NewDownload) {
        for h in self.headers_for(&d.url) {
            if !d.headers.iter().any(|x| x.name.eq_ignore_ascii_case(&h.name)) {
                d.headers.push(h);
            }
        }
    }
}

pub trait ShellExt {
    fn shell(&self) -> State<'_, Shell>;
    /// Tells every open window. Lost if none is open.
    fn tell<T: Serialize + Clone>(&self, event: T);
    /// Tells the main window, opening it if need be.
    fn ask(&self, event: Value);
}

impl ShellExt for AppHandle {
    fn shell(&self) -> State<'_, Shell> {
        self.state::<Shell>()
    }

    fn tell<T: Serialize + Clone>(&self, event: T) {
        let _ = self.emit("engine", event);
    }

    fn ask(&self, event: Value) {
        let shell = self.shell();
        let mut waiting = shell.waiting.lock();
        match waiting.as_mut() {
            Some(list) => list.push(event),
            None => {
                let _ = self.emit_to("main", "engine", event);
            }
        }
        drop(waiting);
        #[cfg(desktop)]
        crate::desktop::show_main(self);
    }
}

/// The few sentences that do not come from the screens.
pub fn say(app: &AppHandle, en: &'static str, ur: &'static str) -> &'static str {
    if app.shell().engine.settings().language == "ur" { ur } else { en }
}

pub fn incoming(text: &str, source: &str) -> Value {
    json!({ "type": "incoming", "text": text, "source": source })
}
