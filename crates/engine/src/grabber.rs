//! Site grabber: walks pages from a starting link and lists the files on them.

use crate::error::{Fault, Result};
use crate::model::Header;
use crate::naming;
use crate::net::{self, Target};
use regex::Regex;
use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::LazyLock;
use std::time::Duration;
use tokio::task::JoinSet;
use tokio_util::sync::CancellationToken;
use url::Url;

const MAX_PAGE_BYTES: usize = 5 * 1024 * 1024;
const AT_ONCE: usize = 5;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct GrabQuery {
    pub url: String,
    /// 0 looks at the one page only.
    pub depth: u8,
    pub same_site: bool,
    /// File types to collect; empty means every known file type.
    pub exts: Vec<String>,
    /// Only links containing one of these words.
    pub include: Vec<String>,
    pub exclude: Vec<String>,
    pub max_pages: usize,
    pub headers: Vec<Header>,
}

impl Default for GrabQuery {
    fn default() -> Self {
        Self {
            url: String::new(),
            depth: 0,
            same_site: true,
            exts: vec![],
            include: vec![],
            exclude: vec![],
            max_pages: 100,
            headers: vec![],
        }
    }
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Found {
    pub url: String,
    pub name: String,
    pub page: String,
}

#[derive(Clone, Copy, Debug, Serialize)]
pub struct GrabProgress {
    pub pages: usize,
    pub files: usize,
}

pub async fn crawl(
    client: &Client,
    q: &GrabQuery,
    cancel: &CancellationToken,
    known_exts: &HashSet<String>,
    on_progress: impl Fn(GrabProgress),
) -> Result<Vec<Found>> {
    let start = Url::parse(q.url.trim()).map_err(|_| Fault::new(crate::error::FaultCode::InvalidUrl, "This link is not valid"))?;
    let home = start.host_str().unwrap_or("").trim_start_matches("www.").to_string();
    let wanted: HashSet<String> = q.exts.iter().map(|e| e.trim_start_matches('.').to_ascii_lowercase()).collect();
    let wanted = if wanted.is_empty() { known_exts.clone() } else { wanted };

    let mut found: Vec<Found> = vec![];
    let mut seen_files = HashSet::new();
    let mut seen_pages = HashSet::from([page_key(&start)]);
    let mut waiting = std::collections::VecDeque::from([(start, 0u8)]);
    let mut running: JoinSet<(Url, u8, Result<Option<String>>)> = JoinSet::new();
    let (mut pages, mut first_error) = (0, None);

    loop {
        while running.len() < AT_ONCE && pages + running.len() < q.max_pages.clamp(1, 2000) {
            let Some((url, depth)) = waiting.pop_front() else { break };
            let (client, headers) = (client.clone(), q.headers.clone());
            running.spawn(async move {
                let html = page(&client, &url, headers).await;
                (url, depth, html)
            });
        }
        let next = tokio::select! {
            n = running.join_next() => n,
            // What was found so far is still useful when the user stops early.
            _ = cancel.cancelled() => return Ok(found),
        };
        let Some(Ok((page_url, depth, html))) = next else { break };
        pages += 1;
        match html {
            Ok(Some(html)) => {
                for link in links(&html, &page_url) {
                    let text = link.as_str().to_ascii_lowercase();
                    let hit = |words: &[String]| words.iter().any(|w| !w.trim().is_empty() && text.contains(&w.trim().to_ascii_lowercase()));
                    if hit(&q.exclude) {
                        continue;
                    }
                    let name = naming::from_url(link.as_str()).unwrap_or_default();
                    let ext = naming::extension(&name);
                    if wanted.contains(&ext) {
                        let allowed = q.include.iter().all(|w| w.trim().is_empty()) || hit(&q.include);
                        if allowed && seen_files.insert(link.to_string()) && found.len() < 5000 {
                            found.push(Found { url: link.into(), name, page: page_url.to_string() });
                        }
                        continue;
                    }
                    let page_like = ext.is_empty() || matches!(ext.as_str(), "html" | "htm" | "php" | "asp" | "aspx" | "jsp");
                    let host = link.host_str().unwrap_or("").trim_start_matches("www.");
                    let near = !q.same_site || host == home || host.ends_with(&format!(".{home}"));
                    if depth < q.depth && page_like && near && seen_pages.insert(page_key(&link)) {
                        waiting.push_back((link, depth + 1));
                    }
                }
            }
            Ok(None) => {}
            Err(e) => {
                first_error.get_or_insert(e);
            }
        }
        on_progress(GrabProgress { pages, files: found.len() });
    }
    match first_error {
        Some(e) if found.is_empty() && pages <= 1 => Err(e),
        _ => Ok(found),
    }
}

fn page_key(u: &Url) -> String {
    let mut u = u.clone();
    u.set_fragment(None);
    u.to_string()
}

async fn page(client: &Client, url: &Url, headers: Vec<Header>) -> Result<Option<String>> {
    let target = Target { url: url.to_string(), headers, auth: None };
    let mut r = net::get(client, &target, None, Duration::from_secs(20)).await?;
    if !r.status().is_success() {
        return Err(Fault::status(r.status().as_u16()));
    }
    let html = r
        .headers()
        .get("content-type")
        .and_then(|v| v.to_str().ok())
        .is_none_or(|v| v.contains("html") || v.contains("xml"));
    if !html {
        return Ok(None);
    }
    let mut body = Vec::new();
    while let Some(c) = tokio::time::timeout(Duration::from_secs(20), r.chunk())
        .await
        .map_err(|_| Fault::new(crate::error::FaultCode::Timeout, "The page stopped loading"))??
    {
        body.extend_from_slice(&c);
        if body.len() > MAX_PAGE_BYTES {
            break;
        }
    }
    Ok(Some(String::from_utf8_lossy(&body).into_owned()))
}

/// Every link in a page: anchors, images (with `srcset`), players, scripts.
pub fn links(html: &str, base: &Url) -> Vec<Url> {
    static ATTR: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"(?is)\s(href|src|data-src|data-original|poster|srcset|data-srcset)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))"#).unwrap()
    });
    static BASE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r#"(?is)<base\s[^>]*href\s*=\s*["']?([^"'\s>]+)"#).unwrap());
    let base = BASE
        .captures(html)
        .and_then(|c| base.join(&unescape(&c[1])).ok())
        .unwrap_or_else(|| base.clone());
    let mut out = vec![];
    for c in ATTR.captures_iter(html) {
        let raw = c.get(2).or(c.get(3)).or(c.get(4)).map_or("", |m| m.as_str());
        let raw = unescape(raw);
        if c[1].to_ascii_lowercase().ends_with("srcset") {
            // The last candidate is the largest by convention.
            let last = raw.split(", ").last().and_then(|x| x.split_whitespace().next()).unwrap_or("");
            out.extend(base.join(last).ok());
        } else if !raw.trim().is_empty() && !raw.trim_start().starts_with('#') {
            out.extend(base.join(raw.trim()).ok());
        }
    }
    out.retain(|u| matches!(u.scheme(), "http" | "https"));
    out
}

fn unescape(s: &str) -> String {
    s.replace("&amp;", "&").replace("&#38;", "&").replace("&quot;", "\"").replace("&#39;", "'")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_every_kind_of_link() {
        let base = Url::parse("https://a.com/dir/page.html").unwrap();
        let html = r##"<a href="x.zip">1</a> <A HREF='/y.pdf?a=1&amp;b=2'>2</A> <img src=pic.jpg>
            <img srcset="s.jpg 1x, l.jpg 2x"> <a href="#top">t</a> <a href="mailto:a@b.c">m</a>"##;
        let got: Vec<_> = links(html, &base).into_iter().map(String::from).collect();
        assert_eq!(got, ["https://a.com/dir/x.zip", "https://a.com/y.pdf?a=1&b=2", "https://a.com/dir/pic.jpg", "https://a.com/dir/l.jpg"]);
        let html = r#"<base href="https://cdn.com/f/"><a href="x.zip">"#;
        assert_eq!(links(html, &base).last().unwrap().as_str(), "https://cdn.com/f/x.zip");
    }
}
