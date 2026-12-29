//! The difit comment endpoints the bridge uses, behind a trait so the driver
//! is tested against a fake with difit's real merge semantics.

use std::time::Duration;

use anyhow::{Result, anyhow};
use serde::Deserialize;
use serde_json::{Value, json};

use super::difit_shape::DifitSnapshot;
use super::live::BridgeLive;

/// The resulting snapshots and whether difit merged an older request.
#[derive(Debug, Deserialize)]
pub struct SaveAcknowledgment {
    /// The comment session after processing the request.
    #[serde(flatten)]
    pub snapshot: DifitSnapshot,
    /// A stale request merged with the current snapshot.
    pub merged: bool,
}

/// difit's comment session and diff.
pub trait DifitComments: Send {
    /// `GET /api/comments-json`, or `None` when difit is unreachable.
    fn fetch(&self) -> Option<DifitSnapshot>;
    /// `POST /api/comments` with `{ threads, baseVersion }`, returning the
    /// acknowledged snapshot after replacement or merge.
    fn save(&self, threads: &[Value], base_version: i64) -> Result<SaveAcknowledgment>;
    /// `GET /api/diff?<query>` bytes.
    fn diff(&self, query: &str) -> Option<Vec<u8>>;
}

/// [`DifitComments`] over HTTP on `port`.
pub struct DifitHttp {
    /// The difit port.
    pub port: u16,
    /// The last confirmed browser comparison.
    pub live: BridgeLive,
}

impl DifitComments for DifitHttp {
    fn fetch(&self) -> Option<DifitSnapshot> {
        ureq::get(&format!("http://localhost:{}/api/comments-json", self.port))
            .query_pairs(self.live.comment_query()?)
            .config()
            .timeout_global(Some(Duration::from_millis(800)))
            .build()
            .call()
            .ok()?
            .body_mut()
            .read_json()
            .ok()
    }

    fn save(&self, threads: &[Value], base_version: i64) -> Result<SaveAcknowledgment> {
        let query = self
            .live
            .comment_query()
            .ok_or_else(|| anyhow!("difit's comment selection is uncertain"))?;
        let mut response = ureq::post(&format!("http://localhost:{}/api/comments", self.port))
            .query_pairs(query)
            .config()
            .timeout_global(Some(Duration::from_secs(2)))
            .build()
            .send_json(json!({ "threads": threads, "baseVersion": base_version }))
            .map_err(|error| anyhow!("saving difit's comments: {error}"))?;
        Ok(response.body_mut().read_json()?)
    }

    fn diff(&self, query: &str) -> Option<Vec<u8>> {
        let fields = self.live.comment_query()?;
        let query = if fields.is_empty() {
            query
        } else {
            query
                .split('&')
                .find(|pair| pair.starts_with("ignoreWhitespace="))
                .unwrap_or_default()
        };
        let path = format!("/api/diff?{query}");
        crate::web::proxy::get_with_query(self.port, &path, &fields)
            .inspect_err(|_| self.live.selection_request_failed())
            .ok()
            .filter(|upstream| (200..300).contains(&upstream.status))
            .map(|upstream| upstream.body)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn placement_refresh_keeps_confirmed_refs_after_an_interrupted_selection() {
        let upstream = tiny_http::Server::http("[::1]:0").unwrap();
        let port = upstream.server_addr().to_ip().unwrap().port();
        let worker = std::thread::spawn(move || {
            let request = upstream
                .recv_timeout(Duration::from_secs(2))
                .unwrap()
                .unwrap();
            let requested = request.url().to_owned();
            request
                .respond(tiny_http::Response::from_string("{}"))
                .unwrap();
            requested
        });
        let live = BridgeLive::default();
        live.record_diff_selection(
            "ignoreWhitespace=false",
            br#"{"baseCommitish":"main","targetCommitish":"topic","requestedBaseMode":"merge-base"}"#,
        );
        live.selection_request_failed();
        let difit = DifitHttp { port, live };
        assert_eq!(difit.diff("ignoreWhitespace=false").unwrap(), b"{}");
        let requested = worker.join().unwrap();
        assert_eq!(
            requested,
            "/api/diff?ignoreWhitespace=false&base=main&target=topic&baseMode=merge-base"
        );
    }
}

#[cfg(test)]
#[test]
fn browser_default_refresh_retains_symbolic_refs_after_a_pinned_placement_read() {
    let live = BridgeLive::default();
    live.record_diff_selection(
        "",
        br#"{"baseCommitish":"aaaaaaa","targetCommitish":"bbbbbbb","requestedBaseCommitish":"develop","requestedTargetCommitish":"HEAD","requestedBaseMode":"merge-base"}"#,
    );
    assert_eq!(
        live.requested_diff_fields("ignoreWhitespace=true"),
        [
            ("base", "develop".into()),
            ("target", "HEAD".into()),
            ("baseMode", "merge-base".into()),
        ]
    );
    assert_eq!(
        live.requested_diff_fields("base=other"),
        [("target", "HEAD".into())]
    );
}
