use crate::error::Fault;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

pub fn now_ms() -> i64 {
    chrono::Utc::now().timestamp_millis()
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    Queued,
    Connecting,
    Downloading,
    /// All bytes are here; joining video and audio, converting or checking.
    Processing,
    Paused,
    Completed,
    Failed,
}

impl Status {
    pub fn is_active(self) -> bool {
        matches!(self, Self::Connecting | Self::Downloading | Self::Processing)
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Header {
    pub name: String,
    pub value: String,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Auth {
    pub user: String,
    pub password: String,
}

/// Half-open byte range `[start, end)`; `pos` is how far it is safely on disk.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Segment {
    pub start: u64,
    pub pos: u64,
    pub end: u64,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PartKind {
    #[default]
    File,
    Video,
    Audio,
}

/// One remote file. Ordinary downloads have one; most online videos have two,
/// a picture track and a sound track, joined at the end.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Part {
    pub kind: PartKind,
    pub url: String,
    pub headers: Vec<Header>,
    pub path: PathBuf,
    pub total: Option<u64>,
    pub resumable: Option<bool>,
    pub etag: Option<String>,
    pub modified: Option<String>,
    /// Largest range the server hands out at full speed, when it has one.
    pub chunk: Option<u64>,
    pub segments: Vec<Segment>,
    pub done: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum MediaOutput {
    Video { container: String },
    Audio { format: String, kbps: Option<u32> },
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaSpec {
    /// yt-dlp format selector for the chosen quality.
    pub selector: String,
    /// What the user picked, e.g. "1080p" or "MP3 192".
    pub quality: String,
    pub output: MediaOutput,
    #[serde(default)]
    pub thumbnail: Option<String>,
    #[serde(default)]
    pub duration: Option<f64>,
    #[serde(default)]
    pub site: Option<String>,
    #[serde(default)]
    pub artist: Option<String>,
    #[serde(default)]
    pub subtitles: Vec<String>,
    /// yt-dlp moves the bytes itself: live playlists and fragmented streams.
    #[serde(default)]
    pub via_tool: bool,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Checksum {
    /// "md5", "sha1" or "sha256"
    pub algo: String,
    pub value: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Download {
    pub id: String,
    pub url: String,
    #[serde(default)]
    pub page: Option<String>,
    pub name: String,
    pub dir: String,
    pub category: String,
    pub queue: String,
    pub status: Status,
    #[serde(default)]
    pub error: Option<Fault>,
    #[serde(default)]
    pub retry_at: Option<i64>,
    #[serde(default)]
    pub retries: u32,
    #[serde(default)]
    pub total: Option<u64>,
    #[serde(default)]
    pub downloaded: u64,
    #[serde(default)]
    pub resumable: Option<bool>,
    #[serde(default)]
    pub mime: Option<String>,
    #[serde(default)]
    pub headers: Vec<Header>,
    #[serde(default)]
    pub auth: Option<Auth>,
    #[serde(default)]
    pub connections: Option<u16>,
    #[serde(default)]
    pub speed_limit: Option<u64>,
    #[serde(default)]
    pub checksum: Option<Checksum>,
    #[serde(default)]
    pub verified: Option<bool>,
    #[serde(default)]
    pub media: Option<MediaSpec>,
    #[serde(default)]
    pub parts: Vec<Part>,
    /// Unfinished bytes live here: a file for plain downloads, a folder for
    /// videos. Always next to the final file, so finishing is a rename.
    #[serde(default)]
    pub work: Option<PathBuf>,
    /// The name came from the link alone; use the server's once known.
    #[serde(default)]
    pub auto_name: bool,
    #[serde(default)]
    pub note: String,
    /// Re-check the server this often and fetch the file again if it changed.
    #[serde(default)]
    pub sync_hours: Option<u32>,
    #[serde(default)]
    pub synced_at: Option<i64>,
    /// What the server said about its copy when it was last looked at.
    #[serde(default)]
    pub sync_tag: Option<String>,
    /// Put the finished file in place of the one already there.
    #[serde(default)]
    pub replace: bool,
    #[serde(default)]
    pub source: Source,
    pub created_at: i64,
    #[serde(default)]
    pub completed_at: Option<i64>,
    /// Time spent transferring, for an honest average speed.
    #[serde(default)]
    pub active_ms: u64,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Source {
    #[default]
    Manual,
    Browser,
    Batch,
    Grabber,
    Clipboard,
    Share,
    Import,
}

/// What the UI sees: no cookies, passwords or temporary links.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadView {
    pub id: String,
    pub url: String,
    pub page: Option<String>,
    pub name: String,
    pub dir: String,
    pub path: String,
    pub category: String,
    pub queue: String,
    pub status: Status,
    pub error: Option<Fault>,
    pub retry_at: Option<i64>,
    pub total: Option<u64>,
    pub downloaded: u64,
    pub resumable: Option<bool>,
    pub mime: Option<String>,
    pub has_auth: bool,
    pub connections: Option<u16>,
    pub speed_limit: Option<u64>,
    pub checksum: Option<Checksum>,
    pub verified: Option<bool>,
    pub media: Option<MediaSpec>,
    pub note: String,
    pub sync_hours: Option<u32>,
    pub source: Source,
    pub created_at: i64,
    pub completed_at: Option<i64>,
    pub active_ms: u64,
    pub segments: Vec<[u64; 3]>,
}

impl Download {
    pub fn path(&self) -> PathBuf {
        PathBuf::from(&self.dir).join(&self.name)
    }

    pub fn view(&self) -> DownloadView {
        DownloadView {
            id: self.id.clone(),
            url: self.url.clone(),
            page: self.page.clone(),
            name: self.name.clone(),
            dir: self.dir.clone(),
            path: self.path().to_string_lossy().into_owned(),
            category: self.category.clone(),
            queue: self.queue.clone(),
            status: self.status,
            error: self.error.clone(),
            retry_at: self.retry_at,
            total: self.total,
            downloaded: self.downloaded,
            resumable: self.resumable,
            mime: self.mime.clone(),
            has_auth: self.auth.is_some(),
            connections: self.connections,
            speed_limit: self.speed_limit,
            checksum: self.checksum.clone(),
            verified: self.verified,
            media: self.media.clone(),
            note: self.note.clone(),
            sync_hours: self.sync_hours,
            source: self.source,
            created_at: self.created_at,
            completed_at: self.completed_at,
            active_ms: self.active_ms,
            segments: self
                .parts
                .first()
                .filter(|_| self.parts.len() == 1)
                .map(|p| p.segments.iter().map(|s| [s.start, s.pos, s.end]).collect())
                .unwrap_or_default(),
        }
    }
}

/// Everything a caller can say about a new download; only `url` is required.
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct NewDownload {
    pub url: String,
    pub page: Option<String>,
    pub name: Option<String>,
    pub dir: Option<String>,
    pub category: Option<String>,
    pub queue: Option<String>,
    /// Add without starting.
    pub paused: bool,
    pub headers: Vec<Header>,
    pub auth: Option<Auth>,
    pub total: Option<u64>,
    pub mime: Option<String>,
    pub connections: Option<u16>,
    pub speed_limit: Option<u64>,
    pub checksum: Option<Checksum>,
    pub media: Option<MediaSpec>,
    pub note: String,
    pub sync_hours: Option<u32>,
    pub source: Source,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum WhenDone {
    #[default]
    Nothing,
    Quit,
    Sleep,
    Shutdown,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Schedule {
    pub on: bool,
    /// Local time, "HH:MM".
    pub start: String,
    /// Empty means run until the queue is finished.
    pub stop: String,
    /// Monday first.
    pub days: [bool; 7],
    pub once: bool,
}

impl Default for Schedule {
    fn default() -> Self {
        Self { on: false, start: "02:00".into(), stop: "07:00".into(), days: [true; 7], once: false }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Queue {
    pub id: String,
    pub name: String,
    pub running: bool,
    pub max_active: u16,
    #[serde(default)]
    pub schedule: Schedule,
    #[serde(default)]
    pub when_done: WhenDone,
}

pub const MAIN_QUEUE: &str = "main";
pub const NIGHT_QUEUE: &str = "night";

pub fn default_queues() -> Vec<Queue> {
    let q = |id: &str, name: &str, running| Queue {
        id: id.into(),
        name: name.into(),
        running,
        max_active: 4,
        schedule: Schedule::default(),
        when_done: WhenDone::Nothing,
    };
    vec![q(MAIN_QUEUE, "Main queue", true), q(NIGHT_QUEUE, "Night queue", false)]
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: String,
    pub name: String,
    pub exts: Vec<String>,
    /// Absolute folder; empty means a folder with the category's name inside
    /// the main download folder.
    #[serde(default)]
    pub dir: String,
    /// Links from these sites land here whatever their type.
    #[serde(default)]
    pub hosts: Vec<String>,
}

pub const GENERAL: &str = "general";

pub fn default_categories() -> Vec<Category> {
    let c = |id: &str, name: &str, exts: &str| Category {
        id: id.into(),
        name: name.into(),
        exts: exts.split_whitespace().map(str::to_string).collect(),
        dir: String::new(),
        hosts: vec![],
    };
    vec![
        c("video", "Video", "mp4 mkv webm avi mov wmv flv m4v ts mpg mpeg 3gp ogv vob"),
        c("music", "Music", "mp3 m4a aac flac wav ogg opus wma weba aiff mid"),
        c("documents", "Documents", "pdf doc docx xls xlsx ppt pptx txt csv epub mobi odt ods odp rtf md srt"),
        c("programs", "Programs", "exe msi msix apk xapk dmg pkg deb rpm appimage jar iso img bin"),
        c("compressed", "Compressed", "zip rar 7z gz tar xz bz2 zst cab tgz z01 r00 001"),
        c("images", "Images", "jpg jpeg png webp gif svg bmp tif tiff heic avif psd ai"),
        c(GENERAL, "General", ""),
    ]
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ProxyMode {
    #[default]
    System,
    None,
    Manual,
}

#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Proxy {
    pub mode: ProxyMode,
    /// http://, https://, socks5:// or socks5h://host:port
    pub url: String,
    pub user: String,
    pub password: String,
    pub bypass: String,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OnDuplicate {
    #[default]
    Rename,
    Overwrite,
    Skip,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct BrowserSettings {
    pub on: bool,
    /// Show the file window before starting a download caught in the browser.
    pub ask: bool,
    /// File types to catch.
    pub exts: Vec<String>,
    pub min_kb: u64,
    pub skip_hosts: Vec<String>,
}

impl Default for BrowserSettings {
    fn default() -> Self {
        let exts = default_categories()
            .into_iter()
            .filter(|c| c.id != "images" && c.id != GENERAL)
            .flat_map(|c| c.exts)
            .filter(|e| !matches!(e.as_str(), "txt" | "md" | "csv" | "srt" | "mid"))
            .collect();
        Self { on: true, ask: true, exts, min_kb: 0, skip_hosts: vec![] }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub download_dir: String,
    pub category_dirs: bool,
    pub categories: Vec<Category>,
    pub connections: u16,
    pub max_active: u16,
    pub retries: u32,
    pub timeout_secs: u64,
    pub speed_limit_on: bool,
    /// Bytes per second.
    pub speed_limit: u64,
    pub quota_on: bool,
    pub quota_mb: u64,
    pub quota_hours: u64,
    pub on_duplicate: OnDuplicate,
    pub user_agent: String,
    pub proxy: Proxy,
    pub logins: Vec<Login>,
    pub browser: BrowserSettings,
    pub video_height: u32,
    pub video_container: String,
    pub audio_kbps: u32,

    pub language: String,
    pub theme: String,
    pub autostart: bool,
    pub start_hidden: bool,
    pub close_to_tray: bool,
    pub notify: bool,
    pub sound: bool,
    pub watch_clipboard: bool,
    pub mini_window: bool,
    pub scan_files: bool,
    pub check_updates: bool,
    pub welcomed: bool,
}

/// The password lives in the system keychain, never in the settings file.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Login {
    pub host: String,
    pub user: String,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            download_dir: String::new(),
            category_dirs: true,
            categories: default_categories(),
            connections: 8,
            max_active: 4,
            retries: 10,
            timeout_secs: 30,
            speed_limit_on: false,
            speed_limit: 1024 * 1024,
            quota_on: false,
            quota_mb: 1024,
            quota_hours: 5,
            on_duplicate: OnDuplicate::Rename,
            user_agent: String::new(),
            proxy: Proxy::default(),
            logins: vec![],
            browser: BrowserSettings::default(),
            video_height: 1080,
            video_container: "mp4".into(),
            audio_kbps: 192,
            language: "en".into(),
            theme: "system".into(),
            autostart: false,
            start_hidden: false,
            close_to_tray: true,
            notify: true,
            sound: true,
            watch_clipboard: false,
            mini_window: false,
            scan_files: false,
            check_updates: true,
            welcomed: false,
        }
    }
}

impl Settings {
    /// Repairs values that would break the engine, whoever wrote the file.
    pub fn normalize(&mut self) {
        self.connections = self.connections.clamp(1, 32);
        self.max_active = self.max_active.clamp(1, 32);
        self.retries = self.retries.min(100);
        self.timeout_secs = self.timeout_secs.clamp(5, 300);
        self.quota_hours = self.quota_hours.clamp(1, 24 * 31);
        if !matches!(self.video_container.as_str(), "mp4" | "mkv") {
            self.video_container = "mp4".into();
        }
        if !self.categories.iter().any(|c| c.id == GENERAL) {
            self.categories.extend(default_categories().into_iter().filter(|c| c.id == GENERAL));
        }
        for c in &mut self.categories {
            for e in &mut c.exts {
                *e = e.trim().trim_start_matches('.').to_ascii_lowercase();
            }
            c.exts.retain(|e| !e.is_empty());
        }
    }

    pub fn category_for(&self, name: &str, url: &str) -> &Category {
        let host = url::Url::parse(url)
            .ok()
            .and_then(|u| u.host_str().map(|h| h.to_ascii_lowercase()))
            .unwrap_or_default();
        let on_host = |c: &&Category| c.hosts.iter().any(|h| host_matches(&host, h));
        let ext = crate::naming::extension(name);
        self.categories
            .iter()
            .find(on_host)
            .or_else(|| self.categories.iter().find(|c| c.exts.contains(&ext)))
            .or_else(|| self.categories.iter().find(|c| c.id == GENERAL))
            .expect("normalize() guarantees a general category")
    }

    pub fn dir_for(&self, category: &str) -> PathBuf {
        let base = PathBuf::from(&self.download_dir);
        match self.categories.iter().find(|c| c.id == category) {
            Some(c) if !c.dir.is_empty() => PathBuf::from(&c.dir),
            Some(c) if self.category_dirs && c.id != GENERAL => {
                base.join(crate::naming::sanitize(&c.name))
            }
            _ => base,
        }
    }
}

/// `example.com` also covers `cdn.example.com`; a leading `*.` is optional.
pub fn host_matches(host: &str, rule: &str) -> bool {
    let rule = rule.trim().trim_start_matches("*.").to_ascii_lowercase();
    !rule.is_empty() && (host == rule || host.ends_with(&format!(".{rule}")))
}

/// Live numbers for one running download, sent a few times a second.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Live {
    pub id: String,
    pub status: Status,
    pub downloaded: u64,
    pub total: Option<u64>,
    pub speed: u64,
    pub eta: Option<u64>,
    pub connections: usize,
    /// `[start, pos, end, busy]` for the connection map.
    pub segments: Vec<[u64; 4]>,
    /// "tools", "resolve", "video", "audio", "join", "convert", "verify";
    /// empty for ordinary files.
    pub stage: String,
    /// 0 to 1 through a stage that has no bytes to count.
    pub work: Option<f64>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase", rename_all_fields = "camelCase", tag = "type")]
pub enum Event {
    Upsert { download: Box<DownloadView> },
    Removed { ids: Vec<String> },
    Tick { speed: u64, items: Vec<Live>, quota_wait: Option<u64> },
    Queues { queues: Vec<Queue> },
    Settings { settings: Box<Settings> },
    Finished { download: Box<DownloadView> },
    Failed { download: Box<DownloadView> },
    QueueDone { queue: Queue },
    Tools { tools: Vec<crate::tools::ToolStatus> },
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sorts_files_into_categories() {
        let mut s = Settings { download_dir: "/d".into(), ..Default::default() };
        s.normalize();
        assert_eq!(s.category_for("a.MP4", "http://x").id, "video");
        assert_eq!(s.category_for("a.tar.gz", "http://x").id, "compressed");
        assert_eq!(s.category_for("noext", "http://x").id, GENERAL);
        s.categories[2].hosts = vec!["docs.example.com".into()];
        assert_eq!(s.category_for("a.mp4", "https://cdn.docs.example.com/a.mp4").id, "documents");
        assert_eq!(s.dir_for("video"), PathBuf::from("/d").join("Video"));
        assert_eq!(s.dir_for(GENERAL), PathBuf::from("/d"));
    }

    #[test]
    fn view_never_leaks_secrets() {
        let mut d: Download = serde_json::from_value(serde_json::json!({
            "id":"1","url":"u","name":"n","dir":"d","category":"c","queue":"q","status":"paused","createdAt":0
        })).unwrap();
        d.headers = vec![Header { name: "Cookie".into(), value: "session=SECRET".into() }];
        d.auth = Some(Auth { user: "u".into(), password: "SECRET".into() });
        assert!(!serde_json::to_string(&d.view()).unwrap().contains("SECRET"));
    }
}
