//! Shell routes that serve what the shell itself owns: its page, scripts and
//! stylesheet, the guide roster, the sidebar documents, the header identity,
//! and the guide-regeneration signal.

use std::path::Path;
use std::sync::atomic::Ordering;

use tiny_http::Request;

use super::assets::{INJECT_JS, SHELL_CSS, SHELL_HTML, SHELL_JS};
use super::router::Route;
use super::server::{Ctx, send_bytes_nostore, send_status};
use super::{groups_json, meta, threads_meta, walkthrough};
use crate::protocol::guide::GuideDoc;
use crate::protocol::store::{ReadOutcome, read_doc};
use crate::protocol::viewed::ViewedDoc;

/// Serve one of the shell-owned routes.
pub fn handle(route: Route, request: Request, ctx: &Ctx) -> std::io::Result<()> {
    match route {
        Route::ShellPage => serve_shell_page(request, ctx),
        Route::InjectJs => send_bytes_nostore(
            request,
            200,
            "application/javascript; charset=utf-8",
            INJECT_JS.as_bytes().to_vec(),
        ),
        Route::ShellAsset(name) => match asset(&name) {
            Some((ct, body)) => send_bytes_nostore(request, 200, ct, body.as_bytes().to_vec()),
            None => send_status(request, 404),
        },
        Route::Groups => {
            let body = groups_body(ctx).to_string().into_bytes();
            send_bytes_nostore(request, 200, "application/json", body)
        }
        Route::ThreadsMeta => serve_threads_meta(request, ctx),
        Route::Walkthrough => walkthrough::serve(request, ctx),
        Route::DiffSummary => send_markdown_file(request, &ctx.review.summary_md()),
        Route::TestPlan => send_markdown_file(request, &ctx.review.test_plan_md()),
        Route::Meta => send_bytes_nostore(
            request,
            200,
            "application/json",
            meta::meta_json(&meta::MetaInputs {
                branch: &ctx.branch,
                worktree: &ctx.worktree,
                difit_restarts: ctx.difit_restarts.load(Ordering::Relaxed),
                walkthrough: walkthrough::walkthrough_kind(&ctx.review),
                notices: &review_notices(ctx),
            }),
        ),
        Route::Regenerate => {
            // Signal the TUI event loop to regenerate the diff guide (it swaps
            // the flag back and types the request into the LLM pane).
            ctx.regen.store(true, Ordering::Relaxed);
            send_status(request, 202)
        }
        _ => send_status(request, 404),
    }
}

fn serve_threads_meta(request: Request, ctx: &Ctx) -> std::io::Result<()> {
    let body = ctx.live.read(|live| {
        live.canonical.as_ref().map_or_else(
            || serde_json::json!({}),
            |doc| threads_meta::threads_meta_json(doc, &live.unplaced),
        )
    });
    send_bytes_nostore(
        request,
        200,
        "application/json",
        body.to_string().into_bytes(),
    )
}

/// The shell page, with the build tag appended to its asset URLs so the
/// browser fetches the current frontend after a relaunch (belt-and-suspenders
/// with no-store).
fn serve_shell_page(request: Request, ctx: &Ctx) -> std::io::Result<()> {
    let html = SHELL_HTML
        .replace(
            "/__wrap/shell.css",
            &format!("/__wrap/shell.css?v={}", ctx.asset_version),
        )
        .replace(
            "/__wrap/shell.js",
            &format!("/__wrap/shell.js?v={}", ctx.asset_version),
        );
    send_bytes_nostore(request, 200, "text/html; charset=utf-8", html.into_bytes())
}

/// A sidebar markdown document, served empty when it does not exist yet.
fn send_markdown_file(request: Request, path: &Path) -> std::io::Result<()> {
    send_bytes_nostore(
        request,
        200,
        "text/markdown; charset=utf-8",
        std::fs::read(path).unwrap_or_default(),
    )
}

fn asset(name: &str) -> Option<(&'static str, &'static str)> {
    match name {
        "shell.css" => Some(("text/css; charset=utf-8", SHELL_CSS)),
        "shell.js" => Some(("application/javascript; charset=utf-8", SHELL_JS)),
        _ => None,
    }
}

fn groups_body(ctx: &Ctx) -> serde_json::Value {
    let guide = read_doc::<GuideDoc>(&ctx.review.guide_json());
    let viewed = match read_doc::<ViewedDoc>(&ctx.review.viewed_json()) {
        ReadOutcome::Valid { doc, .. } => Some(doc),
        _ => None,
    };
    let content = ctx.github.read(|state| state.registry.content.clone());
    let (threads, not_shown) = ctx
        .live
        .read(|live| (live.canonical.clone(), live.unplaced.len()));
    groups_json::groups_json(&groups_json::GroupsSources {
        guide: &guide,
        threads: threads.as_ref(),
        content: &content,
        viewed: viewed.as_ref(),
        not_shown,
    })
}

fn review_notices(ctx: &Ctx) -> Vec<String> {
    let threads = ctx.live.read(|live| live.threads_notice.clone());
    let viewed = match read_doc::<ViewedDoc>(&ctx.review.viewed_json()) {
        ReadOutcome::Corrupt(reason) | ReadOutcome::Newer(reason) => Some(format!(
            "viewed.json is read-only for this session ({reason}). Viewed changes are not saved until you fix the file or upgrade dif."
        )),
        _ => None,
    };
    threads.into_iter().chain(viewed).collect()
}
