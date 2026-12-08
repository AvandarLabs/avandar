use super::mime;

/// Check shell styling, client scripts, and cache headers.
pub fn assert_assets(base: &str) {
    let css = ureq::get(&format!("{base}/__wrap/shell.css"))
        .call()
        .unwrap();
    assert_eq!(mime(&css), "text/css");
    let css_text = css.into_body().read_to_string().unwrap();
    assert_sidebar_styles(&css_text);
    assert_header_styles(&css_text);
    assert_script(base);
}

fn assert_sidebar_styles(css_text: &str) {
    assert!(
        css_text.contains("font-size: 13.5px;"),
        "diff summary font size should be 1px larger"
    );
    assert!(
        css_text.contains(".diff-summary ul"),
        "diff summary bullets should have compact list styling"
    );
    assert!(
        css_text.contains(".grp-orient {\n  font-size: 13.5px;"),
        "group summary font size should be 1.5px larger"
    );
    assert!(
        css_text.contains(".nav-item.active:hover {\n  background:"),
        "active full diff nav item should show a distinct hover background"
    );
    assert!(
        css_text.contains(".grp-block.active .grp-head:hover {\n  background:"),
        "active group headings should still show a distinct hover background"
    );
    assert!(
        css_text
            .contains(".files {\n  max-height: 45vh;\n  overflow-y: auto;\n  overflow-x: hidden;"),
        "expanded group file lists should scroll independently"
    );
    assert!(
        css_text.contains(".grp-body {\n  display: grid;\n  grid-template-rows: 1fr;"),
        "the expanded accordion should size to its content, not a fixed max-height"
    );
    assert!(
        css_text.contains(".grp-body-inner {\n  overflow: hidden;\n  min-height: 0;"),
        "the accordion's inner wrapper should clip only while it collapses"
    );
    assert!(
        css_text.contains(".test-plan-panel {\n  padding: 8px 6px 16px;\n  color: var(--ink-2);\n  font-size: 13.5px;"),
        "test plan base font size should be 1px larger"
    );
    assert!(
        css_text.contains("font-size: 12.5px;"),
        "test plan code blocks should be 1px larger"
    );
}

fn assert_header_styles(css_text: &str) {
    assert!(
        css_text.contains(".tb-left {\n  display: flex;\n  align-items: center;\n  gap: 9px;\n  min-width: 0;\n  width: 100%;"),
        "the header's left column must fill only its grid track, so it never runs under the centered view title"
    );
    assert!(
        css_text.contains(
            ".gh-bar {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex: 1 1 auto;"
        ),
        "the GitHub bar takes the header's free space and keeps its buttons whole"
    );
    assert!(
        css_text.contains("  flex: 1 1 0;\n  width: 0;\n  max-width: 340px;"),
        "a long GitHub notice only fills leftover space and ellipsizes, never squeezing the branch title"
    );
    assert!(
        css_text.contains(".tip {\n  position: fixed;")
            && css_text.contains("  white-space: pre-line;"),
        "the shell tooltip keeps line breaks for multi-line tips"
    );
}

fn assert_script(base: &str) {
    let js_resp = ureq::get(&format!("{base}/__wrap/shell.js"))
        .call()
        .unwrap();
    // Our own frontend must never be cached, else a browser keeps running a stale
    // copy after `dif` relaunches with a rebuilt frontend.
    assert!(
        js_resp
            .headers()
            .get("Cache-Control")
            .and_then(|c| c.to_str().ok())
            .is_some_and(|c| c.contains("no-store")),
        "shell.js must be served no-store"
    );
    let js = js_resp.into_body().read_to_string().unwrap();
    assert!(js.contains("selectView"), "serves shell.js");
    assert!(
        js.contains("renderSummaryMarkdown"),
        "summary markdown renderer supports bullets"
    );
    assert!(
        js.contains("<ul>"),
        "summary bullet renderer emits unordered lists"
    );
    assert!(
        js.contains("data-group-block"),
        "group block should carry a click target"
    );
    assert!(
        js.contains("closest(\"[data-group-block]\")"),
        "clicking inside a group block should select the group"
    );
}
