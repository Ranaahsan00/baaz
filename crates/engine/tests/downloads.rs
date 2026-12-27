//! Runs the real engine against a server that misbehaves on purpose.

use axum::Router;
use axum::body::Body;
use axum::extract::{Path, Query, State};
use axum::http::{HeaderMap, StatusCode, header};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use baaz_engine::media::MediaQuery;
use baaz_engine::net::Target;
use baaz_engine::*;
use bytes::Bytes;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU64, AtomicUsize, Ordering};
use std::time::{Duration, Instant};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream};
use tokio_util::sync::CancellationToken;

/// Any byte can be checked from its offset alone.
fn byte(i: u64) -> u8 {
    (i.wrapping_mul(31) ^ (i >> 8) ^ (i >> 17)) as u8
}

fn content(from: u64, to: u64) -> Vec<u8> {
    (from..to).map(byte).collect()
}

#[derive(Default)]
struct Shared {
    open: AtomicUsize,
    peak: AtomicUsize,
    sent: AtomicU64,
    requests: AtomicUsize,
    changed: AtomicBool,
}

struct Guard(Arc<Shared>);
impl Drop for Guard {
    fn drop(&mut self) {
        self.0.open.fetch_sub(1, Ordering::SeqCst);
    }
}

fn parse_range(h: &HeaderMap, size: u64) -> Option<(u64, u64)> {
    let v = h.get(header::RANGE)?.to_str().ok()?.strip_prefix("bytes=")?;
    let (a, b) = v.split_once('-')?;
    let from: u64 = a.parse().ok()?;
    let to = b.parse::<u64>().map(|b| (b + 1).min(size)).unwrap_or(size);
    Some((from, to))
}

/// /file/<size>/<name>?…  options: norange, chunked, cut=<bytes>, max=<n>,
/// delay=<ms per 32 KB>, first200, cd=<header>, type=<mime>, auth
async fn file(
    State(s): State<Arc<Shared>>,
    Path((size, _name)): Path<(u64, String)>,
    Query(q): Query<HashMap<String, String>>,
    headers: HeaderMap,
) -> Response {
    s.requests.fetch_add(1, Ordering::SeqCst);
    let opt = |k: &str| q.get(k).and_then(|v| v.parse::<u64>().ok());
    if q.contains_key("auth") && headers.get("authorization").is_none_or(|v| v != "Basic YWxpOnNlY3JldA==") {
        return StatusCode::UNAUTHORIZED.into_response();
    }
    let now = s.open.fetch_add(1, Ordering::SeqCst) + 1;
    let guard = Guard(s.clone());
    if opt("max").is_some_and(|m| now as u64 > m) {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    }
    s.peak.fetch_max(now, Ordering::SeqCst);

    let mime = q.get("type").map_or("application/octet-stream", |t| t.as_str());
    let mut r = Response::builder().header(header::CONTENT_TYPE, mime);
    let tag = if s.changed.load(Ordering::SeqCst) { "\"two\"" } else { "\"one\"" };
    r = r.header(header::ETAG, tag);
    if let Some(cd) = q.get("cd") {
        r = r.header(header::CONTENT_DISPOSITION, cd.as_str());
    }
    let mut range = parse_range(&headers, size);
    if q.contains_key("norange") || q.contains_key("chunked") {
        range = None;
    } else if q.contains_key("first200") {
        // Claims support, then answers later ranges with the whole file.
        r = r.header(header::ACCEPT_RANGES, "bytes");
        range = None;
    }
    let (from, to) = match range {
        Some((from, _)) if from >= size => {
            return (StatusCode::RANGE_NOT_SATISFIABLE, [(header::CONTENT_RANGE, format!("bytes */{size}"))]).into_response();
        }
        Some((from, to)) => {
            r = r
                .status(StatusCode::PARTIAL_CONTENT)
                .header(header::CONTENT_RANGE, format!("bytes {from}-{}/{size}", to - 1));
            (from, to)
        }
        None => (0, size),
    };
    if !q.contains_key("chunked") {
        r = r.header(header::CONTENT_LENGTH, to - from);
    }
    let (cut, delay) = (opt("cut"), opt("delay"));
    let body = futures_util::stream::unfold((from, guard), move |(at, guard)| async move {
        if at >= to {
            return None;
        }
        if cut.is_some_and(|c| at - from >= c) {
            return Some((Err(std::io::Error::other("cut")), (to, guard)));
        }
        if let Some(ms) = delay {
            tokio::time::sleep(Duration::from_millis(ms)).await;
        }
        let end = (at + 32 * 1024).min(to);
        guard.0.sent.fetch_add(end - at, Ordering::SeqCst);
        Some((Ok(Bytes::from(content(at, end))), (end, guard)))
    });
    r.body(Body::from_stream(body)).unwrap()
}

async fn page(Path(name): Path<String>) -> Response {
    let html = match name.as_str() {
        "home" => r#"<a href="/site/two">next</a> <img src="/f/a.jpg"> <a href="/f/doc.pdf">d</a> <a href="https://other.example/x.pdf">o</a>"#,
        "two" => r#"<a href="/site/home">back</a> <a href='/f/b.zip'>zip</a>"#,
        "expired.zip" => "<!DOCTYPE html><title>Sorry</title>",
        "used.pdf" => "Please log in again",
        _ => return StatusCode::NOT_FOUND.into_response(),
    };
    ([(header::CONTENT_TYPE, "text/html")], html).into_response()
}

struct Rig {
    base: String,
    shared: Arc<Shared>,
    dir: tempfile::TempDir,
}

impl Rig {
    async fn new() -> Self {
        let shared = Arc::<Shared>::default();
        let app = Router::new()
            .route("/file/{size}/{name}", get(file))
            .route("/site/{name}", get(page))
            .with_state(shared.clone());
        let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let base = format!("http://{}", l.local_addr().unwrap());
        tokio::spawn(async move { axum::serve(l, app).await.unwrap() });
        Self { base, shared, dir: tempfile::tempdir().unwrap() }
    }

    fn url(&self, size: u64, name_and_query: &str) -> String {
        format!("{}/file/{size}/{name_and_query}", self.base)
    }

    fn engine(&self) -> Engine {
        Engine::open(EngineConfig {
            data_dir: self.dir.path().join("data"),
            download_dir: self.dir.path().join("files"),
            password: Arc::new(|l| (l.user == "ali").then(|| "secret".into())),
        })
        .unwrap()
    }
}

/// An FTP server with one file, "a film.mp4" in "pub" below the login folder.
/// An `old` one knows no sizes, no dates, no new ports and no resuming.
#[derive(Clone)]
struct Ftp {
    size: u64,
    most: usize,
    old: bool,
    shared: Arc<Shared>,
}

impl Ftp {
    async fn start(size: u64, most: usize, old: bool) -> (Self, String) {
        let ftp = Self { size, most, old, shared: Arc::default() };
        let l = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let host = l.local_addr().unwrap().to_string();
        let me = ftp.clone();
        tokio::spawn(async move {
            while let Ok((s, _)) = l.accept().await {
                tokio::spawn(me.clone().serve(s));
            }
        });
        (ftp, host)
    }

    async fn serve(self, s: TcpStream) -> std::io::Result<()> {
        let (read, mut write) = s.into_split();
        let now = self.shared.open.fetch_add(1, Ordering::SeqCst) + 1;
        let _guard = Guard(self.shared.clone());
        if now > self.most {
            return write.write_all(b"421 Too many connections, come back later\r\n").await;
        }
        self.shared.peak.fetch_max(now, Ordering::SeqCst);
        write.write_all(b"220-Welcome\r\n 550 files live here\r\n220 Ready\r\n").await?;
        let (mut user, mut from, mut data) = (String::new(), 0, None);
        let mut lines = BufReader::new(read).lines();
        while let Some(line) = lines.next_line().await? {
            let (verb, about) = line.split_once(' ').unwrap_or((&line, ""));
            let here = matches!(about, "pub/a film.mp4" | "/home/pub/a film.mp4");
            let answer = match verb {
                "USER" => {
                    user = about.into();
                    "331 And the password?".into()
                }
                "PASS" if user == "anonymous" || (user.as_str(), about) == ("ali", "se/cret") => "230 Come in".into(),
                "PASS" => "530 Login incorrect".into(),
                "TYPE" => "200 Fine".into(),
                "SIZE" | "MDTM" | "EPSV" | "REST" if self.old => "500 What?".into(),
                "SIZE" if here => format!("213 {}", self.size),
                "MDTM" if here => "213 20240229120000".into(),
                "EPSV" | "PASV" => {
                    let l = TcpListener::bind("127.0.0.1:0").await?;
                    let port = l.local_addr()?.port();
                    data = Some(l);
                    if verb == "EPSV" {
                        format!("229 Entering Extended Passive Mode (|||{port}|)")
                    } else {
                        // Behind a router: this address is of no use to anyone.
                        format!("227 Entering Passive Mode (10,9,8,7,{},{}).", port / 256, port % 256)
                    }
                }
                "REST" => {
                    from = about.parse().unwrap();
                    "350 Go on".into()
                }
                "RETR" if here => {
                    write.write_all(b"150 Here it comes\r\n").await?;
                    let (mut out, _) = data.take().unwrap().accept().await?;
                    for at in (from..self.size).step_by(32 * 1024) {
                        let end = (at + 32 * 1024).min(self.size);
                        tokio::time::sleep(Duration::from_millis(15)).await;
                        out.write_all(&content(at, end)).await?;
                        self.shared.sent.fetch_add(end - at, Ordering::SeqCst);
                    }
                    "226 Done".into()
                }
                _ => "550 No such file".into(),
            };
            write.write_all(format!("{answer}\r\n").as_bytes()).await?;
        }
        Ok(())
    }
}

fn new(url: String) -> NewDownload {
    NewDownload { url, ..Default::default() }
}

async fn until(e: &Engine, id: &str, what: &str, f: impl Fn(&DownloadView) -> bool) -> DownloadView {
    let t = Instant::now();
    loop {
        let d = e.get(id).expect("still listed");
        if f(&d) {
            return d;
        }
        assert!(t.elapsed() < Duration::from_secs(40), "waited too long for {what}: {d:?}");
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
}

async fn done(e: &Engine, id: &str) -> DownloadView {
    let d = until(e, id, "completion", |d| d.status == Status::Completed || d.status == Status::Failed && d.retry_at.is_none()).await;
    assert_eq!(d.status, Status::Completed, "{:?}", d.error);
    d
}

fn verify(d: &DownloadView, size: u64) {
    let got = std::fs::read(&d.path).unwrap();
    assert_eq!(got.len() as u64, size);
    if let Some(i) = got.iter().enumerate().position(|(i, b)| *b != byte(i as u64)) {
        panic!("wrong byte at {i}");
    }
}

fn leftovers(dir: &std::path::Path) -> Vec<PathBuf> {
    let mut out = vec![];
    for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        if e.path().extension().is_some_and(|x| x == "baaz") {
            out.push(e.path());
        } else if e.path().is_dir() {
            out.extend(leftovers(&e.path()));
        }
    }
    out
}

#[tokio::test(flavor = "multi_thread")]
async fn uses_many_connections_and_gets_every_byte_right() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let size = 9_000_001;
    let d = e.add(new(rig.url(size, "film.mp4?delay=8"))).unwrap();
    let d = done(&e, &d.id).await;
    verify(&d, size);
    assert!(rig.shared.peak.load(Ordering::SeqCst) >= 6, "peak {}", rig.shared.peak.load(Ordering::SeqCst));
    assert_eq!(d.resumable, Some(true));
    assert!(d.dir.ends_with("Video"), "sorted by type: {}", d.dir);
    assert!(leftovers(rig.dir.path()).is_empty());
    let sent = rig.shared.sent.load(Ordering::SeqCst);
    assert!(sent < size * 13 / 10, "wasted too much: {sent} for {size}");
}

#[tokio::test(flavor = "multi_thread")]
async fn pauses_and_resumes_without_starting_over() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let size = 6_000_000;
    let d = e.add(new(rig.url(size, "a.bin?delay=30"))).unwrap();
    until(&e, &d.id, "progress", |d| d.downloaded > 1_500_000).await;
    e.pause(&[d.id.clone()]);
    let p = until(&e, &d.id, "pause", |d| d.status == Status::Paused).await;
    assert!(p.downloaded > 1_500_000 && p.downloaded < size, "{}", p.downloaded);
    let before = rig.shared.sent.load(Ordering::SeqCst);
    // Continue in a new engine, as after closing the app.
    e.close().await;
    drop(e);
    let e = rig.engine();
    assert_eq!(e.get(&d.id).unwrap().downloaded, p.downloaded);
    e.start(&[d.id.clone()], false);
    let f = done(&e, &d.id).await;
    verify(&f, size);
    let again = rig.shared.sent.load(Ordering::SeqCst) - before;
    assert!(again < size - p.downloaded + 1_200_000, "fetched {again} again with {} left", size - p.downloaded);
}

#[test]
fn survives_a_power_cut() {
    let server = tokio::runtime::Runtime::new().unwrap();
    let rig = server.block_on(Rig::new());
    let size = 12_000_000;
    let app = tokio::runtime::Runtime::new().unwrap();
    let id = app.block_on(async {
        let e = rig.engine();
        let d = e.add(new(rig.url(size, "big.iso?delay=200"))).unwrap();
        // Long enough for at least one periodic save.
        tokio::time::sleep(Duration::from_millis(6200)).await;
        assert!(e.get(&d.id).unwrap().status.is_active());
        std::mem::forget(e);
        d.id
    });
    // Everything stops at once: nothing gets a chance to save or say goodbye.
    app.shutdown_background();
    std::thread::sleep(Duration::from_millis(300));

    let app = tokio::runtime::Runtime::new().unwrap();
    app.block_on(async {
        let e = rig.engine();
        let kept = e.get(&id).unwrap().downloaded;
        assert!(kept > 1_000_000, "kept only {kept}");
        // It continues by itself.
        verify(&done(&e, &id).await, size);
    });
}

#[tokio::test(flavor = "multi_thread")]
async fn copes_with_awkward_servers() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let size = 3_000_000;
    let mut ids = vec![];
    for q in ["norange.bin?norange", "chunked.bin?chunked", "liar.bin?first200&delay=2", "cut.bin?cut=400000", "two.bin?max=2&delay=4"] {
        let d = e.add(new(rig.url(size, q))).unwrap();
        // One at a time, because the connection count is shared.
        let d = done(&e, &d.id).await;
        verify(&d, size);
        ids.push(d);
    }
    assert_eq!(ids[0].resumable, Some(false));
    assert_eq!(ids[1].total, Some(size));
    let empty = e.add(new(rig.url(0, "empty.txt"))).unwrap();
    verify(&done(&e, &empty.id).await, 0);
}

#[tokio::test(flavor = "multi_thread")]
async fn names_files_like_the_server_says_and_never_overwrites() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let q = "get.php?cd=attachment%3B%20filename%3D%22report%20final.pdf%22";
    let a = e.add(new(rig.url(1000, q))).unwrap();
    let a = done(&e, &a.id).await;
    assert_eq!(a.name, "report final.pdf");
    assert_eq!(a.category, "documents");
    let b = e.add(new(rig.url(1000, q))).unwrap();
    let b = done(&e, &b.id).await;
    assert_eq!(b.name, "report final (1).pdf");
    e.edit(&b.id, Edit { name: Some("renamed.pdf".into()), ..Default::default() }).unwrap();
    assert!(PathBuf::from(e.get(&b.id).unwrap().path).exists());
    assert!(e.get(&b.id).unwrap().path.ends_with("renamed.pdf"));
}

#[tokio::test(flavor = "multi_thread")]
async fn checks_checksums_and_logins() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let size = 500_000;
    use sha2::Digest;
    let sum = hex::encode(sha2::Sha256::digest(content(0, size)));
    let with = |v: String| NewDownload { checksum: Some(Checksum { algo: "sha256".into(), value: v }), ..new(rig.url(size, "c.bin")) };
    let good = e.add(with(sum.clone())).unwrap();
    assert_eq!(done(&e, &good.id).await.verified, Some(true));
    assert_eq!(e.checksum(&good.id, "sha256").await.unwrap(), sum);
    let bad = e.add(with("0".repeat(64))).unwrap();
    let bad = until(&e, &bad.id, "failure", |d| d.status == Status::Failed).await;
    assert_eq!(bad.error.unwrap().code, FaultCode::Checksum);

    let locked = e.add(new(rig.url(1000, "l.bin?auth"))).unwrap();
    let f = until(&e, &locked.id, "refusal", |d| d.status == Status::Failed).await;
    assert_eq!((f.error.unwrap().code, f.retry_at), (FaultCode::Forbidden, None));
    let mut s = e.settings();
    s.logins = vec![Login { host: "127.0.0.1".into(), user: "ali".into() }];
    e.save_settings(s).unwrap();
    e.start(&[locked.id.clone()], false);
    verify(&done(&e, &locked.id).await, 1000);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_web_page_is_not_mistaken_for_the_file() {
    let rig = Rig::new().await;
    let e = rig.engine();
    for name in ["expired.zip", "used.pdf"] {
        let url = format!("{}/site/{name}", rig.base);
        assert!(e.probe(Target { url: url.clone(), ..Default::default() }, None).await.unwrap().remote.page, "{name}");
        let d = e.add(new(url)).unwrap();
        let d = until(&e, &d.id, "failure", |d| d.status == Status::Failed).await;
        assert_eq!(d.error.unwrap().code, FaultCode::WebPage, "{name}");
    }
    // Real files whose server calls everything a page.
    let url = rig.url(700_000, "real.zip?type=text/html");
    assert!(!e.probe(Target { url: url.clone(), ..Default::default() }, None).await.unwrap().remote.page);
    let d = e.add(new(url)).unwrap();
    verify(&done(&e, &d.id).await, 700_000);
    let d = e.add(new(rig.url(90_000, "small.zip?type=text/html&norange"))).unwrap();
    verify(&done(&e, &d.id).await, 90_000);
    assert!(leftovers(rig.dir.path()).is_empty());
}

#[tokio::test(flavor = "multi_thread")]
async fn notices_a_file_that_changed_and_can_start_over() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let size = 5_000_000;
    let d = e.add(new(rig.url(size, "v.bin?delay=30"))).unwrap();
    until(&e, &d.id, "progress", |d| d.downloaded > 600_000).await;
    e.pause(&[d.id.clone()]);
    until(&e, &d.id, "pause", |d| d.status == Status::Paused).await;
    rig.shared.changed.store(true, Ordering::SeqCst);
    e.start(&[d.id.clone()], false);
    let f = until(&e, &d.id, "failure", |d| d.status == Status::Failed).await;
    assert_eq!(f.error.unwrap().code, FaultCode::FileChanged);
    e.restart(&d.id).await;
    verify(&done(&e, &d.id).await, size);
    assert!(leftovers(rig.dir.path()).is_empty());
}

#[tokio::test(flavor = "multi_thread")]
async fn honours_speed_limits() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let t = Instant::now();
    let d = e.add(NewDownload { speed_limit: Some(1_000_000), ..new(rig.url(5_000_000, "s.bin")) }).unwrap();
    done(&e, &d.id).await;
    let s = t.elapsed().as_secs_f64();
    // The burst and the last chunk are not waited for, hence the slack.
    assert!((4.0..7.0).contains(&s), "5 MB at 1 MB/s took {s:.1}s");
}

#[tokio::test(flavor = "multi_thread")]
async fn queues_limit_wait_and_report() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let mut events = e.subscribe();
    let mut s = e.settings();
    s.max_active = 2;
    e.save_settings(s).unwrap();
    let slow = |i: usize| new(rig.url(600_000, &format!("q{i}.bin?delay=30&max=99")));
    let made = e.add_all((0..5).map(slow).collect());
    tokio::time::sleep(Duration::from_millis(200)).await;
    let active = || e.list().iter().filter(|d| d.status.is_active()).count();
    assert_eq!(active(), 2);
    for d in &made {
        done(&e, &d.id).await;
        assert!(active() <= 2);
    }
    // Night queue waits until told, then says when it is finished.
    let n = e.add(NewDownload { queue: Some(NIGHT_QUEUE.into()), ..new(rig.url(1000, "n.bin")) }).unwrap();
    tokio::time::sleep(Duration::from_millis(300)).await;
    assert_eq!(e.get(&n.id).unwrap().status, Status::Queued);
    e.run_queue(NIGHT_QUEUE, true);
    done(&e, &n.id).await;
    let said = async {
        loop {
            if let Ok(Event::QueueDone { queue }) = events.recv().await {
                return queue.id;
            }
        }
    };
    assert_eq!(tokio::time::timeout(Duration::from_secs(3), said).await.unwrap(), NIGHT_QUEUE);
    assert!(!e.queues().iter().find(|q| q.id == NIGHT_QUEUE).unwrap().running);
    assert_eq!(e.stats(7).total_files, 6);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_queue_takes_everything_that_was_put_off_for_it() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let night = Some(NIGHT_QUEUE.to_string());
    let status = |id: &str| e.get(id).unwrap().status;
    let pause = async || tokio::time::sleep(Duration::from_millis(250)).await;

    // "Later" with the night queue chosen: it waits, and nothing else wakes it.
    let later = e.add(NewDownload { queue: night.clone(), paused: true, ..new(rig.url(1000, "later.bin")) }).unwrap();
    assert_eq!(later.status, Status::Queued);
    // "Later" in the main queue, which is running: paused until asked for.
    let put_off = e.add(NewDownload { paused: true, ..new(rig.url(1000, "off.bin")) }).unwrap();
    assert_eq!(put_off.status, Status::Paused);
    // One that is already coming in stops when it is sent to the night.
    let moved = e.add(new(rig.url(8_000_000, "moved.bin?delay=30"))).unwrap();
    until(&e, &moved.id, "progress", |d| d.downloaded > 300_000).await;
    e.edit(&moved.id, Edit { queue: night.clone(), ..Default::default() }).unwrap();
    until(&e, &moved.id, "stop", |d| d.status == Status::Queued).await;
    // And one that is paused there.
    let paused = e.add(NewDownload { queue: night, ..new(rig.url(1000, "paused.bin")) }).unwrap();
    e.pause(&[paused.id.clone()]);
    assert_eq!(status(&paused.id), Status::Paused);

    e.pause_all();
    e.resume_all();
    done(&e, &put_off.id).await;
    pause().await;
    for id in [&later.id, &moved.id, &paused.id] {
        assert_eq!(status(id), Status::Queued);
    }
    e.pause(&[paused.id.clone()]);
    e.run_queue(NIGHT_QUEUE, true);
    for id in [&later.id, &moved.id, &paused.id] {
        done(&e, id).await;
    }

    // Deleting a queue does not set its files loose.
    let mut q = e.queues()[0].clone();
    (q.id, q.name, q.running) = ("x".into(), "Mine".into(), false);
    e.save_queue(q);
    let left = e.add(NewDownload { queue: Some("x".into()), ..new(rig.url(1000, "left.bin")) }).unwrap();
    e.delete_queue("x");
    pause().await;
    assert_eq!((status(&left.id), e.get(&left.id).unwrap().queue.as_str()), (Status::Paused, "main"));
}

#[tokio::test(flavor = "multi_thread")]
async fn removing_cleans_up_and_missing_links_fail_at_once() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let d = e.add(new(rig.url(5_000_000, "r.bin?delay=30"))).unwrap();
    until(&e, &d.id, "progress", |d| d.downloaded > 300_000).await;
    assert_eq!(leftovers(rig.dir.path()).len(), 1);
    assert!(e.remove(&[d.id.clone()]).await.is_empty());
    assert!(e.list().is_empty() && leftovers(rig.dir.path()).is_empty());

    let gone = e.add(new(format!("{}/nothing.zip", rig.base))).unwrap();
    let f = until(&e, &gone.id, "failure", |d| d.status == Status::Failed).await;
    assert_eq!((f.error.unwrap().code, f.retry_at), (FaultCode::NotFound, None));
    assert_eq!(e.add(new("file:///x/y".into())).unwrap_err().code, FaultCode::InvalidUrl);
}

#[tokio::test(flavor = "multi_thread")]
async fn probes_and_grabs() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let p = e.probe(Target { url: rig.url(12345, "x.mp3"), ..Default::default() }, None).await.unwrap();
    assert_eq!((p.remote.name.as_str(), p.remote.total, p.remote.resumable, p.category.as_str(), p.remote.page), ("x.mp3", Some(12345), true, "music", false));
    let p = e.probe(Target { url: format!("{}/site/home", rig.base), ..Default::default() }, None).await.unwrap();
    assert!(p.remote.page);
    let q = |depth, same_site| grabber::GrabQuery { url: format!("{}/site/home", rig.base), depth, same_site, ..Default::default() };
    let names = |v: Vec<grabber::Found>| v.into_iter().map(|f| f.name).collect::<Vec<_>>();
    let c = CancellationToken::new();
    assert_eq!(names(e.grab(&q(0, true), &c, |_| {}).await.unwrap()), ["a.jpg", "doc.pdf", "x.pdf"]);
    assert_eq!(names(e.grab(&q(1, true), &c, |_| {}).await.unwrap()), ["a.jpg", "doc.pdf", "x.pdf", "b.zip"]);
}

#[tokio::test(flavor = "multi_thread")]
async fn ftp_files_split_and_resume_like_any_other() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let size = 9_000_001;
    let (ftp, host) = Ftp::start(size, 5, false).await;
    let link = format!("ftp://{host}/pub/a%20film.mp4");
    let r = e.probe(Target { url: link.clone(), ..Default::default() }, None).await.unwrap().remote;
    assert_eq!((r.name.as_str(), r.total, r.resumable, r.page), ("a film.mp4", Some(size), true, false));
    assert_eq!(r.modified.as_deref(), Some("Thu, 29 Feb 2024 12:00:00 GMT"));

    let d = e.add(new(link)).unwrap();
    until(&e, &d.id, "progress", |d| d.downloaded > 2_000_000).await;
    e.pause(&[d.id.clone()]);
    let p = until(&e, &d.id, "pause", |d| d.status == Status::Paused).await;
    let before = ftp.shared.sent.load(Ordering::SeqCst);
    e.start(&[d.id.clone()], false);
    let d = done(&e, &d.id).await;
    verify(&d, size);
    assert!(d.dir.ends_with("Video"), "sorted by type: {}", d.dir);
    // Eight were wanted, five are allowed.
    let peak = ftp.shared.peak.load(Ordering::SeqCst);
    assert!((3..=5).contains(&peak), "peak {peak}");
    let again = ftp.shared.sent.load(Ordering::SeqCst) - before;
    assert!(again < size - p.downloaded + 1_500_000, "fetched {again} again with {} left", size - p.downloaded);
    assert!(leftovers(rig.dir.path()).is_empty());
}

#[tokio::test(flavor = "multi_thread")]
async fn ftp_logins_old_servers_and_missing_files() {
    let rig = Rig::new().await;
    let e = rig.engine();
    let (_, host) = Ftp::start(700_000, 9, true).await;
    let d = e.add(new(format!("ftp://{host}/pub/a%20film.mp4"))).unwrap();
    let d = done(&e, &d.id).await;
    verify(&d, 700_000);
    assert_eq!(d.resumable, Some(false));

    let (_, host) = Ftp::start(80_000, 9, false).await;
    let d = e.add(new(format!("ftp://ali:se%2Fcret@{host}/home/pub/a%20film.mp4"))).unwrap();
    let d = done(&e, &d.id).await;
    verify(&d, 80_000);
    assert_eq!(e.export().iter().find(|x| x.url.contains("home")).unwrap().url, format!("ftp://{host}/home/pub/a%20film.mp4"));

    let other = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let ssh = other.local_addr().unwrap();
    tokio::spawn(async move {
        while let Ok((mut s, _)) = other.accept().await {
            let _ = s.write_all(b"SSH-2.0-OpenSSH_9.9\r\n").await;
        }
    });
    for (link, why) in [
        (format!("ftp://ali:wrong@{host}/pub/a%20film.mp4"), FaultCode::Forbidden),
        (format!("ftp://{host}/pub/gone.zip"), FaultCode::NotFound),
        (format!("ftp://{host}/pub/"), FaultCode::Unsupported),
        (format!("ftp://{host}/pub/x%0D%0ADELE%20y.zip"), FaultCode::InvalidUrl),
        (format!("ftp://{ssh}/a.zip"), FaultCode::Unsupported),
    ] {
        let d = e.add(new(link.clone())).unwrap();
        let d = until(&e, &d.id, "failure", |d| d.status == Status::Failed).await;
        assert_eq!(d.error.unwrap().code, why, "{link}");
    }

    let mut s = e.settings();
    s.proxy.mode = ProxyMode::Manual;
    s.proxy.url = "http://127.0.0.1:9".into();
    e.save_settings(s).unwrap();
    let r = e.probe(Target { url: format!("ftp://{host}/pub/a%20film.mp4"), ..Default::default() }, None).await;
    assert_eq!(r.err().unwrap().code, FaultCode::Unsupported, "never around the proxy");
}

/// Needs the internet and about 60 MB, so it only runs when asked:
/// cargo test -p baaz-engine --test downloads -- --ignored --nocapture
#[tokio::test(flavor = "multi_thread")]
#[ignore]
async fn real_video_qualities() {
    let keep = std::env::var("BAAZ_TEST_DIR").map(PathBuf::from).unwrap_or(std::env::temp_dir().join("baaz-live"));
    let e = Engine::open(EngineConfig {
        data_dir: keep.join("data"),
        download_dir: keep.join("files"),
        password: Arc::new(|_| None),
    })
    .unwrap();
    let url = std::env::var("BAAZ_TEST_URL").unwrap_or("https://www.youtube.com/watch?v=aqz-KE-bpKQ".into());
    let t = Instant::now();
    let m = e.media(&MediaQuery { url: url.clone(), ..Default::default() }, &CancellationToken::new()).await.unwrap();
    println!("{} — {:?}, listed in {:.1?}", m.title, m.duration, t.elapsed());
    for c in m.videos.iter().chain(&m.audios) {
        println!("  {:10} {:8} {:5} {:5} {:>7.1} MB  {}", c.label, c.note, c.codec, c.ext, c.size.unwrap_or(0) as f64 / 1e6, c.selector);
    }
    for pick in [m.videos.last().unwrap(), m.audios.iter().find(|a| a.id == "mp3-128").unwrap()] {
        let t = Instant::now();
        let d = e.add(NewDownload {
            name: Some(format!("{}.{}", m.title, pick.ext)),
            media: Some(MediaSpec {
                selector: pick.selector.clone(),
                quality: pick.label.clone(),
                output: pick.output.clone(),
                thumbnail: None,
                duration: m.duration,
                site: None,
                artist: m.author.clone(),
                subtitles: vec![],
                via_tool: false,
            }),
            ..new(url.clone())
        })
        .unwrap();
        let d = loop {
            let d = e.get(&d.id).unwrap();
            if matches!(d.status, Status::Completed | Status::Failed) {
                break d;
            }
            assert!(t.elapsed() < Duration::from_secs(400), "{d:?}");
            tokio::time::sleep(Duration::from_millis(200)).await;
        };
        println!("{}: {:?} {:?} {:.1} MB in {:.1?}; via yt-dlp: {}", pick.label, d.status, d.error, d.downloaded as f64 / 1e6, t.elapsed(), d.media.unwrap().via_tool);
        assert_eq!(d.status, Status::Completed);
    }
    e.close().await;
}
