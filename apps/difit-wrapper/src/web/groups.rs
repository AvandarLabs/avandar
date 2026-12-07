//! Read the strict v1 guide roster for the browser shell.
//!
//! The guide roster from strict v1 `guide.json`: the per-group file sets the
//! `/api/diff` filter needs. Everything fails soft: a missing, invalid, or
//! newer guide yields no groups, so the shell still serves the full view.

use std::collections::HashSet;
use std::path::Path;

use crate::protocol::guide::{GuideDoc, GuideGroup};
use crate::protocol::store::{ReadOutcome, read_doc};

/// The guide's groups, or none.
#[derive(Debug, Clone, Default)]
pub struct Groups {
    /// Groups in guide order.
    pub groups: Vec<GuideGroup>,
}

impl Groups {
    /// Read the groups from a valid v1 `guide.json`, else none.
    #[must_use]
    pub fn load(path: &Path) -> Self {
        match read_doc::<GuideDoc>(path) {
            ReadOutcome::Valid { doc, .. } => Self { groups: doc.groups },
            _ => Self::default(),
        }
    }

    /// The paths in group `n` (empty when `n` is unknown).
    #[must_use]
    pub fn allowed(&self, n: u32) -> HashSet<String> {
        self.groups
            .iter()
            .filter(|group| group.n == n)
            .flat_map(|group| group.files.iter().map(|file| file.path.clone()))
            .collect()
    }

    /// Every guide path, for the "new files not in guide" complement.
    #[must_use]
    pub fn all_files(&self) -> HashSet<String> {
        self.groups
            .iter()
            .flat_map(|group| group.files.iter().map(|file| file.path.clone()))
            .collect()
    }
}

/// The groups array served at `/__wrap/groups.json` (`[]` without a valid guide).
#[must_use]
pub fn read_roster(path: &Path) -> Vec<u8> {
    serde_json::to_vec(&Groups::load(path).groups).unwrap_or_else(|_| b"[]".to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    const GUIDE: &str = r#"{"version": 1, "comparison": "develop", "generatedAt": "2026-12-07T00:00:00Z",
      "groups": [
        {"n": 1, "kind": "bug", "ticket": "PP-39", "name": "ordering", "orient": "x",
         "files": [{"path": "src/a.ts", "tag": "t"}, {"path": "src/b.ts", "tag": ""}]},
        {"n": 3, "kind": "enhancement", "name": "pill", "orient": "", "files": [{"path": "src/c.ts", "tag": ""}]}]}"#;

    fn write(text: &str) -> tempfile::NamedTempFile {
        let file = tempfile::NamedTempFile::new().unwrap();
        std::fs::write(file.path(), text).unwrap();
        file
    }

    #[test]
    fn a_v1_guide_yields_group_file_sets() {
        let file = write(GUIDE);
        let groups = Groups::load(file.path());
        assert_eq!(
            groups.allowed(1),
            HashSet::from(["src/a.ts".to_owned(), "src/b.ts".to_owned()])
        );
        assert!(groups.allowed(99).is_empty());
        assert_eq!(groups.all_files().len(), 3);
    }

    #[test]
    fn a_missing_invalid_or_legacy_guide_offers_no_groups() {
        assert!(
            Groups::load(Path::new("/no/such/guide.json"))
                .groups
                .is_empty()
        );
        for text in [
            "not json",
            "[{\"n\": 1, \"files\": [{\"path\": \"a\"}]}]",
            "{\"version\": 2}",
        ] {
            assert!(Groups::load(write(text).path()).groups.is_empty(), "{text}");
        }
        assert_eq!(read_roster(Path::new("/no/such/guide.json")), b"[]");
    }
}
