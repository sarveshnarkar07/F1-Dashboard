use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use moka::sync::Cache as MokaCache;
use sha2::{Digest, Sha256};

use crate::error::AppError;

/// Two-tier cache: an in-memory moka LRU in front of zstd-compressed JSON
/// blobs on disk. Historical F1 sessions are immutable, so entries never
/// expire — the first ingest pays the network cost and later reads are local.
pub struct Cache {
    mem: Option<MokaCache<String, Arc<Vec<u8>>>>,
    dir: Option<PathBuf>,
}

impl Cache {
    pub fn new(enabled: bool, dir: &Path) -> Result<Self, AppError> {
        if !enabled {
            return Ok(Self {
                mem: None,
                dir: None,
            });
        }

        let disk_dir = dir.join("openf1");
        fs::create_dir_all(&disk_dir).map_err(|err| AppError::Cache(err.to_string()))?;

        Ok(Self {
            mem: Some(MokaCache::builder().max_capacity(256).build()),
            dir: Some(disk_dir),
        })
    }

    /// Memory first, then disk. Disk reads repopulate the memory tier.
    pub fn get(&self, key: &str) -> Option<Arc<Vec<u8>>> {
        let mem = self.mem.as_ref()?;
        if let Some(hit) = mem.get(key) {
            return Some(hit);
        }

        let path = self.path_for(key)?;
        let compressed = fs::read(path).ok()?;
        let bytes = zstd::decode_all(&compressed[..]).ok()?;
        let arc = Arc::new(bytes);
        mem.insert(key.to_string(), arc.clone());
        Some(arc)
    }

    /// Write to both tiers. Disk writes are atomic (temp file + rename).
    pub fn put(&self, key: &str, bytes: Arc<Vec<u8>>) {
        let Some(mem) = self.mem.as_ref() else {
            return;
        };
        mem.insert(key.to_string(), bytes.clone());

        let Some(path) = self.path_for(key) else {
            return;
        };
        let Ok(compressed) = zstd::encode_all(&bytes[..], 3) else {
            return;
        };
        let tmp = path.with_extension("zst.tmp");
        if fs::write(&tmp, &compressed).is_ok() {
            let _ = fs::rename(&tmp, &path);
        }
    }

    fn path_for(&self, key: &str) -> Option<PathBuf> {
        let dir = self.dir.as_ref()?;
        let mut hasher = Sha256::new();
        hasher.update(key.as_bytes());
        let hash = hex::encode(hasher.finalize());
        Some(dir.join(format!("{hash}.zst")))
    }
}
