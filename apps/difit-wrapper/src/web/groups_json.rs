//! Serve the v1 guide with live comment counts and viewed status.

use serde_json::{Value, json};

use crate::github::content::PrContent;
use crate::protocol::guide::{GuideDoc, GuideGroup};
use crate::protocol::store::ReadOutcome;
use crate::protocol::threads::ThreadsDoc;
use crate::protocol::viewed::{ViewedDoc, ViewedStatus};

/// What the response is built from.
pub struct GroupsSources<'a> {
    /// The strict read of `guide.json`.
    pub guide: &'a ReadOutcome<GuideDoc>,
    /// `threads.json`, when readable.
    pub threads: Option<&'a ThreadsDoc>,
    /// Private PR content.
    pub content: &'a PrContent,
    /// `viewed.json`, when readable.
    pub viewed: Option<&'a ViewedDoc>,
    /// Open file and diff threads the current diff cannot show.
    pub not_shown: usize,
}

/// Build the response.
#[must_use]
pub fn groups_json(sources: &GroupsSources<'_>) -> Value {
    let (status, message, doc) = match sources.guide {
        ReadOutcome::Valid { doc, .. } => ("ok", None, Some(doc)),
        ReadOutcome::Missing => ("missing", Some("No diff guide yet.".to_owned()), None),
        ReadOutcome::Corrupt(reason) => ("invalid", Some(reason.clone()), None),
        ReadOutcome::Newer(reason) => ("newer", Some(reason.clone()), None),
    };
    let groups: Vec<Value> = doc
        .map(|doc| {
            doc.groups
                .iter()
                .map(|group| group_json(group, sources))
                .collect()
        })
        .unwrap_or_default();
    json!({
        "status": status,
        "message": message,
        "comparison": doc.map(|doc| doc.comparison.clone()),
        "generatedAt": doc.map(|doc| doc.generated_at.clone()),
        "groups": groups,
        "notShown": sources.not_shown,
        "progress": progress(doc, sources.viewed),
    })
}

fn group_json(group: &GuideGroup, sources: &GroupsSources<'_>) -> Value {
    let files: Vec<Value> = group
        .files
        .iter()
        .map(|file| {
            json!({
                "path": file.path,
                "tag": file.tag,
                "openThreads": open_threads(sources.threads, &file.path),
                "prThreads": pr_threads(sources.content, &file.path),
                "viewed": viewed_state(sources.viewed, &file.path),
            })
        })
        .collect();
    json!({
        "n": group.n,
        "kind": group.kind,
        "ticket": group.ticket.clone().flatten(),
        "name": group.name,
        "orient": group.orient,
        "files": files,
    })
}

fn open_threads(threads: Option<&ThreadsDoc>, path: &str) -> usize {
    threads.map_or(0, |doc| {
        doc.threads
            .iter()
            .filter(|thread| {
                thread.is_open()
                    && thread.anchor.file.as_ref().and_then(Option::as_deref) == Some(path)
            })
            .count()
    })
}

fn pr_threads(content: &PrContent, path: &str) -> usize {
    content
        .threads
        .iter()
        .filter(|thread| thread["filePath"].as_str() == Some(path))
        .count()
}

fn viewed_state(viewed: Option<&ViewedDoc>, path: &str) -> &'static str {
    match viewed
        .and_then(|doc| doc.files.get(path))
        .map(|entry| entry.state)
    {
        Some(ViewedStatus::Viewed) => "VIEWED",
        Some(ViewedStatus::Dismissed) => "DISMISSED",
        _ => "UNVIEWED",
    }
}

fn progress(doc: Option<&GuideDoc>, viewed: Option<&ViewedDoc>) -> Value {
    let reviewable: Vec<&str> = doc.map_or_else(Vec::new, |doc| {
        doc.groups
            .iter()
            .filter(|group| group.kind != "generated")
            .flat_map(|group| group.files.iter().map(|file| file.path.as_str()))
            .collect()
    });
    let done = reviewable
        .iter()
        .filter(|path| viewed_state(viewed, path) == "VIEWED")
        .count();
    json!({ "viewed": done, "total": reviewable.len() })
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;
    use crate::protocol::store::parse_doc;

    const GUIDE: &str = r#"{"version": 1, "comparison": "develop", "generatedAt": "2026-12-07T00:00:00Z", "groups": [
        {"n": 1, "kind": "feature", "name": "core", "orient": "o", "files": [{"path": "src/a.rs", "tag": "t"}, {"path": "src/b.rs", "tag": ""}]},
        {"n": 2, "kind": "generated", "ticket": null, "name": "lock", "orient": "", "files": [{"path": "pnpm-lock.yaml", "tag": ""}]}]}"#;

    const THREADS: &str = r#"{"version": 1, "threads": [
        {"id": "t1", "anchor": {"kind": "line", "file": "src/a.rs", "side": "RIGHT", "start": 1, "end": 1}, "state": "open", "outdated": false, "category": "finding",
         "messages": [{"id": "m1", "author": "a", "authorRole": "agent", "body": "b", "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"}]},
        {"id": "t2", "anchor": {"kind": "file", "file": "src/a.rs", "side": "RIGHT"}, "state": "resolved", "outdated": false, "category": "comment",
         "messages": [{"id": "m2", "author": "a", "authorRole": "human", "body": "b", "createdAt": "2026-12-07T00:00:00Z", "updatedAt": "2026-12-07T00:00:00Z"}]}]}"#;

    const VIEWED: &str = r#"{"version": 1, "files": {
        "src/a.rs": {"state": "VIEWED", "contentHash": null, "updatedAt": "2026-12-07T00:00:00Z", "source": "local"},
        "src/b.rs": {"state": "DISMISSED", "contentHash": null, "updatedAt": "2026-12-07T00:00:00Z", "source": "local"},
        "pnpm-lock.yaml": {"state": "VIEWED", "contentHash": null, "updatedAt": "2026-12-07T00:00:00Z", "source": "local"}}}"#;

    fn valid<D: crate::protocol::store::ProtocolDoc>(text: &str) -> D {
        let ReadOutcome::Valid { doc, .. } = parse_doc::<D>(text.as_bytes().to_vec()) else {
            panic!("{text}")
        };
        doc
    }

    #[test]
    fn a_valid_guide_carries_live_badges_and_reviewable_progress() {
        let guide = parse_doc::<GuideDoc>(GUIDE.as_bytes().to_vec());
        let threads: ThreadsDoc = valid(THREADS);
        let viewed: ViewedDoc = valid(VIEWED);
        let content = PrContent {
            threads: vec![json!({"id": "gh-1", "filePath": "src/b.rs", "messages": []})],
            local_replies: Vec::new(),
        };
        let body = groups_json(&GroupsSources {
            guide: &guide,
            threads: Some(&threads),
            content: &content,
            viewed: Some(&viewed),
            not_shown: 2,
        });
        assert_eq!(body["status"], "ok");
        assert_eq!(body["comparison"], "develop");
        let files = &body["groups"][0]["files"];
        assert_eq!(
            (
                files[0]["openThreads"].as_u64(),
                files[0]["prThreads"].as_u64()
            ),
            (Some(1), Some(0))
        );
        assert_eq!(
            (
                files[1]["openThreads"].as_u64(),
                files[1]["prThreads"].as_u64()
            ),
            (Some(0), Some(1))
        );
        assert_eq!(
            (files[0]["viewed"].as_str(), files[1]["viewed"].as_str()),
            (Some("VIEWED"), Some("DISMISSED"))
        );
        assert_eq!(body["groups"][1]["ticket"], json!(null));
        assert_eq!(
            body["progress"],
            json!({"viewed": 1, "total": 2}),
            "generated groups are not reviewable"
        );
        assert_eq!(body["notShown"], 2);
    }

    #[test]
    fn a_missing_invalid_or_newer_guide_fails_soft_with_a_status() {
        for (bytes, status) in [
            (None, "missing"),
            (Some("[]"), "invalid"),
            (Some(r#"{"version": 2}"#), "newer"),
        ] {
            let guide = bytes.map_or(ReadOutcome::Missing, |text| {
                parse_doc::<GuideDoc>(text.as_bytes().to_vec())
            });
            let body = groups_json(&GroupsSources {
                guide: &guide,
                threads: None,
                content: &PrContent::default(),
                viewed: None,
                not_shown: 0,
            });
            assert_eq!(body["status"], status);
            assert!(body["message"].is_string(), "{status}");
            assert_eq!(body["groups"], json!([]));
            assert_eq!(body["progress"], json!({"viewed": 0, "total": 0}));
        }
    }
}
