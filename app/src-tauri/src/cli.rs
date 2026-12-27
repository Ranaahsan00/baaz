//! Command line. Understands the switches people already use in scripts with
//! IDM (`/d URL /p folder /f name /n /a /s /q`), with `-` or `--` as well:
//!
//! ```text
//! baaz [-d] URL [-p FOLDER] [-f NAME] [-n] [-a]
//!   -d, --url URL       the link to download
//!   -p, --dir FOLDER    where to save it
//!   -f, --name NAME     what to call it
//!   -n, --silent        start without asking
//!   -a, --later         add to the list without starting
//!   -s, --start-queue   start the main queue
//!   -q, --quit          close Baaz
//!       --hidden        stay in the background
//! ```

use baaz_engine::NewDownload;

#[derive(Debug, Default, PartialEq)]
pub struct Ask {
    pub urls: Vec<String>,
    pub dir: Option<String>,
    pub name: Option<String>,
    pub silent: bool,
    pub later: bool,
    pub start_queue: bool,
    pub quit: bool,
    pub hidden: bool,
}

pub fn parse<I: IntoIterator<Item = String>>(args: I) -> Ask {
    let mut ask = Ask::default();
    let mut args = args.into_iter().peekable();
    while let Some(a) = args.next() {
        // "/d" is a switch, "/home/me" is not.
        let switch = match a.as_str() {
            s if s.starts_with("--") => &s[2..],
            s if s.len() == 2 && (s.starts_with('-') || s.starts_with('/')) => &s[1..],
            _ => {
                if let Some(url) = link(&a) {
                    ask.urls.push(url);
                }
                continue;
            }
        };
        match switch {
            "d" | "url" => ask.urls.extend(args.next().as_deref().and_then(link)),
            "p" | "dir" => ask.dir = args.next(),
            "f" | "name" => ask.name = args.next(),
            "n" | "silent" => ask.silent = true,
            "a" | "later" => ask.later = true,
            "s" | "start-queue" => ask.start_queue = true,
            "q" | "quit" => ask.quit = true,
            "hidden" => ask.hidden = true,
            _ => {}
        }
    }
    ask
}

/// A web link as it is, or the one inside `baaz://add?url=…`.
fn link(s: &str) -> Option<String> {
    let web = |s: &str| ["http://", "https://", "ftp://"].iter().any(|p| s.starts_with(p));
    if web(s) {
        return Some(s.into());
    }
    let u = url::Url::parse(s).ok().filter(|u| u.scheme() == "baaz")?;
    let inner = u.query_pairs().find(|(k, _)| k == "url")?.1.into_owned();
    web(&inner).then_some(inner)
}

impl Ask {
    pub fn downloads(&self) -> Vec<NewDownload> {
        self.urls
            .iter()
            .map(|url| NewDownload {
                url: url.clone(),
                dir: self.dir.clone(),
                name: self.name.clone().filter(|_| self.urls.len() == 1),
                paused: self.later,
                ..Default::default()
            })
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn p(line: &str) -> Ask {
        parse(line.split_whitespace().map(String::from))
    }

    #[test]
    fn understands_idm_switches_and_plain_links() {
        let a = p("/d https://a.com/x.zip /p D:\\Stuff /f y.zip /n");
        assert_eq!(a.urls, ["https://a.com/x.zip"]);
        assert_eq!((a.dir.as_deref(), a.name.as_deref(), a.silent), (Some("D:\\Stuff"), Some("y.zip"), true));
        assert_eq!(p("https://a.com/1 https://a.com/2").urls.len(), 2);
        assert!(p("-q").quit && p("--start-queue").start_queue && p("--hidden").hidden);
        assert_eq!(p("/home/me/file.txt"), Ask::default());
    }

    #[test]
    fn deep_links_only_carry_web_links() {
        assert_eq!(p("baaz://add?url=https%3A%2F%2Fa.com%2Fx%3Fy%3D1").urls, ["https://a.com/x?y=1"]);
        assert!(p("baaz://add?url=file%3A%2F%2F%2Fetc%2Fpasswd").urls.is_empty());
        assert!(p("baaz://open").urls.is_empty());
    }
}
