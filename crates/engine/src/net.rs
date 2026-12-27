use crate::error::{Fault, FaultCode, Result};
use crate::model::{Auth, Header, Proxy, ProxyMode, Settings};
use crate::naming;
use reqwest::header::{self, HeaderMap, HeaderName, HeaderValue};
use reqwest::{Client, Response, StatusCode};
use serde::Serialize;
use std::time::Duration;

/// Many servers refuse unknown clients, so look like an ordinary browser
/// unless the user or the browser extension supplies something else.
pub const USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

/// The kinds of links Baaz can download from.
pub const SCHEMES: [&str; 3] = ["http", "https", "ftp"];

pub fn client(s: &Settings) -> Result<Client> {
    let agent = if s.user_agent.trim().is_empty() { USER_AGENT } else { s.user_agent.trim() };
    let mut b = Client::builder()
        // Several HTTP/2 streams would share one TCP connection, which defeats
        // the point of opening many.
        .http1_only()
        .user_agent(agent)
        .connect_timeout(Duration::from_secs(s.timeout_secs.min(30)))
        .tcp_keepalive(Duration::from_secs(30))
        .pool_max_idle_per_host(32)
        .redirect(reqwest::redirect::Policy::limited(12));
    b = apply_proxy(b, &s.proxy)?;
    b.build().map_err(|e| Fault::other(format!("Network setup failed: {e}")))
}

fn apply_proxy(b: reqwest::ClientBuilder, p: &Proxy) -> Result<reqwest::ClientBuilder> {
    Ok(match p.mode {
        ProxyMode::System => b,
        ProxyMode::None => b.no_proxy(),
        ProxyMode::Manual => {
            let raw = p.url.trim();
            let url = if raw.contains("://") { raw.to_string() } else { format!("http://{raw}") };
            let mut proxy = reqwest::Proxy::all(&url)
                .map_err(|_| Fault::other("The proxy address in Settings is not valid"))?;
            if !p.user.is_empty() {
                proxy = proxy.basic_auth(&p.user, &p.password);
            }
            if !p.bypass.trim().is_empty() {
                proxy = proxy.no_proxy(reqwest::NoProxy::from_string(&p.bypass));
            }
            b.proxy(proxy)
        }
    })
}

#[derive(Clone, Debug, Default)]
pub struct Target {
    pub url: String,
    pub headers: Vec<Header>,
    pub auth: Option<Auth>,
}

/// What a response says about the file behind it.
#[derive(Clone, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Remote {
    pub url: String,
    pub name: String,
    pub total: Option<u64>,
    pub resumable: bool,
    pub mime: Option<String>,
    pub etag: Option<String>,
    pub modified: Option<String>,
    /// The link opens a web page rather than a file.
    pub page: bool,
}

pub async fn get(
    client: &Client,
    target: &Target,
    range: Option<(u64, Option<u64>)>,
    timeout: Duration,
) -> Result<Response> {
    let url = url::Url::parse(target.url.trim())
        .ok()
        .filter(|u| SCHEMES.contains(&u.scheme()) && u.has_host())
        .ok_or_else(|| Fault::new(FaultCode::InvalidUrl, "This link is not valid"))?;
    let slow = |_| Fault::new(FaultCode::Timeout, "The server did not answer in time");
    if url.scheme() == "ftp" {
        return tokio::time::timeout(timeout, crate::ftp::get(&url, target, range)).await.map_err(slow)?;
    }
    let mut headers = HeaderMap::new();
    headers.insert(header::ACCEPT, HeaderValue::from_static("*/*"));
    // Ranges only make sense on the stored bytes, so refuse on-the-fly gzip.
    headers.insert(header::ACCEPT_ENCODING, HeaderValue::from_static("identity"));
    for h in &target.headers {
        let Ok(name) = HeaderName::try_from(h.name.as_str()) else { continue };
        let ours = [
            header::HOST, header::RANGE, header::IF_RANGE, header::CONNECTION,
            header::CONTENT_LENGTH, header::TRANSFER_ENCODING, header::ACCEPT_ENCODING,
        ];
        if ours.contains(&name) {
            continue;
        }
        if let Ok(value) = HeaderValue::from_str(&h.value) {
            headers.insert(name, value);
        }
    }
    if let Some((from, to)) = range {
        let v = match to {
            Some(to) => format!("bytes={from}-{}", to.saturating_sub(1).max(from)),
            None => format!("bytes={from}-"),
        };
        headers.insert(header::RANGE, HeaderValue::from_str(&v).expect("digits only"));
    }
    let mut req = client.get(url).headers(headers);
    if let Some(a) = &target.auth {
        req = req.basic_auth(&a.user, Some(&a.password));
    }
    Ok(tokio::time::timeout(timeout, req.send()).await.map_err(slow)??)
}

/// `(first byte, total)` from `Content-Range: bytes 0-99/1234`.
pub fn content_range(h: &HeaderMap) -> Option<(Option<u64>, Option<u64>)> {
    let v = h.get(header::CONTENT_RANGE)?.to_str().ok()?.trim();
    let v = v.strip_prefix("bytes")?.trim_start_matches([' ', '=']);
    let (range, total) = v.split_once('/')?;
    let from = range.split_once('-').and_then(|(a, _)| a.trim().parse().ok());
    Some((from, total.trim().parse().ok()))
}

pub fn describe(resp: &Response, suggested: Option<&str>) -> Remote {
    let h = resp.headers();
    let text = |n: HeaderName| h.get(n).and_then(|v| v.to_str().ok()).map(str::to_string);
    let mime = text(header::CONTENT_TYPE);
    let partial = resp.status() == StatusCode::PARTIAL_CONTENT;
    let total = if partial || resp.status() == StatusCode::RANGE_NOT_SATISFIABLE {
        content_range(h).and_then(|(_, t)| t)
    } else {
        // reqwest reports the body length, which is what the header says as
        // long as nothing was decoded, and we never ask for encodings.
        text(header::CONTENT_LENGTH).and_then(|v| v.parse().ok())
    };
    let accepts = text(header::ACCEPT_RANGES).is_some_and(|v| v.eq_ignore_ascii_case("bytes"));
    let disposition =
        h.get(header::CONTENT_DISPOSITION).and_then(|v| naming::from_disposition(v.as_bytes()));
    Remote {
        url: resp.url().to_string(),
        name: naming::choose(disposition, suggested, resp.url().as_str(), mime.as_deref()),
        total,
        resumable: total.is_some() && (partial || accepts),
        mime,
        etag: text(header::ETAG),
        modified: text(header::LAST_MODIFIED),
        page: false,
    }
}

/// Is this a web page? Some servers call every file "text/html", and expired
/// links often answer with a bare sentence, so the first bytes decide.
pub fn is_page(mime: Option<&str>, name: &str, start: &[u8]) -> bool {
    if !mime.is_some_and(|m| m.to_ascii_lowercase().contains("html")) {
        return false;
    }
    let text = String::from_utf8_lossy(start).to_lowercase();
    if text.contains("<html") || text.contains("<!doctype html") || naming::could_be_page(name) {
        return true;
    }
    let binary = start.iter().any(|b| matches!(b, 0..=8 | 14..=26 | 28..=31)) || start.starts_with(b"%PDF");
    const TEXT: [&str; 17] =
        ["txt", "csv", "srt", "vtt", "ass", "m3u", "m3u8", "json", "xml", "svg", "md", "css", "js", "sh", "sql", "log", "rtf"];
    !binary && !TEXT.contains(&naming::extension(name).as_str())
}

/// Asks for the first few bytes to learn the name, size and resume support.
pub async fn probe(client: &Client, target: &Target, suggested: Option<&str>, timeout: Duration) -> Result<Remote> {
    let mut resp = get(client, target, Some((0, Some(512))), timeout).await?;
    if resp.status() == StatusCode::RANGE_NOT_SATISFIABLE {
        return Ok(Remote { total: Some(0), ..describe(&resp, suggested) });
    }
    let mut ranges = true;
    if !resp.status().is_success() {
        // A few servers reject any range request outright.
        ranges = false;
        drop(resp);
        resp = get(client, target, None, timeout).await?;
        if !resp.status().is_success() {
            return Err(Fault::status(resp.status().as_u16()));
        }
    }
    let mut r = describe(&resp, suggested);
    r.resumable &= ranges;
    if r.mime.as_deref().is_some_and(|m| m.contains("html")) {
        let start = tokio::time::timeout(timeout, resp.chunk()).await.ok().and_then(|c| c.ok()).flatten();
        r.page = is_page(r.mime.as_deref(), &r.name, start.as_deref().unwrap_or_default());
    }
    Ok(r)
}
