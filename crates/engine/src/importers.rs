use crate::batch;
use crate::model::{Header, NewDownload, Source};

/// Reads a list exported by IDM (`.ef2`), our own JSON export, or any text
/// with links in it.
pub fn read(text: &str) -> Vec<NewDownload> {
    let text = text.trim_start_matches('\u{feff}');
    if let Ok(list) = serde_json::from_str::<Vec<NewDownload>>(text) {
        return list.into_iter().map(|d| NewDownload { source: Source::Import, ..d }).collect();
    }
    if text.trim_start().starts_with('<') && text.lines().any(|l| l.trim() == ">") {
        return ef2(text);
    }
    batch::links_in_text(text)
        .into_iter()
        .map(|url| NewDownload { url, source: Source::Import, ..Default::default() })
        .collect()
}

fn ef2(text: &str) -> Vec<NewDownload> {
    let mut out = vec![];
    let mut cur: Option<NewDownload> = None;
    for line in text.lines().map(str::trim) {
        match line {
            "<" => cur = Some(NewDownload { source: Source::Import, ..Default::default() }),
            ">" => out.extend(cur.take().filter(|d| !d.url.is_empty())),
            _ => {
                let Some(d) = &mut cur else { continue };
                if d.url.is_empty() && line.contains("://") {
                    d.url = line.into();
                } else if let Some((k, v)) = line.split_once(':') {
                    let name = match k.trim().to_ascii_lowercase().as_str() {
                        "referer" => "Referer",
                        "user-agent" => "User-Agent",
                        "cookie" => "Cookie",
                        "filename" => {
                            d.name = Some(v.trim().into());
                            continue;
                        }
                        _ => continue,
                    };
                    d.headers.push(Header { name: name.into(), value: v.trim().into() });
                }
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_idm_lists_and_plain_text() {
        let d = read("<\r\nhttps://a.com/x.zip\r\nreferer: https://a.com/\r\nUser-Agent: UA/1\r\n>\r\n<\r\nhttps://a.com/y.zip\r\n>\r\n");
        assert_eq!(d.len(), 2);
        assert_eq!((d[0].url.as_str(), d[0].headers.len()), ("https://a.com/x.zip", 2));
        assert_eq!(d[0].headers[0].value, "https://a.com/");
        assert_eq!(read("one https://a.com/1.zip\ntwo https://a.com/2.zip").len(), 2);
        assert_eq!(read(r#"[{"url":"https://a.com/3.zip","name":"three.zip"}]"#)[0].name.as_deref(), Some("three.zip"));
    }
}
