//! Pure request routing for the web shell.
//!
//! Splits an incoming request into one of a small set of [`Route`]s. The shell
//! owns `/` and the `/__wrap/*` namespace; everything else is proxied to difit.
//! `/api/diff` is proxied *and* filtered — the group it belongs to is read from
//! the `Referer` (the iframe document URL carries `?group=N`), which keeps the
//! filter injection-light (no need to rewrite difit's `fetch`).

/// How difit's `/api/diff` `files[]` should be narrowed for a view.
#[derive(Debug, PartialEq, Eq)]
pub enum DiffFilter {
    /// Full diff — no filtering.
    None,
    /// A guide group's files only (`?group=N`).
    Group(u32),
    /// Files present in the real diff but **not** in any guide group
    /// (`?view=new`) — the "new files not in guide" view.
    Ungrouped,
}

/// What the server should do with a request.
#[derive(Debug, PartialEq, Eq)]
pub enum Route {
    /// `GET /` — our shell page (tab-less sidebar + iframe host).
    ShellPage,
    /// `GET /__wrap/<name>` — an embedded shell asset (e.g. `shell.css`).
    ShellAsset(String),
    /// `GET /__wrap/inject.js` — the in-difit script.
    InjectJs,
    /// `GET /__wrap/groups.json` — the group roster for the sidebar.
    Groups,
    /// `GET /__wrap/diff-summary.md` — high-level summary shown in the sidebar.
    DiffSummary,
    /// `GET /__wrap/test-plan.md` — manual test plan shown in the sidebar.
    TestPlan,
    /// `GET /__wrap/meta.json` — the header identity (branch + worktree).
    Meta,
    /// `POST /__wrap/regenerate` — ask the TUI to regenerate the diff guide.
    Regenerate,
    /// `GET /__wrap/dispatch.json`: comment delivery mode + held count.
    DispatchState,
    /// `POST /__wrap/dispatch`: switch between bulk and eager delivery.
    SetDispatchMode,
    /// `POST /__wrap/send-all`: send every held comment to the LLM.
    SendAll,
    /// `GET /__wrap/github.json`: PR availability + each PR-bound comment's
    /// sync state.
    GithubState,
    /// `POST /__wrap/github/pull`: pull from GitHub now.
    GithubPull,
    /// `POST /__wrap/github/submit`: submit the pending review.
    GithubSubmit,
    /// The canonical viewed document and its revision.
    ViewedState,
    /// Download or open the review walkthrough.
    Walkthrough,
    /// Canonical thread labels for browser badges.
    ThreadsMeta,
    /// A local viewed toggle.
    SetViewed,
    /// `POST /__wrap/github/conflicts`: who resolves a pull's merge conflicts.
    GithubConflicts,
    /// `POST /__wrap/github/connection`: whether the browser has a network.
    GithubConnection,
    /// `POST /api/comments`: difit's comment save, inspected for PR-bound
    /// comments before it is proxied.
    SaveComments,
    /// `GET /__wrap/difit[?group=N|?view=new]` — proxy difit's document, inject our script.
    DifitDoc,
    /// `GET /api/diff` — proxy difit's diff, narrowed per the view (from `Referer`).
    /// `commented_only` further narrows it to files with comments
    /// (`&commented=1`), on top of any view.
    ApiDiff {
        filter: DiffFilter,
        commented_only: bool,
    },
    /// Anything else — proxy to difit verbatim (assets, other APIs, SSE).
    Proxy,
}

/// Parse the numeric value of a `group=` parameter out of a raw query string
/// (`"group=2&x=1"` → `Some(2)`). Returns `None` when absent or unparsable.
#[must_use]
pub fn group_in_query(query: &str) -> Option<u32> {
    query
        .split('&')
        .find_map(|pair| pair.strip_prefix("group="))
        .and_then(|v| v.parse().ok())
}

/// Resolve the [`DiffFilter`] a query string asks for.
///
/// `view=new` → [`DiffFilter::Ungrouped`]; `group=N` → [`DiffFilter::Group`];
/// otherwise [`DiffFilter::None`]. `view=new` wins if both appear.
#[must_use]
pub fn diff_filter_in_query(query: &str) -> DiffFilter {
    if query.split('&').any(|pair| pair == "view=new") {
        return DiffFilter::Ungrouped;
    }
    group_in_query(query).map_or(DiffFilter::None, DiffFilter::Group)
}

/// Whether a query string asks to show only files with comments
/// (`commented=1`).
#[must_use]
pub fn commented_only_in_query(query: &str) -> bool {
    query.split('&').any(|pair| pair == "commented=1")
}

/// The query string of a `Referer`, or `""` when it has none.
fn referer_query(referer: Option<&str>) -> &str {
    referer
        .and_then(|referer| referer.split_once('?'))
        .map_or("", |(_, query)| query)
}

/// Extract the [`DiffFilter`] a `/api/diff` request belongs to from its
/// `Referer`.
///
/// The view iframes load `…/__wrap/difit?group=N` / `?view=new`, so their
/// subresource requests carry that in the referrer's query. Full-view / missing
/// referrers yield [`DiffFilter::None`] (unfiltered).
#[must_use]
pub fn diff_filter_in_referer(referer: Option<&str>) -> DiffFilter {
    let Some(referer) = referer else {
        return DiffFilter::None;
    };
    let Some((_, query)) = referer.split_once('?') else {
        return DiffFilter::None;
    };
    diff_filter_in_query(query)
}

/// Route a request. `path` is the URL path (no query); `query` is the raw query
/// string (without `?`); `referer` is the `Referer` header, if any.
#[must_use]
pub fn route(method: &str, path: &str, query: &str, referer: Option<&str>) -> Route {
    let _ = query; // difit-doc no longer branches on the query; kept for parity
    match path {
        "/api/comments" if method == "POST" => Route::SaveComments,
        "/__wrap/dispatch.json" => Route::DispatchState,
        "/__wrap/dispatch" => Route::SetDispatchMode,
        "/__wrap/send-all" => Route::SendAll,
        "/__wrap/github.json" => Route::GithubState,
        "/__wrap/github/pull" => Route::GithubPull,
        "/__wrap/github/submit" => Route::GithubSubmit,
        "/__wrap/walkthrough" if method == "GET" => Route::Walkthrough,
        "/__wrap/threads-meta.json" if method == "GET" => Route::ThreadsMeta,
        "/__wrap/viewed.json" if method == "GET" => Route::ViewedState,
        "/__wrap/viewed" if method == "POST" => Route::SetViewed,
        "/__wrap/github/conflicts" => Route::GithubConflicts,
        "/__wrap/github/connection" => Route::GithubConnection,
        "/" => Route::ShellPage,
        "/__wrap/inject.js" => Route::InjectJs,
        "/__wrap/groups.json" => Route::Groups,
        "/__wrap/diff-summary.md" => Route::DiffSummary,
        "/__wrap/test-plan.md" => Route::TestPlan,
        "/__wrap/meta.json" => Route::Meta,
        "/__wrap/regenerate" => Route::Regenerate,
        "/__wrap/difit" => Route::DifitDoc,
        "/api/diff" => Route::ApiDiff {
            filter: diff_filter_in_referer(referer),
            commented_only: commented_only_in_query(referer_query(referer)),
        },
        _ => path
            .strip_prefix("/__wrap/")
            .map_or(Route::Proxy, |asset| Route::ShellAsset(asset.to_owned())),
    }
}

#[cfg(test)]
#[path = "router_tests.rs"]
mod tests;
