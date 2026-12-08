//! Read and update canonical viewed state for the browser.

use std::sync::PoisonError;

use serde_json::{Value, json};
use tiny_http::Request;

use super::router::Route;
use super::server::{Ctx, send_bytes_nostore, send_status};
use crate::github::session::PrState;
use crate::protocol::addressing::is_safe_repo_path;
use crate::protocol::lock::LockOptions;
use crate::protocol::store::{ReadOutcome, StoreError, read_doc, update_doc_after};
use crate::protocol::timestamp;
use crate::protocol::viewed::ViewedDoc;
use crate::protocol::viewed_ops::toggle_entry;

/// The last file content seen and its revision.
#[derive(Debug, Default)]
pub struct ViewedRevision {
    seen: Option<ReadOutcome<ViewedDoc>>,
    revision: u64,
}

/// Serve one viewed route.
pub fn handle(route: &Route, request: Request, ctx: &Ctx) -> std::io::Result<()> {
    match route {
        Route::ViewedState => send_state(request, ctx),
        Route::SetViewed => set_viewed(request, ctx),
        _ => send_status(request, 404),
    }
}

/// `{ path, viewed }` with a safe path, or `None`.
#[must_use]
pub fn parse_toggle(body: &[u8]) -> Option<(String, bool)> {
    let value: Value = serde_json::from_slice(body).ok()?;
    let path = value["path"]
        .as_str()
        .filter(|path| is_safe_repo_path(path))?;
    Some((path.to_owned(), value["viewed"].as_bool()?))
}

fn send_state(request: Request, ctx: &Ctx) -> std::io::Result<()> {
    let body = state_json(ctx).to_string().into_bytes();
    send_bytes_nostore(request, 200, "application/json", body)
}

fn state_json(ctx: &Ctx) -> Value {
    let (revision, status, message, files) = {
        let mut seen = ctx.viewed.lock().unwrap_or_else(PoisonError::into_inner);
        let state = if ctx.storage_ready {
            read_doc::<ViewedDoc>(&ctx.review.viewed_json())
        } else {
            ReadOutcome::Missing
        };
        if seen.seen.as_ref() != Some(&state) {
            seen.revision += 1;
            seen.seen = Some(state);
        }
        let revision = seen.revision;
        let (status, message, files) = match seen.seen.as_ref() {
            _ if !ctx.storage_ready => (
                "disabled",
                Some("Review state is disabled for this session."),
                json!({}),
            ),
            Some(ReadOutcome::Valid { doc, .. }) => ("ok", None, json!(doc.files)),
            Some(ReadOutcome::Corrupt(reason)) => ("invalid", Some(reason.as_str()), json!({})),
            Some(ReadOutcome::Newer(reason)) => ("newer", Some(reason.as_str()), json!({})),
            _ => ("missing", None, json!({})),
        };
        let message = message.map(str::to_owned);
        drop(seen);
        (revision, status, message, files)
    };
    json!({ "sessionId": ctx.viewed_session, "revision": revision, "status": status, "message": message, "files": files })
}

fn set_viewed(mut request: Request, ctx: &Ctx) -> std::io::Result<()> {
    let mut body = Vec::new();
    request.as_reader().read_to_end(&mut body)?;
    let Some((path, viewed)) = parse_toggle(&body) else {
        return send_status(request, 400);
    };
    if !ctx.storage_ready {
        return send_status(request, 503);
    }
    let Ok(entry) = toggle_entry(&ctx.repo_root, &path, viewed, &timestamp::utc_now()) else {
        return send_status(request, 400);
    };
    let written = update_doc_after::<ViewedDoc, ()>(
        &ctx.review.viewed_json(),
        &LockOptions::default(),
        |doc| {
            doc.files.insert(path.clone(), entry);
        },
        || enqueue_for_github(ctx, &path, viewed),
    );
    match written {
        Ok(_) => send_state(request, ctx),
        Err(StoreError::Corrupt(_) | StoreError::Newer(_)) => send_status(request, 409),
        Err(_) => send_status(request, 503),
    }
}

/// Queue `path` for GitHub unless a lookup found the branch has no PR. An
/// unknown PR (offline, not looked up yet) still queues.
fn enqueue_for_github(ctx: &Ctx, path: &str, viewed: bool) {
    ctx.github.update_state(|state| {
        if !state.registry.viewed_unlinked && !matches!(state.session.pr, PrState::Unavailable(_)) {
            state.registry.queued_viewed.insert(path.to_owned(), viewed);
        } else {
            state.registry.queued_viewed.remove(path);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_toggle_needs_a_safe_path_and_a_boolean() {
        assert_eq!(
            parse_toggle(br#"{"path": "src/a.rs", "viewed": true}"#),
            Some(("src/a.rs".to_owned(), true))
        );
        assert_eq!(parse_toggle(br#"{"path": "/abs", "viewed": true}"#), None);
        assert_eq!(parse_toggle(br#"{"path": "a", "viewed": "yes"}"#), None);
        assert_eq!(parse_toggle(b"nope"), None);
    }
}
