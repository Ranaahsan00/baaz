use crate::error::{Fault, Result};
use md5::Digest;
use std::io::Read;
use std::path::Path;
use tokio_util::sync::CancellationToken;

/// Hashes a file. `algo` is "md5", "sha1" or "sha256". Blocking.
pub fn file(path: &Path, algo: &str, cancel: &CancellationToken) -> Result<String> {
    match algo {
        "md5" => hash::<md5::Md5>(path, cancel),
        "sha1" => hash::<sha1::Sha1>(path, cancel),
        "sha256" => hash::<sha2::Sha256>(path, cancel),
        _ => Err(Fault::other("Unknown checksum type")),
    }
}

fn hash<D: Digest>(path: &Path, cancel: &CancellationToken) -> Result<String> {
    let mut f = std::fs::File::open(path)?;
    let (mut h, mut buf) = (D::new(), vec![0u8; 1024 * 1024]);
    loop {
        if cancel.is_cancelled() {
            return Err(Fault::cancelled());
        }
        match f.read(&mut buf)? {
            0 => return Ok(hex::encode(h.finalize())),
            n => h.update(&buf[..n]),
        }
    }
}

/// Recognises a pasted checksum by its length.
pub fn detect(value: &str) -> Option<&'static str> {
    let v = value.trim();
    if !v.chars().all(|c| c.is_ascii_hexdigit()) {
        return None;
    }
    match v.len() {
        32 => Some("md5"),
        40 => Some("sha1"),
        64 => Some("sha256"),
        _ => None,
    }
}
