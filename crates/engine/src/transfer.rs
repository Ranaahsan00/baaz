//! Fetches one remote file over many connections at once.
//!
//! The file is a table of segments. Each connection owns one; when it finishes
//! it takes over half of whatever has the most left, so every connection stays
//! busy to the end and no slow one holds up the finish. All of them write into
//! the same file at their own offsets, so there is nothing to join afterwards.

use crate::error::{Fault, FaultCode, Result};
use crate::limiter::{Limiter, Quota};
use crate::model::Segment;
use crate::net::{self, Remote, Target};
use bytes::Bytes;
use futures_util::StreamExt;
use parking_lot::Mutex;
use reqwest::{Client, Response, StatusCode};
use std::fs::File;
use std::path::Path;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, Instant};
use tokio::task::JoinSet;
use tokio_util::sync::CancellationToken;

/// End of a segment whose size the server did not tell us.
const OPEN: u64 = u64::MAX;
const FLUSH_BYTES: usize = 256 * 1024;
const FLUSH_EVERY: Duration = Duration::from_millis(400);

#[derive(Clone, Copy, Debug)]
struct Seg {
    id: u32,
    start: u64,
    /// Written to the file.
    pos: u64,
    /// Handed to a write that may still be running.
    reserved: u64,
    end: u64,
    busy: bool,
}

#[derive(Debug, Default)]
pub struct Table {
    segs: Vec<Seg>,
    next_id: u32,
    total: Option<u64>,
}

impl Table {
    pub fn restore(total: Option<u64>, saved: &[Segment]) -> Self {
        let mut t = Self { total, ..Default::default() };
        for s in saved {
            t.push(s.start, s.pos.clamp(s.start, s.end), s.end);
        }
        // A table with holes would produce a corrupt file; start over instead.
        let mut at = 0;
        let whole = t.segs.iter().all(|s| std::mem::replace(&mut at, s.end) == s.start);
        if !whole || (!t.segs.is_empty() && Some(at) != total) {
            t.segs.clear();
        }
        t
    }

    fn push(&mut self, start: u64, pos: u64, end: u64) -> u32 {
        let id = self.next_id;
        self.next_id += 1;
        self.segs.push(Seg { id, start, pos, reserved: pos, end, busy: false });
        self.segs.sort_by_key(|s| s.start);
        id
    }

    fn seg(&mut self, id: u32) -> &mut Seg {
        self.segs.iter_mut().find(|s| s.id == id).expect("segment ids are never dropped while busy")
    }

    fn reset(&mut self, total: Option<u64>) {
        self.segs.clear();
        self.total = total;
        self.push(0, 0, total.unwrap_or(OPEN));
    }

    /// Finds work for a free connection: an abandoned segment first, then the
    /// second half of the largest one still running.
    fn claim(&mut self, min_split: u64, may_split: bool) -> Option<u32> {
        if let Some(s) = self.segs.iter_mut().find(|s| !s.busy && s.pos < s.end) {
            s.busy = true;
            return Some(s.id);
        }
        if !may_split {
            return None;
        }
        let big = self
            .segs
            .iter_mut()
            .filter(|s| s.busy && s.end != OPEN)
            .max_by_key(|s| s.end - s.reserved)?;
        let left = big.end - big.reserved;
        if left < min_split * 2 {
            return None;
        }
        let (mid, end) = (big.reserved + left / 2, big.end);
        big.end = mid;
        let id = self.push(mid, mid, end);
        self.seg(id).busy = true;
        Some(id)
    }

    fn release(&mut self, id: u32) {
        let s = self.seg(id);
        s.busy = false;
        s.reserved = s.pos;
    }

    /// Gives a segment back to the one before it, for servers that turn out to
    /// ignore ranges while an earlier connection is still reading to the end.
    fn give_back(&mut self, id: u32) {
        let s = *self.seg(id);
        if s.pos == s.start
            && let Some(left) = self.segs.iter_mut().find(|l| l.end == s.start && l.busy)
        {
            left.end = s.end;
            self.segs.retain(|x| x.id != id);
        } else {
            self.release(id);
        }
    }

    fn reserve(&mut self, id: u32, want: u64) -> Option<(u64, u64)> {
        let s = self.seg(id);
        let n = want.min(s.end - s.reserved);
        if n == 0 {
            return None;
        }
        let at = s.reserved;
        s.reserved += n;
        Some((at, n))
    }

    fn commit(&mut self, id: u32, n: u64) -> bool {
        let s = self.seg(id);
        s.pos += n;
        s.pos >= s.end
    }

    pub fn done(&self) -> u64 {
        self.segs.iter().map(|s| s.pos - s.start).sum()
    }

    fn finished(&self) -> bool {
        !self.segs.is_empty() && self.segs.iter().all(|s| s.pos >= s.end)
    }

    pub fn total(&self) -> Option<u64> {
        self.total
    }

    /// Compact copy for saving: neighbours that are both complete become one.
    pub fn snapshot(&self) -> Vec<Segment> {
        let mut out: Vec<Segment> = vec![];
        for s in self.segs.iter().filter(|s| s.end != OPEN) {
            match out.last_mut() {
                Some(p) if p.pos == p.end && s.pos == s.end => (p.pos, p.end) = (s.pos, s.end),
                Some(p) if p.pos == p.end && s.pos > s.start => (p.pos, p.end) = (s.pos, s.end),
                _ => out.push(Segment { start: s.start, pos: s.pos, end: s.end }),
            }
        }
        out
    }

    pub fn map(&self) -> Vec<[u64; 4]> {
        self.segs
            .iter()
            .map(|s| [s.start, s.pos, if s.end == OPEN { s.pos } else { s.end }, s.busy as u64])
            .collect()
    }

    pub fn busy(&self) -> usize {
        self.segs.iter().filter(|s| s.busy).count()
    }
}

/// Shared with the UI while a part is running.
#[derive(Debug, Default)]
pub struct Progress {
    pub table: Mutex<Table>,
    /// Bytes taken off the wire this session, for the speed reading.
    pub received: AtomicU64,
    file: Mutex<Option<Arc<File>>>,
}

impl Progress {
    pub fn new(table: Table) -> Self {
        Self { table: Mutex::new(table), ..Default::default() }
    }

    /// Forces written bytes onto the disk, then reports only what is certain
    /// to survive a power cut.
    pub async fn durable_snapshot(&self) -> Vec<Segment> {
        let snap = self.table.lock().snapshot();
        let file = self.file.lock().clone();
        if let Some(f) = file {
            let _ = tokio::task::spawn_blocking(move || f.sync_data()).await;
        }
        snap
    }
}

pub struct Job {
    pub client: Client,
    pub target: Target,
    pub path: std::path::PathBuf,
    /// The file's name, if a web page in its place would be a mistake.
    pub expects: Option<String>,
    pub connections: usize,
    pub min_split: u64,
    pub chunk: Option<u64>,
    pub timeout: Duration,
    pub retries: u32,
    pub limiters: Vec<Arc<Limiter>>,
    pub quota: Arc<Quota>,
    pub cancel: CancellationToken,
    /// What an earlier session learned, to notice when the file was replaced.
    pub etag: Option<String>,
    pub modified: Option<String>,
    pub progress: Arc<Progress>,
    /// Called once, as soon as the server has described the file.
    pub on_remote: Box<dyn Fn(&Remote) + Send + Sync>,
}

#[derive(Debug)]
enum Stop {
    Fault(Fault),
    /// The server answered a range request with the whole file.
    RangeIgnored,
}

impl<E: Into<Fault>> From<E> for Stop {
    fn from(e: E) -> Self {
        Stop::Fault(e.into())
    }
}

/// Runs until every byte is on disk, the job is cancelled, or it cannot go on.
/// Progress survives in `job.progress` either way.
pub async fn run(job: Job) -> Result<Remote> {
    let job = Arc::new(job);
    let p = job.progress.clone();

    // The first request both describes the file and becomes the first
    // connection, so small files need only one round trip.
    let resume_at = {
        let mut t = p.table.lock();
        if !job.path.exists() {
            t.segs.clear();
        }
        if t.finished() {
            drop(t);
            return Ok(Remote { total: p.table.lock().total, ..Default::default() });
        }
        t.segs.iter().find(|s| s.pos < s.end).map_or(0, |s| s.pos)
    };
    let (remote, mut first) = open_first(&job, resume_at).await?;
    let mut start = None;
    if let (Some(name), Some(mime), 0) = (&job.expects, &remote.mime, resume_at)
        && mime.contains("html")
    {
        start = tokio::select! {
            r = tokio::time::timeout(job.timeout, first.chunk()) => r.map_err(|_| Fault::new(FaultCode::Timeout, "The server stopped sending data"))??,
            _ = job.cancel.cancelled() => return Err(Fault::cancelled()),
        };
        if net::is_page(Some(mime), name, start.as_deref().unwrap_or_default()) {
            return Err(Fault::new(FaultCode::WebPage, "The site sent a web page instead of the file"));
        }
    }
    (job.on_remote)(&remote);

    let ranged = remote.resumable;
    let (file, first_id) = {
        let mut t = p.table.lock();
        if t.segs.is_empty() || !ranged {
            t.reset(remote.total);
        }
        let id = t.segs.iter().find(|s| s.pos < s.end).map(|s| s.id);
        if let Some(id) = id {
            t.seg(id).busy = true;
        }
        (Arc::new(prepare_file(&job.path, remote.total)?), id)
    };
    *p.file.lock() = Some(file.clone());
    let Some(first_id) = first_id else {
        return Ok(remote); // An empty file is complete already.
    };

    let mut workers: JoinSet<(u32, Result<(), Stop>)> = JoinSet::new();
    let spawn = |set: &mut JoinSet<_>, id: u32, ready: Option<Ready>| {
        let (job, file) = (job.clone(), file.clone());
        set.spawn(async move { (id, work(&job, &file, id, ready).await) });
    };
    spawn(&mut workers, first_id, Some((first, start)));

    let mut limit = if ranged { job.connections.max(1) } else { 1 };
    let mut can_split = ranged;
    let mut strikes = 0u32;
    let mut best = p.table.lock().done();
    let mut rest_until: Option<Instant> = None;

    loop {
        if rest_until.is_none_or(|t| Instant::now() >= t) {
            rest_until = None;
            while workers.len() < limit {
                let Some(id) = p.table.lock().claim(job.min_split, can_split) else { break };
                spawn(&mut workers, id, None);
            }
        }
        if workers.is_empty() && rest_until.is_none() {
            break;
        }
        let pause = rest_until.map(|t| t.saturating_duration_since(Instant::now()));
        let (id, outcome) = tokio::select! {
            Some(done) = workers.join_next() => done.map_err(|e| Fault::other(format!("Worker stopped: {e}")))?,
            _ = tokio::time::sleep(pause.unwrap_or_default()), if pause.is_some() => continue,
            _ = job.cancel.cancelled() => {
                // Workers notice the same token and flush before they leave.
                while workers.join_next().await.is_some() {}
                return Err(Fault::cancelled());
            }
        };
        let fault = match outcome {
            Ok(()) => {
                p.table.lock().release(id);
                continue;
            }
            Err(Stop::RangeIgnored) => {
                can_split = false;
                limit = 1;
                p.table.lock().give_back(id);
                if workers.is_empty() {
                    return Err(Fault::new(
                        FaultCode::RangeLost,
                        "The server no longer lets this download resume",
                    ));
                }
                continue;
            }
            Err(Stop::Fault(f)) => f,
        };
        if fault.code == FaultCode::Cancelled {
            while workers.join_next().await.is_some() {}
            return Err(fault);
        }
        p.table.lock().release(id);

        let crowded = matches!(fault.http, Some(403 | 429 | 503 | 509));
        if crowded && !workers.is_empty() {
            // Others are still being served, so this is a connection cap.
            limit = workers.len();
            continue;
        }
        let refused = matches!(fault.http, Some(401 | 403 | 404 | 410));
        if !(fault.is_transient() || refused && strikes < 2) {
            workers.shutdown().await;
            return Err(fault);
        }
        if !ranged {
            // Cannot continue in the middle; begin again on the next request.
            p.table.lock().reset(remote.total);
        }
        let done = p.table.lock().done();
        strikes = if done > best { 1 } else { strikes + 1 };
        best = best.max(done);
        if strikes > job.retries {
            workers.shutdown().await;
            return Err(fault);
        }
        let backoff = Duration::from_millis(500 << strikes.min(6)).min(Duration::from_secs(20));
        rest_until = Some(Instant::now() + backoff);
        tracing::debug!("retry {strikes} in {backoff:?}: {fault}");
    }

    let finished = p.table.lock().finished();
    if !finished {
        return Err(Fault::new(FaultCode::Network, "The connection ended early"));
    }
    let f = file.clone();
    tokio::task::spawn_blocking(move || f.sync_all()).await.map_err(|e| Fault::other(e.to_string()))??;
    *p.file.lock() = None;
    Ok(Remote { total: p.table.lock().total, ..remote })
}

async fn open_first(job: &Job, resume_at: u64) -> Result<(Remote, Response)> {
    let mut attempt = 0;
    loop {
        let to = job.chunk.map(|c| resume_at + c);
        let result = tokio::select! {
            r = net::get(&job.client, &job.target, Some((resume_at, to)), job.timeout) => r,
            _ = job.cancel.cancelled() => return Err(Fault::cancelled()),
        };
        let fault = match result {
            Ok(resp) => {
                let status = resp.status();
                let mut remote = net::describe(&resp, None);
                if status == StatusCode::PARTIAL_CONTENT || status == StatusCode::RANGE_NOT_SATISFIABLE {
                    if resume_at > 0 {
                        ensure_same_file(job, &remote)?;
                    }
                    if status == StatusCode::PARTIAL_CONTENT {
                        return Ok((remote, resp));
                    }
                    if remote.total.unwrap_or(0) == 0 {
                        remote.total = Some(0);
                        return Ok((remote, resp));
                    }
                    return Err(Fault::new(FaultCode::FileChanged, "The file on the server has changed"));
                }
                if status.is_success() {
                    if resume_at > 0 {
                        return Err(Fault::new(
                            FaultCode::RangeLost,
                            "The server no longer lets this download resume",
                        ));
                    }
                    return Ok((remote, resp));
                }
                Fault::status(status.as_u16())
            }
            Err(f) => f,
        };
        attempt += 1;
        if !fault.is_transient() || attempt > job.retries.min(5) {
            return Err(fault);
        }
        tokio::select! {
            _ = tokio::time::sleep(Duration::from_millis(500 << attempt)) => {}
            _ = job.cancel.cancelled() => return Err(Fault::cancelled()),
        }
    }
}

/// Servers behind a load balancer often disagree on ETags for the same file,
/// so size and date decide first and the ETag only when there is no date.
fn ensure_same_file(job: &Job, now: &Remote) -> Result<()> {
    let known = job.progress.table.lock().total;
    let size_differs = matches!((known, now.total), (Some(a), Some(b)) if a != b);
    let date_differs = matches!((&job.modified, &now.modified), (Some(a), Some(b)) if a != b);
    let no_dates = job.modified.is_none() || now.modified.is_none();
    let tag_differs = no_dates
        && matches!((&job.etag, &now.etag), (Some(a), Some(b)) if a != b && !a.starts_with("W/"));
    if size_differs || date_differs || tag_differs {
        return Err(Fault::new(FaultCode::FileChanged, "The file on the server has changed"));
    }
    Ok(())
}

/// An answer that is already open, and what was read from it to look at.
type Ready = (Response, Option<Bytes>);

async fn work(job: &Job, file: &Arc<File>, id: u32, mut ready: Option<Ready>) -> Result<(), Stop> {
    let table = &job.progress.table;
    let mut buf: Vec<u8> = Vec::with_capacity(FLUSH_BYTES + 64 * 1024);
    loop {
        let (pos, end, total) = {
            let mut t = table.lock();
            let total = t.total;
            let s = t.seg(id);
            (s.pos, s.end, total)
        };
        if pos >= end {
            return Ok(());
        }
        let (resp, start) = match ready.take() {
            Some(r) => r,
            None => {
                let to = match job.chunk {
                    Some(c) if end != OPEN => Some(end.min(pos + c)),
                    _ => (end != OPEN).then_some(end),
                };
                let r = tokio::select! {
                    r = net::get(&job.client, &job.target, Some((pos, to)), job.timeout) => r?,
                    _ = job.cancel.cancelled() => return Err(Fault::cancelled().into()),
                };
                match r.status() {
                    StatusCode::PARTIAL_CONTENT => {
                        let (from, size) = net::content_range(r.headers()).unwrap_or((None, None));
                        if from.is_some_and(|f| f != pos) {
                            return Err(Stop::RangeIgnored);
                        }
                        if matches!((size, total), (Some(a), Some(b)) if a != b) {
                            return Err(Fault::new(FaultCode::FileChanged, "The file on the server has changed").into());
                        }
                        (r, None)
                    }
                    s if s.is_success() && pos == 0 && end == total.unwrap_or(OPEN) => (r, None),
                    s if s.is_success() => return Err(Stop::RangeIgnored),
                    s => return Err(Fault::status(s.as_u16()).into()),
                }
            }
        };

        let mut body = futures_util::stream::iter(start.map(Ok)).chain(resp.bytes_stream());
        let mut last = Instant::now();
        loop {
            let next = tokio::select! {
                biased;
                _ = job.cancel.cancelled() => {
                    flush(job, file, id, &mut buf).await?;
                    return Err(Fault::cancelled().into());
                }
                n = tokio::time::timeout(job.timeout, body.next()) => n,
            };
            match next {
                Ok(Some(Ok(bytes))) => {
                    job.progress.received.fetch_add(bytes.len() as u64, Ordering::Relaxed);
                    buf.extend_from_slice(&bytes);
                    // Before the segment can end, or its last chunk goes free.
                    let throttle = async {
                        job.quota.take(bytes.len()).await;
                        for l in &job.limiters {
                            l.take(bytes.len()).await;
                        }
                    };
                    tokio::select! {
                        _ = throttle => {}
                        _ = job.cancel.cancelled() => {}
                    }
                    if buf.len() >= FLUSH_BYTES || last.elapsed() >= FLUSH_EVERY {
                        last = Instant::now();
                        if flush(job, file, id, &mut buf).await? {
                            return Ok(());
                        }
                    }
                }
                Ok(None) => {
                    if flush(job, file, id, &mut buf).await? {
                        return Ok(());
                    }
                    let mut t = table.lock();
                    let at = t.seg(id).pos;
                    if t.seg(id).end == OPEN {
                        // The length was unknown until now.
                        t.seg(id).end = at;
                        t.total = Some(at);
                        return Ok(());
                    }
                    if at == pos || job.chunk.is_none() {
                        return Err(Fault::new(FaultCode::Network, "The connection ended early").into());
                    }
                    break; // The next chunk reuses this connection.
                }
                Ok(Some(Err(e))) => {
                    flush(job, file, id, &mut buf).await?;
                    return Err(e.into());
                }
                Err(_) => {
                    flush(job, file, id, &mut buf).await?;
                    return Err(Fault::new(FaultCode::Timeout, "The server stopped sending data").into());
                }
            }
        }
    }
}

/// Writes the buffer at the segment's position. Returns true when the segment
/// is complete, including when another connection has taken over its tail.
async fn flush(job: &Job, file: &Arc<File>, id: u32, buf: &mut Vec<u8>) -> Result<bool> {
    let table = &job.progress.table;
    if buf.is_empty() {
        let mut t = table.lock();
        let s = t.seg(id);
        return Ok(s.pos >= s.end);
    }
    let Some((at, n)) = table.lock().reserve(id, buf.len() as u64) else {
        buf.clear();
        return Ok(true);
    };
    let (data, f) = (std::mem::take(buf), file.clone());
    let (mut data, wrote) = tokio::task::spawn_blocking(move || {
        let r = write_at(&f, &data[..n as usize], at);
        (data, r)
    })
    .await
    .map_err(|e| Fault::other(e.to_string()))?;
    wrote?;
    data.clear();
    *buf = data;
    Ok(table.lock().commit(id, n))
}

#[cfg(windows)]
fn write_at(f: &File, mut data: &[u8], mut at: u64) -> std::io::Result<()> {
    use std::os::windows::fs::FileExt;
    while !data.is_empty() {
        let n = f.seek_write(data, at)?;
        if n == 0 {
            return Err(std::io::ErrorKind::WriteZero.into());
        }
        data = &data[n..];
        at += n as u64;
    }
    Ok(())
}

#[cfg(unix)]
fn write_at(f: &File, data: &[u8], at: u64) -> std::io::Result<()> {
    std::os::unix::fs::FileExt::write_all_at(f, data, at)
}

fn prepare_file(path: &Path, total: Option<u64>) -> Result<File> {
    let dir = path.parent().unwrap_or(Path::new("."));
    std::fs::create_dir_all(dir)?;
    let f = File::options().read(true).write(true).create(true).truncate(false).open(path)?;
    let have = f.metadata()?.len();
    if let Some(total) = total
        && have != total
    {
        if total > have
            && let Ok(free) = fs4::available_space(dir)
            && free < total - have
        {
            return Err(Fault::new(FaultCode::DiskFull, "Not enough free space on the disk"));
        }
        // Without this, Windows fills the whole gap with zeros the first time
        // a connection writes near the end of a large file.
        #[cfg(windows)]
        make_sparse(&f);
        f.set_len(total)?;
    }
    Ok(f)
}

#[cfg(windows)]
fn make_sparse(f: &File) {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::System::{IO::DeviceIoControl, Ioctl::FSCTL_SET_SPARSE};
    let mut out = 0u32;
    // Best effort: FAT drives refuse it and simply work the slow way.
    unsafe {
        DeviceIoControl(
            f.as_raw_handle() as _,
            FSCTL_SET_SPARSE,
            std::ptr::null(),
            0,
            std::ptr::null_mut(),
            0,
            &mut out,
            std::ptr::null_mut(),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn splits_the_largest_and_never_overlaps() {
        let mut t = Table::default();
        t.reset(Some(1000));
        let a = t.claim(10, true).unwrap();
        let b = t.claim(10, true).unwrap();
        assert_eq!((t.seg(a).end, t.seg(b).start, t.seg(b).end), (500, 500, 1000));
        t.reserve(a, 400).unwrap();
        t.commit(a, 400);
        // b has more left now, so it is the one to split.
        let c = t.claim(10, true).unwrap();
        assert_eq!((t.seg(b).end, t.seg(c).start), (750, 750));
        // Writes stop at the new boundary even if more bytes arrived.
        assert_eq!(t.reserve(b, 9999).unwrap(), (500, 250));
        assert!(t.commit(b, 250));
        assert_eq!(t.reserve(b, 1), None);
    }

    #[test]
    fn rejects_tables_with_holes() {
        let s = |start, pos, end| Segment { start, pos, end };
        assert_eq!(Table::restore(Some(10), &[s(0, 5, 5), s(5, 5, 10)]).done(), 5);
        assert!(Table::restore(Some(10), &[s(0, 4, 4), s(5, 5, 10)]).segs.is_empty());
        assert!(Table::restore(Some(10), &[s(0, 5, 9)]).segs.is_empty());
    }

    #[test]
    fn snapshot_merges_only_finished_neighbours() {
        let s = |start, pos, end| Segment { start, pos, end };
        let t = Table::restore(Some(40), &[s(0, 10, 10), s(10, 20, 20), s(20, 25, 30), s(30, 30, 40)]);
        assert_eq!(t.snapshot(), [s(0, 25, 30), s(30, 30, 40)]);
        assert_eq!(Table::restore(Some(40), &t.snapshot()).done(), t.done());
    }
}
