use percent_encoding::percent_decode_str;
use std::path::{Path, PathBuf};
use url::Url;

const MAX_NAME_BYTES: usize = 200;

/// Turns anything a server or page suggests into a name that is safe on
/// Windows, macOS, Linux and Android. Never returns an empty string and never
/// lets a name escape its folder.
pub fn sanitize(raw: &str) -> String {
    let mut s: String = raw
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            // Direction overrides can make "gpj.exe" read as "exe.jpg".
            '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}' | '\u{200E}' | '\u{200F}' => '_',
            c if c.is_control() => ' ',
            c => c,
        })
        .collect();
    s = s.split_whitespace().collect::<Vec<_>>().join(" ");
    s = s.trim_matches(|c| c == '.' || c == ' ').to_string();

    let stem = s.split('.').next().unwrap_or("").to_ascii_uppercase();
    let reserved = matches!(stem.as_str(), "CON" | "PRN" | "AUX" | "NUL")
        || (stem.len() == 4
            && (stem.starts_with("COM") || stem.starts_with("LPT"))
            && stem.ends_with(|c: char| c.is_ascii_digit()));
    if reserved {
        s.insert(0, '_');
    }
    if s.is_empty() {
        return "download".into();
    }
    shorten(&s, MAX_NAME_BYTES)
}

fn shorten(name: &str, max: usize) -> String {
    if name.len() <= max {
        return name.to_string();
    }
    let (stem, ext) = split_ext(name);
    let keep = max.saturating_sub(ext.len() + 1);
    let mut end = keep.min(stem.len());
    while !stem.is_char_boundary(end) {
        end -= 1;
    }
    let stem = stem[..end].trim_end();
    if ext.is_empty() { stem.to_string() } else { format!("{stem}.{ext}") }
}

/// Splits off the extension, treating `.tar.gz` and friends as one piece.
pub fn split_ext(name: &str) -> (&str, &str) {
    let lower = name.to_ascii_lowercase();
    for double in ["tar.gz", "tar.xz", "tar.bz2", "tar.zst"] {
        if lower.len() > double.len() + 1 && lower.ends_with(&format!(".{double}")) {
            let at = name.len() - double.len();
            return (&name[..at - 1], &name[at..]);
        }
    }
    match name.rfind('.') {
        Some(i) if i > 0 && name.len() - i <= 12 && !name[i + 1..].contains(' ') => {
            (&name[..i], &name[i + 1..])
        }
        _ => (name, ""),
    }
}

pub fn extension(name: &str) -> String {
    let (_, ext) = split_ext(name);
    ext.rsplit('.').next().unwrap_or("").to_ascii_lowercase()
}

/// Names under which a web page would be no surprise.
pub fn could_be_page(name: &str) -> bool {
    matches!(extension(name).as_str(), "" | "html" | "htm" | "xhtml" | "shtml" | "mhtml" | "php" | "asp" | "aspx" | "jsp" | "cgi")
}

/// Reads a `Content-Disposition` header, preferring the RFC 5987 form.
pub fn from_disposition(value: &[u8]) -> Option<String> {
    // Many servers send raw UTF-8 here; others send Latin-1.
    let text = match std::str::from_utf8(value) {
        Ok(s) => s.to_string(),
        Err(_) => value.iter().map(|&b| b as char).collect(),
    };
    let mut plain = None;
    for piece in split_params(&text) {
        let Some((key, val)) = piece.split_once('=') else { continue };
        let val = val.trim().trim_matches('"').replace("\\\"", "\"");
        match key.trim().to_ascii_lowercase().as_str() {
            "filename*" => {
                let mut it = val.splitn(3, '\'');
                let (charset, _lang, enc) = (it.next()?, it.next(), it.next());
                let enc = enc.unwrap_or(charset);
                let bytes: Vec<u8> = percent_decode_str(enc).collect();
                let name = String::from_utf8(bytes.clone())
                    .unwrap_or_else(|_| bytes.iter().map(|&b| b as char).collect());
                if !name.trim().is_empty() {
                    return Some(sanitize(&name));
                }
            }
            "filename" if !val.trim().is_empty() => {
                let decoded = if val.contains('%') {
                    percent_decode_str(&val).decode_utf8().map(|c| c.into_owned()).unwrap_or(val)
                } else {
                    val
                };
                plain = Some(sanitize(&decoded));
            }
            _ => {}
        }
    }
    plain
}

fn split_params(s: &str) -> Vec<String> {
    let (mut out, mut cur, mut quoted, mut escaped) = (vec![], String::new(), false, false);
    for c in s.chars() {
        match c {
            _ if escaped => {
                cur.push(c);
                escaped = false;
            }
            '\\' if quoted => {
                cur.push(c);
                escaped = true;
            }
            '"' => {
                quoted = !quoted;
                cur.push(c);
            }
            ';' if !quoted => out.push(std::mem::take(&mut cur)),
            _ => cur.push(c),
        }
    }
    out.push(cur);
    out
}

pub fn from_url(url: &str) -> Option<String> {
    let url = Url::parse(url).ok()?;
    // Some links carry the real name in the query, e.g. ?file=report.pdf
    for (k, v) in url.query_pairs() {
        let k = k.to_ascii_lowercase();
        if matches!(k.as_str(), "filename" | "file" | "name" | "download" | "title")
            && !extension(&v).is_empty()
        {
            let last = v.rsplit(['/', '\\']).next().unwrap_or("");
            return Some(sanitize(last));
        }
    }
    let last = url.path_segments()?.rfind(|s| !s.is_empty())?;
    Some(sanitize(&percent_decode_str(last).decode_utf8_lossy()))
}

/// Picks the best name from everything known about a file.
pub fn choose(disposition: Option<String>, suggested: Option<&str>, url: &str, mime: Option<&str>) -> String {
    let known = disposition
        .or_else(|| suggested.map(str::trim).filter(|s| !s.is_empty()).map(sanitize))
        .or_else(|| from_url(url));
    let from_host = known.is_none();
    let mut name = known.unwrap_or_else(|| {
        let host = Url::parse(url).ok().and_then(|u| u.host_str().map(str::to_string));
        sanitize(host.as_deref().unwrap_or("download"))
    });
    // The ".com" of a bare host name is not a file type.
    let current = if from_host { String::new() } else { extension(&name) };
    let web_page = matches!(current.as_str(), "php" | "asp" | "aspx" | "jsp" | "cgi" | "do");
    if let Some(ext) = mime.and_then(ext_for_mime) {
        if current.is_empty() {
            name = format!("{name}.{ext}");
        } else if web_page && ext != "html" {
            // download.php that really serves a zip
            name = format!("{}.{ext}", split_ext(&name).0);
        }
    }
    name
}

pub fn ext_for_mime(mime: &str) -> Option<&'static str> {
    let mime = mime.split(';').next().unwrap_or("").trim().to_ascii_lowercase();
    Some(match mime.as_str() {
        "" | "application/octet-stream" | "binary/octet-stream" | "application/x-download"
        | "application/force-download" => return None,
        "video/mp4" => "mp4",
        "video/webm" => "webm",
        "video/x-matroska" => "mkv",
        "video/quicktime" => "mov",
        "video/mp2t" => "ts",
        "audio/mpeg" | "audio/mp3" => "mp3",
        "audio/mp4" | "audio/x-m4a" => "m4a",
        "audio/ogg" => "ogg",
        "audio/wav" | "audio/x-wav" => "wav",
        "audio/webm" => "weba",
        "image/jpeg" => "jpg",
        "image/png" => "png",
        "image/webp" => "webp",
        "image/gif" => "gif",
        "image/svg+xml" => "svg",
        "application/pdf" => "pdf",
        "application/zip" | "application/x-zip-compressed" => "zip",
        "application/x-rar-compressed" | "application/vnd.rar" => "rar",
        "application/x-7z-compressed" => "7z",
        "application/gzip" | "application/x-gzip" => "gz",
        "application/vnd.android.package-archive" => "apk",
        "application/x-msdownload" | "application/x-dosexec" => "exe",
        "application/x-apple-diskimage" => "dmg",
        "application/json" => "json",
        "text/plain" => "txt",
        "text/csv" => "csv",
        "text/html" | "application/xhtml+xml" => "html",
        "application/msword" => "doc",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document" => "docx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" => "xlsx",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation" => "pptx",
        "application/epub+zip" => "epub",
        other => return mime_guess::get_mime_extensions_str(other)?.first().copied(),
    })
}

/// First of `name.ext`, `name (1).ext`, … for which `taken` is false.
pub fn unique(dir: &Path, name: &str, taken: impl Fn(&Path) -> bool) -> String {
    let candidate = |n: &str| -> PathBuf { dir.join(n) };
    if !taken(&candidate(name)) {
        return name.to_string();
    }
    let (stem, ext) = split_ext(name);
    for i in 1.. {
        let next = if ext.is_empty() { format!("{stem} ({i})") } else { format!("{stem} ({i}).{ext}") };
        if !taken(&candidate(&next)) {
            return next;
        }
    }
    unreachable!()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_hostile_names() {
        assert_eq!(sanitize("../../etc/passwd"), "_.._etc_passwd");
        assert_eq!(sanitize("a<b>:c?.zip"), "a_b__c_.zip");
        assert_eq!(sanitize("CON.txt"), "_CON.txt");
        assert_eq!(sanitize("com1"), "_com1");
        assert_eq!(sanitize("  ... "), "download");
        assert_eq!(sanitize("photo\u{202E}gpj.exe"), "photo_gpj.exe");
        assert_eq!(sanitize("اردو فائل.pdf"), "اردو فائل.pdf");
        let long = sanitize(&format!("{}.tar.gz", "ا".repeat(300)));
        assert!(long.len() <= MAX_NAME_BYTES && long.ends_with(".tar.gz"));
    }

    #[test]
    fn reads_content_disposition() {
        let n = |s: &str| from_disposition(s.as_bytes());
        assert_eq!(n("attachment; filename=\"a b.zip\"").unwrap(), "a b.zip");
        assert_eq!(n("attachment; filename=\"x;y.zip\"; foo=1").unwrap(), "x;y.zip");
        assert_eq!(
            n("attachment; filename=\"fallback.txt\"; filename*=UTF-8''na%C3%AFve%20file.txt").unwrap(),
            "naïve file.txt"
        );
        assert_eq!(n("inline"), None);
        assert_eq!(from_disposition(b"attachment; filename=\"caf\xe9.txt\"").unwrap(), "café.txt");
    }

    #[test]
    fn chooses_sensible_names() {
        assert_eq!(choose(None, None, "https://x.com/a/My%20File.iso?x=1", None), "My File.iso");
        assert_eq!(choose(None, None, "https://x.com/get?file=dir/report.pdf", None), "report.pdf");
        assert_eq!(choose(None, None, "https://x.com/download.php", Some("application/zip")), "download.zip");
        assert_eq!(choose(None, None, "https://x.com/", Some("video/mp4")), "x.com.mp4");
        assert_eq!(choose(None, Some("clip"), "https://x.com/v", Some("video/mp4; charset=x")), "clip.mp4");
    }

    #[test]
    fn makes_unique_names() {
        let used = ["a.tar.gz", "a (1).tar.gz"];
        let got = unique(Path::new("d"), "a.tar.gz", |p| {
            used.contains(&p.file_name().unwrap().to_str().unwrap())
        });
        assert_eq!(got, "a (2).tar.gz");
    }
}
