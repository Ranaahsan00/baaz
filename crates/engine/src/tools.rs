//! The free programs behind the video features: yt-dlp finds the qualities,
//! Deno runs the player code some sites need, FFmpeg joins and converts.
//! They are fetched from their official releases on first use and verified.
//!
//! Deno rather than the far smaller QuickJS: YouTube's player takes QuickJS
//! 40 seconds on an ordinary laptop and Deno four. Android phones have a fast
//! engine of their own; QuickJS is inside the app for those that do not.

use crate::error::{Fault, FaultCode, Result};
use crate::limiter::Quota;
use crate::model::now_ms;
use crate::net::Target;
use crate::store::Store;
use crate::transfer::{self, Job, Progress};
use parking_lot::Mutex;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;
use tokio_util::sync::CancellationToken;

const YTDLP: &str = "https://github.com/yt-dlp/yt-dlp/releases";
const FFMPEG: &str = "https://github.com/eugeneware/ffmpeg-static/releases/download/b6.1.1/";
const DENO_VERSION: &str = "2.9.10";
const DENO: &str = "https://github.com/denoland/deno/releases/download/v";
const DAY_MS: i64 = 24 * 60 * 60 * 1000;
const UPDATE_EVERY_MS: i64 = 3 * DAY_MS;

/// Makes yt-dlp faster; the file says how.
const PLUGIN: &str = include_str!("plugin.py");

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Tool {
    Ytdlp,
    Js,
    Ffmpeg,
}

pub const ALL: [Tool; 3] = [Tool::Ytdlp, Tool::Js, Tool::Ffmpeg];

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolStatus {
    pub id: Tool,
    pub version: Option<String>,
    /// 0 to 1 while downloading.
    pub progress: Option<f64>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct Installed {
    version: String,
    path: PathBuf,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct Book {
    tools: BTreeMap<Tool, Installed>,
    checked_at: i64,
}

/// Ready-to-run commands. On Android the app unpacks its bundled copies and
/// supplies this itself.
#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ToolSet {
    pub ytdlp: Vec<String>,
    pub ffmpeg: String,
    /// Runtime and path as yt-dlp expects them: "deno:/path/to/deno".
    pub js: String,
    pub env: Vec<(String, String)>,
    pub cache: String,
    /// Folder with our yt-dlp plugin; filled in by `Tools`.
    #[serde(skip)]
    pub plugins: String,
}

pub struct Tools {
    dir: PathBuf,
    store: Store,
    book: Mutex<Book>,
    bundled: Mutex<Option<ToolSet>>,
    progress: Mutex<BTreeMap<Tool, f64>>,
    installing: tokio::sync::Mutex<()>,
    changed: Box<dyn Fn() + Send + Sync>,
}

impl Tools {
    pub fn open(dir: PathBuf, store: Store, changed: Box<dyn Fn() + Send + Sync>) -> Self {
        let mut book: Book = store.load("tools").unwrap_or_default();
        book.tools.retain(|_, t| t.path.exists());
        let tools = Self {
            dir,
            store,
            book: Mutex::new(book),
            bundled: Mutex::new(None),
            progress: Mutex::default(),
            installing: tokio::sync::Mutex::new(()),
            changed,
        };
        tools.remove_old_versions();
        tools.forget_old_players();
        if let Err(e) = tools.write_plugin() {
            tracing::warn!("yt-dlp plugin: {e}");
        }
        tools
    }

    fn write_plugin(&self) -> std::io::Result<()> {
        let dir = self.dir.join("plugins/baaz/yt_dlp_plugins/extractor");
        std::fs::create_dir_all(&dir)?;
        std::fs::write(dir.join("baaz.py"), PLUGIN)
    }

    pub fn use_bundled(&self, mut set: ToolSet) {
        set.plugins = self.plugins();
        if set.cache.is_empty() {
            set.cache = self.cache();
        }
        *self.bundled.lock() = Some(set);
        (self.changed)();
    }

    pub fn status(&self) -> Vec<ToolStatus> {
        let (book, progress) = (self.book.lock(), self.progress.lock());
        let bundled = self.bundled.lock().is_some();
        ALL.iter()
            .map(|t| ToolStatus {
                id: *t,
                version: match book.tools.get(t) {
                    Some(i) => Some(i.version.clone()),
                    None => bundled.then(|| "built in".to_string()),
                },
                progress: progress.get(t).copied(),
            })
            .collect()
    }

    pub fn ready(&self) -> bool {
        self.set().is_some()
    }

    pub fn set(&self) -> Option<ToolSet> {
        let book = self.book.lock();
        if let Some(mut b) = self.bundled.lock().clone() {
            // Ours is newer than the yt-dlp that came with the app.
            if let (Some(i), Some(script)) = (book.tools.get(&Tool::Ytdlp), b.ytdlp.last_mut()) {
                *script = i.path.to_string_lossy().into_owned();
            }
            return Some(b);
        }
        let path = |t| book.tools.get(&t).map(|i: &Installed| i.path.to_string_lossy().into_owned());
        Some(ToolSet {
            ytdlp: vec![path(Tool::Ytdlp)?],
            ffmpeg: path(Tool::Ffmpeg)?,
            js: format!("deno:{}", path(Tool::Js)?),
            env: vec![],
            cache: self.cache(),
            plugins: self.plugins(),
        })
    }

    fn cache(&self) -> String {
        self.dir.join("cache").to_string_lossy().into_owned()
    }

    fn plugins(&self) -> String {
        self.dir.join("plugins").to_string_lossy().into_owned()
    }

    /// Returns the tools, downloading whatever is missing first.
    pub async fn ensure(&self, client: &Client) -> Result<ToolSet> {
        if cfg!(target_os = "android") {
            self.unpacked().await;
        }
        let bundled = self.bundled.lock().is_some();
        let updated = || self.book.lock().tools.contains_key(&Tool::Ytdlp);
        if let Some(set) = self.set().filter(|_| !bundled || updated()) {
            return Ok(set);
        }
        let _one_at_a_time = self.installing.lock().await;
        if bundled {
            // The yt-dlp inside the app may be months old, and sites do not
            // wait. If this fails the old one still has a chance.
            if !updated()
                && let Err(e) = self.install(client, Tool::Ytdlp).await
            {
                tracing::warn!("yt-dlp update: {e}");
            }
            return self.set().ok_or_else(no_build);
        }
        for t in ALL {
            if !self.book.lock().tools.contains_key(&t) {
                self.install(client, t).await?;
            }
        }
        self.set().ok_or_else(|| Fault::new(FaultCode::ToolMissing, "The video tools are not installed"))
    }

    /// Right after the first start the phone is still unpacking its tools.
    async fn unpacked(&self) {
        for _ in 0..300 {
            if self.bundled.lock().is_some() {
                break;
            }
            tokio::time::sleep(Duration::from_millis(300)).await;
        }
    }

    /// Sites change often and yt-dlp follows within days, so keep it fresh.
    /// Returns true when a newer version was installed.
    pub async fn refresh(&self, client: &Client, force: bool) -> Result<bool> {
        let current = {
            let b = self.book.lock();
            if !force && now_ms() - b.checked_at < UPDATE_EVERY_MS {
                return Ok(false);
            }
            b.tools.get(&Tool::Ytdlp).map(|i| i.version.clone())
        };
        let Some(current) = current else { return Ok(false) };
        let Ok(_guard) = self.installing.try_lock() else { return Ok(false) };
        let latest = latest_ytdlp(client).await?;
        self.book.lock().checked_at = now_ms();
        self.save();
        if latest == current {
            return Ok(false);
        }
        self.install(client, Tool::Ytdlp).await?;
        Ok(true)
    }

    async fn install(&self, client: &Client, tool: Tool) -> Result<()> {
        let result = self.fetch(client, tool).await;
        self.progress.lock().remove(&tool);
        match result {
            Ok(done) => {
                let mut b = self.book.lock();
                b.tools.insert(tool, done);
                b.checked_at = now_ms();
                drop(b);
                self.save();
                (self.changed)();
                Ok(())
            }
            Err(e) => {
                (self.changed)();
                Err(e)
            }
        }
    }

    async fn fetch(&self, client: &Client, tool: Tool) -> Result<Installed> {
        std::fs::create_dir_all(&self.dir)?;
        let exe = |n: &str| if cfg!(windows) { format!("{n}.exe") } else { n.to_string() };
        match tool {
            Tool::Ytdlp => {
                let version = latest_ytdlp(client).await?;
                // Phones run the plain script with the Python inside the app.
                let script = self.bundled.lock().is_some();
                let (asset, program) = if script { ("yt-dlp", "yt-dlp") } else { ytdlp_asset()? };
                let base = format!("{YTDLP}/download/{version}/");
                let sums = text(client, &format!("{base}SHA2-256SUMS")).await?;
                let sum = sums
                    .lines()
                    .filter_map(|l| l.split_once(char::is_whitespace))
                    .find(|(_, name)| name.trim().trim_start_matches('*') == asset)
                    .map(|(sum, _)| sum.to_string())
                    .ok_or_else(|| Fault::other("yt-dlp has no build for this device"))?;
                let got = self.download(client, tool, &format!("{base}{asset}"), &sum).await?;
                let dir = self.dir.join(format!("yt-dlp-{version}"));
                let path = dir.join(program);
                // The script is a ZIP too. Python could run it as it is, but
                // from an open folder it starts four times as fast.
                unpack(got, if script { path.clone() } else { dir }).await?;
                make_executable(&path)?;
                Ok(Installed { version, path })
            }
            Tool::Js => {
                let (asset, sum) = deno_asset()?;
                let url = format!("{DENO}{DENO_VERSION}/deno-{asset}.zip");
                let zip = self.download(client, tool, &url, sum).await?;
                let dir = self.dir.join(format!("deno-{DENO_VERSION}"));
                unpack(zip, dir.clone()).await?;
                let path = dir.join(exe("deno"));
                make_executable(&path)?;
                Ok(Installed { version: DENO_VERSION.into(), path })
            }
            Tool::Ffmpeg => {
                let (asset, sum) = ffmpeg_asset()?;
                let file = self.download(client, tool, &format!("{FFMPEG}{asset}"), sum).await?;
                let path = self.dir.join(exe("ffmpeg"));
                let (from, to) = (file.clone(), path.clone());
                blocking(move || {
                    let mut gz = flate2::read::GzDecoder::new(std::fs::File::open(&from)?);
                    let mut out = std::fs::File::create(&to)?;
                    std::io::copy(&mut gz, &mut out)?;
                    Ok(())
                })
                .await?;
                let _ = std::fs::remove_file(&file);
                make_executable(&path)?;
                Ok(Installed { version: "6.1.1".into(), path })
            }
        }
    }

    /// Downloads with the engine itself and refuses anything whose SHA-256
    /// does not match.
    async fn download(&self, client: &Client, tool: Tool, url: &str, sha256: &str) -> Result<PathBuf> {
        let path = self.dir.join(format!("{tool:?}.part").to_lowercase());
        let _ = std::fs::remove_file(&path);
        let progress = Arc::new(Progress::default());
        let cancel = CancellationToken::new();
        let job = transfer::run(Job {
            client: client.clone(),
            target: Target { url: url.into(), ..Default::default() },
            path: path.clone(),
            expects: None,
            connections: 6,
            min_split: 1024 * 1024,
            chunk: None,
            timeout: Duration::from_secs(30),
            retries: 6,
            limiters: vec![],
            quota: Arc::new(Quota::default()),
            cancel: cancel.clone(),
            etag: None,
            modified: None,
            progress: progress.clone(),
            on_remote: Box::new(|_| {}),
        });
        tokio::pin!(job);
        let mut tick = tokio::time::interval(Duration::from_millis(400));
        loop {
            tokio::select! {
                r = &mut job => {
                    r?;
                    break;
                }
                _ = tick.tick() => {
                    let (done, total) = {
                        let t = progress.table.lock();
                        (t.done(), t.total())
                    };
                    let part = total.filter(|t| *t > 0).map_or(0.0, |t| done as f64 / t as f64);
                    self.progress.lock().insert(tool, part);
                    (self.changed)();
                }
            }
        }
        let file = path.clone();
        let got = blocking(move || crate::checksum::file(&file, "sha256", &CancellationToken::new())).await?;
        if !got.eq_ignore_ascii_case(sha256) {
            let _ = std::fs::remove_file(&path);
            return Err(Fault::new(FaultCode::Checksum, "A video tool arrived damaged; please try again"));
        }
        Ok(path)
    }

    fn save(&self) {
        let book = self.book.lock().clone();
        if let Err(e) = self.store.save("tools", &book) {
            tracing::warn!("tools.json: {e}");
        }
    }

    fn remove_old_versions(&self) {
        let keep: Vec<PathBuf> =
            self.book.lock().tools.values().filter_map(|i| i.path.parent().map(Path::to_path_buf)).collect();
        for e in std::fs::read_dir(&self.dir).into_iter().flatten().flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            if (name.starts_with("yt-dlp-") || name.starts_with("deno-")) && !keep.contains(&e.path()) {
                let _ = std::fs::remove_dir_all(e.path());
            }
        }
    }

    /// Each version of YouTube's player leaves a 5 MB file behind.
    fn forget_old_players(&self) {
        let dir = self.dir.join("cache/challenge-solver");
        for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
            let age = e.metadata().and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok());
            if age.is_some_and(|a| a.as_millis() as i64 > 14 * DAY_MS) {
                let _ = std::fs::remove_file(e.path());
            }
        }
    }
}

/// Replaces `to` with the contents of the archive, then deletes the archive.
async fn unpack(zip: PathBuf, to: PathBuf) -> Result<()> {
    blocking(move || {
        let _ = std::fs::remove_dir_all(&to);
        let bad = |e: zip::result::ZipError| Fault::other(format!("A video tool could not be unpacked: {e}"));
        let mut archive = zip::ZipArchive::new(std::fs::File::open(&zip)?).map_err(bad)?;
        // Refuses entries that would land outside the folder.
        archive.extract(&to).map_err(bad)?;
        // A phone that dies now must not be left with empty files.
        #[cfg(unix)]
        unsafe {
            libc::sync();
        }
        let _ = std::fs::remove_file(&zip);
        Ok(())
    })
    .await
}

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T> {
    tokio::task::spawn_blocking(f).await.map_err(|e| Fault::other(e.to_string()))?
}

async fn text(client: &Client, url: &str) -> Result<String> {
    let r = client.get(url).timeout(Duration::from_secs(30)).send().await?;
    if !r.status().is_success() {
        return Err(Fault::status(r.status().as_u16()));
    }
    Ok(r.text().await?)
}

/// `/releases/latest` redirects to `/releases/tag/<version>`, which avoids the
/// GitHub API and its hourly limit.
async fn latest_ytdlp(client: &Client) -> Result<String> {
    let r = client.get(format!("{YTDLP}/latest")).timeout(Duration::from_secs(30)).send().await?;
    if !r.status().is_success() {
        return Err(Fault::status(r.status().as_u16()));
    }
    let tag = r.url().path_segments().and_then(|mut s| s.next_back()).unwrap_or_default().to_string();
    let valid = tag.starts_with("20") && tag.chars().all(|c| c.is_ascii_digit() || c == '.');
    valid.then_some(tag).ok_or_else(|| Fault::other("Could not find the latest yt-dlp version"))
}

fn no_build() -> Fault {
    Fault::new(FaultCode::Unsupported, "The video tools have no build for this device")
}

fn ytdlp_asset() -> Result<(&'static str, &'static str)> {
    Ok(match (std::env::consts::OS, std::env::consts::ARCH) {
        ("windows", "x86_64") => ("yt-dlp_win.zip", "yt-dlp.exe"),
        ("windows", "aarch64") => ("yt-dlp_win_arm64.zip", "yt-dlp_arm64.exe"),
        ("macos", _) => ("yt-dlp_macos.zip", "yt-dlp_macos"),
        ("linux", "x86_64") => ("yt-dlp_linux.zip", "yt-dlp_linux"),
        ("linux", "aarch64") => ("yt-dlp_linux_aarch64.zip", "yt-dlp_linux_aarch64"),
        _ => return Err(no_build()),
    })
}

fn deno_asset() -> Result<(&'static str, &'static str)> {
    Ok(match (std::env::consts::OS, std::env::consts::ARCH) {
        ("windows", "x86_64") => ("x86_64-pc-windows-msvc", "a450f28de01bcad49005eb4a1963883e871c19a0a1f642292882e5d079f3482d"),
        ("windows", "aarch64") => ("aarch64-pc-windows-msvc", "e596785f62cff5b634258f31b09bb13dc4ed5d545e8a6daad387d48821ca009f"),
        ("macos", "aarch64") => ("aarch64-apple-darwin", "ca251cc3a3e5372d6e3e45fe897f618b85b810996d23397d5c07c2581e7d0b85"),
        ("macos", "x86_64") => ("x86_64-apple-darwin", "23cf3f22b41bed39eb3b417f75420125241a6813f82d2e13c582b3d7da54f26c"),
        ("linux", "aarch64") => ("aarch64-unknown-linux-gnu", "1bd35139f9c0834e9b79d251584109cbe645954262f6378de313dae527d98e2c"),
        ("linux", "x86_64") => ("x86_64-unknown-linux-gnu", "8ce63c0f2940d01c56d01c24669876398f2308ace98791f0648e882e09cb2b63"),
        _ => return Err(no_build()),
    })
}

fn ffmpeg_asset() -> Result<(&'static str, &'static str)> {
    Ok(match (std::env::consts::OS, std::env::consts::ARCH) {
        // Windows on ARM runs x64 programs through its own emulation.
        ("windows", _) => ("ffmpeg-win32-x64.gz", "8883a3dffbd0a16cf4ef95206ea05283f78908dbfb118f73c83f4951dcc06d77"),
        ("macos", "aarch64") => ("ffmpeg-darwin-arm64.gz", "8923876afa8db5585022d7860ec7e589af192f441c56793971276d450ed3bbfa"),
        ("macos", _) => ("ffmpeg-darwin-x64.gz", "929b375c1182d956c51f7ac25e0b2b0411fb01f6f407aa15c9758efeb4242106"),
        ("linux", "aarch64") => ("ffmpeg-linux-arm64.gz", "754a678672298bc68156adff58aa7385a592c2b30b1d0ae8750c45c915c4bac0"),
        ("linux", "x86_64") => ("ffmpeg-linux-x64.gz", "bfe8a8fc511530457b528c48d77b5737527b504a3797a9bc4866aeca69c2dffa"),
        _ => return Err(no_build()),
    })
}

fn make_executable(path: &Path) -> Result<()> {
    if !path.exists() {
        return Err(Fault::other(format!("{} is missing after unpacking", path.display())));
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o755))?;
    }
    Ok(())
}


#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    /// The yt-dlp that phones get is a ZIP behind a line that names Python.
    #[tokio::test]
    async fn opens_a_zip_that_starts_with_a_line_of_text() {
        let dir = tempfile::tempdir().unwrap();
        let mut zip = zip::ZipWriter::new(std::io::Cursor::new(Vec::new()));
        for (name, text) in [("__main__.py", "import yt_dlp"), ("yt_dlp/version.py", "__version__ = '1'")] {
            zip.start_file(name, zip::write::SimpleFileOptions::default()).unwrap();
            zip.write_all(text.as_bytes()).unwrap();
        }
        let mut script = b"#!/usr/bin/env python3\n".to_vec();
        script.extend(zip.finish().unwrap().into_inner());
        let (file, open) = (dir.path().join("ytdlp.part"), dir.path().join("yt-dlp-1/yt-dlp"));
        std::fs::write(&file, script).unwrap();

        unpack(file.clone(), open.clone()).await.unwrap();
        assert_eq!(std::fs::read_to_string(open.join("yt_dlp/version.py")).unwrap(), "__version__ = '1'");
        assert!(open.join("__main__.py").exists() && !file.exists());
    }
}
