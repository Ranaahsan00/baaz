//! What the screens can ask for. Everything here is a thin wrapper; the work
//! happens in the engine.

use crate::state::{Shell, ShellExt};
use baaz_engine::archive::Entry;
use baaz_engine::grabber::{Found, GrabQuery};
use baaz_engine::media::{MediaInfo, MediaQuery};
use baaz_engine::net::Target;
use baaz_engine::stats::StatsView;
use baaz_engine::*;
use serde_json::{Value, json};
use std::path::PathBuf;
use tauri::{AppHandle, State};
use tauri_plugin_fs::{FilePath, FsExt};

type S<'a> = State<'a, Shell>;

#[tauri::command]
pub async fn snapshot(app: AppHandle, window: tauri::WebviewWindow, s: S<'_>) -> Result<Value> {
    if window.label() == "main" {
        // The window listens before it asks for this, so nothing gets lost.
        s.screen_ready().into_iter().for_each(|e| app.tell(e));
    }
    #[cfg(desktop)]
    let link = s.link.view();
    #[cfg(mobile)]
    let link = json!({ "port": 0, "browsers": [] });
    Ok(json!({
        "downloads": s.engine.list(),
        "queues": s.engine.queues(),
        "settings": s.engine.settings(),
        "tools": s.engine.tools(),
        "platform": { "os": std::env::consts::OS, "mobile": cfg!(mobile), "version": env!("CARGO_PKG_VERSION") },
        "links": { "repo": crate::REPO, "site": crate::SITE },
        "link": link,
    }))
}

// ------------------------------------------------------------ new downloads

#[tauri::command]
pub async fn add(s: S<'_>, mut list: Vec<NewDownload>) -> Result<Vec<String>> {
    list.iter_mut().for_each(|d| s.complete(d));
    if list.len() == 1 {
        return Ok(vec![s.engine.add(list.remove(0))?.id]);
    }
    Ok(s.engine.add_all(list).into_iter().map(|d| d.id).collect())
}

#[tauri::command]
pub async fn probe(s: S<'_>, url: String, auth: Option<Auth>) -> Result<Probe> {
    let stop = s.new_lookup();
    let target = Target { headers: s.headers_for(&url), url, auth };
    tokio::select! {
        r = s.engine.probe(target, None) => r,
        _ = stop.cancelled() => Err(Fault::cancelled()),
    }
}

#[tauri::command]
pub async fn media(s: S<'_>, url: String, playlist: bool) -> Result<MediaInfo> {
    let stop = s.new_lookup();
    s.engine.media(&MediaQuery { headers: s.headers_for(&url), url, playlist }, &stop).await
}

#[tauri::command]
pub async fn cancel_lookup(s: S<'_>) -> Result<()> {
    s.cancel_lookup();
    Ok(())
}

#[tauri::command]
pub async fn grab(app: AppHandle, s: S<'_>, query: GrabQuery) -> Result<Vec<Found>> {
    let stop = s.new_lookup();
    s.engine
        .grab(&query, &stop, |p| app.tell(json!({ "type": "grab", "pages": p.pages, "files": p.files })))
        .await
}

#[tauri::command]
pub async fn peek(s: S<'_>, url: String) -> Result<Vec<Entry>> {
    s.engine.peek(Target { headers: s.headers_for(&url), url, auth: None }).await
}

#[tauri::command]
pub async fn expand(text: String) -> Result<Vec<String>> {
    baaz_engine::batch::expand_lines(&text).map_err(Fault::other)
}

#[tauri::command]
pub async fn read_list(s: S<'_>, text: String) -> Result<Vec<NewDownload>> {
    let mut list = baaz_engine::importers::read(&text);
    s.remember(&list);
    list.iter_mut().for_each(|d| d.headers.clear());
    Ok(list)
}

#[tauri::command]
pub async fn export_list(s: S<'_>) -> Result<String> {
    serde_json::to_string_pretty(&s.engine.export()).map_err(|e| Fault::other(e.to_string()))
}

// ----------------------------------------------------------------- the list

#[tauri::command]
pub async fn start(s: S<'_>, ids: Vec<String>, force: bool) -> Result<()> {
    s.engine.start(&ids, force);
    Ok(())
}

#[tauri::command]
pub async fn pause(s: S<'_>, ids: Vec<String>) -> Result<()> {
    s.engine.pause(&ids);
    Ok(())
}

#[tauri::command]
pub async fn pause_all(s: S<'_>) -> Result<()> {
    s.engine.pause_all();
    Ok(())
}

#[tauri::command]
pub async fn resume_all(s: S<'_>) -> Result<()> {
    s.engine.resume_all();
    Ok(())
}

#[tauri::command]
pub async fn remove(s: S<'_>, ids: Vec<String>, delete_files: bool) -> Result<()> {
    let finished = s.engine.remove(&ids).await;
    if !delete_files {
        return Ok(());
    }
    tokio::task::spawn_blocking(move || {
        let mut problem = None;
        for path in finished.into_iter().filter(|p| p.exists()) {
            #[cfg(desktop)]
            let result = trash::delete(&path).map_err(|e| e.to_string());
            #[cfg(mobile)]
            let result = std::fs::remove_file(&path).map_err(|e| e.to_string());
            problem = result.err().or(problem);
        }
        problem.map_or(Ok(()), |e| Err(Fault::new(FaultCode::Disk, format!("Could not delete the file: {e}"))))
    })
    .await
    .map_err(|e| Fault::other(e.to_string()))?
}

#[tauri::command]
pub async fn restart(s: S<'_>, id: String) -> Result<()> {
    s.engine.restart(&id).await;
    Ok(())
}

#[tauri::command]
pub async fn relink(s: S<'_>, id: String, url: String) -> Result<()> {
    let headers = s.headers_for(&url);
    s.engine.relink(&id, &url, headers).await
}

#[tauri::command]
pub async fn edit(s: S<'_>, id: String, edit: Edit) -> Result<()> {
    s.engine.edit(&id, edit)
}

#[tauri::command]
pub async fn reorder(s: S<'_>, ids: Vec<String>, before: Option<String>) -> Result<()> {
    s.engine.reorder(&ids, before.as_deref());
    Ok(())
}

#[tauri::command]
pub async fn missing(s: S<'_>) -> Result<Vec<String>> {
    Ok(s.engine.missing().await)
}

#[tauri::command]
pub async fn checksum(s: S<'_>, id: String, algo: String) -> Result<String> {
    s.engine.checksum(&id, &algo).await
}

// -------------------------------------------------------------------- files

fn finished(s: &Shell, id: &str) -> Result<PathBuf> {
    let d = s.engine.get(id).ok_or_else(|| Fault::other("This download is no longer in the list"))?;
    let path = PathBuf::from(d.path);
    if path.exists() { Ok(path) } else { Err(Fault::new(FaultCode::NotFoundLocally, "The file was moved or deleted")) }
}

#[tauri::command]
pub async fn open_file(app: AppHandle, s: S<'_>, id: String) -> Result<()> {
    let path = finished(&s, &id)?;
    #[cfg(desktop)]
    return crate::desktop::open(&app, &path.to_string_lossy());
    #[cfg(mobile)]
    return crate::mobile::file(&app, "openFile", &path, s.engine.get(&id).and_then(|d| d.mime));
}

#[tauri::command]
pub async fn open_folder(app: AppHandle, s: S<'_>, id: String) -> Result<()> {
    #[cfg(desktop)]
    if let Ok(path) = finished(&s, &id) {
        use tauri_plugin_opener::OpenerExt;
        return app.opener().reveal_item_in_dir(path).map_err(|e| Fault::other(e.to_string()));
    }
    // Phones cannot point at a file, and one that is not finished or gone has
    // nothing to point at: show the folder where it belongs.
    let dir = s.engine.get(&id).map(|d| d.dir).unwrap_or_else(|| s.engine.settings().download_dir);
    std::fs::create_dir_all(&dir)?;
    #[cfg(desktop)]
    return crate::desktop::open(&app, &dir);
    #[cfg(mobile)]
    return crate::mobile::run(&app, "openDownloads", json!({ "folder": dir }));
}

#[tauri::command]
#[cfg_attr(desktop, allow(unused_variables))]
pub async fn share_file(app: AppHandle, s: S<'_>, id: String) -> Result<()> {
    #[cfg(desktop)]
    return Err(Fault::new(FaultCode::Unsupported, "Sharing works on phones only"));
    #[cfg(mobile)]
    return crate::mobile::file(&app, "shareFile", &finished(&s, &id)?, s.engine.get(&id).and_then(|d| d.mime));
}

#[tauri::command]
pub async fn open_url(app: AppHandle, url: String) -> Result<()> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err(Fault::new(FaultCode::InvalidUrl, "This link is not valid"));
    }
    #[cfg(desktop)]
    return crate::desktop::open(&app, &url);
    #[cfg(mobile)]
    return crate::mobile::run(&app, "openUrl", json!({ "url": url }));
}

/// `path` comes from the system's own file window; on Android it is a content
/// address rather than a path, which the fs plugin understands.
fn picked(path: &str) -> FilePath {
    path.parse().unwrap_or_else(|_| FilePath::Path(PathBuf::from(path)))
}

#[tauri::command]
pub async fn read_text_file(app: AppHandle, path: String) -> Result<String> {
    let bytes = app.fs().read(picked(&path))?;
    // IDM saves its lists in the computer's own code page.
    Ok(String::from_utf8(bytes).unwrap_or_else(|e| e.into_bytes().iter().map(|b| *b as char).collect()))
}

#[tauri::command]
pub async fn write_text_file(app: AppHandle, path: String, contents: String) -> Result<()> {
    use std::io::Write;
    let mut how = tauri_plugin_fs::OpenOptions::new();
    how.write(true).create(true).truncate(true);
    app.fs().open(picked(&path), how)?.write_all(contents.as_bytes())?;
    Ok(())
}

// ------------------------------------------------------ queues and settings

#[tauri::command]
pub async fn save_queue(s: S<'_>, queue: Queue) -> Result<()> {
    s.engine.save_queue(queue);
    Ok(())
}

#[tauri::command]
pub async fn delete_queue(s: S<'_>, id: String) -> Result<()> {
    s.engine.delete_queue(&id);
    Ok(())
}

#[tauri::command]
pub async fn run_queue(s: S<'_>, id: String, on: bool) -> Result<()> {
    s.engine.run_queue(&id, on);
    Ok(())
}

#[tauri::command]
pub async fn save_settings(s: S<'_>, settings: Settings) -> Result<()> {
    s.engine.save_settings(settings)
}

#[tauri::command]
pub async fn save_login(s: S<'_>, host: String, user: String, password: String) -> Result<()> {
    let host = host.trim().trim_start_matches("https://").trim_start_matches("http://").trim_end_matches('/').to_ascii_lowercase();
    crate::logins::save(&s, &host, &password).await?;
    let mut settings = s.engine.settings();
    settings.logins.retain(|l| l.host != host);
    settings.logins.push(Login { host, user });
    s.engine.save_settings(settings)
}

#[tauri::command]
pub async fn remove_login(s: S<'_>, host: String) -> Result<()> {
    crate::logins::remove(&s, &host).await?;
    let mut settings = s.engine.settings();
    settings.logins.retain(|l| l.host != host);
    s.engine.save_settings(settings)
}

#[tauri::command]
pub async fn stats(s: S<'_>, days: i64) -> Result<StatsView> {
    Ok(s.engine.stats(days))
}

#[tauri::command]
pub async fn install_tools(s: S<'_>) -> Result<()> {
    s.engine.install_tools().await
}

// ------------------------------------------------- browser, power, updates

#[tauri::command]
#[cfg_attr(mobile, allow(unused_variables))]
pub async fn answer_pair(app: AppHandle, s: S<'_>, id: String, allow: bool) -> Result<()> {
    #[cfg(desktop)]
    s.link.answer(&app, &id, allow);
    Ok(())
}

#[tauri::command]
#[cfg_attr(mobile, allow(unused_variables))]
pub async fn unpair(app: AppHandle, s: S<'_>, id: String) -> Result<()> {
    #[cfg(desktop)]
    s.link.forget(&app, &id);
    Ok(())
}

/// Puts the browser extension in a folder the browser can load it from.
#[tauri::command]
#[cfg_attr(mobile, allow(unused_variables))]
pub async fn save_extension(app: AppHandle) -> Result<Option<String>> {
    #[cfg(desktop)]
    return crate::desktop::save_extension(&app, true).map(|p| Some(p.to_string_lossy().into_owned()));
    #[cfg(mobile)]
    Ok(None)
}

#[tauri::command]
#[cfg_attr(mobile, allow(unused_variables))]
pub async fn power(app: AppHandle, s: S<'_>, action: String) -> Result<()> {
    s.power.lock().cancel();
    #[cfg(desktop)]
    match action.as_str() {
        "quit" => crate::desktop::act(&app, WhenDone::Quit),
        "sleep" => crate::desktop::act(&app, WhenDone::Sleep),
        "shutdown" => crate::desktop::act(&app, WhenDone::Shutdown),
        _ => {}
    }
    Ok(())
}

/// Newest release on GitHub, if it is newer than this one.
#[tauri::command]
pub async fn check_update(s: S<'_>) -> Result<Option<Value>> {
    if crate::REPO.is_empty() {
        return Err(Fault::new(FaultCode::Unsupported, "This copy was built at home, so it has no releases to look at"));
    }
    let client = baaz_engine::net::client(&s.engine.settings())?;
    let url = format!("https://api.github.com/repos/{}/releases/latest", crate::REPO);
    let r = client.get(url).header("User-Agent", "Baaz").send().await?;
    if r.status().as_u16() == 404 {
        return Ok(None); // nothing published yet
    }
    if !r.status().is_success() {
        return Err(Fault::status(r.status().as_u16()));
    }
    let v: Value = r.json().await?;
    let tag = v["tag_name"].as_str().unwrap_or("").trim_start_matches('v').to_string();
    let numbers = |x: &str| x.split('.').map(|n| n.parse::<u32>().unwrap_or(0)).collect::<Vec<_>>();
    let newer = numbers(&tag) > numbers(env!("CARGO_PKG_VERSION"));
    Ok(newer.then(|| json!({ "version": tag, "url": v["html_url"] })))
}

#[tauri::command]
pub async fn prompt_get(s: S<'_>, id: String) -> Result<Value> {
    let prompts = s.prompts.lock();
    let g = prompts.get(&id).ok_or_else(|| Fault::other("This download is no longer waiting"))?;
    let download = NewDownload { headers: vec![], auth: None, ..g.download.clone() };
    Ok(json!({ "download": download, "probe": g.probe }))
}

#[tauri::command]
pub async fn prompt_answer(window: tauri::WebviewWindow, s: S<'_>, id: String, download: Option<NewDownload>) -> Result<()> {
    let given = s.prompts.lock().remove(&id);
    if let (Some(mut d), Some(g)) = (download, given) {
        if d.url == g.download.url {
            d.headers = g.download.headers;
        }
        s.engine.add(d)?;
    }
    #[cfg(desktop)]
    let _ = window.destroy();
    #[cfg(mobile)]
    let _ = window;
    Ok(())
}

#[tauri::command]
pub async fn show_main(app: AppHandle) -> Result<()> {
    #[cfg(desktop)]
    crate::desktop::show_main(&app);
    #[cfg(mobile)]
    let _ = app;
    Ok(())
}

/// The back button on the first screen: step aside, but keep downloading.
#[tauri::command]
pub async fn leave(app: AppHandle) -> Result<()> {
    #[cfg(mobile)]
    return crate::mobile::run(&app, "leave", json!({}));
    #[cfg(desktop)]
    {
        let _ = app;
        Ok(())
    }
}
