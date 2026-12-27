//! The door for the browser extension: a small web server that only this
//! computer can reach, and that only extensions the user allowed can use.
//!
//! Every call is a POST with the header `X-Baaz: 1`. A web page cannot send
//! that header here, because browsers ask first and we only say yes to
//! extensions. After pairing, calls also carry a secret token.

use crate::desktop;
use crate::state::{Given, ShellExt, incoming};
use axum::extract::{Request, State};
use axum::http::{HeaderMap, HeaderValue, Method, StatusCode, header};
use axum::middleware::{self, Next};
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::{Json, Router};
use baaz_engine::media::{MediaInfo, MediaQuery};
use baaz_engine::net::Target;
use baaz_engine::store::Store;
use baaz_engine::{Fault, NewDownload, Source, now_ms};
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::atomic::{AtomicU16, Ordering};
use std::time::{Duration, Instant};
use tauri::AppHandle;
use tokio_util::sync::CancellationToken;

/// The extension looks for us on these, in this order.
const PORTS: std::ops::RangeInclusive<u16> = 47321..=47329;
const PAIR_TIME: Duration = Duration::from_secs(180);

#[derive(Clone, Serialize, Deserialize)]
struct Browser {
    id: String,
    name: String,
    /// SHA-256 of its token, so the file is worthless to whoever copies it.
    hash: String,
    added: i64,
}

enum Answer {
    Waiting,
    Allowed(String),
    Denied,
}

struct Pairing {
    name: String,
    since: Instant,
    answer: Answer,
}

struct Lookup {
    since: Instant,
    stop: CancellationToken,
    result: Option<Result<MediaInfo, Fault>>,
}

pub struct Link {
    port: AtomicU16,
    store: Store,
    browsers: Mutex<Vec<Browser>>,
    pairings: Mutex<HashMap<String, Pairing>>,
    lookups: Mutex<HashMap<String, Lookup>>,
}

impl Link {
    pub fn open(store: Store) -> Self {
        Self {
            port: AtomicU16::new(0),
            browsers: Mutex::new(store.load("browsers").unwrap_or_default()),
            store,
            pairings: Mutex::default(),
            lookups: Mutex::default(),
        }
    }

    pub fn view(&self) -> Value {
        let browsers: Vec<_> = self.browsers.lock().iter().map(|b| json!({ "id": b.id, "name": b.name })).collect();
        json!({ "port": self.port.load(Ordering::Relaxed), "browsers": browsers })
    }

    fn save(&self) {
        if let Err(e) = self.store.save("browsers", &*self.browsers.lock()) {
            tracing::warn!("saving the browser list: {e}");
        }
    }

    /// The user's yes or no to a browser that asked to connect.
    pub fn answer(&self, app: &AppHandle, id: &str, allow: bool) {
        if let Some(p) = self.pairings.lock().get_mut(id).filter(|p| matches!(p.answer, Answer::Waiting)) {
            p.answer = if allow {
                let token = format!("{}{}", uuid::Uuid::new_v4().simple(), uuid::Uuid::new_v4().simple());
                let mut browsers = self.browsers.lock();
                browsers.retain(|b| b.name != p.name);
                browsers.push(Browser { id: id.into(), name: p.name.clone(), hash: hash(&token), added: now_ms() });
                Answer::Allowed(token)
            } else {
                Answer::Denied
            };
        }
        self.save();
        self.changed(app);
    }

    pub fn forget(&self, app: &AppHandle, id: &str) {
        self.browsers.lock().retain(|b| b.id != id);
        self.save();
        self.changed(app);
    }

    fn changed(&self, app: &AppHandle) {
        app.tell(json!({ "type": "link", "link": self.view() }));
    }

    fn knows(&self, headers: &HeaderMap) -> bool {
        let token = headers.get(header::AUTHORIZATION).and_then(|v| v.to_str().ok()).and_then(|v| v.strip_prefix("Bearer "));
        token.is_some_and(|t| {
            let h = hash(t);
            self.browsers.lock().iter().any(|b| b.hash == h)
        })
    }
}

fn hash(token: &str) -> String {
    Sha256::digest(token.as_bytes()).iter().map(|b| format!("{b:02x}")).collect()
}

pub async fn serve(app: AppHandle) {
    let mut listener = None;
    for port in PORTS {
        if let Ok(l) = tokio::net::TcpListener::bind(("127.0.0.1", port)).await {
            app.shell().link.port.store(port, Ordering::Relaxed);
            listener = Some(l);
            break;
        }
    }
    let Some(listener) = listener else {
        tracing::error!("no free port for the browser link");
        return;
    };
    let open = Router::new().route("/hello", post(hello)).route("/pair", post(pair)).route("/pair/wait", post(pair_wait));
    let trusted = Router::new()
        .route("/status", post(status))
        .route("/offer", post(offer))
        .route("/add", post(add))
        .route("/media", post(media))
        .route("/media/wait", post(media_wait))
        .route("/media/stop", post(media_stop))
        .route("/switch", post(switch))
        .route("/open", post(open_app))
        .layer(middleware::from_fn_with_state(app.clone(), only_paired));
    let router = open.merge(trusted).layer(middleware::from_fn_with_state(app.clone(), only_extensions)).with_state(app);
    if let Err(e) = axum::serve(listener, router).await {
        tracing::error!("browser link stopped: {e}");
    }
}

/// Keeps web pages out: neither a page's own requests nor a rebound DNS name
/// (`evil.example` pointing at 127.0.0.1) get past this.
async fn only_extensions(State(app): State<AppHandle>, req: Request, next: Next) -> Response {
    let h = req.headers();
    let text = |n: header::HeaderName| h.get(n).and_then(|v| v.to_str().ok()).unwrap_or("");
    let port = app.shell().link.port.load(Ordering::Relaxed);
    let host_ok = [format!("127.0.0.1:{port}"), format!("localhost:{port}")].iter().any(|x| x == text(header::HOST));
    let origin = text(header::ORIGIN).to_string();
    let extension = ["chrome-extension://", "moz-extension://", "safari-web-extension://"].iter().any(|p| origin.starts_with(p));
    if !host_ok || origin.starts_with("http") {
        return StatusCode::FORBIDDEN.into_response();
    }
    let mut res = if req.method() == Method::OPTIONS {
        if !extension {
            return StatusCode::FORBIDDEN.into_response();
        }
        StatusCode::NO_CONTENT.into_response()
    } else if h.contains_key("x-baaz") {
        next.run(req).await
    } else {
        return StatusCode::FORBIDDEN.into_response();
    };
    if extension && let Ok(o) = HeaderValue::from_str(&origin) {
        let out = res.headers_mut();
        out.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, o);
        out.insert(header::ACCESS_CONTROL_ALLOW_METHODS, HeaderValue::from_static("POST"));
        out.insert(header::ACCESS_CONTROL_ALLOW_HEADERS, HeaderValue::from_static("authorization, content-type, x-baaz"));
        out.insert("access-control-allow-private-network", HeaderValue::from_static("true"));
        out.insert("access-control-allow-local-network", HeaderValue::from_static("true"));
        out.insert(header::ACCESS_CONTROL_MAX_AGE, HeaderValue::from_static("600"));
        out.insert(header::VARY, HeaderValue::from_static("Origin"));
    }
    res
}

async fn only_paired(State(app): State<AppHandle>, req: Request, next: Next) -> Response {
    if app.shell().link.knows(req.headers()) {
        next.run(req).await
    } else {
        (StatusCode::UNAUTHORIZED, Json(json!({ "error": "pair first" }))).into_response()
    }
}

// ------------------------------------------------------------------ pairing

async fn hello(State(app): State<AppHandle>, headers: HeaderMap) -> Json<Value> {
    let shell = app.shell();
    Json(json!({
        "app": "baaz",
        "version": env!("CARGO_PKG_VERSION"),
        "language": shell.engine.settings().language,
        "paired": shell.link.knows(&headers),
    }))
}

#[derive(Deserialize)]
struct PairAsk {
    name: String,
    /// Shown on both sides, so the user can see it is the same request.
    code: String,
}

async fn pair(State(app): State<AppHandle>, Json(ask): Json<PairAsk>) -> Response {
    let code_ok = ask.code.len() == 4 && ask.code.chars().all(|c| c.is_ascii_digit());
    let name: String = ask.name.chars().filter(|c| !c.is_control()).take(40).collect();
    if !code_ok || name.is_empty() {
        return StatusCode::BAD_REQUEST.into_response();
    }
    let id = uuid::Uuid::new_v4().simple().to_string();
    {
        let shell = app.shell();
        let mut all = shell.link.pairings.lock();
        all.retain(|_, p| p.since.elapsed() < PAIR_TIME);
        // One question at a time, so nobody can bury the user in windows.
        if all.values().any(|p| matches!(p.answer, Answer::Waiting) && p.since.elapsed() < Duration::from_secs(3)) {
            return StatusCode::TOO_MANY_REQUESTS.into_response();
        }
        all.retain(|_, p| !matches!(p.answer, Answer::Waiting));
        all.insert(id.clone(), Pairing { name: name.clone(), since: Instant::now(), answer: Answer::Waiting });
    }
    app.ask(json!({ "type": "pair", "id": id, "name": name, "code": ask.code }));
    Json(json!({ "id": id })).into_response()
}

#[derive(Deserialize)]
struct Id {
    id: String,
}

async fn pair_wait(State(app): State<AppHandle>, Json(q): Json<Id>) -> Json<Value> {
    let shell = app.shell();
    let mut all = shell.link.pairings.lock();
    let state = match all.get(&q.id) {
        Some(p) if matches!(p.answer, Answer::Waiting) && p.since.elapsed() < PAIR_TIME => json!({ "state": "waiting" }),
        Some(Pairing { answer: Answer::Allowed(token), .. }) => json!({ "state": "allowed", "token": token }),
        _ => json!({ "state": "denied" }),
    };
    if state["state"] != "waiting" {
        all.remove(&q.id);
    }
    Json(state)
}

// ------------------------------------------------------------ paired browsers

async fn status(State(app): State<AppHandle>) -> Json<Value> {
    let e = &app.shell().engine;
    let s = e.settings();
    let now = desktop::now(&app);
    let list: Vec<Value> = e
        .list()
        .iter()
        .rev()
        .filter(|d| d.status.is_active())
        .take(4)
        .map(|d| {
            let live = now.items.iter().find(|i| i.id == d.id);
            json!({
                "id": d.id, "name": d.name, "total": d.total,
                "downloaded": live.map_or(d.downloaded, |l| l.downloaded),
                "speed": live.map_or(0, |l| l.speed),
            })
        })
        .collect();
    Json(json!({
        "version": env!("CARGO_PKG_VERSION"),
        "language": s.language,
        "theme": s.theme,
        "browser": s.browser,
        "videoHeight": s.video_height,
        "audioKbps": s.audio_kbps,
        "limitOn": s.speed_limit_on,
        "limit": s.speed_limit,
        "speed": now.speed,
        "active": list,
    }))
}

#[derive(Deserialize)]
struct Offer {
    download: NewDownload,
    /// Picked from the browser's menu, so there is no browser download to go
    /// back to: show the full window if this is not a plain file.
    #[serde(default)]
    direct: bool,
}

/// A download the browser was about to do. We look at the link first and only
/// say yes if we really can fetch it; otherwise the browser carries on.
async fn offer(State(app): State<AppHandle>, Json(o): Json<Offer>) -> Json<Value> {
    let mut d = o.download;
    d.source = Source::Browser;
    let shell = app.shell();
    let link = d.url.clone();
    if o.direct {
        shell.remember(std::slice::from_ref(&d));
    }
    let no = |why: &str| {
        if o.direct {
            app.ask(incoming(&link, "browser"));
        }
        Json(json!({ "taken": o.direct, "why": why }))
    };
    let target = Target { url: d.url.clone(), headers: d.headers.clone(), auth: None };
    let look = shell.engine.probe(target, d.name.as_deref());
    let mut probe = match tokio::time::timeout(Duration::from_secs(12), look).await {
        Ok(Ok(p)) => p,
        Ok(Err(e)) => return no(&e.message),
        Err(_) => return no("The server took too long"),
    };
    // The browser saw a file; a web page now means the site wants something
    // from the browser that we do not have, such as a one-time link.
    let expected_page = d.mime.as_deref().is_some_and(|m| m.contains("html"));
    if probe.remote.page && !expected_page {
        return no("The site gave a web page instead of the file");
    }
    if let (Some(a), Some(b)) = (probe.remote.total, d.total.filter(|t| *t > 0))
        && a != b
    {
        return no("The site gave a different file");
    }
    if let Some(name) = d.name.clone().filter(|n| !n.is_empty()) {
        probe.remote.name = name;
    }
    if !shell.engine.settings().browser.ask {
        return match shell.engine.add(d) {
            Ok(_) => Json(json!({ "taken": true })),
            Err(e) => no(&e.message),
        };
    }
    match desktop::prompt(&app, Given { download: d, probe }).await {
        Ok(()) => Json(json!({ "taken": true })),
        Err(e) => no(&e),
    }
}

#[derive(Deserialize)]
struct Add {
    items: Vec<NewDownload>,
    /// Show the list first instead of starting right away.
    #[serde(default)]
    ask: bool,
}

async fn add(State(app): State<AppHandle>, Json(mut a): Json<Add>) -> Response {
    a.items.truncate(5000);
    a.items.iter_mut().for_each(|d| d.source = Source::Browser);
    let shell = app.shell();
    if a.ask {
        shell.remember(&a.items);
        let text: Vec<_> = a.items.iter().map(|d| d.url.as_str()).collect();
        app.ask(incoming(&text.join("\n"), "browser"));
        return Json(json!({ "ids": [] })).into_response();
    }
    let ids: Vec<String> = shell.engine.add_all(a.items).into_iter().map(|d| d.id).collect();
    if ids.is_empty() {
        return (StatusCode::UNPROCESSABLE_ENTITY, Json(json!({ "error": "This link is not valid" }))).into_response();
    }
    Json(json!({ "ids": ids })).into_response()
}

/// Quality lists can take a while, longer than a browser lets an extension
/// wait for one answer, so this hands back a ticket to ask about.
async fn media(State(app): State<AppHandle>, Json(q): Json<MediaQuery>) -> Json<Value> {
    let id = uuid::Uuid::new_v4().simple().to_string();
    let stop = CancellationToken::new();
    {
        let shell = app.shell();
        let mut all = shell.link.lookups.lock();
        all.retain(|_, l| {
            let keep = l.since.elapsed() < Duration::from_secs(600);
            if !keep {
                l.stop.cancel();
            }
            keep
        });
        all.insert(id.clone(), Lookup { since: Instant::now(), stop: stop.clone(), result: None });
    }
    let (task_app, ticket) = (app.clone(), id.clone());
    tauri::async_runtime::spawn(async move {
        let shell = task_app.shell();
        let result = shell.engine.media(&q, &stop).await;
        if let Some(l) = shell.link.lookups.lock().get_mut(&ticket) {
            l.result = Some(result);
        }
    });
    Json(json!({ "id": id }))
}

async fn media_wait(State(app): State<AppHandle>, Json(q): Json<Id>) -> Json<Value> {
    // Hold on for a moment, so a quick answer arrives at once.
    for _ in 0..20 {
        if let Some(answer) = media_answer(&app.shell().link, &q.id) {
            return Json(answer);
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    let tools = app.shell().engine.tools();
    let installing = tools.iter().any(|t| t.progress.is_some());
    let part = tools.iter().map(|t| t.progress.unwrap_or(if t.version.is_some() { 1.0 } else { 0.0 })).sum::<f64>() / tools.len() as f64;
    Json(json!({ "state": "working", "tools": installing.then_some(part) }))
}

fn media_answer(link: &Link, id: &str) -> Option<Value> {
    let mut all = link.lookups.lock();
    let result = match all.get_mut(id) {
        Some(l) => l.result.take()?,
        None => Err(Fault::cancelled()),
    };
    all.remove(id);
    Some(match result {
        Ok(info) => json!({ "state": "done", "info": info }),
        Err(fault) => json!({ "state": "failed", "fault": fault }),
    })
}

async fn media_stop(State(app): State<AppHandle>, Json(q): Json<Id>) -> Json<Value> {
    if let Some(l) = app.shell().link.lookups.lock().remove(&q.id) {
        l.stop.cancel();
    }
    Json(json!({}))
}

#[derive(Deserialize)]
struct Switch {
    capture: Option<bool>,
    limit: Option<bool>,
}

async fn switch(State(app): State<AppHandle>, Json(w): Json<Switch>) -> StatusCode {
    let e = &app.shell().engine;
    let mut s = e.settings();
    s.browser.on = w.capture.unwrap_or(s.browser.on);
    s.speed_limit_on = w.limit.unwrap_or(s.speed_limit_on);
    match e.save_settings(s) {
        Ok(()) => StatusCode::OK,
        Err(_) => StatusCode::INTERNAL_SERVER_ERROR,
    }
}

async fn open_app(State(app): State<AppHandle>) -> StatusCode {
    desktop::show_main(&app);
    StatusCode::OK
}
