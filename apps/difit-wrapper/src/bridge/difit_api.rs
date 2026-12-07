//! The difit comment endpoints the bridge uses, behind a trait so the driver
//! is tested against a fake with difit's real merge semantics.

use std::time::Duration;

use anyhow::{Result, anyhow};
use serde_json::{Value, json};

use super::difit_shape::DifitSnapshot;

/// difit's comment session and diff.
pub trait DifitComments: Send {
    /// `GET /api/comments-json`, or `None` when difit is unreachable.
    fn fetch(&self) -> Option<DifitSnapshot>;
    /// `POST /api/comments` with `{ threads, baseVersion }`.
    fn save(&self, threads: &[Value], base_version: i64) -> Result<()>;
    /// `GET /api/diff?<query>` bytes.
    fn diff(&self, query: &str) -> Option<Vec<u8>>;
}

/// [`DifitComments`] over HTTP on `port`.
pub struct DifitHttp {
    /// The difit port.
    pub port: u16,
}

impl DifitComments for DifitHttp {
    fn fetch(&self) -> Option<DifitSnapshot> {
        ureq::get(&format!("http://localhost:{}/api/comments-json", self.port))
            .config()
            .timeout_global(Some(Duration::from_millis(800)))
            .build()
            .call()
            .ok()?
            .body_mut()
            .read_json()
            .ok()
    }

    fn save(&self, threads: &[Value], base_version: i64) -> Result<()> {
        ureq::post(&format!("http://localhost:{}/api/comments", self.port))
            .config()
            .timeout_global(Some(Duration::from_secs(2)))
            .build()
            .send_json(json!({ "threads": threads, "baseVersion": base_version }))
            .map(|_| ())
            .map_err(|error| anyhow!("saving difit's comments: {error}"))
    }

    fn diff(&self, query: &str) -> Option<Vec<u8>> {
        let path = if query.is_empty() {
            "/api/diff".to_owned()
        } else {
            format!("/api/diff?{query}")
        };
        crate::web::proxy::get(self.port, &path)
            .ok()
            .map(|upstream| upstream.body)
    }
}
