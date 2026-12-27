//! FTP in the clothes of HTTP. The answer is an ordinary response with the
//! headers a web server would send, so splitting a file, resuming it and
//! everything else works without knowing the difference.

use crate::error::{Fault, FaultCode, Result};
use crate::net::Target;
use bytes::BytesMut;
use percent_encoding::{percent_decode, percent_decode_str};
use reqwest::{Body, Response, ResponseBuilderExt, header};
use std::io;
use std::time::Duration;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::TcpStream;
use url::Url;

type Answer = (u16, String);

/// Fetches `range` of a file: the first byte, and the one to stop before.
pub async fn get(url: &Url, target: &Target, range: Option<(u64, Option<u64>)>) -> Result<Response> {
    let name = percent_decode(url.path().trim_start_matches('/').as_bytes()).collect::<Vec<u8>>();
    if name.is_empty() || name.ends_with(b"/") {
        return Err(Fault::new(FaultCode::Unsupported, "This link opens a folder, not a file"));
    }
    let host = url.host_str().unwrap_or_default().trim_matches(['[', ']']);
    let tcp = TcpStream::connect((host, url.port_or_known_default().unwrap_or(21))).await.map_err(broken)?;
    let server = tcp.peer_addr().map_err(broken)?.ip();

    let mut c = Control(BufReader::new(tcp));
    while good(c.hear().await?)?.0 < 200 {} // "120 ready in a minute"
    let (user, password) = login(url, target);
    let mut hello = c.say("USER", user.as_bytes()).await?;
    if hello.0 == 331 {
        hello = c.say("PASS", password.as_bytes()).await?;
    }
    good(hello)?;
    good(c.say("TYPE", b"I").await?)?;
    if !name.is_ascii() {
        c.say("OPTS", b"UTF8 ON").await?;
    }

    // Links start from the folder one lands in, but many people write them as
    // if they started from the top.
    let (mut path, mut total) = (name.clone(), None);
    for p in [name.clone(), [b"/", &name[..]].concat()] {
        let (code, text) = c.say("SIZE", &p).await?;
        if code == 213 {
            (path, total) = (p, text.trim().parse::<u64>().ok());
            break;
        }
    }
    let (code, text) = c.say("MDTM", &path).await?;
    let modified = (code == 213).then(|| date(&text)).flatten();

    let mut answer = http::Response::builder().url(url.clone());
    if let Some(m) = modified {
        answer = answer.header(header::LAST_MODIFIED, m);
    }
    // Parts only make sense when it is known where the file ends.
    let part = range.zip(total);
    if let Some(((from, _), total)) = part
        && from >= total
    {
        let nothing = answer.status(416).header(header::CONTENT_RANGE, format!("bytes */{total}")).body(Body::default());
        return Ok(nothing.expect("made of plain numbers").into());
    }

    let port = passive(&mut c).await?;
    let data = TcpStream::connect((server, port)).await.map_err(broken)?;
    let mut length = total;
    if let Some(((from, to), total)) = part {
        let (code, _) = c.say("REST", from.to_string().as_bytes()).await?;
        if (300..400).contains(&code) {
            let to = to.map_or(total, |t| t.clamp(from + 1, total));
            answer = answer.status(206).header(header::CONTENT_RANGE, format!("bytes {from}-{}/{total}", to - 1));
            length = Some(to - from);
        }
    }
    good(c.say("RETR", &path).await?)?;
    if let Some(n) = length {
        answer = answer.header(header::CONTENT_LENGTH, n);
    }

    // The state holds both connections, so dropping the answer closes them.
    let body = futures_util::stream::unfold(Some((data, c, length)), |state| async move {
        let (mut data, mut c, mut left) = state?;
        if left == Some(0) {
            return None;
        }
        let mut buf = BytesMut::with_capacity(64 * 1024);
        match data.read_buf(&mut buf).await {
            Ok(0) if left.is_some() => None,
            // Without a known size only the server can say that this was all.
            Ok(0) => match tokio::time::timeout(Duration::from_secs(15), c.hear()).await {
                Ok(Ok((code, _))) if code < 400 => None,
                _ => Some((Err(io::Error::other("the transfer was cut short")), None)),
            },
            Ok(n) => {
                if let Some(l) = &mut left {
                    buf.truncate((n as u64).min(*l) as usize);
                    *l -= buf.len() as u64;
                }
                Some((Ok(buf.freeze()), Some((data, c, left))))
            }
            Err(e) => Some((Err(e), None)),
        }
    });
    Ok(answer.body(Body::wrap_stream(body)).expect("made of plain numbers").into())
}

/// The connection that takes orders. The files themselves come over others.
struct Control(BufReader<TcpStream>);

impl Control {
    async fn say(&mut self, verb: &str, about: &[u8]) -> Result<Answer> {
        if about.iter().any(|b| matches!(b, b'\r' | b'\n' | 0)) {
            // Would become a second order.
            return Err(Fault::new(FaultCode::InvalidUrl, "This link is not valid"));
        }
        let gap: &[u8] = if about.is_empty() { b"" } else { b" " };
        let line = [verb.as_bytes(), gap, about, b"\r\n"].concat();
        self.0.write_all(&line).await.map_err(broken)?;
        self.hear().await
    }

    /// "213 1234", or several lines from "220-Welcome" to "220 Ready".
    async fn hear(&mut self) -> Result<Answer> {
        let mut open = None;
        for _ in 0..500 {
            let mut raw = Vec::new();
            if (&mut self.0).take(4096).read_until(b'\n', &mut raw).await.map_err(broken)? == 0 {
                return Err(Fault::new(FaultCode::Network, "The server hung up"));
            }
            let line = String::from_utf8_lossy(&raw);
            let code = line.get(..3).and_then(|c| c.parse::<u16>().ok());
            let more = raw.get(3) == Some(&b'-');
            match (open, code) {
                (None, None) => break,
                (None, Some(c)) if more => open = Some(c),
                (Some(o), Some(c)) if o != c || more => {}
                (_, Some(c)) => return Ok((c, line.get(4..).unwrap_or_default().trim().to_string())),
                (Some(_), None) => {}
            }
        }
        Err(Fault::new(FaultCode::Unsupported, "This is not an FTP server"))
    }
}

/// Asks where to fetch the data. Only the port counts: servers behind a router
/// name an address nobody else can reach.
async fn passive(c: &mut Control) -> Result<u16> {
    // "229 Entering Extended Passive Mode (|||6446|)"
    let (code, text) = c.say("EPSV", b"").await?;
    if code == 229
        && let Some(port) = text.split('|').nth(3).and_then(|p| p.parse().ok())
    {
        return Ok(port);
    }
    // "227 Entering Passive Mode (192,168,1,2,25,46)"
    let (_, text) = good(c.say("PASV", b"").await?)?;
    let n: Vec<u16> = text.split(|c: char| !c.is_ascii_digit()).filter_map(|n| n.parse().ok()).collect();
    match n[..] {
        [.., _, _, _, _, high @ 0..=255, low @ 0..=255] => Ok(high * 256 + low),
        _ => Err(Fault::new(FaultCode::Server, "The server did not say where to fetch the file")),
    }
}

fn login(url: &Url, target: &Target) -> (String, String) {
    let plain = |s: &str| percent_decode_str(s).decode_utf8_lossy().into_owned();
    match &target.auth {
        _ if !url.username().is_empty() => (plain(url.username()), plain(url.password().unwrap_or_default())),
        Some(a) => (a.user.clone(), a.password.clone()),
        None => ("anonymous".into(), "anonymous@".into()),
    }
}

/// "20261226153000" as web servers write it.
fn date(s: &str) -> Option<String> {
    let t = chrono::NaiveDateTime::parse_from_str(s.trim().get(..14)?, "%Y%m%d%H%M%S").ok()?;
    Some(t.format("%a, %d %b %Y %H:%M:%S GMT").to_string())
}

fn good(a: Answer) -> Result<Answer> {
    let (code, text) = &a;
    if *code < 400 {
        return Ok(a);
    }
    let text = text.to_ascii_lowercase();
    let full = ["too many", "maximum", "limit", "busy", "try again"].iter().any(|w| text.contains(w));
    // The engine knows what to do about each of these.
    Err(Fault::status(match code {
        421 | 450 => 503,
        530 | 532 if full => 503,
        530 | 532 => 401,
        550 | 553 => 404,
        _ => 500,
    }))
}

fn broken(e: io::Error) -> Fault {
    Fault::new(FaultCode::Network, format!("Connection problem: {e}"))
}
