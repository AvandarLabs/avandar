//! Shell routes that steer where reviewer comments go.
//!
//! They cover the delivery mode (bulk vs eager) and "Send all" for the LLM
//! pane, the GitHub sync state, and the interception of difit's comment save
//! that marks PR-bound comments.
//!
//! difit's browser saves by POSTing its whole thread list to `/api/comments`.
//! When the comment box's destination toggle is set to GitHub, `inject.js` adds
//! an `X-Dif-Destination: github` header to that save. Before forwarding it, we
//! validate explicitly targeted IDs against what difit holds and mark only
//! those messages PR-bound before difit, the poller, or the LLM can see them. A TUI comment saved
//! with `Cmd+Alt+Enter` in bulk mode carries `X-Dif-Send: now` instead, and its
//! new message ids are marked to skip the bulk queue the same way.

use std::collections::HashSet;

use serde_json::Value;
use tiny_http::Request;

use crate::github::content::StaleDraft;

use super::proxy;
use super::router::Route;
use super::server::{
    Ctx, request_content_type, send_bytes, send_bytes_nostore, send_status, with_query,
};

/// The header `inject.js` sets on a comment save bound for the GitHub PR.
pub const DESTINATION_HEADER: &str = "X-Dif-Destination";

/// Exact IDs identified by the injected PR submission handler.
const PR_MESSAGES_HEADER: &str = "X-Dif-Pr-Messages";

/// The header `inject.js` sets on a TUI comment save to send at once in bulk mode.
pub const SEND_HEADER: &str = "X-Dif-Send";

/// Serve one of the comment-steering routes.
pub fn handle(route: &Route, mut request: Request, ctx: &Ctx, query: &str) -> std::io::Result<()> {
    match route {
        Route::DispatchState => {
            send_bytes_nostore(request, 200, "application/json", ctx.dispatch.state_json())
        }
        Route::SetDispatchMode => {
            let mut body = Vec::new();
            request.as_reader().read_to_end(&mut body)?;
            if ctx.dispatch.apply_mode_json(&body) {
                send_bytes_nostore(request, 200, "application/json", ctx.dispatch.state_json())
            } else {
                send_status(request, 400)
            }
        }
        Route::SendAll => {
            ctx.dispatch.request_send_all();
            send_status(request, 202)
        }
        Route::SaveComments => save_comments(request, ctx, query),
        _ => send_status(request, 404),
    }
}

fn has_header(request: &Request, name: &'static str, value: &str) -> bool {
    request
        .headers()
        .iter()
        .any(|h| h.field.equiv(name) && h.value.as_str() == value)
}

enum CommentSave {
    Current(Vec<u8>),
    Forwarded(proxy::Upstream),
}

fn save_comments(mut request: Request, ctx: &Ctx, query: &str) -> std::io::Result<()> {
    let mut body = Vec::new();
    request.as_reader().read_to_end(&mut body)?;
    match forward_comment_save(&request, ctx, query, &body) {
        Ok(CommentSave::Current(current)) => {
            send_bytes_nostore(request, 200, "application/json", current)
        }
        Ok(CommentSave::Forwarded(up)) => send_bytes(request, up.status, &up.content_type, up.body),
        Err(status) => send_status(request, status),
    }
}

fn forward_comment_save(
    request: &Request,
    ctx: &Ctx,
    query: &str,
    body: &[u8],
) -> Result<CommentSave, u16> {
    let _comment_save = ctx.live.lock_comment_save();
    if has_header(request, DESTINATION_HEADER, "github") {
        if let Some(current) = mark_pr_save(request, ctx, query, body)? {
            return Ok(CommentSave::Current(current));
        }
    } else if has_header(request, SEND_HEADER, "now")
        && let Some(current) = comment_preflight(ctx, query)
        && let Some(ids) = new_message_ids(&current, body)
    {
        ctx.dispatch.request_send_now(ids);
    }
    proxy::post(
        ctx.difit_port,
        &with_query("/api/comments", query),
        &request_content_type(request),
        body,
    )
    .map(CommentSave::Forwarded)
    .map_err(|_| 502)
}

fn comment_preflight(ctx: &Ctx, query: &str) -> Option<Vec<u8>> {
    proxy::get(ctx.difit_port, &with_query("/api/comments-json", query))
        .ok()
        .filter(|current| (200..300).contains(&current.status))
        .map(|current| current.body)
}

fn mark_pr_save(
    request: &Request,
    ctx: &Ctx,
    query: &str,
    body: &[u8],
) -> Result<Option<Vec<u8>>, u16> {
    let ids = requested_pr_ids(request, body).ok_or(400_u16)?;
    let current = comment_preflight(ctx, query).ok_or(502_u16)?;
    let new_ids = new_message_ids(&current, body).ok_or(502_u16)?;
    let (new, held): (Vec<_>, Vec<_>) = ids.iter().partition(|id| new_ids.contains(id));
    if held.into_iter().any(|id| !ctx.github.is_pr_comment(id)) {
        return Err(409);
    }
    if new.is_empty() {
        return acknowledge_current_pr_snapshot(&current).map(Some);
    }
    let posted: Value = serde_json::from_slice(body).map_err(|_| 400_u16)?;
    let held: Value = serde_json::from_slice(&current).map_err(|_| 502_u16)?;
    let posted_threads = posted["threads"].as_array().ok_or(400_u16)?;
    let held_threads = held["threads"].as_array().ok_or(502_u16)?;
    ctx.github
        .save_pending_drafts(&ids, posted_threads, held_threads)
        .map_err(|error| {
            if error.is::<StaleDraft>() {
                return 409;
            }
            ctx.live.log(format!(
                "[dif] Could not save the private PR draft: {error}"
            ));
            503_u16
        })?;
    Ok(None)
}

fn acknowledge_current_pr_snapshot(current: &[u8]) -> Result<Vec<u8>, u16> {
    let mut snapshot = serde_json::from_slice::<Value>(current).map_err(|_| 502_u16)?;
    snapshot["success"] = Value::Bool(true);
    snapshot["merged"] = Value::Bool(true);
    serde_json::to_vec(&snapshot).map_err(|_| 502_u16)
}

fn requested_pr_ids(request: &Request, body: &[u8]) -> Option<Vec<String>> {
    let header = request
        .headers()
        .iter()
        .find(|header| header.field.equiv(PR_MESSAGES_HEADER))?;
    let posted = serde_json::from_slice::<Value>(body).ok()?;
    let posted_ids = thread_message_ids(&posted)?;
    let ids: Vec<&str> = header.value.as_str().split(',').collect();
    let mut unique = HashSet::new();
    if ids
        .iter()
        .any(|id| !unique.insert(id) || posted_ids.iter().filter(|other| *other == id).count() != 1)
    {
        return None;
    }
    Some(ids.into_iter().map(str::to_owned).collect())
}

/// Message IDs added by a save. Missing or malformed thread data prevents
/// classification, so a PR-bound request must wait until it can be classified.
fn new_message_ids(current: &[u8], posted: &[u8]) -> Option<Vec<String>> {
    let current = serde_json::from_slice::<Value>(current).ok()?;
    let posted = serde_json::from_slice::<Value>(posted).ok()?;
    let held: HashSet<&str> = thread_message_ids(&current)?.into_iter().collect();
    Some(
        thread_message_ids(&posted)?
            .into_iter()
            .filter(|id| !held.contains(id))
            .map(str::to_owned)
            .collect(),
    )
}

fn thread_message_ids(payload: &Value) -> Option<Vec<&str>> {
    let mut ids = Vec::new();
    let mut message_ids = HashSet::new();
    let mut thread_ids = HashSet::new();
    for thread in payload.get("threads")?.as_array()? {
        let parent = crate::bridge::difit_shape::thread_id(thread).filter(|id| !id.is_empty())?;
        if !thread_ids.insert(parent) {
            return None;
        }
        for message in thread.get("messages")?.as_array()? {
            let id = message.get("id")?.as_str().filter(|id| !id.is_empty())?;
            if !message_ids.insert(id) {
                return None;
            }
            ids.push(id);
        }
    }
    Some(ids)
}

#[cfg(test)]
mod tests {
    use super::*;

    const HELD: &[u8] = br#"{"version":2,"threads":[{"id":"t1","messages":[{"id":"m1"}]}]}"#;

    #[test]
    fn finds_a_new_thread_and_a_new_reply() {
        let posted = br#"{"threads":[
            {"id":"t1","messages":[{"id":"m1"},{"id":"m2"}]},
            {"id":"t2","messages":[{"id":"m3"}]}],"baseVersion":2}"#;
        assert_eq!(
            new_message_ids(HELD, posted),
            Some(vec!["m2".to_owned(), "m3".to_owned()])
        );
    }

    #[test]
    fn an_edit_or_delete_adds_nothing() {
        let posted = br#"{"threads":[{"id":"t1","messages":[{"id":"m1","body":"edited"}]}]}"#;
        assert_eq!(new_message_ids(HELD, posted), Some(Vec::new()));
        assert_eq!(
            new_message_ids(HELD, br#"{"threads":[]}"#),
            Some(Vec::new())
        );
    }

    #[test]
    fn unreadable_payloads_mark_nothing() {
        assert!(new_message_ids(b"<html>", br#"{"threads":[]}"#).is_none());
        assert!(new_message_ids(HELD, b"nope").is_none());
        assert!(new_message_ids(br#"{"threads":[{"messages":[{}]}]}"#, HELD).is_none());
    }
}

#[cfg(test)]
#[path = "review_routes_gate_tests.rs"]
mod gate_tests;
