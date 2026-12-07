//! The one log line shown when the repository still holds a legacy `.difit/`
//! transcript for this branch and comparison. `dif` never reads, imports,
//! or deletes legacy review files.

use std::path::{Path, PathBuf};

use crate::comparison::ComparisonKey;

/// The legacy transcript path under the old slug rules.
#[must_use]
pub fn legacy_transcript_path(
    repo_root: &Path,
    branch: &str,
    comparison: &ComparisonKey,
) -> PathBuf {
    let branch_slug = non_empty_or(legacy_slugify(branch), "branch");
    let raw_scope = comparison
        .difit_args()
        .join(" ")
        .to_lowercase()
        .replace('@', "at")
        .replace('.', "dot");
    let scope_slug = non_empty_or(legacy_slugify(&raw_scope), "diff");
    repo_root
        .join(".difit")
        .join(format!("{branch_slug}-difit-{scope_slug}.json"))
}

/// The notice line when a legacy transcript exists, checked by metadata only.
#[must_use]
pub fn legacy_notice(repo_root: &Path, branch: &str, comparison: &ComparisonKey) -> Option<String> {
    legacy_transcript_path(repo_root, branch, comparison)
        .is_file()
        .then(|| {
            "[dif] Legacy .difit review files were found for this review. They are left untouched and are not shown.".to_owned()
        })
}

/// The retired slug rule: Unicode lowercase, then non-ASCII-alphanumeric runs to dashes.
fn legacy_slugify(value: &str) -> String {
    let mut slug = String::with_capacity(value.len());
    let mut previous_was_dash = false;
    for character in value.to_lowercase().chars() {
        if character.is_ascii_alphanumeric() {
            slug.push(character);
            previous_was_dash = false;
        } else if !previous_was_dash {
            slug.push('-');
            previous_was_dash = true;
        }
    }
    slug.trim_matches('-').to_owned()
}

fn non_empty_or(value: String, fallback: &str) -> String {
    if value.is_empty() {
        fallback.to_owned()
    } else {
        value
    }
}

#[cfg(test)]
mod tests {
    use std::os::unix::fs::PermissionsExt;

    use super::*;

    #[test]
    fn names_the_transcript_by_the_old_slug_rules() {
        let path = legacy_transcript_path(
            Path::new("/r"),
            "Feat/Share",
            &ComparisonKey::parse("develop"),
        );
        assert_eq!(
            path,
            PathBuf::from("/r/.difit/feat-share-difit-at-develop.json")
        );
        let dot = legacy_transcript_path(Path::new("/r"), "x", &ComparisonKey::Uncommitted);
        assert_eq!(dot, PathBuf::from("/r/.difit/x-difit-dot.json"));
    }

    #[test]
    fn notices_an_existing_transcript_without_reading_it() {
        let tmp = tempfile::tempdir().unwrap();
        let comparison = ComparisonKey::parse("develop");
        assert_eq!(legacy_notice(tmp.path(), "feat/x", &comparison), None);
        let path = legacy_transcript_path(tmp.path(), "feat/x", &comparison);
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(&path, "[]").unwrap();
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o000)).unwrap();
        let notice = legacy_notice(tmp.path(), "feat/x", &comparison).unwrap();
        assert!(notice.contains("left untouched"), "{notice}");
        std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o600)).unwrap();
    }
}
