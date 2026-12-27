//! Passwords for the site logins in Settings. On computers they live in the
//! system's password store; phones keep them in the app's private folder,
//! which no other app can read.

use crate::state::Shell;
#[cfg(desktop)]
use baaz_engine::Fault;
use baaz_engine::{Login, Result, store::Store};
use std::collections::HashMap;

#[cfg(desktop)]
fn entry(host: &str) -> Result<keyring::Entry> {
    keyring::Entry::new("Baaz", host).map_err(problem)
}

#[cfg(desktop)]
fn problem(e: keyring::Error) -> Fault {
    Fault::other(format!("The system's password store refused: {e}"))
}

/// Reads every saved password once, so the engine never has to wait for it.
pub fn load(#[allow(unused)] store: &Store, logins: &[Login]) -> HashMap<String, String> {
    #[cfg(desktop)]
    return logins.iter().filter_map(|l| Some((l.host.clone(), entry(&l.host).ok()?.get_password().ok()?))).collect();
    #[cfg(mobile)]
    {
        let mut all: HashMap<String, String> = store.load("logins").unwrap_or_default();
        all.retain(|host, _| logins.iter().any(|l| l.host == *host));
        all
    }
}

pub async fn save(s: &Shell, host: &str, password: &str) -> Result<()> {
    s.logins.lock().insert(host.into(), password.into());
    #[cfg(desktop)]
    {
        let (host, password) = (host.to_string(), password.to_string());
        blocking(move || entry(&host)?.set_password(&password).map_err(problem)).await
    }
    #[cfg(mobile)]
    Ok(s.store.save("logins", &*s.logins.lock())?)
}

pub async fn remove(s: &Shell, host: &str) -> Result<()> {
    s.logins.lock().remove(host);
    #[cfg(desktop)]
    {
        let host = host.to_string();
        blocking(move || match entry(&host)?.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(problem(e)),
        })
        .await
    }
    #[cfg(mobile)]
    Ok(s.store.save("logins", &*s.logins.lock())?)
}

#[cfg(desktop)]
async fn blocking(f: impl FnOnce() -> Result<()> + Send + 'static) -> Result<()> {
    tokio::task::spawn_blocking(f).await.map_err(|e| Fault::other(e.to_string()))?
}
