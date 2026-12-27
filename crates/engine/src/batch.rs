use regex::Regex;
use std::sync::LazyLock;

pub const MAX_BATCH: usize = 5_000;

/// Expands `[001-120]`, `[a-f]`, `[0-100:5]` and `{small,large}` anywhere in a
/// link. Several groups multiply. IPv6 hosts such as `[::1]` are left alone.
pub fn expand(pattern: &str) -> Result<Vec<String>, String> {
    static GROUP: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"\[(\d+)-(\d+)(?::(\d+))?\]|\[([a-z])-([a-z])\]|\[([A-Z])-([A-Z])\]|\{([^{}]*,[^{}]*)\}").unwrap()
    });
    let mut out = vec![String::new()];
    let mut last = 0;
    for m in GROUP.captures_iter(pattern) {
        let whole = m.get(0).unwrap();
        let choices: Vec<String> = if let (Some(a), Some(b)) = (m.get(1), m.get(2)) {
            let (from, to) = (parse(a.as_str())?, parse(b.as_str())?);
            let step = m.get(3).map_or(Ok(1), |s| parse(s.as_str()))?.max(1);
            // Leading zeros in either bound mean the numbers are padded.
            let padded = a.as_str().len() > 1 && a.as_str().starts_with('0');
            let width = if padded { a.as_str().len() } else { 0 };
            let (lo, hi) = (from.min(to), from.max(to));
            if (hi - lo) / step >= MAX_BATCH as u64 {
                return Err(format!("That makes more than {MAX_BATCH} links"));
            }
            let mut v: Vec<_> =
                (lo..=hi).step_by(step as usize).map(|n| format!("{n:0width$}")).collect();
            if from > to {
                v.reverse();
            }
            v
        } else if let Some(list) = m.get(8) {
            list.as_str().split(',').map(|s| s.trim().to_string()).collect()
        } else {
            let (a, b) = if m.get(4).is_some() { (4, 5) } else { (6, 7) };
            let (a, b) = (m[a].as_bytes()[0], m[b].as_bytes()[0]);
            let mut v: Vec<_> = (a.min(b)..=a.max(b)).map(|c| (c as char).to_string()).collect();
            if a > b {
                v.reverse();
            }
            v
        };
        if out.len() * choices.len() > MAX_BATCH {
            return Err(format!("That makes more than {MAX_BATCH} links"));
        }
        let literal = &pattern[last..whole.start()];
        out = out
            .iter()
            .flat_map(|p| choices.iter().map(move |c| format!("{p}{literal}{c}")))
            .collect();
        last = whole.end();
    }
    for s in &mut out {
        s.push_str(&pattern[last..]);
    }
    Ok(out)
}

/// The same for several lines, each with its own link or pattern.
pub fn expand_lines(text: &str) -> Result<Vec<String>, String> {
    let mut out = Vec::new();
    for line in text.lines().map(str::trim).filter(|l| !l.is_empty()) {
        out.extend(expand(line)?);
        if out.len() > MAX_BATCH {
            return Err(format!("That makes more than {MAX_BATCH} links"));
        }
    }
    Ok(out)
}

fn parse(s: &str) -> Result<u64, String> {
    s.parse().map_err(|_| "That number is too large".to_string())
}

/// Pulls every link out of free text, in order, without repeats.
pub fn links_in_text(text: &str) -> Vec<String> {
    static LINK: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r#"(?i)\b(?:https?|ftp)://[^\s<>"'`|\\^{}]+"#).unwrap());
    let mut seen = std::collections::HashSet::new();
    LINK.find_iter(text)
        .map(|m| {
            let mut s = m.as_str().trim_end_matches(['.', ',', ';', '!', '?', '،', '۔']);
            // Drop a closing bracket only when it was not opened in the link.
            while s.ends_with(')') && s.matches(')').count() > s.matches('(').count() {
                s = &s[..s.len() - 1];
            }
            s.to_string()
        })
        .filter(|s| seen.insert(s.clone()))
        .take(MAX_BATCH)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn expands_numbers_letters_and_lists() {
        assert_eq!(expand("http://x/i[08-11].jpg").unwrap(), ["http://x/i08.jpg", "http://x/i09.jpg", "http://x/i10.jpg", "http://x/i11.jpg"]);
        assert_eq!(expand("[a-c]").unwrap(), ["a", "b", "c"]);
        assert_eq!(expand("[3-1]").unwrap(), ["3", "2", "1"]);
        assert_eq!(expand("[0-10:5]").unwrap(), ["0", "5", "10"]);
        assert_eq!(expand("{s,l}/[1-2]").unwrap(), ["s/1", "s/2", "l/1", "l/2"]);
        assert_eq!(expand("http://[::1]/a").unwrap(), ["http://[::1]/a"]);
        assert!(expand("[1-9999999]").is_err());
        assert_eq!(expand_lines(" http://x/a \n\nhttp://x/[1-2]\r\n").unwrap(), ["http://x/a", "http://x/1", "http://x/2"]);
    }

    #[test]
    fn finds_links() {
        let t = "dekho https://a.com/x.zip, aur (https://b.com/y_(1).pdf) phir https://a.com/x.zip, ftp://c.org/z.iso.";
        assert_eq!(links_in_text(t), ["https://a.com/x.zip", "https://b.com/y_(1).pdf", "ftp://c.org/z.iso"]);
    }
}
