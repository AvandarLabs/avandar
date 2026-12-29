//! `GET /__wrap/walkthrough`: the walkthrough PDF when present, else
//! `walkthrough.md`, else 404, always uncacheable.

use std::path::PathBuf;

use tiny_http::Request;

use super::server::{Ctx, send_bytes_nostore};
use crate::protocol::addressing::ReviewPaths;

/// The file to serve and its content type.
#[must_use]
pub fn walkthrough_file(review: &ReviewPaths) -> Option<(PathBuf, &'static str)> {
    let pdf = review.walkthrough_pdf();
    if pdf.is_file() {
        return Some((pdf, "application/pdf"));
    }
    let markdown = review.walkthrough_md();
    markdown
        .is_file()
        .then_some((markdown, "text/markdown; charset=utf-8"))
}

/// `pdf`, `markdown`, or `None`, for the shell's link.
#[must_use]
pub fn walkthrough_kind(review: &ReviewPaths) -> Option<&'static str> {
    walkthrough_file(review).map(|(_, content_type)| {
        if content_type == "application/pdf" {
            "pdf"
        } else {
            "markdown"
        }
    })
}

/// Serve the walkthrough.
pub fn serve(request: Request, ctx: &Ctx) -> std::io::Result<()> {
    let found = walkthrough_file(&ctx.review)
        .and_then(|(path, content_type)| std::fs::read(path).ok().map(|body| (body, content_type)));
    match found {
        Some((body, content_type)) => send_bytes_nostore(request, 200, content_type, body),
        None => send_bytes_nostore(request, 404, "text/plain; charset=utf-8", Vec::new()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::addressing::{AddressInputs, create_review_paths_from_inputs};

    #[test]
    fn prefers_the_pdf_then_the_markdown() {
        let tmp = tempfile::tempdir().unwrap();
        let state = tmp.path().display().to_string();
        let review = create_review_paths_from_inputs(&AddressInputs {
            xdg_state_home: Some(&state),
            home: tmp.path(),
            origin_url: None,
            common_git_dir: tmp.path(),
            branch: "b",
            comparison: "develop",
        })
        .unwrap();
        std::fs::create_dir_all(review.walkthrough_pdf().parent().unwrap()).unwrap();
        assert_eq!(walkthrough_kind(&review), None);
        std::fs::write(review.walkthrough_md(), "# walk").unwrap();
        assert_eq!(
            walkthrough_file(&review).map(|(_, kind)| kind),
            Some("text/markdown; charset=utf-8")
        );
        assert_eq!(walkthrough_kind(&review), Some("markdown"));
        std::fs::write(review.walkthrough_pdf(), b"%PDF").unwrap();
        assert_eq!(
            walkthrough_file(&review).map(|(_, kind)| kind),
            Some("application/pdf")
        );
        assert_eq!(walkthrough_kind(&review), Some("pdf"));
    }
}
