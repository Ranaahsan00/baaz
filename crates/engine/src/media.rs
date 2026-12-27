//! Online videos: which qualities exist, where their bytes are, and joining
//! or converting them once they are here.

use crate::error::{Fault, FaultCode, Result};
use crate::model::{Header, MediaOutput, MediaSpec, Part, PartKind, Settings};
use crate::tools::ToolSet;
use parking_lot::Mutex;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::{Duration, Instant};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};
use tokio::process::{Child, Command};
use tokio_util::sync::CancellationToken;

#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaInfo {
    pub url: String,
    pub title: String,
    pub author: Option<String>,
    pub site: Option<String>,
    pub duration: Option<f64>,
    pub thumbnail: Option<String>,
    pub live: bool,
    /// The link is a plain file, not a page with a player.
    pub direct: bool,
    pub videos: Vec<Choice>,
    pub audios: Vec<Choice>,
    pub subtitles: Vec<Subtitle>,
    pub playlist: Option<Playlist>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Choice {
    pub id: String,
    pub label: String,
    /// "4K", "Full HD", "Original", …
    pub note: String,
    pub height: Option<u32>,
    pub codec: String,
    pub ext: String,
    pub size: Option<u64>,
    /// The site did not state a size; this one is worked out from the bitrate.
    pub approx: bool,
    pub selector: String,
    pub output: MediaOutput,
}

#[derive(Clone, Debug, Serialize)]
pub struct Subtitle {
    pub lang: String,
    pub name: String,
    pub auto: bool,
}

#[derive(Clone, Debug, Serialize)]
pub struct Playlist {
    pub title: String,
    pub count: usize,
    pub items: Vec<PlaylistItem>,
}

#[derive(Clone, Debug, Serialize)]
pub struct PlaylistItem {
    pub url: String,
    pub title: String,
    pub duration: Option<f64>,
    pub thumbnail: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct MediaQuery {
    pub url: String,
    pub headers: Vec<Header>,
    /// List the whole playlist even when the link points at one video in it.
    pub playlist: bool,
}

struct Fmt<'a> {
    v: &'a Value,
    id: &'a str,
    ext: &'a str,
    vcodec: Option<&'a str>,
    acodec: Option<&'a str>,
    height: Option<u32>,
    width: Option<u32>,
    fps: f64,
    tbr: f64,
    abr: f64,
}

impl<'a> Fmt<'a> {
    fn new(v: &'a Value) -> Option<Self> {
        let s = |k: &str| v[k].as_str();
        let n = |k: &str| v[k].as_f64();
        let ext = s("ext").unwrap_or("");
        let drm = v["has_drm"].as_bool().unwrap_or(false);
        if ext == "mhtml" || drm || s("url").is_none() && s("manifest_url").is_none() {
            return None;
        }
        Some(Self {
            v,
            id: s("format_id")?,
            ext,
            vcodec: s("vcodec"),
            acodec: s("acodec"),
            height: n("height").map(|x| x as u32),
            width: n("width").map(|x| x as u32),
            fps: n("fps").unwrap_or(0.0),
            tbr: n("tbr").or_else(|| n("vbr")).unwrap_or(0.0),
            abr: n("abr").or_else(|| n("tbr")).unwrap_or(0.0),
        })
    }

    fn has_video(&self) -> bool {
        self.vcodec != Some("none") && (self.height.is_some() || self.vcodec.is_some())
    }

    fn audio_only(&self) -> bool {
        self.vcodec == Some("none") && self.acodec != Some("none")
    }

    /// 1080 for a 1920×1080 film and for a 1080×1920 short alike.
    fn side(&self) -> u32 {
        match (self.width, self.height) {
            (Some(w), Some(h)) if w > 0 => w.min(h),
            (_, h) => h.unwrap_or(0),
        }
    }

    fn direct(&self) -> bool {
        is_direct(self.v)
    }

    fn size(&self, duration: Option<f64>) -> (Option<u64>, bool) {
        if let Some(n) = self.v["filesize"].as_f64() {
            return (Some(n as u64), false);
        }
        let guess = self.v["filesize_approx"]
            .as_f64()
            .or_else(|| Some(self.tbr * 125.0 * duration?).filter(|n| *n > 0.0));
        (guess.map(|n| n as u64), true)
    }

    fn family(codec: Option<&str>) -> &'static str {
        match codec.unwrap_or("").split('.').next().unwrap_or("") {
            "avc1" | "avc3" | "h264" => "H.264",
            "hev1" | "hvc1" | "hevc" | "h265" => "H.265",
            "vp9" | "vp09" => "VP9",
            "vp8" | "vp08" => "VP8",
            "av01" | "av1" => "AV1",
            "mp4a" | "aac" => "AAC",
            "opus" => "Opus",
            "vorbis" => "Vorbis",
            "mp3" => "MP3",
            _ => "",
        }
    }
}

/// Where sound only comes with a picture, a small one will do.
const SOUND: &str = "ba/b[height<=?480]/b";

fn is_direct(v: &Value) -> bool {
    matches!(v["protocol"].as_str(), Some("https" | "http"))
        && v["url"].is_string()
        && v["fragments"].is_null()
}

/// The sound that goes with the picture: the film's own language before any
/// dub, then whatever arrives fast and plays everywhere.
fn best_sound<'a, 'b>(formats: &'b [Fmt<'a>]) -> Option<&'b Fmt<'a>> {
    let liked = |f: &Fmt| f.v["language_preference"].as_f64().unwrap_or(-1.0);
    let lang = |f: &Fmt| f.v["language"].as_str().and_then(|l| l.split('-').next()).map(str::to_ascii_lowercase);
    let sounds: Vec<&Fmt> = formats.iter().filter(|f| f.audio_only()).collect();
    let own = sounds.iter().max_by(|a, b| liked(a).total_cmp(&liked(b))).and_then(|f| lang(f));
    sounds
        .into_iter()
        // Some sites name the language on one copy of a track and not on the other.
        .filter(|f| own.is_none() || lang(f).is_none() || lang(f) == own)
        .max_by_key(|f| {
            let family = Fmt::family(f.acodec);
            let stereo = f.v["audio_channels"].as_f64().unwrap_or(2.0) <= 2.0
                && (f.acodec.is_none() || !family.is_empty())
                && !f.id.contains("drc");
            // AAC plays inside MP4 everywhere, so take it unless Opus is far better.
            let aac = if f.ext == "m4a" || family == "AAC" { 48.0 } else { 0.0 };
            // Tracks that describe the picture for blind viewers are at -10.
            (liked(f) > -5.0, f.direct(), stereo, liked(f) as i64, (f.abr + aac) as i64)
        })
}

fn common_name(side: u32) -> &'static str {
    match side {
        4320.. => "8K",
        2160.. => "4K",
        1440.. => "2K",
        1080.. => "Full HD",
        720.. => "HD",
        _ => "",
    }
}

impl MediaInfo {
    pub fn parse(v: &Value, url: &str, s: &Settings) -> Self {
        let text = |k: &str| v[k].as_str().filter(|x| !x.is_empty()).map(str::to_string);
        let mut info = MediaInfo {
            url: url.into(),
            title: text("title").unwrap_or_else(|| "Video".into()),
            author: text("artist").or_else(|| text("uploader")).or_else(|| text("channel")),
            site: text("extractor_key").filter(|s| s != "Generic").or_else(|| text("webpage_url_domain")),
            duration: v["duration"].as_f64(),
            thumbnail: thumbnail(v),
            live: v["is_live"].as_bool().unwrap_or(false),
            direct: v["direct"].as_bool().unwrap_or(false),
            ..Default::default()
        };
        if v["_type"] == "playlist" {
            let items: Vec<_> = v["entries"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|e| {
                    let url = e["webpage_url"].as_str().or_else(|| e["url"].as_str())?;
                    Some(PlaylistItem {
                        url: url.into(),
                        title: e["title"].as_str().unwrap_or("Video").into(),
                        duration: e["duration"].as_f64(),
                        thumbnail: thumbnail(e),
                    })
                })
                .collect();
            info.playlist = Some(Playlist { title: info.title.clone(), count: items.len(), items });
            return info;
        }

        let mut formats: Vec<Fmt> = v["formats"].as_array().into_iter().flatten().filter_map(Fmt::new).collect();
        // TikTok adds a copy with its logo on the picture; nobody wants that one.
        let clean = |f: &Fmt| f.v["format_note"].as_str() != Some("watermarked");
        if formats.iter().any(|f| f.has_video() && clean(f)) {
            formats.retain(clean);
        }
        let sound = best_sound(&formats);

        let mut groups: std::collections::BTreeMap<(u32, bool), Vec<&Fmt>> = Default::default();
        for f in formats.iter().filter(|f| f.has_video()) {
            groups.entry((f.side(), f.fps >= 50.0)).or_default().push(f);
        }
        for ((side, fast), group) in groups.into_iter().rev() {
            let best = group
                .into_iter()
                .max_by_key(|f| {
                    let codec = match (Fmt::family(f.vcodec), side > 1080) {
                        ("H.264", _) => 4,
                        ("VP9", true) => 3,
                        ("VP9", false) | ("AV1", true) => 2,
                        ("AV1", false) | ("H.265", _) => 1,
                        _ => 0,
                    };
                    let hdr = f.v["dynamic_range"].as_str().is_some_and(|d| d != "SDR");
                    (!hdr, f.direct(), codec, f.tbr as i64)
                })
                .expect("groups are never empty");
            let pair = sound.filter(|_| best.acodec == Some("none"));
            let (mut size, mut approx) = best.size(info.duration);
            if let Some(a) = pair {
                // Streams often give one bitrate for picture and sound together.
                let (more, guess) = a.size(info.duration);
                size = size.map(|n| n + more.unwrap_or(0));
                approx |= guess;
            }
            let h = best.height.unwrap_or(0);
            let limit = if h > 0 { format!("[height<={h}]") } else { String::new() };
            let selector = match pair {
                Some(a) => format!("{}+{}/bv*{limit}+ba/b{limit}/b", best.id, a.id),
                None => format!("{}/b{limit}/b", best.id),
            };
            let container = container(best, pair, &s.video_container);
            let label = match (side, fast) {
                (0, _) => best.v["format_note"].as_str().unwrap_or("Video").to_string(),
                (n, true) => format!("{n}p{}", best.fps.round()),
                (n, false) => format!("{n}p"),
            };
            info.videos.push(Choice {
                id: format!("v{side}{}", if fast { "f" } else { "" }),
                label,
                note: common_name(side).into(),
                height: (side > 0).then_some(side),
                codec: Fmt::family(best.vcodec).into(),
                ext: container.clone(),
                size,
                approx,
                selector,
                output: MediaOutput::Video { container },
            });
        }

        // Sound alone, also from pages that only offer picture and sound together.
        let audio_id = sound.map(|a| a.id.to_string());
        if audio_id.is_some() || formats.iter().any(|f| f.has_video() && f.acodec != Some("none")) {
            let selector = audio_id.map_or(SOUND.into(), |id| format!("{id}/{SOUND}"));
            let mut rates = vec![320, 192, 128];
            if !rates.contains(&s.audio_kbps) && (32..=320).contains(&s.audio_kbps) {
                rates.push(s.audio_kbps);
                rates.sort_by(|a, b| b.cmp(a));
            }
            for kbps in rates {
                info.audios.push(Choice {
                    id: format!("mp3-{kbps}"),
                    label: format!("MP3 {kbps}"),
                    note: "kbps".into(),
                    height: None,
                    codec: "MP3".into(),
                    ext: "mp3".into(),
                    size: info.duration.map(|d| (d * kbps as f64 * 125.0) as u64),
                    approx: true,
                    selector: selector.clone(),
                    output: MediaOutput::Audio { format: "mp3".into(), kbps: Some(kbps) },
                });
            }
        }
        if let Some(a) = sound {
            let format = match Fmt::family(a.acodec) {
                "Opus" => "opus",
                "MP3" => "mp3",
                _ => "m4a",
            };
            let (size, approx) = a.size(info.duration);
            info.audios.push(Choice {
                id: "original".into(),
                label: format.to_uppercase(),
                note: "Original".into(),
                height: None,
                codec: Fmt::family(a.acodec).into(),
                ext: format.into(),
                size,
                approx,
                selector: format!("{}/{SOUND}", a.id),
                output: MediaOutput::Audio { format: format.into(), kbps: None },
            });
        }

        for (key, auto) in [("subtitles", false), ("automatic_captions", true)] {
            for (lang, tracks) in v[key].as_object().into_iter().flatten() {
                // Machine translations into 100+ languages would bury the real ones.
                let translated = auto && !lang.ends_with("-orig") && !matches!(lang.as_str(), "en" | "ur" | "hi");
                let seen = info.subtitles.iter().any(|x| &x.lang == lang);
                if lang == "live_chat" || translated || seen {
                    continue;
                }
                let name = tracks[0]["name"].as_str().unwrap_or(lang).to_string();
                info.subtitles.push(Subtitle { lang: lang.clone(), name, auto });
            }
        }
        info
    }

    /// The best choice that does not go above the preferred height.
    pub fn preferred(&self, height: u32) -> Option<&Choice> {
        self.videos
            .iter()
            .find(|c| c.height.is_some_and(|h| h <= height))
            .or_else(|| self.videos.last())
    }
}

fn container(video: &Fmt, audio: Option<&Fmt>, wanted: &str) -> String {
    let v = Fmt::family(video.vcodec);
    let a = Fmt::family(audio.map_or(video.acodec, |a| a.acodec));
    if wanted == "mkv" {
        return "mkv".into();
    }
    let fits_mp4 = matches!(v, "H.264" | "H.265" | "AV1" | "VP9" | "") && matches!(a, "AAC" | "MP3" | "");
    if fits_mp4 && !(audio.is_none() && video.ext == "webm") {
        "mp4".into()
    } else if matches!(v, "VP8" | "VP9" | "AV1") && matches!(a, "Opus" | "Vorbis" | "") {
        "webm".into()
    } else {
        "mkv".into()
    }
}

fn thumbnail(v: &Value) -> Option<String> {
    v["thumbnail"]
        .as_str()
        .or_else(|| v["thumbnails"].as_array()?.last()?["url"].as_str())
        .filter(|u| u.starts_with("http"))
        .map(str::to_string)
}

// ---------------------------------------------------------------- processes

fn command(program: &str, set: &ToolSet) -> Command {
    let mut c = Command::new(program);
    c.envs(set.env.iter().cloned())
        .env("PYTHONIOENCODING", "utf-8")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    #[cfg(windows)]
    c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    #[cfg(unix)]
    c.process_group(0);
    c
}

fn ytdlp(set: &ToolSet, s: &Settings) -> Command {
    let mut c = command(&set.ytdlp[0], set);
    c.args(&set.ytdlp[1..]).args([
        "--ignore-config", "--no-warnings", "--no-colors", "--encoding", "utf-8",
        "--socket-timeout", "20", "--ffmpeg-location", &set.ffmpeg,
    ]);
    if !set.js.is_empty() {
        c.args(["--js-runtimes", &set.js]);
    }
    if set.cache.is_empty() {
        c.arg("--no-cache-dir");
    } else {
        c.args(["--cache-dir", &set.cache]);
    }
    if !set.plugins.is_empty() {
        c.args(["--plugin-dirs", &set.plugins]);
    }
    match s.proxy.mode {
        crate::model::ProxyMode::System => {}
        crate::model::ProxyMode::None => {
            c.args(["--proxy", ""]);
        }
        crate::model::ProxyMode::Manual => {
            // Through the environment, so a password never shows in the process list.
            let url = proxy_url(&s.proxy);
            c.env("HTTP_PROXY", &url).env("HTTPS_PROXY", &url).env("ALL_PROXY", url);
        }
    }
    c
}

fn proxy_url(p: &crate::model::Proxy) -> String {
    let raw = if p.url.contains("://") { p.url.trim().to_string() } else { format!("http://{}", p.url.trim()) };
    match url::Url::parse(&raw) {
        Ok(mut u) if !p.user.is_empty() => {
            let _ = u.set_username(&p.user);
            let _ = u.set_password(Some(&p.password));
            u.to_string()
        }
        _ => raw,
    }
}

/// Stops a program and everything it started.
async fn kill_tree(child: &mut Child) {
    if let Some(pid) = child.id() {
        #[cfg(windows)]
        {
            let mut c = Command::new("taskkill");
            c.args(["/F", "/T", "/PID", &pid.to_string()])
                .creation_flags(0x0800_0000)
                .stdout(Stdio::null())
                .stderr(Stdio::null());
            let _ = c.status().await;
        }
        #[cfg(unix)]
        unsafe {
            libc::killpg(pid as i32, libc::SIGKILL);
        }
    }
    let _ = child.kill().await;
}

/// Runs to the end, feeding each output line to `line`. On failure the fault
/// carries what the program itself said.
async fn run(
    mut cmd: Command,
    timeout: Option<Duration>,
    cancel: &CancellationToken,
    mut line: impl FnMut(&str),
) -> Result<()> {
    let mut child = cmd
        .spawn()
        .map_err(|e| Fault::new(FaultCode::ToolMissing, format!("A video tool could not start: {e}")))?;
    let mut out = BufReader::new(child.stdout.take().expect("stdout is piped"));
    let mut err = child.stderr.take().expect("stderr is piped");
    let errors = tokio::spawn(async move {
        let mut s = Vec::new();
        let _ = (&mut err).take(256 * 1024).read_to_end(&mut s).await;
        // Keep draining so the program never blocks on a full pipe.
        let _ = tokio::io::copy(&mut err, &mut tokio::io::sink()).await;
        String::from_utf8_lossy(&s).into_owned()
    });
    let work = async {
        let mut raw = Vec::new();
        while out.read_until(b'\n', &mut raw).await.unwrap_or(0) > 0 {
            line(String::from_utf8_lossy(&raw).trim_end());
            raw.clear();
        }
        child.wait().await
    };
    let limit = async {
        match timeout {
            Some(t) => tokio::time::sleep(t).await,
            None => std::future::pending().await,
        }
    };
    let status = tokio::select! {
        s = work => s?,
        _ = cancel.cancelled() => {
            kill_tree(&mut child).await;
            return Err(Fault::cancelled());
        }
        _ = limit => {
            kill_tree(&mut child).await;
            return Err(Fault::new(FaultCode::Timeout, "The site took too long to answer"));
        }
    };
    if status.success() {
        return Ok(());
    }
    Err(explain(&errors.await.unwrap_or_default()))
}

const NO_VIDEO: &str = "No downloadable video was found on this page";
const NO_DRM: &str = "This video is copy-protected (DRM) and cannot be downloaded";

/// Turns the last error line of yt-dlp or FFmpeg into a fault.
fn explain(stderr: &str) -> Fault {
    let last = stderr
        .lines()
        .rev()
        .find(|l| l.contains("ERROR"))
        .or_else(|| stderr.lines().rev().find(|l| !l.trim().is_empty()))
        .unwrap_or("The video tool stopped without an explanation");
    // "ERROR: [youtube] abc123: Private video. Sign in …; please report …"
    let mut text = last.trim().trim_start_matches("ERROR:").trim();
    if text.starts_with('[')
        && let Some((_, rest)) = text.split_once("] ")
    {
        text = rest.split_once(": ").map_or(rest, |(id, r)| if id.contains(' ') { rest } else { r });
    }
    let text = text.split("; please report").next().unwrap_or(text).trim();
    let low = text.to_ascii_lowercase();
    let has = |words: &[&str]| words.iter().any(|w| low.contains(w));
    let code = if has(&["unsupported url", "no video", "no media"]) {
        return Fault::new(FaultCode::Unsupported, NO_VIDEO);
    } else if has(&["drm"]) {
        return Fault::new(FaultCode::Unsupported, NO_DRM);
    } else if has(&["not a bot", "too many requests", "error 429", "rate-limited", "rate limit"]) {
        return Fault::new(
            FaultCode::TurnedAway,
            "The site is turning this connection away for now. Try again later, or switch between Wi-Fi and mobile data.",
        );
    } else if !has(&["private"])
        && has(&["sign in", "log in", "login", "logged-in", "logged in", "--cookies", "authentication", "registered users"])
    {
        return Fault::new(FaultCode::SignIn, "This website shows the video only to people who are signed in.");
    } else if has(&["timed out", "timeout"]) {
        FaultCode::Timeout
    } else if has(&["getaddrinfo", "failed to resolve", "connection", "network", "unreachable"]) {
        FaultCode::Network
    } else if has(&["no space left"]) {
        FaultCode::DiskFull
    } else if has(&[
        "private", "unavailable", "not available", "removed", "members", " age", "blocked",
        "403", "404", "not found", "geo", "country", "copyright", "premium",
    ]) {
        FaultCode::MediaUnavailable
    } else {
        FaultCode::ToolFailed
    };
    let mut short: String = text.chars().take(300).collect();
    if short.is_empty() {
        short = "The video tool failed".into();
    }
    Fault::new(code, short)
}

/// A note for yt-dlp that nobody else may read; deleted when dropped.
struct Slip(PathBuf);

impl Slip {
    fn write(dir: &Path, text: &str) -> Option<Self> {
        std::fs::create_dir_all(dir).ok()?;
        let path = dir.join(format!("{}.slip", uuid::Uuid::new_v4()));
        std::fs::write(&path, text).ok()?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600));
        }
        Some(Self(path))
    }

    /// The browser's cookies for this site, in the format yt-dlp reads.
    fn cookies(headers: &[Header], url: &str, dir: &Path) -> Option<Self> {
        let raw = headers.iter().find(|h| h.name.eq_ignore_ascii_case("cookie"))?;
        let host = url::Url::parse(url).ok()?.host_str()?.trim_start_matches("www.").to_string();
        let mut s = String::from("# Netscape HTTP Cookie File\n");
        for pair in raw.value.split(';') {
            let (k, v) = pair.trim().split_once('=')?;
            if [k, v].iter().any(|x| x.contains(['\t', '\n', '\r'])) {
                continue;
            }
            s.push_str(&format!(".{host}\tTRUE\t/\tTRUE\t0\t{k}\t{v}\n"));
        }
        Self::write(dir, &s)
    }
}

impl Drop for Slip {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.0);
    }
}

/// Tells yt-dlp which video is meant: by what it found out a moment ago, or
/// else by the page. It asks the page again by itself if that has expired.
#[must_use = "the file must live as long as yt-dlp runs"]
fn point_to(c: &mut tokio::process::Command, cx: &Context<'_>, url: &str) -> Option<Slip> {
    let slip = cx.recent.whole(url).and_then(|a| Slip::write(cx.scratch, &a));
    match &slip {
        Some(f) => c.arg("--load-info-json").arg(&f.0),
        None => c.args(["--", url]),
    };
    slip
}

fn wants_login(f: &Fault) -> bool {
    let m = f.message.to_ascii_lowercase();
    matches!(f.code, FaultCode::TurnedAway | FaultCode::SignIn)
        || f.code == FaultCode::MediaUnavailable
        && ["private", "members", " age", "403"].iter().any(|w| m.contains(w))
}

pub struct Context<'a> {
    pub set: &'a ToolSet,
    pub settings: &'a Settings,
    pub scratch: &'a Path,
    pub cancel: &'a CancellationToken,
    pub recent: &'a Recent,
}

/// YouTube asks connections that many people share, such as mobile networks,
/// to prove that they are no robot. The player that other websites embed is
/// served all the same, up to 1080p.
const DETOUR: [&str; 2] = ["--extractor-args", "youtube:player_client=web_embedded,mweb;player_skip=webpage"];

/// How long a site may take to answer. The video tools need most of that time
/// themselves on a cheap phone, so phones wait longer. "Stop" ends it any time.
const PATIENCE: Duration = Duration::from_secs(if cfg!(target_os = "android") { 300 } else { 120 });

/// The player that other websites embed for a video on Vimeo. The page may be
/// `vimeo.com/123`, `vimeo.com/channels/x/123`, `vimeo.com/123/key` for an
/// unlisted video, or already the player, `player.vimeo.com/video/123?h=key`.
fn vimeo_embed(page: &str) -> Option<url::Url> {
    let u = url::Url::parse(page).ok()?;
    let host = u.host_str()?;
    if host != "vimeo.com" && !host.ends_with(".vimeo.com") {
        return None;
    }
    let mut path = u.path_segments()?.skip_while(|p| p.is_empty() || !p.bytes().all(|b| b.is_ascii_digit()));
    let id = path.next()?;
    let asked = || u.query_pairs().find(|(k, _)| k == "h").map(|(_, v)| v.into_owned());
    let key = path.next().filter(|k| !k.is_empty()).map(str::to_string).or_else(asked);
    let mut out = url::Url::parse(&format!("https://player.vimeo.com/video/{id}")).ok()?;
    if let Some(k) = key {
        out.query_pairs_mut().append_pair("h", &k);
    }
    Some(out)
}

/// Vimeo's own pages want an account, but the embedded player is open to all.
/// Returns the stream it plays and what it says about the video.
async fn vimeo_player(cx: &Context<'_>, page: &str, headers: &[Header]) -> Option<Result<(String, Value)>> {
    let mut ask = crate::net::client(cx.settings).ok()?.get(vimeo_embed(page)?).timeout(Duration::from_secs(20));
    if let Some(r) = headers.iter().find(|h| h.name.eq_ignore_ascii_case("referer")) {
        ask = ask.header("Referer", &r.value);
    }
    let answer = async { ask.send().await.ok()?.error_for_status().ok()?.text().await.ok() };
    let html = tokio::select! {
        v = answer => v?,
        _ = cx.cancel.cancelled() => return None,
    };
    let config = html.split_once("window.playerConfig = ")?.1;
    let v: Value = serde_json::Deserializer::from_str(config).into_iter().next()?.ok()?;
    if !v["request"]["drm"].is_null() {
        return Some(Err(Fault::new(FaultCode::Unsupported, NO_DRM)));
    }
    let hls = &v["request"]["files"]["hls"];
    let cdn = &hls["cdns"][hls["default_cdn"].as_str()?];
    let stream = cdn["avc_url"].as_str().or(cdn["url"].as_str())?.to_string();
    let film = &v["video"];
    let about = json!({
        "title": film["title"], "uploader": film["owner"]["name"], "duration": film["duration"],
        "thumbnail": film["thumbnail_url"], "extractor_key": "Vimeo",
    });
    Some(Ok((stream, about)))
}

async fn dump(cx: &Context<'_>, url: &str, headers: &[Header], extra: &[&str]) -> Result<Value> {
    let ask = async |url: &str, detour: bool, cookies: Option<&Slip>| {
        let mut c = ytdlp(cx.set, cx.settings);
        c.arg("-J").args(extra);
        if detour {
            c.args(DETOUR);
        }
        if let Some(r) = headers.iter().find(|h| h.name.eq_ignore_ascii_case("referer")) {
            c.args(["--referer", &r.value]);
        }
        if let Some(f) = cookies {
            c.arg("--cookies").arg(&f.0);
        }
        c.args(["--", url]);
        let mut json = String::new();
        run(c, Some(PATIENCE), cx.cancel, |l| {
            if l.starts_with('{') {
                json = l.to_string();
            }
        })
        .await?;
        serde_json::from_str(&json).map_err(|_| Fault::new(FaultCode::ToolFailed, "The site's answer could not be read"))
    };
    let detoured = cx.recent.turned_away();
    if detoured {
        match ask(url, true, None).await {
            Err(f) if f.code != FaultCode::Cancelled => cx.recent.mark_turned_away(false),
            r => return r,
        }
    }
    // Anonymous first: the user's session is only used when the site insists.
    let fault = match ask(url, false, None).await {
        Err(f) if f.code != FaultCode::Cancelled => f,
        r => return r,
    };
    if fault.code == FaultCode::TurnedAway && !detoured {
        match ask(url, true, None).await {
            Ok(v) => {
                cx.recent.mark_turned_away(true);
                return Ok(v);
            }
            Err(f) if f.code == FaultCode::Cancelled => return Err(f),
            Err(_) => {} // The first answer says more about what is wrong.
        }
    }
    if let Some(open) = vimeo_player(cx, url, headers).await {
        let (stream, about) = open?;
        if let Ok(Value::Object(mut v)) = ask(&stream, false, None).await {
            v.extend(about.as_object().cloned().unwrap_or_default());
            return Ok(Value::Object(v));
        }
    }
    if wants_login(&fault)
        && let Some(f) = Slip::cookies(headers, url, cx.scratch)
    {
        return ask(url, false, Some(&f)).await;
    }
    Err(fault)
}

/// What the latest lookups found. Choosing a quality a moment after seeing the
/// list must not put the same question to the site twice.
#[derive(Default)]
pub struct Recent {
    found: Mutex<Vec<Answer>>,
    turned_away: Mutex<Option<Instant>>,
}

struct Answer {
    url: String,
    at: Instant,
    formats: Vec<Value>,
    /// Everything, for the videos that yt-dlp fetches itself.
    whole: String,
}

impl Recent {
    /// Stream links stay valid for hours; this leaves time to use them.
    const KEEP: Duration = Duration::from_secs(40 * 60);

    fn remember(&self, url: &str, v: &Value) {
        const KEYS: [&str; 9] =
            ["format_id", "url", "protocol", "fragments", "vcodec", "filesize", "http_headers", "cookies", "downloader_options"];
        let formats: Vec<Value> = v["formats"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|f| Value::Object(KEYS.iter().map(|k| (k.to_string(), f[*k].clone())).collect()))
            .collect();
        if v["is_live"] == true || formats.is_empty() {
            return;
        }
        let mut list = self.found.lock();
        list.retain(|a| a.url != url && a.at.elapsed() < Self::KEEP);
        if list.len() >= 6 {
            list.remove(0);
        }
        list.push(Answer { url: url.into(), at: Instant::now(), formats, whole: v.to_string() });
    }

    fn find<R>(&self, url: &str, get: impl FnOnce(&Answer) -> R) -> Option<R> {
        self.found.lock().iter().find(|a| a.url == url && a.at.elapsed() < Self::KEEP).map(get)
    }

    /// The streams a selector asks for.
    fn streams(&self, url: &str, selector: &str) -> Option<Vec<Value>> {
        // "137+140/bv*[height<=1080]+ba/b": exact ids first, fallbacks after.
        let ids = selector.split('/').next()?.split('+');
        self.find(url, |a| ids.map(|id| a.formats.iter().find(|f| f["format_id"] == id).cloned()).collect())?
    }

    fn whole(&self, url: &str) -> Option<String> {
        self.find(url, |a| a.whole.clone())
    }

    pub fn forget(&self, url: &str) {
        self.found.lock().retain(|a| a.url != url);
    }

    /// Has YouTube refused this connection lately? Then the detour comes first.
    fn turned_away(&self) -> bool {
        self.turned_away.lock().is_some_and(|t| t.elapsed() < Self::KEEP)
    }

    fn mark_turned_away(&self, yes: bool) {
        *self.turned_away.lock() = yes.then(Instant::now);
    }
}

pub async fn probe(cx: &Context<'_>, q: &MediaQuery) -> Result<MediaInfo> {
    let which = if q.playlist { "--yes-playlist" } else { "--no-playlist" };
    let v = dump(cx, &q.url, &q.headers, &["--flat-playlist", "--playlist-end", "1000", which]).await?;
    let info = MediaInfo::parse(&v, &q.url, cx.settings);
    if info.playlist.is_none() && info.videos.is_empty() && info.audios.is_empty() && !info.direct {
        return Err(Fault::new(FaultCode::Unsupported, NO_VIDEO));
    }
    cx.recent.remember(&q.url, &v);
    Ok(info)
}

pub enum Plan {
    /// Plain files the engine can pull over many connections. `fresh` is false
    /// when the links come from an earlier lookup and may have expired.
    Direct { parts: Vec<Part>, fresh: bool },
    /// Fragmented streams; yt-dlp fetches those itself.
    Tool,
}

pub async fn resolve(
    cx: &Context<'_>,
    url: &str,
    headers: &[Header],
    spec: &MediaSpec,
) -> Result<Plan> {
    if let Some(known) = cx.recent.streams(url, &spec.selector) {
        if !known.iter().all(is_direct) {
            return Ok(Plan::Tool);
        }
        return Ok(Plan::Direct { parts: parts(&known.iter().collect::<Vec<_>>()), fresh: false });
    }
    let v = dump(cx, url, headers, &["--no-playlist", "-f", &spec.selector]).await?;
    let v = if v["_type"] == "playlist" { &v["entries"][0] } else { &v };
    cx.recent.remember(url, v);
    let wanted: Vec<&Value> = match v["requested_formats"].as_array() {
        Some(list) => list.iter().collect(),
        None => vec![v],
    };
    if wanted.is_empty() || !wanted.iter().all(|f| is_direct(f)) || v["is_live"] == true {
        return Ok(Plan::Tool);
    }
    Ok(Plan::Direct { parts: parts(&wanted), fresh: true })
}

fn parts(wanted: &[&Value]) -> Vec<Part> {
    wanted
        .iter()
        .map(|f| {
            let mut headers: Vec<Header> = f["http_headers"]
                .as_object()
                .into_iter()
                .flatten()
                .filter_map(|(k, v)| Some(Header { name: k.clone(), value: v.as_str()?.into() }))
                .collect();
            if let Some(c) = f["cookies"].as_str() {
                let pairs = cookie_pairs(c);
                if !pairs.is_empty() {
                    headers.push(Header { name: "Cookie".into(), value: pairs });
                }
            }
            Part {
                kind: match (wanted.len(), f["vcodec"].as_str()) {
                    (1, _) => PartKind::File,
                    (_, Some("none")) => PartKind::Audio,
                    _ => PartKind::Video,
                },
                url: f["url"].as_str().unwrap_or_default().into(),
                headers,
                total: f["filesize"].as_u64(),
                chunk: f["downloader_options"]["http_chunk_size"].as_u64(),
                ..Default::default()
            }
        })
        .collect()
}

/// yt-dlp lists cookies as `a=1; Domain=.x.com; Path=/; b=2; …`.
fn cookie_pairs(s: &str) -> String {
    s.split(';')
        .map(str::trim)
        .filter(|p| {
            let k = p.split('=').next().unwrap_or("").to_ascii_lowercase();
            p.contains('=') && !matches!(k.as_str(), "domain" | "path" | "expires" | "secure" | "version" | "max-age")
        })
        .collect::<Vec<_>>()
        .join("; ")
}

#[derive(Clone, Copy, Debug, Default)]
pub struct ToolProgress {
    pub downloaded: u64,
    pub total: Option<u64>,
    pub speed: u64,
}

/// Lets yt-dlp do the whole transfer into `dir`; returns the finished file.
/// Running it again after a stop continues from the fragments already there.
pub async fn fetch(
    cx: &Context<'_>,
    url: &str,
    headers: &[Header],
    spec: &MediaSpec,
    dir: &Path,
    connections: u16,
    rate: u64,
    on_progress: impl Fn(ToolProgress),
) -> Result<PathBuf> {
    std::fs::create_dir_all(dir)?;
    let get = async |detour| fetch_by(cx, url, headers, spec, dir, connections, rate, detour, &on_progress).await;
    let detour = cx.recent.turned_away();
    match get(detour).await {
        Err(f) if f.code == FaultCode::TurnedAway && !detour => {
            let file = get(true).await.map_err(|_| f)?;
            cx.recent.mark_turned_away(true);
            Ok(file)
        }
        r => r,
    }
}

#[allow(clippy::too_many_arguments)]
async fn fetch_by(
    cx: &Context<'_>,
    url: &str,
    headers: &[Header],
    spec: &MediaSpec,
    dir: &Path,
    connections: u16,
    rate: u64,
    detour: bool,
    on_progress: &impl Fn(ToolProgress),
) -> Result<PathBuf> {
    let mut c = ytdlp(cx.set, cx.settings);
    if detour {
        c.args(DETOUR);
    }
    c.args(["--no-playlist", "--newline", "--progress", "--no-mtime", "--no-simulate"])
        .args(["-f", &spec.selector])
        .args(["-N", &connections.clamp(1, 16).to_string()])
        .args(["--progress-template", "download:@@%(progress.downloaded_bytes)s|%(progress.total_bytes)s|%(progress.total_bytes_estimate)s|%(progress.speed)s"])
        .args(["--print", "after_move:##%(filepath)s"])
        .arg("-o")
        .arg(dir.join("media.%(ext)s"));
    if let MediaOutput::Video { container } = &spec.output {
        c.args(["--merge-output-format", container]);
    }
    if rate > 0 {
        c.args(["--limit-rate", &rate.to_string()]);
    }
    let cookies = Slip::cookies(headers, url, cx.scratch);
    if let Some(f) = &cookies {
        c.arg("--cookies").arg(&f.0);
    }
    let _answer = point_to(&mut c, cx, url);

    // Picture and sound arrive one after the other, each counting from zero.
    let (mut before, mut last) = (0u64, 0u64);
    let mut file = None;
    let num = |s: Option<&str>| s.and_then(|x| x.trim().parse::<f64>().ok()).map(|n| n as u64);
    run(c, None, cx.cancel, |l| {
        if let Some(path) = l.strip_prefix("##") {
            file = Some(PathBuf::from(path));
        } else if let Some(p) = l.strip_prefix("@@") {
            let mut it = p.split('|');
            let done = num(it.next()).unwrap_or(0);
            let total = num(it.next());
            let total = total.or(num(it.next()));
            let speed = num(p.rsplit('|').next()).unwrap_or(0);
            if done + 65_536 < last {
                before += last;
            }
            last = done;
            on_progress(ToolProgress { downloaded: before + done, total: total.map(|t| before + t.max(done)), speed });
        }
    })
    .await?;
    file.filter(|f| f.exists())
        .or_else(|| {
            // Some extractors skip the final move, so look for the result.
            std::fs::read_dir(dir).ok()?.flatten().map(|e| e.path()).find(|p| {
                p.file_stem().is_some_and(|s| s == "media") && p.extension().is_some_and(|e| e != "part" && e != "ytdl")
            })
        })
        .ok_or_else(|| Fault::new(FaultCode::ToolFailed, "The video could not be saved"))
}

/// Joins picture and sound, or converts to the chosen audio format. Joining
/// copies the streams untouched, so it takes seconds and loses nothing.
pub async fn finish(
    cx: &Context<'_>,
    inputs: &[PathBuf],
    out: &Path,
    spec: &MediaSpec,
    title: &str,
    on_progress: impl Fn(f64),
) -> Result<()> {
    let mut c = command(&cx.set.ffmpeg, cx.set);
    c.args(["-y", "-hide_banner", "-loglevel", "error", "-nostats", "-progress", "pipe:1"]);
    for i in inputs {
        c.arg("-i").arg(i);
    }
    match &spec.output {
        MediaOutput::Video { container } => {
            if inputs.len() > 1 {
                c.args(["-map", "0:v:0", "-map", "1:a:0"]);
            } else {
                c.args(["-map", "0:v:0?", "-map", "0:a:0?"]);
            }
            c.args(["-c", "copy"]);
            if container == "mp4" {
                c.args(["-movflags", "+faststart", "-strict", "experimental"]);
            }
        }
        MediaOutput::Audio { format, kbps } => {
            c.args(["-map", "0:a:0", "-vn"]);
            match (format.as_str(), kbps) {
                ("mp3", Some(k)) => c.args(["-c:a", "libmp3lame", "-b:a", &format!("{k}k"), "-id3v2_version", "3"]),
                ("m4a", _) => c.args(["-c:a", "copy", "-movflags", "+faststart"]),
                _ => c.args(["-c:a", "copy"]),
            };
        }
    }
    c.args(["-metadata", &format!("title={title}")]);
    if let Some(a) = &spec.artist {
        c.args(["-metadata", &format!("artist={a}")]);
    }
    c.arg(out);
    let total = spec.duration.unwrap_or(0.0) * 1_000_000.0;
    run(c, None, cx.cancel, |l| {
        if let Some(us) = l.strip_prefix("out_time_us=").and_then(|n| n.parse::<f64>().ok())
            && total > 0.0
        {
            on_progress((us / total).clamp(0.0, 1.0));
        }
    })
    .await
}

/// Saves the chosen subtitles as `.srt` files next to the video.
pub async fn subtitles(cx: &Context<'_>, url: &str, langs: &[String], beside: &Path) -> Result<()> {
    let mut c = ytdlp(cx.set, cx.settings);
    if cx.recent.turned_away() {
        c.args(DETOUR);
    }
    let stem = beside.with_extension("");
    c.args(["--no-playlist", "--skip-download", "--write-subs", "--write-auto-subs", "--convert-subs", "srt"])
        .args(["--sub-langs", &langs.join(",")])
        .arg("-o")
        // A literal % in the title would otherwise be read as a field.
        .arg(format!("{}.%(ext)s", stem.to_string_lossy().replace('%', "%%")));
    let _answer = point_to(&mut c, cx, url);
    run(c, Some(PATIENCE), cx.cancel, |_| {}).await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Value {
        json!({
            "title": "Demo", "uploader": "Baaz", "extractor_key": "Youtube", "duration": 100.0,
            "thumbnail": "https://i/x.jpg",
            "formats": [
                {"format_id":"sb0","ext":"mhtml","url":"u","protocol":"mhtml","vcodec":"none","acodec":"none"},
                {"format_id":"139","ext":"m4a","url":"u","protocol":"https","vcodec":"none","acodec":"mp4a.40.5","abr":48,"filesize":600000},
                {"format_id":"140","ext":"m4a","url":"u","protocol":"https","vcodec":"none","acodec":"mp4a.40.2","abr":129,"filesize":1600000,"language_preference":10},
                {"format_id":"140-hi","ext":"m4a","url":"u","protocol":"https","vcodec":"none","acodec":"mp4a.40.2","abr":130,"filesize":1610000,"language_preference":-1},
                {"format_id":"251","ext":"webm","url":"u","protocol":"https","vcodec":"none","acodec":"opus","abr":140,"filesize":1750000,"language_preference":10},
                {"format_id":"18","ext":"mp4","url":"u","protocol":"https","vcodec":"avc1.42","acodec":"mp4a.40.2","height":360,"width":640,"fps":30,"tbr":500},
                {"format_id":"137","ext":"mp4","url":"u","protocol":"https","vcodec":"avc1.64","acodec":"none","height":1080,"width":1920,"fps":30,"tbr":4000,"filesize":50000000},
                {"format_id":"248","ext":"webm","url":"u","protocol":"https","vcodec":"vp9","acodec":"none","height":1080,"width":1920,"fps":30,"tbr":5000,"filesize":60000000},
                {"format_id":"299","ext":"mp4","url":"u","protocol":"https","vcodec":"avc1.64","acodec":"none","height":1080,"width":1920,"fps":60,"tbr":6000,"filesize":70000000},
                {"format_id":"313","ext":"webm","url":"u","protocol":"https","vcodec":"vp9","acodec":"none","height":2160,"width":3840,"fps":30,"tbr":15000,"filesize":200000000},
                {"format_id":"drm","ext":"mp4","url":"u","protocol":"https","vcodec":"avc1","acodec":"none","height":4320,"has_drm":true}
            ],
            "subtitles": {"ur": [{"ext":"vtt","name":"Urdu"}], "live_chat": [{}]},
            "automatic_captions": {"en-orig": [{"name":"English (Original)"}], "fr": [{"name":"French"}], "ur": [{"name":"Urdu"}]}
        })
    }

    #[test]
    fn lists_qualities_like_a_person_would() {
        let i = MediaInfo::parse(&sample(), "https://y/x", &Settings::default());
        let got: Vec<_> = i.videos.iter().map(|c| (c.label.as_str(), c.note.as_str(), c.ext.as_str())).collect();
        assert_eq!(got, [("2160p", "4K", "mp4"), ("1080p60", "Full HD", "mp4"), ("1080p", "Full HD", "mp4"), ("360p", "", "mp4")]);
        let hd = &i.videos[2];
        assert!(hd.selector.starts_with("137+140/"), "{}", hd.selector);
        assert_eq!((hd.size, hd.approx), (Some(51_600_000), false));
        assert_eq!(i.videos[3].selector, "18/b[height<=360]/b");
        assert_eq!(i.audios.iter().map(|a| a.label.as_str()).collect::<Vec<_>>(), ["MP3 320", "MP3 192", "MP3 128", "M4A"]);
        assert_eq!(i.preferred(1080).unwrap().label, "1080p60");
        assert_eq!(i.preferred(200).unwrap().label, "360p");
        let subs: Vec<_> = i.subtitles.iter().map(|s| (s.lang.as_str(), s.auto)).collect();
        assert_eq!(subs, [("ur", false), ("en-orig", true)]);
    }

    /// YouTube marks its fragmented copies as the default language and says
    /// nothing about the plain files, which are the ones worth having.
    #[test]
    fn takes_the_plain_file_over_a_marked_stream() {
        let audio = |id: &str, protocol: &str, acodec: &str, abr: f64, channels: u32, lang: Option<&str>, liked: i64| {
            json!({"format_id":id,"ext":"m4a","url":"u","protocol":protocol,"vcodec":"none","acodec":acodec,
                "abr":abr,"audio_channels":channels,"language":lang,"language_preference":liked})
        };
        let pick = |list: Vec<Value>| {
            let v = json!({"title":"t","formats":list});
            MediaInfo::parse(&v, "u", &Settings::default()).audios.last().unwrap().selector.clone()
        };
        let plain = [
            audio("139", "https", "mp4a.40.5", 49.0, 2, None, -1),
            audio("140-drc", "https", "mp4a.40.2", 129.5, 2, None, -1),
            audio("140", "https", "mp4a.40.2", 129.4, 2, None, -1),
            audio("258", "https", "mp4a.40.2", 388.0, 6, None, -1),
            audio("380", "https", "ac-3", 384.0, 6, None, -1),
        ];
        let mut one = vec![audio("234", "m3u8_native", "mp4a.40.2", 0.0, 2, Some("en"), 5)];
        one.extend(plain.clone());
        assert_eq!(pick(one), format!("140/{SOUND}"));

        // With dubs, the original language wins even over a better plain file.
        let dubbed = vec![
            audio("140-0", "https", "mp4a.40.2", 129.4, 2, Some("hi"), -1),
            audio("140-1", "https", "mp4a.40.2", 128.0, 2, Some("en-US"), 10),
            audio("140-2", "https", "mp4a.40.2", 130.0, 2, Some("en-US"), -10),
        ];
        assert_eq!(pick(dubbed), format!("140-1/{SOUND}"));
    }

    #[test]
    fn a_choice_made_right_after_a_lookup_needs_no_second_one() {
        let recent = Recent::default();
        recent.remember("page", &sample());
        let got = parts(&recent.streams("page", "137+140/bv*+ba/b").unwrap().iter().collect::<Vec<_>>());
        assert_eq!(got.iter().map(|p| (p.kind, p.total)).collect::<Vec<_>>(),
            [(PartKind::Video, Some(50_000_000)), (PartKind::Audio, Some(1_600_000))]);
        assert!(recent.streams("page", "999+140/b").is_none(), "unknown streams need a real lookup");
        assert!(recent.streams("other", "137+140/b").is_none());
        assert_eq!(serde_json::from_str::<Value>(&recent.whole("page").unwrap()).unwrap(), sample());
        recent.forget("page");
        assert!(recent.streams("page", "137+140/b").is_none());
        assert!(recent.whole("page").is_none());
    }

    #[test]
    fn names_shorts_by_their_short_side() {
        let v = json!({"title":"s","formats":[{"format_id":"1","ext":"mp4","url":"u","protocol":"m3u8_native","vcodec":"avc1","acodec":"mp4a","height":1920,"width":1080,"fps":30,"tbr":2000}],"duration":10.0});
        let i = MediaInfo::parse(&v, "u", &Settings::default());
        assert_eq!((i.videos[0].label.as_str(), i.videos[0].selector.as_str()), ("1080p", "1/b[height<=1920]/b"));
        assert_eq!((i.videos[0].size, i.videos[0].approx), (Some(2_500_000), true));
    }

    #[test]
    fn explains_failures_in_plain_words() {
        let f = explain("WARNING: x\nERROR: [youtube] abc: Private video. Sign in if you've been granted access; please report this issue");
        assert_eq!((f.code, f.message.as_str()), (FaultCode::MediaUnavailable, "Private video. Sign in if you've been granted access"));
        assert!(wants_login(&f));
        assert_eq!(explain("ERROR: Unsupported URL: https://x").code, FaultCode::Unsupported);
        assert_eq!(explain("ERROR: [x] 1: The requested site is known to use DRM protection").code, FaultCode::Unsupported);
        assert_eq!(explain("ERROR: [youtube] abc: Sign in to confirm you’re not a bot. Use --cookies").code, FaultCode::TurnedAway);
        for said in [
            "ERROR: [vimeo] 1: The web client only works when logged-in. Use --cookies, --cookies-from-browser",
            "ERROR: [Reddit] a: Account authentication is required. Use --cookies-from-browser or --cookies",
            "ERROR: [youtube] a: Sign in to confirm your age. This video may be inappropriate for some users.",
        ] {
            let f = explain(said);
            assert!(f.code == FaultCode::SignIn && wants_login(&f) && !f.message.contains("--"), "{f:?}");
        }
        assert_eq!(explain("ERROR: [generic] Unable to download webpage: Remote end closed").code, FaultCode::ToolFailed);
        assert_eq!(explain("").code, FaultCode::ToolFailed);
    }

    #[test]
    fn finds_the_open_player_of_vimeo() {
        let at = |u: &str| vimeo_embed(u).map(|u| u.to_string().replace("https://player.vimeo.com/video/", ""));
        assert_eq!(at("https://vimeo.com/76979871").as_deref(), Some("76979871"));
        assert_eq!(at("https://www.vimeo.com/channels/staffpicks/76979871/").as_deref(), Some("76979871"));
        assert_eq!(at("https://vimeo.com/76979871/ab12cd").as_deref(), Some("76979871?h=ab12cd"));
        assert_eq!(at("https://player.vimeo.com/video/76979871?h=ab12cd&x=1").as_deref(), Some("76979871?h=ab12cd"));
        assert_eq!((at("https://vimeo.com/about"), at("https://notvimeo.com/123")), (None, None));
    }

    #[test]
    fn estimates_a_stream_whose_sound_has_no_size() {
        let v = json!({"title":"t","duration":80.0,"formats":[
            {"format_id":"a","ext":"mp4","url":"u","protocol":"m3u8_native","vcodec":"none","acodec":null},
            {"format_id":"v","ext":"mp4","url":"u","protocol":"m3u8_native","vcodec":"avc1.64","acodec":"none","height":720,"width":1280,"tbr":1000}]});
        let i = MediaInfo::parse(&v, "u", &Settings::default());
        assert_eq!((i.videos[0].size, i.videos[0].approx, i.videos[0].selector.as_str()), (Some(10_000_000), true, "v+a/bv*[height<=720]+ba/b[height<=720]/b"));
    }

    #[test]
    fn leaves_out_the_copy_with_a_logo() {
        let v = json!({"title":"t","formats":[
            {"format_id":"a","ext":"mp4","url":"u","protocol":"https","vcodec":"h264","acodec":"aac","height":1024,"width":576},
            {"format_id":"b","ext":"mp4","url":"u","protocol":"https","vcodec":"h264","acodec":"aac","format_note":"watermarked"}]});
        let i = MediaInfo::parse(&v, "u", &Settings::default());
        assert_eq!(i.videos.iter().map(|c| c.label.as_str()).collect::<Vec<_>>(), ["576p"]);
    }

    /// Needs the internet and the video tools, which the live test in
    /// tests/downloads.rs leaves in BAAZ_TEST_DIR.
    #[tokio::test]
    #[ignore]
    async fn the_detour_lists_and_fetches() {
        let dir = PathBuf::from(std::env::var("BAAZ_TEST_DIR").unwrap());
        let store = crate::store::Store::open(dir.join("data")).unwrap();
        let set = crate::tools::Tools::open(dir.join("data/tools"), store, Box::new(|| {})).set().unwrap();
        let (settings, cancel, recent) = (Settings::default(), CancellationToken::new(), Recent::default());
        recent.mark_turned_away(true);
        let cx = Context { set: &set, settings: &settings, scratch: &dir, cancel: &cancel, recent: &recent };
        let q = MediaQuery { url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ".into(), ..Default::default() };
        let t = Instant::now();
        let i = probe(&cx, &q).await.unwrap();
        println!("listed in {:.1?}", t.elapsed());
        for c in i.videos.iter().chain(&i.audios) {
            println!("  {:8} {:5} {:>7.1} MB  {}", c.label, c.ext, c.size.unwrap_or(0) as f64 / 1e6, c.selector);
        }
        assert!(recent.turned_away(), "without the detour");
        assert!(i.videos.iter().any(|c| c.label == "1080p60" && c.size.is_some()));
        let low = i.videos.last().unwrap();
        let spec = MediaSpec {
            selector: low.selector.clone(),
            quality: low.label.clone(),
            output: low.output.clone(),
            thumbnail: None,
            duration: i.duration,
            site: None,
            artist: None,
            subtitles: vec![],
            via_tool: true,
        };
        let work = dir.join("detour.baaz");
        let file = fetch(&cx, &q.url, &[], &spec, &work, 8, 0, |_| {}).await.unwrap();
        println!("{} is {:.1} MB, after {:.1?}", low.label, file.metadata().unwrap().len() as f64 / 1e6, t.elapsed());
        assert!(file.metadata().unwrap().len() > 5_000_000);
        std::fs::remove_dir_all(work).unwrap();
    }

    #[test]
    fn keeps_only_real_cookies() {
        assert_eq!(cookie_pairs("a=1; Domain=.x.com; Path=/; Secure; Expires=99; b=2; Domain=.x.com"), "a=1; b=2");
    }
}
