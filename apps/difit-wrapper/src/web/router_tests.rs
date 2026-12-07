use super::*;

#[test]
fn root_is_shell_page() {
    assert_eq!(route("GET", "/", "", None), Route::ShellPage);
}

#[test]
fn wrap_namespace_routes() {
    assert_eq!(route("GET", "/__wrap/inject.js", "", None), Route::InjectJs);
    assert_eq!(route("GET", "/__wrap/groups.json", "", None), Route::Groups);
    assert_eq!(
        route("GET", "/__wrap/diff-summary.md", "", None),
        Route::DiffSummary
    );
    assert_eq!(
        route("GET", "/__wrap/test-plan.md", "", None),
        Route::TestPlan
    );
    assert_eq!(route("GET", "/__wrap/meta.json", "", None), Route::Meta);
    assert_eq!(
        route("POST", "/__wrap/regenerate", "", None),
        Route::Regenerate
    );
    assert_eq!(
        route("GET", "/__wrap/shell.css", "", None),
        Route::ShellAsset("shell.css".to_owned())
    );
    assert_eq!(
        route("GET", "/__wrap/shell.js", "", None),
        Route::ShellAsset("shell.js".to_owned())
    );
}

#[test]
fn delivery_and_github_routes() {
    assert_eq!(
        route("GET", "/__wrap/dispatch.json", "", None),
        Route::DispatchState
    );
    assert_eq!(
        route("POST", "/__wrap/dispatch", "", None),
        Route::SetDispatchMode
    );
    assert_eq!(route("POST", "/__wrap/send-all", "", None), Route::SendAll);
    assert_eq!(
        route("GET", "/__wrap/github.json", "", None),
        Route::GithubState
    );
}

#[test]
fn github_request_routes() {
    assert_eq!(
        route("POST", "/__wrap/github/pull", "", None),
        Route::GithubPull
    );
    assert_eq!(
        route("POST", "/__wrap/github/submit", "", None),
        Route::GithubSubmit
    );
    assert_eq!(
        route("POST", "/__wrap/github/conflicts", "", None),
        Route::GithubConflicts
    );
    assert_eq!(
        route("POST", "/__wrap/github/connection", "", None),
        Route::GithubConnection
    );
}

#[test]
fn only_a_comment_save_is_intercepted() {
    assert_eq!(
        route("POST", "/api/comments", "", None),
        Route::SaveComments
    );
    assert_eq!(route("GET", "/api/comments", "", None), Route::Proxy);
    assert_eq!(
        route("POST", "/api/comment-imports", "", None),
        Route::Proxy
    );
}

#[test]
fn difit_doc_ignores_the_query() {
    assert_eq!(route("GET", "/__wrap/difit", "", None), Route::DifitDoc);
    assert_eq!(
        route("GET", "/__wrap/difit", "group=2", None),
        Route::DifitDoc
    );
    assert_eq!(
        route("GET", "/__wrap/difit", "view=new", None),
        Route::DifitDoc
    );
}

#[test]
fn api_diff_takes_filter_from_referer() {
    assert_eq!(
        route(
            "GET",
            "/api/diff",
            "",
            Some("http://localhost:4790/__wrap/difit?group=3")
        ),
        Route::ApiDiff {
            filter: DiffFilter::Group(3),
            commented_only: false,
        }
    );
    // "new files not in guide" view
    assert_eq!(
        route(
            "GET",
            "/api/diff",
            "",
            Some("http://localhost:4790/__wrap/difit?view=new")
        ),
        Route::ApiDiff {
            filter: DiffFilter::Ungrouped,
            commented_only: false,
        }
    );
    // full-view iframe: referer has no group/view
    assert_eq!(
        route(
            "GET",
            "/api/diff",
            "",
            Some("http://localhost:4790/__wrap/difit")
        ),
        Route::ApiDiff {
            filter: DiffFilter::None,
            commented_only: false,
        }
    );
    // no referer at all
    assert_eq!(
        route("GET", "/api/diff", "", None),
        Route::ApiDiff {
            filter: DiffFilter::None,
            commented_only: false,
        }
    );
}

#[test]
fn api_diff_narrows_to_commented_files_when_the_view_asks() {
    assert_eq!(
        route(
            "GET",
            "/api/diff",
            "",
            Some("http://localhost:4790/__wrap/difit?group=3&commented=1")
        ),
        Route::ApiDiff {
            filter: DiffFilter::Group(3),
            commented_only: true,
        }
    );
    assert_eq!(
        route(
            "GET",
            "/api/diff",
            "",
            Some("http://localhost:4790/__wrap/difit?commented=1")
        ),
        Route::ApiDiff {
            filter: DiffFilter::None,
            commented_only: true,
        }
    );
    assert!(!commented_only_in_query("commented=0&group=1"));
}

#[test]
fn everything_else_is_proxied() {
    assert_eq!(route("GET", "/assets/index-abc.js", "", None), Route::Proxy);
    assert_eq!(route("GET", "/api/comments-json", "", None), Route::Proxy);
    assert_eq!(route("GET", "/api/watch", "", None), Route::Proxy);
}

#[test]
fn group_parsers() {
    assert_eq!(group_in_query("group=7"), Some(7));
    assert_eq!(group_in_query("x=1&group=7&y=2"), Some(7));
    assert_eq!(group_in_query("nope=1"), None);
    assert_eq!(group_in_query("group=abc"), None);
}

#[test]
fn diff_filter_parsers() {
    assert_eq!(diff_filter_in_query("group=5"), DiffFilter::Group(5));
    assert_eq!(diff_filter_in_query("view=new"), DiffFilter::Ungrouped);
    assert_eq!(
        diff_filter_in_query("x=1&view=new&group=2"),
        DiffFilter::Ungrouped
    );
    assert_eq!(diff_filter_in_query("nope=1"), DiffFilter::None);
    assert_eq!(
        diff_filter_in_referer(Some("http://h/__wrap/difit?group=5")),
        DiffFilter::Group(5)
    );
    assert_eq!(
        diff_filter_in_referer(Some("http://h/__wrap/difit?view=new")),
        DiffFilter::Ungrouped
    );
    assert_eq!(
        diff_filter_in_referer(Some("http://h/__wrap/difit")),
        DiffFilter::None
    );
    assert_eq!(diff_filter_in_referer(None), DiffFilter::None);
}
#[test]
fn viewed_routes() {
    assert_eq!(
        route("GET", "/__wrap/viewed.json", "", None),
        Route::ViewedState
    );
    assert_eq!(route("POST", "/__wrap/viewed", "", None), Route::SetViewed);
    assert_eq!(
        route("POST", "/__wrap/github/viewed", "", None),
        Route::ShellAsset("github/viewed".to_owned())
    );
}

#[test]
fn walkthrough_and_thread_meta_routes() {
    assert_eq!(
        route("GET", "/__wrap/walkthrough", "", None),
        Route::Walkthrough
    );
    assert_eq!(
        route("GET", "/__wrap/threads-meta.json", "", None),
        Route::ThreadsMeta
    );
}
