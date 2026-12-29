//! Placing `file` and `diff` anchors on a displayed line using difit's own
//! `/api/diff` response.
//!
//! difit has no file- or diff-level comment, so such a
//! thread renders on the first displayed line of its file. The canonical
//! anchor keeps its original location.

use serde_json::Value;

use crate::protocol::threads::{Anchor, AnchorKind, Side};

/// A difit position side.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DiffSide {
    /// The old side (`LEFT`).
    Old,
    /// The new side (`RIGHT`).
    New,
}

impl DiffSide {
    /// difit's name for the side.
    #[must_use]
    pub const fn as_str(self) -> &'static str {
        match self {
            Self::Old => "old",
            Self::New => "new",
        }
    }
}

/// Where a `file` or `diff` thread renders.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Placement {
    /// The file it renders on.
    pub file_path: String,
    /// The side.
    pub side: DiffSide,
    /// The first displayed line on that side.
    pub line: u64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct FileLines {
    path: String,
    first_new: Option<u64>,
    first_old: Option<u64>,
}

/// The first displayed line on each side of every file in one diff.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct DiffIndex {
    files: Vec<FileLines>,
}

impl DiffIndex {
    /// Index a `/api/diff` response, or `None` when it is not one.
    #[must_use]
    pub fn from_diff_json(bytes: &[u8]) -> Option<Self> {
        let value: Value = serde_json::from_slice(bytes).ok()?;
        let files = value["files"]
            .as_array()?
            .iter()
            .filter_map(file_lines)
            .collect();
        Some(Self { files })
    }

    /// Where `anchor` renders: `None` for line and range anchors (they carry
    /// their own position) and for a file or diff the diff does not show.
    #[must_use]
    pub fn place(&self, anchor: &Anchor, guide_paths: &[String]) -> Option<Placement> {
        match anchor.kind {
            AnchorKind::File => self.place_file(anchor.file.as_ref()?.as_deref()?, anchor.side),
            AnchorKind::Diff => self.place_diff(guide_paths, anchor.side),
            AnchorKind::Line | AnchorKind::Range => None,
        }
    }

    fn place_file(&self, path: &str, side: Side) -> Option<Placement> {
        let file = self.files.iter().find(|file| file.path == path)?;
        let new = file.first_new.map(|line| (DiffSide::New, line));
        let old = file.first_old.map(|line| (DiffSide::Old, line));
        let (side, line) = if side == Side::Right {
            new.or(old)
        } else {
            old.or(new)
        }?;
        Some(Placement {
            file_path: path.to_owned(),
            side,
            line,
        })
    }

    fn place_diff(&self, guide_paths: &[String], side: Side) -> Option<Placement> {
        guide_paths
            .iter()
            .map(String::as_str)
            .chain(self.files.iter().map(|file| file.path.as_str()))
            .find_map(|path| self.place_file(path, side))
    }
}

fn file_lines(file: &Value) -> Option<FileLines> {
    let path = file["path"].as_str()?.to_owned();
    let lines = file["chunks"]
        .as_array()
        .into_iter()
        .flatten()
        .flat_map(|chunk| chunk["lines"].as_array().into_iter().flatten())
        .filter(|line| !matches!(line["type"].as_str(), Some("hunk" | "header")));
    let (mut first_new, mut first_old) = (None, None);
    for line in lines {
        first_new = first_new.or_else(|| line["newLineNumber"].as_u64());
        first_old = first_old.or_else(|| line["oldLineNumber"].as_u64());
        if first_new.is_some() && first_old.is_some() {
            break;
        }
    }
    Some(FileLines {
        path,
        first_new,
        first_old,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::threads::{Anchor, AnchorKind, Side};

    const DIFF: &str = r#"{"repositoryId":"r","files":[
      {"path":"a.rs","status":"modified","chunks":[{"header":"@@ -3,2 +4,2 @@","lines":[
        {"type":"hunk","content":"@@"},
        {"type":"delete","content":"x","oldLineNumber":3},
        {"type":"add","content":"y","newLineNumber":4},
        {"type":"normal","content":"z","oldLineNumber":4,"newLineNumber":5}]}]},
      {"path":"gone.rs","status":"deleted","chunks":[{"header":"@@","lines":[
        {"type":"delete","content":"q","oldLineNumber":1}]}]}]}"#;

    fn anchor(kind: AnchorKind, file: Option<&str>, side: Side) -> Anchor {
        Anchor {
            kind,
            file: Some(file.map(ToOwned::to_owned)),
            side,
            start: Some(None),
            end: Some(None),
            commit: None,
            snapshot: None,
        }
    }

    fn placed(path: &str, side: DiffSide, line: u64) -> Placement {
        Placement {
            file_path: path.to_owned(),
            side,
            line,
        }
    }

    #[test]
    fn a_file_anchor_lands_on_its_sides_first_displayed_line() {
        let index = DiffIndex::from_diff_json(DIFF.as_bytes()).unwrap();
        let right = anchor(AnchorKind::File, Some("a.rs"), Side::Right);
        assert_eq!(
            index.place(&right, &[]),
            Some(placed("a.rs", DiffSide::New, 4))
        );
        let left = anchor(AnchorKind::File, Some("a.rs"), Side::Left);
        assert_eq!(
            index.place(&left, &[]),
            Some(placed("a.rs", DiffSide::Old, 3))
        );
    }

    #[test]
    fn a_file_without_lines_on_the_anchor_side_uses_the_other_side() {
        let index = DiffIndex::from_diff_json(DIFF.as_bytes()).unwrap();
        let gone = anchor(AnchorKind::File, Some("gone.rs"), Side::Right);
        assert_eq!(
            index.place(&gone, &[]),
            Some(placed("gone.rs", DiffSide::Old, 1))
        );
    }

    #[test]
    fn a_file_outside_the_diff_cannot_be_placed() {
        let index = DiffIndex::from_diff_json(DIFF.as_bytes()).unwrap();
        let missing = anchor(AnchorKind::File, Some("missing.rs"), Side::Right);
        assert_eq!(index.place(&missing, &[]), None);
        let line = anchor(AnchorKind::Line, Some("a.rs"), Side::Right);
        assert_eq!(
            index.place(&line, &[]),
            None,
            "line anchors need no placement"
        );
    }

    #[test]
    fn a_diff_anchor_prefers_the_first_guide_file_in_the_diff() {
        let index = DiffIndex::from_diff_json(DIFF.as_bytes()).unwrap();
        let diff = anchor(AnchorKind::Diff, None, Side::Right);
        let guide = vec!["missing.rs".to_owned(), "gone.rs".to_owned()];
        assert_eq!(
            index.place(&diff, &guide),
            Some(placed("gone.rs", DiffSide::Old, 1))
        );
        assert_eq!(
            index.place(&diff, &[]),
            Some(placed("a.rs", DiffSide::New, 4))
        );
    }

    #[test]
    fn an_unreadable_diff_has_no_index() {
        assert_eq!(DiffIndex::from_diff_json(b"<html>"), None);
    }

    #[test]
    fn a_diff_anchor_skips_files_without_displayed_lines() {
        let diff = br#"{"files":[{"path":"binary.png","chunks":[]},
            {"path":"source.rs","chunks":[{"lines":[{"type":"add","newLineNumber":1}]}]}]}"#;
        let index = DiffIndex::from_diff_json(diff).unwrap();
        let guide = ["binary.png".to_owned()];
        assert_eq!(
            index.place(&anchor(AnchorKind::Diff, None, Side::Right), &guide),
            Some(placed("source.rs", DiffSide::New, 1))
        );
    }
}
