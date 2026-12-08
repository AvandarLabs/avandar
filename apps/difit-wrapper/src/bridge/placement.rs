//! File and diff anchor placement, cached per difit diff signature (the
//! repository diff signature plus difit's `/api/diff` query). The diff is
//! fetched only when an open file or diff thread needs placing.

use std::collections::{BTreeMap, HashSet};

use super::anchors::{DiffIndex, Placement};
use crate::protocol::threads::{AnchorKind, ThreadsDoc};

/// Where each open file or diff thread renders, and which cannot.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Placements {
    /// Placed threads by id.
    pub by_thread: BTreeMap<String, Placement>,
    /// Open file or diff threads the current diff cannot show.
    pub unplaced: HashSet<String>,
    /// Whether difit successfully supplied the diff used for placement.
    pub diff_available: bool,
}

/// The cached diff index and the key it was built for.
#[derive(Debug, Default)]
pub struct PlacementCache {
    key: Option<String>,
    index: Option<DiffIndex>,
}

impl PlacementCache {
    /// Place every open file and diff thread in `doc`. `guide_paths` and
    /// `fetch` run only when such a thread exists; `fetch` runs again only
    /// when `key` changed or the last fetch failed.
    pub fn placements(
        &mut self,
        doc: &ThreadsDoc,
        key: &str,
        guide_paths: impl FnOnce() -> Vec<String>,
        fetch: impl FnOnce() -> Option<Vec<u8>>,
    ) -> Placements {
        let wanted: Vec<_> = doc
            .threads
            .iter()
            .filter(|thread| {
                thread.is_open()
                    && matches!(thread.anchor.kind, AnchorKind::File | AnchorKind::Diff)
            })
            .collect();
        if wanted.is_empty() {
            return Placements::default();
        }
        if self.key.as_deref() != Some(key) || self.index.is_none() {
            self.index = fetch().and_then(|bytes| DiffIndex::from_diff_json(&bytes));
            self.key = self.index.is_some().then(|| key.to_owned());
        }
        let guide_paths = guide_paths();
        let mut placements = Placements {
            diff_available: self.index.is_some(),
            ..Placements::default()
        };
        for thread in wanted {
            match self
                .index
                .as_ref()
                .and_then(|index| index.place(&thread.anchor, &guide_paths))
            {
                Some(placement) => {
                    placements.by_thread.insert(thread.id.clone(), placement);
                }
                None => {
                    placements.unplaced.insert(thread.id.clone());
                }
            }
        }
        placements
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::threads::{
        Anchor, AnchorKind, AuthorRole, Category, Message, Side, Thread, ThreadState,
    };

    const DIFF: &[u8] = br#"{"files":[{"path":"a.rs","chunks":[{"lines":[{"type":"add","content":"x","newLineNumber":2}]}]}]}"#;

    fn file_thread(id: &str, file: &str) -> Thread {
        Thread {
            id: id.into(),
            anchor: Anchor {
                kind: AnchorKind::File,
                file: Some(Some(file.into())),
                side: Side::Right,
                start: Some(None),
                end: Some(None),
                commit: None,
                snapshot: None,
            },
            state: ThreadState::Open,
            outdated: false,
            category: Category::Comment,
            severity: None,
            messages: vec![Message {
                id: format!("{id}-m"),
                author: "jp".into(),
                author_role: AuthorRole::Human,
                body: "b".into(),
                created_at: "2026-12-07T00:00:00Z".into(),
                updated_at: "2026-12-07T00:00:00Z".into(),
            }],
        }
    }

    #[test]
    fn line_only_reviews_never_fetch_the_diff() {
        let mut cache = PlacementCache::default();
        let placements =
            cache.placements(&ThreadsDoc::empty(), "sig", Vec::new, || panic!("no fetch"));
        assert_eq!(placements, Placements::default());
    }

    #[test]
    fn placements_are_cached_per_key_and_unplaceable_threads_are_reported() {
        let doc = ThreadsDoc {
            version: 1,
            threads: vec![file_thread("in", "a.rs"), file_thread("out", "z.rs")],
        };
        let mut cache = PlacementCache::default();
        let mut fetches = 0;
        let mut fetch = || {
            fetches += 1;
            Some(DIFF.to_vec())
        };
        let first = cache.placements(&doc, "sig-1", Vec::new, &mut fetch);
        let _ = cache.placements(&doc, "sig-1", Vec::new, &mut fetch);
        let _ = cache.placements(&doc, "sig-2", Vec::new, &mut fetch);
        assert_eq!(fetches, 2);
        assert_eq!(first.by_thread["in"].line, 2);
        assert!(first.unplaced.contains("out"));
    }
}
