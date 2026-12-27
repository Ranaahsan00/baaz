//! Keeps the download list, decides what runs when, and remembers everything
//! across restarts and power cuts.

use crate::archive;
use crate::checksum;
use crate::error::{Fault, FaultCode, Result};
use crate::grabber::{self, Found, GrabProgress, GrabQuery};
use crate::limiter::{Limiter, Quota};
use crate::media::{self, Context, MediaInfo, MediaQuery, Plan, ToolProgress};
use crate::model::*;
use crate::naming;
use crate::net::{self, Remote, Target};
use crate::schedule;
use crate::stats::{Stats, StatsView};
use crate::store::Store;
use crate::tools::{ToolSet, ToolStatus, Tools};
use crate::transfer::{self, Job, Progress, Table};
use parking_lot::Mutex;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet, VecDeque};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Weak};
use std::time::{Duration, Instant};
use tokio::sync::{Notify, broadcast};
use tokio_util::sync::CancellationToken;

const TICK: Duration = Duration::from_millis(500);
const MIN_SPLIT: u64 = 256 * 1024;
const MAX_AUTO_RETRIES: u32 = 40;

type PasswordOf = Arc<dyn Fn(&Login) -> Option<String> + Send + Sync>;

pub struct EngineConfig {
    pub data_dir: PathBuf,
    /// Used until the user picks a folder.
    pub download_dir: PathBuf,
    /// Looks up a saved site login in the system keychain.
    pub password: PasswordOf,
}

#[derive(Clone)]
pub struct Engine(Arc<Inner>);

struct Inner {
    state: Mutex<State>,
    /// Lock order: `state` before `running`, never the other way round.
    running: Mutex<HashMap<String, Arc<Running>>>,
    client: Mutex<Client>,
    global: Arc<Limiter>,
    quota: Arc<Quota>,
    tools: Tools,
    recent: media::Recent,
    store: Store,
    events: broadcast::Sender<Event>,
    password: PasswordOf,
    dirty: AtomicBool,
    closing: AtomicBool,
    stopped: Notify,
    saving: tokio::sync::Mutex<()>,
    placing: Mutex<()>,
}

#[derive(Default)]
struct State {
    downloads: Vec<Download>,
    queues: Vec<Queue>,
    settings: Settings,
    stats: Stats,
    /// Started by hand: may run although the queue is stopped. `true` also
    /// ignores the limit on simultaneous downloads.
    picked: HashMap<String, bool>,
    /// Whether each queue's scheduled window was open at the last look.
    windows: HashMap<String, bool>,
}

impl State {
    /// Side queues that are not running. Their files wait for them, whatever
    /// happens to the rest of the list.
    fn resting(&self) -> HashSet<String> {
        self.queues.iter().filter(|q| q.id != MAIN_QUEUE && !q.running).map(|q| q.id.clone()).collect()
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Why {
    Pause,
    Requeue,
    Remove,
}

struct Running {
    cancel: CancellationToken,
    why: Mutex<Why>,
    limiter: Arc<Limiter>,
    live: Mutex<Now>,
    meter: Mutex<Meter>,
    started: Instant,
}

/// What a running download is doing at the moment.
struct Now {
    status: Status,
    stage: &'static str,
    work: Option<f64>,
    part: usize,
    progress: Option<Arc<Progress>>,
    /// Bytes of parts already complete, and known bytes of parts still to come.
    before: u64,
    after: Option<u64>,
    tool: Option<ToolProgress>,
    /// Received by earlier transfers of this run.
    received: u64,
}

#[derive(Default)]
struct Meter {
    samples: VecDeque<(Instant, u64)>,
    counted: u64,
}

impl Meter {
    /// Average over the last few seconds: steady to read, quick to react.
    fn update(&mut self, received: u64) -> u64 {
        let now = Instant::now();
        self.samples.push_back((now, received));
        while self.samples.len() > 2 && now.duration_since(self.samples[0].0) > Duration::from_secs(4) {
            self.samples.pop_front();
        }
        let (t, n) = self.samples[0];
        let dt = now.duration_since(t).as_secs_f64();
        if dt < 0.2 { 0 } else { (received.saturating_sub(n) as f64 / dt) as u64 }
    }
}

impl Running {
    fn new(limit: u64) -> Self {
        Self {
            cancel: CancellationToken::new(),
            why: Mutex::new(Why::Pause),
            limiter: Arc::new(Limiter::new(limit)),
            live: Mutex::new(Now {
                status: Status::Connecting,
                stage: "",
                work: None,
                part: 0,
                progress: None,
                before: 0,
                after: Some(0),
                tool: None,
                received: 0,
            }),
            meter: Mutex::default(),
            started: Instant::now(),
        }
    }

    fn stop(&self, why: Why) {
        *self.why.lock() = why;
        self.cancel.cancel();
    }

    fn stage(&self, status: Status, stage: &'static str) {
        let mut n = self.live.lock();
        n.status = status;
        n.stage = stage;
        n.work = None;
    }

    /// `(live numbers, bytes received since the last call)`
    fn report(&self, id: &str) -> (Live, u64) {
        let n = self.live.lock();
        let (mut done, mut total, mut map, mut busy, mut seen) = (n.before, None, vec![], 0, n.received);
        if let Some(p) = &n.progress {
            let t = p.table.lock();
            done += t.done();
            total = t.total().zip(n.after).map(|(t, a)| n.before + t + a);
            map = t.map();
            busy = t.busy();
            seen += p.received.load(Ordering::Relaxed);
        }
        let mut m = self.meter.lock();
        let mut speed = m.update(seen);
        if let Some(t) = n.tool {
            (done, total, speed, seen) = (t.downloaded, t.total, t.speed, t.downloaded);
            busy = 1;
        }
        let fresh = seen.saturating_sub(m.counted);
        m.counted = m.counted.max(seen);
        if n.status != Status::Downloading {
            speed = 0;
        }
        let eta = total.filter(|_| speed > 0).map(|t| t.saturating_sub(done) / speed);
        let live = Live {
            id: id.into(),
            status: n.status,
            downloaded: done,
            total,
            speed,
            eta,
            connections: busy,
            segments: map,
            stage: n.stage.into(),
            work: n.work,
        };
        (live, fresh)
    }
}

/// Everything the "new download" window needs to know about a link.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Probe {
    #[serde(flatten)]
    pub remote: Remote,
    pub category: String,
    pub dir: String,
    /// An unfinished or finished download of the same link.
    pub duplicate: Option<String>,
    pub free: Option<u64>,
}

/// Changes to an existing download; zero or empty clears a value.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Edit {
    pub name: Option<String>,
    pub dir: Option<String>,
    pub category: Option<String>,
    pub queue: Option<String>,
    pub connections: Option<u16>,
    pub speed_limit: Option<u64>,
    pub checksum: Option<String>,
    pub note: Option<String>,
    pub sync_hours: Option<u32>,
}

impl Engine {
    /// Loads the saved list and continues whatever was running when the app
    /// last closed. Must be called inside a Tokio runtime.
    pub fn open(cfg: EngineConfig) -> Result<Self> {
        let store = Store::open(&cfg.data_dir)?;
        let mut settings: Settings = store.load("settings").unwrap_or_default();
        if settings.download_dir.is_empty() {
            settings.download_dir = cfg.download_dir.to_string_lossy().into_owned();
        }
        settings.normalize();
        let mut downloads: Vec<Download> = store.load("downloads").unwrap_or_default();
        let active: HashMap<String, Vec<Part>> = store.load("active").unwrap_or_default();
        for d in &mut downloads {
            if d.status == Status::Completed {
                continue;
            }
            // The frequent save is newer, but only if it is about the same files.
            if let Some(parts) = active.get(&d.id)
                && parts.len() == d.parts.len()
                && parts.iter().zip(&d.parts).all(|(a, b)| a.path == b.path)
            {
                d.parts = parts.clone();
            }
            d.downloaded = done_of(&d.parts).max(if d.parts.is_empty() { d.downloaded } else { 0 });
            if d.status.is_active() {
                d.status = Status::Queued;
            }
        }
        let mut queues: Vec<Queue> = store.load("queues").unwrap_or_else(default_queues);
        for q in default_queues() {
            if !queues.iter().any(|x| x.id == q.id) {
                queues.push(q);
            }
        }
        for q in &mut queues {
            // Its time to stop may have passed while Baaz was closed.
            if q.schedule.on && !q.schedule.stop.is_empty() && !schedule::is_open_now(&q.schedule) {
                q.running = false;
            }
        }
        let stats = store.load("stats").unwrap_or_default();
        let (events, _) = broadcast::channel(2048);
        let client = net::client(&settings).or_else(|_| {
            // A broken proxy setting must not keep the app from opening.
            net::client(&Settings { proxy: Proxy::default(), ..settings.clone() })
        })?;

        let inner = Arc::new_cyclic(|weak: &Weak<Inner>| {
            let changed = {
                let weak = weak.clone();
                Box::new(move || {
                    if let Some(i) = weak.upgrade() {
                        i.emit(Event::Tools { tools: i.tools.status() });
                    }
                })
            };
            Inner {
                state: Mutex::new(State { downloads, queues, settings, stats, ..Default::default() }),
                running: Mutex::default(),
                client: Mutex::new(client),
                global: Arc::default(),
                quota: Arc::default(),
                tools: Tools::open(cfg.data_dir.join("tools"), store.clone(), changed),
                recent: media::Recent::default(),
                store,
                events,
                password: cfg.password,
                dirty: AtomicBool::new(true),
                closing: AtomicBool::new(false),
                stopped: Notify::new(),
                saving: tokio::sync::Mutex::new(()),
                placing: Mutex::new(()),
            }
        });
        inner.apply_limits();
        tokio::spawn(heartbeat(Arc::downgrade(&inner)));
        inner.pump();
        Ok(Self(inner))
    }

    pub fn subscribe(&self) -> broadcast::Receiver<Event> {
        self.0.events.subscribe()
    }

    /// Stops cleanly, keeping every byte, so the next start carries on.
    pub async fn close(&self) {
        self.0.closing.store(true, Ordering::SeqCst);
        let all: Vec<_> = self.0.running.lock().values().cloned().collect();
        all.iter().for_each(|r| r.stop(Why::Requeue));
        let wait = async {
            while !self.0.running.lock().is_empty() {
                let _ = tokio::time::timeout(Duration::from_millis(100), self.0.stopped.notified()).await;
            }
        };
        let _ = tokio::time::timeout(Duration::from_secs(8), wait).await;
        self.0.save_all().await;
    }

    // ------------------------------------------------------------- the list

    pub fn list(&self) -> Vec<DownloadView> {
        self.0.state.lock().downloads.iter().map(Download::view).collect()
    }

    pub fn get(&self, id: &str) -> Option<DownloadView> {
        self.0.state.lock().downloads.iter().find(|d| d.id == id).map(Download::view)
    }

    pub fn add(&self, new: NewDownload) -> Result<DownloadView> {
        let view = self.0.insert(new)?;
        self.0.pump();
        Ok(view)
    }

    /// Adds many at once; links that are not valid are skipped.
    pub fn add_all(&self, list: Vec<NewDownload>) -> Vec<DownloadView> {
        let out = list.into_iter().filter_map(|n| self.0.insert(n).ok()).collect();
        self.0.pump();
        out
    }

    pub fn start(&self, ids: &[String], force: bool) {
        for id in ids {
            if self.0.line_up(id) {
                self.0.state.lock().picked.insert(id.clone(), force);
            }
        }
        self.0.pump();
    }

    pub fn pause(&self, ids: &[String]) {
        for id in ids {
            let running = self.0.running.lock().get(id).cloned();
            match running {
                Some(r) => r.stop(Why::Pause),
                None => {
                    self.0.state.lock().picked.remove(id);
                    self.0.change(id, |d| {
                        if matches!(d.status, Status::Queued | Status::Failed) {
                            d.status = Status::Paused;
                            d.retry_at = None;
                        }
                    });
                }
            }
        }
    }

    pub fn pause_all(&self) {
        let (resting, picked) = {
            let st = self.0.state.lock();
            (st.resting(), st.picked.clone())
        };
        let ids = self.0.ids(|d| {
            let waits = d.status == Status::Queued && (picked.contains_key(&d.id) || !resting.contains(&d.queue));
            d.status.is_active() || d.retry_at.is_some() || waits
        });
        self.pause(&ids);
    }

    /// Files of a queue that is not running go back to waiting for it.
    pub fn resume_all(&self) {
        let resting = self.0.state.lock().resting();
        let stopped = |d: &Download| matches!(d.status, Status::Paused | Status::Failed);
        for id in self.0.ids(|d| stopped(d) && resting.contains(&d.queue)) {
            self.0.line_up(&id);
        }
        self.start(&self.0.ids(stopped), false);
    }

    /// Takes downloads off the list and deletes unfinished pieces. Finished
    /// files are left alone; their paths are returned for the caller to move
    /// to the recycle bin if the user asked for that.
    pub async fn remove(&self, ids: &[String]) -> Vec<PathBuf> {
        for id in ids {
            if let Some(r) = self.0.running.lock().get(id) {
                r.stop(Why::Remove);
            }
        }
        self.0.until_stopped(ids).await;
        let mut files = vec![];
        let mut scraps = vec![];
        {
            let mut st = self.0.state.lock();
            st.downloads.retain(|d| {
                if !ids.contains(&d.id) {
                    return true;
                }
                if d.status == Status::Completed {
                    files.push(d.path());
                }
                scraps.extend(d.work.clone());
                false
            });
            ids.iter().for_each(|id| {
                st.picked.remove(id);
            });
        }
        discard(scraps).await;
        self.0.dirty.store(true, Ordering::Relaxed);
        self.0.emit(Event::Removed { ids: ids.to_vec() });
        self.0.pump();
        files
    }

    /// Forgets all progress and fetches the file again from the beginning.
    pub async fn restart(&self, id: &str) {
        if let Some(r) = self.0.running.lock().get(id) {
            r.stop(Why::Pause);
        }
        self.0.until_stopped(&[id.to_string()]).await;
        let scrap = self.0.change(id, |d| {
            d.parts.clear();
            d.downloaded = 0;
            d.status = Status::Queued;
            d.error = None;
            d.retry_at = None;
            d.retries = 0;
            d.verified = None;
            d.completed_at = None;
            d.active_ms = 0;
            if let Some(m) = &mut d.media {
                m.via_tool = false;
            }
            d.work.take()
        });
        discard(scrap.flatten()).await;
        self.0.state.lock().picked.insert(id.to_string(), false);
        self.0.pump();
    }

    /// Continues an expired download from a fresh link to the same file.
    pub async fn relink(&self, id: &str, url: &str, headers: Vec<Header>) -> Result<()> {
        check_url(url)?;
        if let Some(r) = self.0.running.lock().get(id) {
            r.stop(Why::Pause);
        }
        self.0.until_stopped(&[id.to_string()]).await;
        self.0.change(id, |d| {
            d.url = url.trim().to_string();
            if !headers.is_empty() {
                d.headers = headers;
            }
        });
        self.start(&[id.to_string()], false);
        Ok(())
    }

    pub fn edit(&self, id: &str, e: Edit) -> Result<()> {
        let current = self.0.find(id).ok_or_else(|| Fault::other("That download is no longer in the list"))?;
        let name = e.name.as_deref().map(naming::sanitize).unwrap_or(current.name.clone());
        let dir = match (&e.dir, &e.category) {
            (Some(d), _) if !d.trim().is_empty() => d.trim().to_string(),
            (_, Some(c)) if *c != current.category => {
                self.0.state.lock().settings.dir_for(c).to_string_lossy().into_owned()
            }
            _ => current.dir.clone(),
        };
        let mut final_name = name.clone();
        if current.status == Status::Completed && (name != current.name || dir != current.dir) {
            let _one = self.0.placing.lock();
            std::fs::create_dir_all(&dir)?;
            final_name = naming::unique(Path::new(&dir), &name, |p| p.exists());
            move_file(&current.path(), &Path::new(&dir).join(&final_name))?;
        }
        let checksum = match e.checksum.as_deref().map(str::trim) {
            None => current.checksum.clone(),
            Some("") => None,
            Some(v) => Some(Checksum {
                algo: checksum::detect(v).ok_or_else(|| Fault::other("This is not an MD5, SHA-1 or SHA-256 checksum"))?.into(),
                value: v.to_ascii_lowercase(),
            }),
        };
        // Sent to a queue that is not running: from now on it waits for that one.
        let waits = e.queue.as_ref().is_some_and(|q| *q != current.queue && self.0.state.lock().resting().contains(q));
        self.0.change(id, |d| {
            if e.name.is_some() {
                d.auto_name = false;
            }
            if waits && d.status == Status::Paused {
                d.status = Status::Queued;
            }
            d.name = final_name;
            d.dir = dir;
            d.checksum = checksum;
            if let Some(v) = e.category { d.category = v }
            if let Some(v) = e.queue { d.queue = v }
            if let Some(v) = e.connections { d.connections = (v > 0).then_some(v.min(32)) }
            if let Some(v) = e.speed_limit { d.speed_limit = (v > 0).then_some(v) }
            if let Some(v) = e.note { d.note = v }
            if let Some(v) = e.sync_hours { d.sync_hours = (v > 0).then_some(v) }
        });
        if let Some(v) = e.speed_limit
            && let Some(r) = self.0.running.lock().get(id)
        {
            r.limiter.set_rate(v);
        }
        if waits {
            self.0.state.lock().picked.remove(id);
            if let Some(r) = self.0.running.lock().get(id) {
                r.stop(Why::Requeue);
            }
        }
        self.0.pump();
        Ok(())
    }

    /// Moves downloads in front of another one, or to the end of the line.
    pub fn reorder(&self, ids: &[String], before: Option<&str>) {
        let mut st = self.0.state.lock();
        let (moved, mut rest): (Vec<_>, Vec<_>) =
            std::mem::take(&mut st.downloads).into_iter().partition(|d| ids.contains(&d.id));
        let at = before.and_then(|b| rest.iter().position(|d| d.id == b)).unwrap_or(rest.len());
        rest.splice(at..at, moved);
        st.downloads = rest;
        self.0.dirty.store(true, Ordering::Relaxed);
    }

    /// Finished downloads whose file is no longer on disk.
    pub async fn missing(&self) -> Vec<String> {
        let all: Vec<_> = self.0.state.lock().downloads.iter()
            .filter(|d| d.status == Status::Completed)
            .map(|d| (d.id.clone(), d.path()))
            .collect();
        tokio::task::spawn_blocking(move || {
            all.into_iter().filter(|(_, p)| !p.exists()).map(|(id, _)| id).collect()
        })
        .await
        .unwrap_or_default()
    }

    // --------------------------------------------------------------- queues

    pub fn queues(&self) -> Vec<Queue> {
        self.0.state.lock().queues.clone()
    }

    pub fn save_queue(&self, mut q: Queue) {
        q.max_active = q.max_active.clamp(1, 32);
        {
            let mut st = self.0.state.lock();
            if q.id.is_empty() {
                q.id = short_id();
            }
            // Editing the schedule must not trigger or stop anything by itself
            // until its window next opens or closes.
            let open = schedule::is_open_now(&q.schedule);
            st.windows.insert(q.id.clone(), open);
            match st.queues.iter_mut().find(|x| x.id == q.id) {
                Some(x) => *x = q,
                None => st.queues.push(q),
            }
        }
        self.0.queues_changed();
        self.0.pump();
    }

    pub fn delete_queue(&self, id: &str) {
        if matches!(id, MAIN_QUEUE | NIGHT_QUEUE) {
            return;
        }
        let rested = self.0.state.lock().resting().contains(id);
        for d in self.0.ids(|d| d.queue == id) {
            self.0.change(&d, |d| {
                d.queue = MAIN_QUEUE.into();
                // They were not meant to start now.
                if rested && d.status == Status::Queued {
                    d.status = Status::Paused;
                }
            });
        }
        self.0.state.lock().queues.retain(|q| q.id != id);
        self.0.queues_changed();
        self.0.pump();
    }

    pub fn run_queue(&self, id: &str, on: bool) {
        self.0.run_queue(id, on);
    }

    // ------------------------------------------------------------- settings

    pub fn settings(&self) -> Settings {
        self.0.state.lock().settings.clone()
    }

    pub fn save_settings(&self, mut s: Settings) -> Result<()> {
        s.normalize();
        let client = net::client(&s)?;
        *self.0.client.lock() = client;
        self.0.state.lock().settings = s.clone();
        self.0.apply_limits();
        self.0.dirty.store(true, Ordering::Relaxed);
        self.0.emit(Event::Settings { settings: Box::new(s) });
        self.0.pump();
        Ok(())
    }

    pub fn stats(&self, days: i64) -> StatsView {
        self.0.state.lock().stats.view(days.clamp(1, 366))
    }

    // ------------------------------------------------------- looking at links

    pub async fn probe(&self, target: Target, name: Option<&str>) -> Result<Probe> {
        check_url(&target.url)?;
        self.0.reachable(&target.url)?;
        let (client, timeout) = self.0.net();
        let target = Target { auth: self.0.auth_for(&target.url, &target.auth), ..target };
        let remote = net::probe(&client, &target, name, timeout).await?;
        let (category, dir, duplicate) = {
            let st = self.0.state.lock();
            let c = st.settings.category_for(&remote.name, &target.url);
            let dup = st.downloads.iter().find(|d| d.url == target.url).map(|d| d.id.clone());
            (c.id.clone(), st.settings.dir_for(&c.id), dup)
        };
        let near = dir.ancestors().find(|p| p.exists()).map(Path::to_path_buf);
        Ok(Probe {
            free: near.and_then(|p| fs4::available_space(p).ok()),
            dir: dir.to_string_lossy().into_owned(),
            category,
            duplicate,
            remote,
        })
    }

    /// Lists the qualities of an online video, installing the free video
    /// tools first if this is the first time.
    pub async fn media(&self, q: &MediaQuery, cancel: &CancellationToken) -> Result<MediaInfo> {
        check_url(&q.url)?;
        let set = self.0.toolset(cancel).await?;
        let settings = self.settings();
        let cx = Context { set: &set, settings: &settings, scratch: self.0.store.dir(), cancel, recent: &self.0.recent };
        match media::probe(&cx, q).await {
            Err(f) if f.code == FaultCode::ToolFailed && self.0.refresh_tools(true).await => {
                let set = self.0.toolset(cancel).await?;
                media::probe(&Context { set: &set, ..cx }, q).await
            }
            r => {
                let me = self.0.clone();
                tokio::spawn(async move { me.refresh_tools(false).await });
                r
            }
        }
    }

    pub async fn grab(&self, q: &GrabQuery, cancel: &CancellationToken, on: impl Fn(GrabProgress)) -> Result<Vec<Found>> {
        check_url(&q.url)?;
        let (client, _) = self.0.net();
        let known: HashSet<String> = self.settings().categories.into_iter().flat_map(|c| c.exts).collect();
        grabber::crawl(&client, q, cancel, &known, on).await
    }

    /// The files inside a ZIP that has not been downloaded yet.
    pub async fn peek(&self, target: Target) -> Result<Vec<archive::Entry>> {
        let (client, timeout) = self.0.net();
        let target = Target { auth: self.0.auth_for(&target.url, &target.auth), ..target };
        let r = net::probe(&client, &target, None, timeout).await?;
        match r.total {
            Some(n) if r.resumable && n > 0 => archive::list(&client, &target, n).await,
            _ => Err(Fault::new(FaultCode::Unsupported, "This server does not allow looking inside the file")),
        }
    }

    pub async fn checksum(&self, id: &str, algo: &str) -> Result<String> {
        let path = self.0.find(id).filter(|d| d.status == Status::Completed).map(|d| d.path())
            .ok_or_else(|| Fault::other("The download is not finished yet"))?;
        let algo = algo.to_string();
        tokio::task::spawn_blocking(move || checksum::file(&path, &algo, &CancellationToken::new()))
            .await
            .map_err(|e| Fault::other(e.to_string()))?
    }

    // ---------------------------------------------------------------- tools

    pub fn tools(&self) -> Vec<ToolStatus> {
        self.0.tools.status()
    }

    pub fn use_bundled_tools(&self, set: ToolSet) {
        self.0.tools.use_bundled(set);
    }

    pub async fn install_tools(&self) -> Result<()> {
        self.0.toolset(&CancellationToken::new()).await?;
        self.0.refresh_tools(true).await;
        Ok(())
    }

    // -------------------------------------------------------- import, export

    /// The list without cookies or passwords, safe to share.
    pub fn export(&self) -> Vec<NewDownload> {
        self.0.state.lock().downloads.iter()
            .map(|d| NewDownload {
                url: without_login(&d.url),
                page: d.page.clone(),
                name: Some(d.name.clone()),
                category: Some(d.category.clone()),
                headers: d.headers.iter().filter(|h| h.name.eq_ignore_ascii_case("referer")).cloned().collect(),
                media: d.media.clone(),
                note: d.note.clone(),
                ..Default::default()
            })
            .collect()
    }
}

// ------------------------------------------------------------------ internals

impl Inner {
    fn emit(&self, e: Event) {
        let _ = self.events.send(e);
    }

    fn find(&self, id: &str) -> Option<Download> {
        self.state.lock().downloads.iter().find(|d| d.id == id).cloned()
    }

    fn ids(&self, f: impl Fn(&Download) -> bool) -> Vec<String> {
        self.state.lock().downloads.iter().filter(|d| f(d)).map(|d| d.id.clone()).collect()
    }

    /// Changes one download, then saves and announces it.
    fn change<R>(&self, id: &str, f: impl FnOnce(&mut Download) -> R) -> Option<R> {
        let (r, view) = {
            let mut st = self.state.lock();
            let d = st.downloads.iter_mut().find(|d| d.id == id)?;
            (f(d), d.view())
        };
        self.dirty.store(true, Ordering::Relaxed);
        self.emit(Event::Upsert { download: Box::new(view) });
        Some(r)
    }

    /// The next step of a running download.
    fn enter(&self, id: &str, run: &Running, status: Status, stage: &'static str) {
        run.stage(status, stage);
        self.change(id, |d| d.status = status);
    }

    fn queues_changed(&self) {
        let queues = self.state.lock().queues.clone();
        self.dirty.store(true, Ordering::Relaxed);
        self.emit(Event::Queues { queues });
    }

    fn net(&self) -> (Client, Duration) {
        let t = self.state.lock().settings.timeout_secs;
        (self.client.lock().clone(), Duration::from_secs(t))
    }

    /// FTP does not pass through web proxies, and silently going around the
    /// one the user has set would be worse than saying so.
    fn reachable(&self, url: &str) -> Result<()> {
        if url.starts_with("ftp:") && self.state.lock().settings.proxy.mode == ProxyMode::Manual {
            return Err(Fault::new(FaultCode::Unsupported, "FTP links do not work through the proxy set in Settings"));
        }
        Ok(())
    }

    fn auth_for(&self, url: &str, given: &Option<Auth>) -> Option<Auth> {
        if given.is_some() {
            return given.clone();
        }
        let host = url::Url::parse(url).ok()?.host_str()?.to_ascii_lowercase();
        let login = self.state.lock().settings.logins.iter().find(|l| host_matches(&host, &l.host)).cloned()?;
        let password = (self.password)(&login)?;
        Some(Auth { user: login.user, password })
    }

    fn apply_limits(&self) {
        let st = self.state.lock();
        let s = &st.settings;
        self.global.set_rate(if s.speed_limit_on { s.speed_limit } else { 0 });
        let cap = if s.quota_on { s.quota_mb * 1024 * 1024 } else { 0 };
        self.quota.configure(cap, Duration::from_secs(s.quota_hours * 3600));
    }

    fn insert(&self, n: NewDownload) -> Result<DownloadView> {
        let url = check_url(&n.url)?;
        let mut st = self.state.lock();
        let auto_name = n.name.as_deref().is_none_or(|s| s.trim().is_empty());
        let mut name = naming::choose(None, n.name.as_deref(), &url, n.mime.as_deref());
        let category = match &n.category {
            Some(c) if st.settings.categories.iter().any(|x| &x.id == c) => c.clone(),
            _ => st.settings.category_for(&name, &url).id.clone(),
        };
        let dir = match n.dir.as_deref().map(str::trim) {
            Some(d) if !d.is_empty() => d.to_string(),
            _ => st.settings.dir_for(&category).to_string_lossy().into_owned(),
        };
        let busy: HashSet<PathBuf> =
            st.downloads.iter().filter(|d| d.status != Status::Completed).map(Download::path).collect();
        let path = Path::new(&dir).join(&name);
        match st.settings.on_duplicate {
            OnDuplicate::Skip if path.exists() || busy.contains(&path) => {
                return Err(Fault::other("This file has already been downloaded"));
            }
            OnDuplicate::Overwrite if !busy.contains(&path) => {}
            _ => name = naming::unique(Path::new(&dir), &name, |p| p.exists() || busy.contains(p)),
        }
        let queue = n.queue.filter(|q| st.queues.iter().any(|x| &x.id == q)).unwrap_or(MAIN_QUEUE.into());
        // "Later" in a queue that is not running means: when it runs.
        let paused = n.paused && !st.resting().contains(&queue);
        let d = Download {
            id: short_id(),
            url,
            page: n.page,
            name,
            dir,
            category,
            queue,
            status: if paused { Status::Paused } else { Status::Queued },
            error: None,
            retry_at: None,
            retries: 0,
            total: n.total,
            downloaded: 0,
            resumable: None,
            mime: n.mime,
            headers: n.headers,
            auth: n.auth,
            connections: n.connections.filter(|c| *c > 0).map(|c| c.min(32)),
            speed_limit: n.speed_limit.filter(|l| *l > 0),
            checksum: n.checksum,
            verified: None,
            media: n.media,
            parts: vec![],
            work: None,
            auto_name,
            note: n.note,
            sync_hours: n.sync_hours.filter(|h| *h > 0),
            synced_at: None,
            sync_tag: None,
            replace: false,
            source: n.source,
            created_at: now_ms(),
            completed_at: None,
            active_ms: 0,
        };
        let view = d.view();
        st.downloads.push(d);
        drop(st);
        self.dirty.store(true, Ordering::Relaxed);
        self.emit(Event::Upsert { download: Box::new(view.clone()) });
        Ok(view)
    }

    /// Starts as many waiting downloads as the limits allow.
    fn pump(self: &Arc<Self>) {
        if self.closing.load(Ordering::SeqCst) {
            return;
        }
        let mut launch: Vec<(String, u64)> = vec![];
        {
            let mut st = self.state.lock();
            let mut running = self.running.lock();
            let mut free = st.settings.max_active as i64 - running.len() as i64;
            let waiting: Vec<(String, String)> = st.downloads.iter()
                .filter(|d| d.status == Status::Queued && !running.contains_key(&d.id))
                .map(|d| (d.id.clone(), d.queue.clone()))
                .collect();
            let mut in_queue: HashMap<String, i64> = HashMap::new();
            for d in st.downloads.iter().filter(|d| running.contains_key(&d.id)) {
                *in_queue.entry(d.queue.clone()).or_default() += 1;
            }
            let mut chosen: Vec<String> = vec![];
            // Hand-picked ones first, then each running queue in list order.
            for (id, q) in &waiting {
                match st.picked.get(id) {
                    Some(true) => {}
                    Some(false) if free > 0 => {}
                    _ => continue,
                }
                free -= 1;
                *in_queue.entry(q.clone()).or_default() += 1;
                chosen.push(id.clone());
            }
            for (id, q) in &waiting {
                if free <= 0 {
                    break;
                }
                let open = st.queues.iter().find(|x| &x.id == q).is_some_and(|x| {
                    x.running && in_queue.get(q).copied().unwrap_or(0) < x.max_active as i64
                });
                if open && !chosen.contains(id) {
                    free -= 1;
                    *in_queue.entry(q.clone()).or_default() += 1;
                    chosen.push(id.clone());
                }
            }
            for id in chosen {
                st.picked.remove(&id);
                if let Some(d) = st.downloads.iter_mut().find(|d| d.id == id) {
                    d.status = Status::Connecting;
                    d.error = None;
                    d.retry_at = None;
                    let limit = d.speed_limit.unwrap_or(0);
                    running.insert(id.clone(), Arc::new(Running::new(limit)));
                    launch.push((id, limit));
                }
            }
        }
        for (id, _) in launch {
            self.change(&id, |_| {});
            let run = self.running.lock().get(&id).cloned();
            if let Some(run) = run {
                tokio::spawn(self.clone().drive(id, run));
            }
        }
    }

    async fn drive(self: Arc<Self>, id: String, run: Arc<Running>) {
        let result = self.attempt(&id, &run).await;
        self.capture(&id, &run).await;
        let took = run.started.elapsed().as_millis() as u64;
        let why = *run.why.lock();
        let (live, fresh) = run.report(&id);
        let mut note: Option<bool> = None;
        self.change(&id, |d| {
            d.active_ms += took;
            match result {
                Ok(size) => {
                    d.status = Status::Completed;
                    d.completed_at = Some(now_ms());
                    d.synced_at = d.completed_at;
                    d.total = Some(size);
                    d.downloaded = size;
                    d.error = None;
                    d.retries = 0;
                    d.work = None;
                    d.parts.clear();
                    // No longer needed, so do not keep the user's session around.
                    d.headers.retain(|h| !h.name.eq_ignore_ascii_case("cookie"));
                    note = Some(true);
                }
                Err(f) if f.code == FaultCode::Cancelled => {
                    d.status = if why == Why::Requeue { Status::Queued } else { Status::Paused };
                }
                Err(f) => {
                    d.status = Status::Failed;
                    if live.downloaded > d.downloaded {
                        d.downloaded = live.downloaded;
                    }
                    // A run that moved data earns a fresh set of retries.
                    d.retries = if took > 60_000 { 1 } else { d.retries + 1 };
                    let again = f.is_transient() && d.retries <= MAX_AUTO_RETRIES;
                    let wait = 15_000i64 << d.retries.min(5);
                    d.retry_at = again.then(|| now_ms() + wait.min(300_000));
                    d.error = Some(f);
                    note = (!again).then_some(false);
                }
            }
        });
        self.running.lock().remove(&id);
        self.state.lock().stats.add(fresh, (note == Some(true)) as u64);
        self.stopped.notify_waiters();
        if let Some(d) = self.find(&id) {
            match note {
                Some(true) => self.emit(Event::Finished { download: Box::new(d.view()) }),
                Some(false) => self.emit(Event::Failed { download: Box::new(d.view()) }),
                None => {}
            }
            self.queue_done(&d.queue);
        }
        self.pump();
    }

    /// Copies live progress into the saved record.
    async fn capture(&self, id: &str, run: &Running) {
        let (part, progress) = {
            let n = run.live.lock();
            (n.part, n.progress.clone())
        };
        let Some(p) = progress else { return };
        let segments = p.durable_snapshot().await;
        let mut st = self.state.lock();
        if let Some(d) = st.downloads.iter_mut().find(|d| d.id == id)
            && let Some(part) = d.parts.get_mut(part)
            && !part.done
        {
            part.segments = segments;
            d.downloaded = done_of(&d.parts);
        }
    }

    async fn attempt(self: &Arc<Self>, id: &str, run: &Arc<Running>) -> Result<u64> {
        let d = self.find(id).ok_or_else(Fault::cancelled)?;
        std::fs::create_dir_all(&d.dir)?;
        let work = match d.work.clone() {
            Some(w) => w,
            None => {
                let w = Path::new(&d.dir).join(format!("{}.{}.baaz", d.name, &short_id()[..4]));
                self.change(id, |d| d.work = Some(w.clone()));
                w
            }
        };
        let ready = match &d.media {
            Some(spec) => self.fetch_media(&d, spec.clone(), &work, run).await?,
            None => {
                if d.parts.is_empty() || d.parts[0].path != work || d.resumable == Some(false) {
                    let part = Part { path: work.clone(), ..Default::default() };
                    self.change(id, |d| d.parts = vec![part]);
                }
                self.fetch_part(id, 0, run).await?;
                work.clone()
            }
        };
        let d = self.find(id).ok_or_else(Fault::cancelled)?;
        let mut good = None;
        if let Some(c) = &d.checksum {
            self.enter(id, run, Status::Processing, "verify");
            let (file, algo, cancel) = (ready.clone(), c.algo.clone(), run.cancel.clone());
            let got = tokio::task::spawn_blocking(move || checksum::file(&file, &algo, &cancel))
                .await
                .map_err(|e| Fault::other(e.to_string()))??;
            if !got.eq_ignore_ascii_case(c.value.trim()) {
                return Err(Fault::new(FaultCode::Checksum, "The file does not match its checksum"));
            }
            good = Some(true);
        }
        let (path, size) = self.place(&d, ready).await?;
        self.change(id, |d| {
            d.name = path.file_name().unwrap_or_default().to_string_lossy().into_owned();
            d.dir = path.parent().unwrap_or(Path::new("")).to_string_lossy().into_owned();
            d.verified = good;
            d.replace = false;
        });
        discard(d.work.clone().filter(|w| w.is_dir())).await;
        if let Some(m) = d.media.as_ref().filter(|m| !m.subtitles.is_empty()) {
            // Missing subtitles should not turn a finished video into a failure.
            if let Ok(set) = self.toolset(&run.cancel).await {
                let settings = self.state.lock().settings.clone();
                let cx = Context { set: &set, settings: &settings, scratch: self.store.dir(), cancel: &run.cancel, recent: &self.recent };
                if let Err(e) = media::subtitles(&cx, &d.url, &m.subtitles, &path).await {
                    tracing::warn!("subtitles: {e}");
                }
            }
        }
        Ok(size)
    }

    /// Moves a finished file to its real name without ever replacing another
    /// file unless the user chose that.
    async fn place(self: &Arc<Self>, d: &Download, from: PathBuf) -> Result<(PathBuf, u64)> {
        let me = self.clone();
        let (dir, name) = (PathBuf::from(&d.dir), d.name.clone());
        let overwrite = d.replace || self.state.lock().settings.on_duplicate == OnDuplicate::Overwrite;
        tokio::task::spawn_blocking(move || {
            let _one = me.placing.lock();
            std::fs::create_dir_all(&dir)?;
            let name = if overwrite { name } else { naming::unique(&dir, &name, |p| p.exists()) };
            let to = dir.join(name);
            move_file(&from, &to)?;
            let size = std::fs::metadata(&to)?.len();
            Ok((to, size))
        })
        .await
        .map_err(|e| Fault::other(e.to_string()))?
    }

    async fn fetch_part(self: &Arc<Self>, id: &str, index: usize, run: &Arc<Running>) -> Result<()> {
        let d = self.find(id).ok_or_else(Fault::cancelled)?;
        let part = d.parts.get(index).cloned().ok_or_else(|| Fault::other("Part is missing"))?;
        if part.done {
            return Ok(());
        }
        let plain = d.media.is_none();
        let progress = Arc::new(Progress::new(Table::restore(part.total, &part.segments)));
        {
            let others = |f: &dyn Fn(usize) -> bool| -> Option<u64> {
                d.parts.iter().enumerate().filter(|(i, _)| f(*i)).map(|(_, p)| p.total).sum()
            };
            let mut n = run.live.lock();
            let earlier = n.progress.take().map_or(0, |p| p.received.load(Ordering::Relaxed));
            n.received += earlier;
            n.status = Status::Connecting;
            n.stage = match part.kind {
                PartKind::File => "",
                PartKind::Video => "video",
                PartKind::Audio => "audio",
            };
            n.before = others(&|i| i < index).unwrap_or(0);
            n.after = others(&|i| i > index);
            n.part = index;
            n.progress = Some(progress.clone());
        }
        let (client, timeout) = self.net();
        let (connections, retries) = {
            let s = &self.state.lock().settings;
            (d.connections.unwrap_or(s.connections), s.retries)
        };
        let (url, headers) = if plain { (d.url.clone(), d.headers.clone()) } else { (part.url.clone(), part.headers.clone()) };
        self.reachable(&url)?;
        let on_remote = {
            let (me, id, run) = (Arc::downgrade(self), id.to_string(), run.clone());
            Box::new(move |r: &Remote| {
                run.live.lock().status = Status::Downloading;
                if let Some(me) = me.upgrade() {
                    me.learn(&id, index, r);
                }
            })
        };
        let remote = transfer::run(Job {
            client,
            target: Target { auth: self.auth_for(&url, &d.auth).filter(|_| plain), url, headers },
            path: part.path.clone(),
            expects: (!naming::could_be_page(&d.name)).then(|| d.name.clone()),
            connections: connections as usize,
            min_split: MIN_SPLIT,
            chunk: part.chunk,
            timeout,
            retries,
            limiters: vec![self.global.clone(), run.limiter.clone()],
            quota: self.quota.clone(),
            cancel: run.cancel.clone(),
            etag: part.etag.clone(),
            modified: part.modified.clone(),
            progress,
            on_remote,
        })
        .await?;
        self.change(id, |d| {
            if let Some(p) = d.parts.get_mut(index) {
                p.done = true;
                p.total = remote.total;
                p.segments = remote.total.filter(|t| *t > 0).map(|t| Segment { start: 0, pos: t, end: t }).into_iter().collect();
            }
            d.downloaded = done_of(&d.parts);
        });
        Ok(())
    }

    /// Fills in what the server's first answer revealed.
    fn learn(&self, id: &str, index: usize, r: &Remote) {
        let settings = self.state.lock().settings.clone();
        self.change(id, |d| {
            d.status = Status::Downloading;
            if let Some(p) = d.parts.get_mut(index) {
                p.total = r.total;
                p.resumable = Some(r.resumable);
                p.etag = r.etag.clone();
                p.modified = r.modified.clone();
            }
            if d.media.is_some() {
                d.total = d.parts.iter().map(|p| p.total).sum();
                d.resumable = Some(d.parts.iter().all(|p| p.resumable != Some(false)));
                return;
            }
            d.total = r.total;
            d.resumable = Some(r.resumable);
            d.mime = r.mime.clone().or(d.mime.take());
            if d.auto_name && !r.name.is_empty() {
                d.auto_name = false;
                if r.name != d.name && naming::split_ext(&d.name).0 != naming::split_ext(&r.name).0
                    || naming::extension(&d.name) != naming::extension(&r.name)
                {
                    d.name = r.name.clone();
                    let c = settings.category_for(&d.name, &d.url).id.clone();
                    if d.category != c && Path::new(&d.dir) == settings.dir_for(&d.category) {
                        d.dir = settings.dir_for(&c).to_string_lossy().into_owned();
                        d.category = c;
                    }
                }
            }
        });
    }

    async fn toolset(&self, cancel: &CancellationToken) -> Result<ToolSet> {
        let (client, _) = self.net();
        tokio::select! {
            r = self.tools.ensure(&client) => r,
            _ = cancel.cancelled() => Err(Fault::cancelled()),
        }
    }

    async fn refresh_tools(&self, force: bool) -> bool {
        let (client, _) = self.net();
        match self.tools.refresh(&client, force).await {
            Ok(updated) => updated,
            Err(e) => {
                tracing::warn!("yt-dlp update: {e}");
                false
            }
        }
    }

    async fn fetch_media(self: &Arc<Self>, d: &Download, mut spec: MediaSpec, work: &Path, run: &Arc<Running>) -> Result<PathBuf> {
        let id = d.id.as_str();
        self.enter(id, run, Status::Connecting, "tools");
        let mut set = self.toolset(&run.cancel).await?;
        std::fs::create_dir_all(work)?;
        let settings = self.state.lock().settings.clone();
        let mut updated = false;

        let inputs: Vec<PathBuf> = loop {
            let cx = Context { set: &set, settings: &settings, scratch: self.store.dir(), cancel: &run.cancel, recent: &self.recent };
            if spec.via_tool {
                self.enter(id, run, Status::Connecting, "resolve");
                run.live.lock().progress = None;
                let conns = d.connections.unwrap_or(settings.connections);
                let global = self.global.rate();
                let own = d.speed_limit.unwrap_or(0);
                let rate = if global == 0 || own == 0 { global.max(own) } else { global.min(own) };
                let file = media::fetch(&cx, &d.url, &d.headers, &spec, work, conns, rate, |p| {
                    let first = run.live.lock().tool.replace(p).is_none();
                    if first {
                        self.enter(id, run, Status::Downloading, "video");
                    }
                })
                .await?;
                break vec![file];
            }

            // Links to the actual streams expire within hours, so ask for new
            // ones on every start and keep the bytes already fetched.
            let mut sure = true;
            let known = self.find(id).map(|d| d.parts).unwrap_or_default();
            if known.is_empty() || known.iter().any(|p| !p.done) {
                self.enter(id, run, Status::Connecting, "resolve");
                match media::resolve(&cx, &d.url, &d.headers, &spec).await {
                    Ok(Plan::Direct { mut parts, fresh }) => {
                        sure = fresh;
                        for p in &mut parts {
                            let old = known.iter().find(|o| o.kind == p.kind && o.total.is_some() && o.total == p.total);
                            match old {
                                Some(o) => {
                                    p.path = o.path.clone();
                                    p.segments = o.segments.clone();
                                    p.done = o.done;
                                    p.etag = o.etag.clone();
                                    p.modified = o.modified.clone();
                                }
                                None => p.path = work.join(format!("{:?}.part", p.kind).to_lowercase()),
                            }
                        }
                        self.change(id, |d| d.parts = parts);
                    }
                    Ok(Plan::Tool) => {
                        spec.via_tool = true;
                        self.change(id, |d| {
                            d.parts.clear();
                            d.media = Some(spec.clone());
                        });
                        continue;
                    }
                    Err(f) if f.code == FaultCode::ToolFailed && !updated => {
                        updated = true;
                        if !self.refresh_tools(true).await {
                            return Err(f);
                        }
                        set = self.toolset(&run.cancel).await?;
                        continue;
                    }
                    Err(f) => return Err(f),
                }
            }
            let parts = self.find(id).map(|d| d.parts).unwrap_or_default();
            let mut refused = false;
            for i in 0..parts.len() {
                match self.fetch_part(id, i, run).await {
                    Ok(()) => {}
                    // The site hands these bytes only to its own player; yt-dlp
                    // knows how to ask the same way.
                    Err(f) if matches!(f.code, FaultCode::Forbidden | FaultCode::RangeLost | FaultCode::NotFound | FaultCode::FileChanged | FaultCode::WebPage) => {
                        tracing::info!("falling back to yt-dlp for {id}: {f}");
                        refused = true;
                        break;
                    }
                    Err(f) => return Err(f),
                }
            }
            if refused {
                // The remembered links may merely have expired.
                self.recent.forget(&d.url);
                if !sure {
                    continue;
                }
                spec.via_tool = true;
                self.change(id, |d| {
                    d.parts.clear();
                    d.downloaded = 0;
                    d.media = Some(spec.clone());
                });
                continue;
            }
            break parts.into_iter().map(|p| p.path).collect();
        };

        let want = naming::extension(&d.name);
        let have = inputs.first().map(|p| naming::extension(&p.to_string_lossy())).unwrap_or_default();
        let untouched = inputs.len() == 1
            && match &spec.output {
                MediaOutput::Video { container } => {
                    // A single stream straight from the site, or already merged.
                    if spec.via_tool { &have == container } else { container == "mp4" && want == "mp4" }
                }
                MediaOutput::Audio { .. } => false,
            };
        if untouched {
            return Ok(inputs.into_iter().next().expect("checked above"));
        }
        let converting = matches!(&spec.output, MediaOutput::Audio { kbps: Some(_), .. });
        self.enter(id, run, Status::Processing, if converting { "convert" } else { "join" });
        let ext = match &spec.output {
            MediaOutput::Video { container } => container.clone(),
            MediaOutput::Audio { format, .. } => format.clone(),
        };
        let out = work.join(format!("ready.{ext}"));
        let cx = Context { set: &set, settings: &settings, scratch: self.store.dir(), cancel: &run.cancel, recent: &self.recent };
        let title = naming::split_ext(&d.name).0;
        let live = run.clone();
        media::finish(&cx, &inputs, &out, &spec, title, move |p| live.live.lock().work = Some(p)).await?;
        Ok(out)
    }

    // ------------------------------------------------------- queues and time

    /// Puts a stopped download back in line. False if there is nothing to do.
    fn line_up(&self, id: &str) -> bool {
        self.change(id, |d| {
            let can = !d.status.is_active() && d.status != Status::Completed;
            if can {
                d.status = Status::Queued;
                d.error = None;
                d.retry_at = None;
                d.retries = 0;
            }
            can
        }) == Some(true)
    }

    fn run_queue(self: &Arc<Self>, id: &str, on: bool) {
        let starts = {
            let mut st = self.state.lock();
            let Some(q) = st.queues.iter_mut().find(|q| q.id == id) else { return };
            let starts = on && !q.running;
            q.running = on;
            if !on {
                let ids: HashSet<String> =
                    st.downloads.iter().filter(|d| d.queue == id).map(|d| d.id.clone()).collect();
                for (_, r) in self.running.lock().iter().filter(|(k, _)| ids.contains(*k)) {
                    r.stop(Why::Requeue);
                }
            }
            starts
        };
        if starts {
            // Everything unfinished in it takes part, also what was put off or
            // paused. What failed for good would only fail again.
            let ids = self.ids(|d| {
                let again = d.error.as_ref().is_none_or(Fault::is_transient);
                d.queue == id && (d.status == Status::Paused || d.status == Status::Failed && again)
            });
            ids.iter().for_each(|id| {
                self.line_up(id);
            });
        }
        self.queues_changed();
        self.pump();
    }

    /// Announces a queue that has nothing left to do, once.
    fn queue_done(&self, id: &str) {
        let done = {
            let mut st = self.state.lock();
            let left = st.downloads.iter().any(|d| {
                d.queue == id && (d.status.is_active() || d.status == Status::Queued || d.retry_at.is_some())
            });
            let Some(q) = st.queues.iter_mut().find(|q| q.id == id) else { return };
            if left || !q.running || (q.id == MAIN_QUEUE && q.when_done == WhenDone::Nothing) {
                return;
            }
            let copy = q.clone();
            if q.id == MAIN_QUEUE {
                // "Shut down when finished" is for this batch, not for ever.
                q.when_done = WhenDone::Nothing;
            } else {
                q.running = false;
            }
            copy
        };
        self.queues_changed();
        self.emit(Event::QueueDone { queue: done });
    }

    fn follow_schedules(self: &Arc<Self>) {
        let mut turn: Vec<(String, bool)> = vec![];
        {
            let mut st = self.state.lock();
            let State { queues, windows, .. } = &mut *st;
            for q in queues {
                let open = schedule::is_open_now(&q.schedule);
                let was = windows.insert(q.id.clone(), open).unwrap_or(false);
                let (run, used_up) = schedule::turn(&q.schedule, was, open);
                if used_up {
                    q.schedule.on = false;
                }
                turn.extend(run.map(|on| (q.id.clone(), on)));
            }
        }
        for (id, on) in turn {
            self.run_queue(&id, on);
        }
    }

    fn retry_due(self: &Arc<Self>) {
        let now = now_ms();
        let due = self.ids(|d| d.status == Status::Failed && d.retry_at.is_some_and(|t| t <= now));
        for id in &due {
            self.change(id, |d| {
                d.status = Status::Queued;
                d.retry_at = None;
            });
            self.state.lock().picked.insert(id.clone(), false);
        }
        if !due.is_empty() {
            self.pump();
        }
    }

    /// Fetches files marked "keep up to date" again when the server's copy
    /// has changed.
    async fn sync_due(self: Arc<Self>) {
        let now = now_ms();
        let due: Vec<Download> = self.state.lock().downloads.iter()
            .filter(|d| d.status == Status::Completed && d.media.is_none())
            .filter(|d| d.sync_hours.is_some_and(|h| now - d.synced_at.unwrap_or(0) >= h as i64 * 3_600_000))
            .cloned()
            .collect();
        for d in due {
            let (client, timeout) = self.net();
            let target = Target { url: d.url.clone(), headers: d.headers.clone(), auth: self.auth_for(&d.url, &d.auth) };
            let Ok(r) = net::probe(&client, &target, None, timeout).await else { continue };
            let tag = [r.etag.unwrap_or_default(), r.modified.unwrap_or_default(), r.total.unwrap_or(0).to_string()].join("|");
            let changed = self.change(&d.id, |x| {
                x.synced_at = Some(now);
                let known = x.sync_tag.replace(tag.clone());
                x.replace = match known {
                    Some(k) => k != tag,
                    None => r.total.is_some() && r.total != x.total,
                };
                x.replace
            });
            if changed == Some(true) {
                Engine(self.clone()).restart(&d.id).await;
            }
        }
    }

    fn report(&self, was_busy: &mut bool) {
        let all: Vec<_> = self.running.lock().iter().map(|(k, r)| (k.clone(), r.clone())).collect();
        if all.is_empty() && !*was_busy {
            return;
        }
        *was_busy = !all.is_empty();
        let mut items = vec![];
        let mut fresh = 0;
        for (id, r) in all {
            let (live, n) = r.report(&id);
            fresh += n;
            items.push(live);
        }
        let speed = items.iter().map(|i| i.speed).sum();
        {
            let mut st = self.state.lock();
            for i in &items {
                if let Some(d) = st.downloads.iter_mut().find(|d| d.id == i.id) {
                    d.downloaded = i.downloaded.max(if i.status == Status::Connecting { d.downloaded } else { 0 });
                    d.total = i.total.or(d.total);
                }
            }
            st.stats.add(fresh, 0);
            st.stats.top_speed = st.stats.top_speed.max(speed);
        }
        let quota_wait = self.quota.blocked_for().map(|d| d.as_secs());
        self.emit(Event::Tick { speed, items, quota_wait });
    }

    async fn until_stopped(&self, ids: &[String]) {
        let wait = async {
            while ids.iter().any(|id| self.running.lock().contains_key(id)) {
                let _ = tokio::time::timeout(Duration::from_millis(50), self.stopped.notified()).await;
            }
        };
        let _ = tokio::time::timeout(Duration::from_secs(15), wait).await;
    }

    // --------------------------------------------------------------- saving

    async fn save_active(&self) {
        let all: Vec<_> = self.running.lock().iter().map(|(k, r)| (k.clone(), r.clone())).collect();
        if all.is_empty() {
            return;
        }
        for (id, r) in &all {
            self.capture(id, r).await;
        }
        let ids: HashSet<&String> = all.iter().map(|(id, _)| id).collect();
        let (parts, stats) = {
            let st = self.state.lock();
            let parts: HashMap<String, Vec<Part>> =
                st.downloads.iter().filter(|d| ids.contains(&d.id)).map(|d| (d.id.clone(), d.parts.clone())).collect();
            (parts, st.stats.clone())
        };
        let _one = self.saving.lock().await;
        self.write(move |s| {
            s.save("active", &parts)?;
            s.save("stats", &stats)
        })
        .await;
    }

    async fn save_all(&self) {
        let _one = self.saving.lock().await;
        self.dirty.store(false, Ordering::Relaxed);
        let (downloads, queues, settings, stats) = {
            let st = self.state.lock();
            (st.downloads.clone(), st.queues.clone(), st.settings.clone(), st.stats.clone())
        };
        self.write(move |s| {
            s.save("downloads", &downloads)?;
            s.save("queues", &queues)?;
            s.save("settings", &settings)?;
            s.save("stats", &stats)
        })
        .await;
    }

    async fn write(&self, f: impl FnOnce(&Store) -> std::io::Result<()> + Send + 'static) {
        let store = self.store.clone();
        match tokio::task::spawn_blocking(move || f(&store)).await {
            Ok(Ok(())) => {}
            Ok(Err(e)) => {
                tracing::error!("could not save: {e}");
                self.dirty.store(true, Ordering::Relaxed);
            }
            Err(e) => tracing::error!("save task: {e}"),
        }
    }
}

async fn heartbeat(inner: Weak<Inner>) {
    let mut tick = tokio::time::interval(TICK);
    tick.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    let (mut n, mut was_busy) = (0u64, false);
    loop {
        tick.tick().await;
        let Some(me) = inner.upgrade() else { return };
        if me.closing.load(Ordering::SeqCst) {
            return;
        }
        me.report(&mut was_busy);
        if n % 2 == 0 && me.dirty.load(Ordering::Relaxed) {
            me.save_all().await;
        }
        if n % 10 == 5 {
            me.save_active().await;
            me.follow_schedules();
            me.retry_due();
        }
        if n % 600 == 60 {
            tokio::spawn(me.clone().sync_due());
        }
        n += 1;
    }
}

fn done_of(parts: &[Part]) -> u64 {
    parts.iter().flat_map(|p| &p.segments).map(|s| s.pos - s.start).sum()
}

fn short_id() -> String {
    uuid::Uuid::new_v4().simple().to_string()[..12].to_string()
}

fn check_url(url: &str) -> Result<String> {
    let url = url.trim();
    url::Url::parse(url)
        .ok()
        .filter(|u| net::SCHEMES.contains(&u.scheme()) && u.has_host())
        .map(|u| u.to_string())
        .ok_or_else(|| Fault::new(FaultCode::InvalidUrl, "This link is not valid"))
}

/// "ftp://ali:secret@host/x" is a link with a password in it.
fn without_login(link: &str) -> String {
    match url::Url::parse(link) {
        Ok(mut u) if !u.username().is_empty() || u.password().is_some() => {
            let _ = u.set_password(None);
            let _ = u.set_username("");
            u.into()
        }
        _ => link.into(),
    }
}

fn move_file(from: &Path, to: &Path) -> Result<()> {
    match std::fs::rename(from, to) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::CrossesDevices => {
            std::fs::copy(from, to)?;
            let _ = std::fs::remove_file(from);
            Ok(())
        }
        Err(e) => Err(e.into()),
    }
}

async fn discard(paths: impl IntoIterator<Item = PathBuf>) {
    let paths: Vec<_> = paths.into_iter().collect();
    let _ = tokio::task::spawn_blocking(move || {
        for p in paths {
            // Only ever our own unfinished pieces.
            if p.extension().is_some_and(|e| e == "baaz") {
                let _ = if p.is_dir() { std::fs::remove_dir_all(&p) } else { std::fs::remove_file(&p) };
            }
        }
    })
    .await;
}

