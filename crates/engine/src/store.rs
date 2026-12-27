use serde::{Serialize, de::DeserializeOwned};
use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};

/// Plain JSON files, replaced atomically and with one backup, so a power cut
/// in the middle of a save never loses the download list.
#[derive(Clone, Debug)]
pub struct Store {
    dir: PathBuf,
}

impl Store {
    pub fn open(dir: impl Into<PathBuf>) -> io::Result<Self> {
        let dir = dir.into();
        fs::create_dir_all(&dir)?;
        Ok(Self { dir })
    }

    pub fn dir(&self) -> &Path {
        &self.dir
    }

    pub fn load<T: DeserializeOwned>(&self, name: &str) -> Option<T> {
        ["json", "json.bak"].iter().find_map(|ext| {
            let path = self.dir.join(format!("{name}.{ext}"));
            let text = fs::read(&path).ok()?;
            match serde_json::from_slice(&text) {
                Ok(v) => Some(v),
                Err(e) => {
                    tracing::warn!("{} is damaged: {e}", path.display());
                    None
                }
            }
        })
    }

    pub fn save<T: Serialize>(&self, name: &str, value: &T) -> io::Result<()> {
        let path = self.dir.join(format!("{name}.json"));
        let tmp = self.dir.join(format!("{name}.json.tmp"));
        let mut f = fs::File::create(&tmp)?;
        f.write_all(&serde_json::to_vec(value)?)?;
        f.sync_all()?;
        drop(f);
        if path.exists() {
            let _ = fs::rename(&path, self.dir.join(format!("{name}.json.bak")));
        }
        fs::rename(&tmp, &path)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn falls_back_to_the_backup_when_damaged() {
        let dir = tempfile::tempdir().unwrap();
        let s = Store::open(dir.path()).unwrap();
        assert_eq!(s.load::<Vec<u32>>("x"), None);
        s.save("x", &vec![1, 2]).unwrap();
        s.save("x", &vec![1, 2, 3]).unwrap();
        assert_eq!(s.load::<Vec<u32>>("x").unwrap(), [1, 2, 3]);
        fs::write(dir.path().join("x.json"), b"[1, 2").unwrap();
        assert_eq!(s.load::<Vec<u32>>("x").unwrap(), [1, 2]);
    }
}
