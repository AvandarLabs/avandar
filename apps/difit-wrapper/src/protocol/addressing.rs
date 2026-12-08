//! Review protocol v1 addressing.
//!
//! Derives slugs, hashes, keys, and the review directory. Git probes live in
//! `git_inputs`.

use std::path::{Path, PathBuf};

use anyhow::{Result, bail};

pub use super::origin::parse_origin_owner_repo;

/// The directory under the XDG state root that holds every review.
pub const APP_NAMESPACE: &str = "ava-review";

const FNV_OFFSET_BASIS: u32 = 0x811c_9dc5;
const FNV_PRIME: u32 = 0x0100_0193;

/// 32-bit FNV-1a over `bytes` with wrapping arithmetic.
#[must_use]
pub fn fnv1a_32(bytes: &[u8]) -> u32 {
    bytes.iter().fold(FNV_OFFSET_BASIS, |hash, byte| {
        (hash ^ u32::from(*byte)).wrapping_mul(FNV_PRIME)
    })
}

/// [`fnv1a_32`] as eight lowercase, zero-padded hex digits.
#[must_use]
pub fn fnv1a_32_hex(bytes: &[u8]) -> String {
    format!("{:08x}", fnv1a_32(bytes))
}

/// Build an ASCII slug, or use the fallback when empty.
///
/// Fold uppercase letters, collapse separators, trim dashes, and truncate to
/// `max_len` bytes.
#[must_use]
pub fn slugify(value: &str, max_len: usize, fallback: &str) -> String {
    let mut slug = String::with_capacity(value.len());
    let mut previous_was_dash = false;
    for character in value.chars() {
        let folded = character.to_ascii_lowercase();
        if folded.is_ascii_lowercase() || folded.is_ascii_digit() {
            slug.push(folded);
            previous_was_dash = false;
        } else if !previous_was_dash && !slug.is_empty() {
            slug.push('-');
            previous_was_dash = true;
        }
    }
    let trimmed = slug.trim_end_matches('-');
    let truncated = if trimmed.len() > max_len {
        trimmed[..max_len].trim_end_matches('-')
    } else {
        trimmed
    };
    if truncated.is_empty() {
        fallback.to_owned()
    } else {
        truncated.to_owned()
    }
}

/// Whether `path` is a safe, non-empty POSIX repo-relative path: no `\`, NUL,
/// CR, LF, leading or trailing `/`, empty segment, `.`, `..`, or `.git`.
#[must_use]
pub fn is_safe_repo_path(path: &str) -> bool {
    if path.is_empty() || path.starts_with('/') || path.ends_with('/') {
        return false;
    }
    if path.contains(['\\', '\0', '\r', '\n']) {
        return false;
    }
    path.split('/')
        .all(|segment| !matches!(segment, "" | "." | "..") && !segment.eq_ignore_ascii_case(".git"))
}

/// `<XDG_STATE_HOME>/ava-review` when the variable is set and absolute, else
/// `<home>/.local/state/ava-review`.
#[must_use]
pub fn resolve_xdg_state_root(xdg_state_home: Option<&str>, home: &Path) -> PathBuf {
    let root = match xdg_state_home {
        Some(value) if !value.is_empty() && Path::new(value).is_absolute() => {
            Path::new(value).join(APP_NAMESPACE)
        }
        _ => home.join(".local").join("state").join(APP_NAMESPACE),
    };
    normalize_path_spelling(&root)
}

/// Drop `.` components and repeated separators without resolving `..`,
/// keeping a leading `//`. Shared by every XDG root `dif` derives.
pub(crate) fn normalize_path_spelling(path: &Path) -> PathBuf {
    let bytes = path.as_os_str().as_encoded_bytes();
    let preserve_double_slash = bytes.starts_with(b"//") && !bytes.starts_with(b"///");
    let mut normalized = if preserve_double_slash {
        PathBuf::from("//")
    } else {
        PathBuf::new()
    };
    for component in path.components() {
        if component == std::path::Component::CurDir {
            continue;
        }
        if preserve_double_slash && component == std::path::Component::RootDir {
            continue;
        }
        normalized.push(component.as_os_str());
    }
    normalized
}

/// `<owner>/<repo>` from `origin`, else `_local/<slug>-<hash>` of the
/// canonical common git directory.
#[must_use]
pub fn build_repo_key(origin_url: Option<&str>, common_git_dir: &Path) -> String {
    if let Some((owner, repo)) = origin_url.and_then(parse_origin_owner_repo) {
        return format!("{owner}/{repo}");
    }
    let own_name = file_name_text(common_git_dir);
    let parent_name = common_git_dir
        .parent()
        .map(file_name_text)
        .unwrap_or_default();
    let dir_name = if own_name == ".git" && !parent_name.is_empty() {
        parent_name
    } else {
        own_name
    };
    let dir_slug = slugify(&dir_name, 32, "repo");
    let root_hash = fnv1a_32_hex(common_git_dir.to_string_lossy().as_bytes());
    format!("_local/{dir_slug}-{root_hash}")
}

fn file_name_text(path: &Path) -> String {
    path.file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_default()
}

/// `(branch_slug, branch_key)` for `branch`.
#[must_use]
pub fn build_branch_key(branch: &str) -> (String, String) {
    let branch_slug = slugify(branch, 40, "branch");
    let branch_key = format!("{branch_slug}-{}", fnv1a_32_hex(branch.as_bytes()));
    (branch_slug, branch_key)
}

/// The canonical comparison and its scope slug and key.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ScopeParts {
    /// The trimmed comparison (`.`, `working`, `staged`, or a base ref).
    pub comparison: String,
    /// `dot`, `working`, `staged`, or `at-<slug>`.
    pub scope_slug: String,
    /// The review directory's scope component.
    pub scope_key: String,
}

/// The scope parts for `comparison`, or `None` when it trims to empty.
#[must_use]
pub fn build_scope_parts(comparison: &str) -> Option<ScopeParts> {
    let canonical = comparison.trim_matches(super::is_python_whitespace);
    let (scope_slug, scope_key) = match canonical {
        "" => return None,
        "." => ("dot".to_owned(), "dot".to_owned()),
        "working" | "staged" => (canonical.to_owned(), canonical.to_owned()),
        base_ref => {
            let slug = format!("at-{}", slugify(base_ref, 37, "diff"));
            let key = format!("{slug}-{}", fnv1a_32_hex(base_ref.as_bytes()));
            (slug, key)
        }
    };
    Some(ScopeParts {
        comparison: canonical.to_owned(),
        scope_slug,
        scope_key,
    })
}

/// Everything addressing needs, already resolved from git and the environment.
#[derive(Debug, Clone, Copy)]
pub struct AddressInputs<'a> {
    /// The raw `XDG_STATE_HOME` value, if set.
    pub xdg_state_home: Option<&'a str>,
    /// The user's home directory.
    pub home: &'a Path,
    /// `git remote get-url origin`, if any.
    pub origin_url: Option<&'a str>,
    /// The canonical common git directory.
    pub common_git_dir: &'a Path,
    /// The branch name (or `detached-…`).
    pub branch: &'a str,
    /// The comparison argument (trimmed here).
    pub comparison: &'a str,
}

/// One review's directory and keys, field for field what the protocol's
/// `resolve-dir` reports, plus the state root and branch slug.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReviewPaths {
    /// `<XDG_STATE_HOME>/ava-review` or its home fallback.
    pub xdg_state_root: PathBuf,
    /// `<root>/<repo-key>/<branch-key>/<scope-key>`.
    pub review_dir: PathBuf,
    /// `<owner>/<repo>` or `_local/<slug>-<hash>`.
    pub repo_key: String,
    /// `<branch-slug>-<hash>`.
    pub branch_key: String,
    /// `dot`, `working`, `staged`, or `at-<slug>-<hash>`.
    pub scope_key: String,
    /// The branch name.
    pub branch: String,
    /// The branch slug (40 bytes at most).
    pub branch_slug: String,
    /// The canonical comparison.
    pub comparison: String,
    /// The scope slug.
    pub scope_slug: String,
    /// `<branch-slug>--<scope-slug>-walkthrough.pdf`.
    pub pdf_name: String,
}

impl ReviewPaths {
    /// `threads.json`.
    #[must_use]
    pub fn threads_json(&self) -> PathBuf {
        self.review_dir.join("threads.json")
    }
    /// `viewed.json`.
    #[must_use]
    pub fn viewed_json(&self) -> PathBuf {
        self.review_dir.join("viewed.json")
    }
    /// `guide.json`.
    #[must_use]
    pub fn guide_json(&self) -> PathBuf {
        self.review_dir.join("guide.json")
    }
    /// `guide.md`.
    #[must_use]
    pub fn guide_md(&self) -> PathBuf {
        self.review_dir.join("guide.md")
    }
    /// `summary.md`.
    #[must_use]
    pub fn summary_md(&self) -> PathBuf {
        self.review_dir.join("summary.md")
    }
    /// `test-plan.md`.
    #[must_use]
    pub fn test_plan_md(&self) -> PathBuf {
        self.review_dir.join("test-plan.md")
    }
    /// `walkthrough.md`.
    #[must_use]
    pub fn walkthrough_md(&self) -> PathBuf {
        self.review_dir.join("walkthrough.md")
    }
    /// `pdfs/<pdfName>`.
    #[must_use]
    pub fn walkthrough_pdf(&self) -> PathBuf {
        self.review_dir.join("pdfs").join(&self.pdf_name)
    }
}

/// Build [`ReviewPaths`] from resolved inputs. Fails only when the
/// comparison trims to empty.
pub fn create_review_paths_from_inputs(inputs: &AddressInputs<'_>) -> Result<ReviewPaths> {
    let Some(scope) = build_scope_parts(inputs.comparison) else {
        bail!("Comparison scope must not be empty.");
    };
    let xdg_state_root = resolve_xdg_state_root(inputs.xdg_state_home, inputs.home);
    let repo_key = build_repo_key(inputs.origin_url, inputs.common_git_dir);
    let (branch_slug, branch_key) = build_branch_key(inputs.branch);
    let review_dir = xdg_state_root
        .join(&repo_key)
        .join(&branch_key)
        .join(&scope.scope_key);
    Ok(ReviewPaths {
        pdf_name: format!("{branch_slug}--{}-walkthrough.pdf", scope.scope_slug),
        xdg_state_root,
        review_dir,
        repo_key,
        branch_key,
        scope_key: scope.scope_key,
        branch: inputs.branch.to_owned(),
        branch_slug,
        comparison: scope.comparison,
        scope_slug: scope.scope_slug,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fnv_of_nothing_is_the_offset_basis() {
        assert_eq!(fnv1a_32_hex(b""), "811c9dc5");
    }

    #[test]
    fn slugify_folds_only_ascii_letters() {
        // A non-ASCII capital is a separator, never a folded letter.
        assert_eq!(slugify("\u{130}stanbul", 40, "x"), "stanbul");
        assert_eq!(slugify("a\u{130}b", 40, "x"), "a-b");
    }

    #[test]
    fn slugify_trims_a_dash_the_truncation_exposed() {
        assert_eq!(slugify("ab-cd", 3, "x"), "ab");
    }

    #[test]
    fn scope_parts_trim_and_reject_empty() {
        let parts = build_scope_parts("  develop ").unwrap();
        assert_eq!(parts.comparison, "develop");
        assert_eq!(parts.scope_key, "at-develop-a942e91a");
        assert_eq!(build_scope_parts("   "), None);
        assert_eq!(build_scope_parts(".").unwrap().scope_key, "dot");
    }

    #[test]
    fn safe_paths_reject_every_unsafe_form() {
        assert!(is_safe_repo_path("src/a.rs"));
        for unsafe_path in [
            "", "/a", "a/", "a//b", "./a", "a/../b", ".git/x", "a/.GIT", "a\\b", "a\nb",
        ] {
            assert!(!is_safe_repo_path(unsafe_path), "{unsafe_path:?}");
        }
    }

    #[test]
    fn scope_trims_python_whitespace_controls() {
        assert_eq!(
            build_scope_parts("\u{1c}working\u{1f}").unwrap().scope_key,
            "working"
        );
    }

    #[test]
    fn relative_xdg_falls_back_to_home() {
        assert_eq!(
            resolve_xdg_state_root(Some("rel"), Path::new("/h")),
            PathBuf::from("/h/.local/state/ava-review")
        );
        assert_eq!(
            resolve_xdg_state_root(Some("/x"), Path::new("/h")),
            PathBuf::from("/x/ava-review")
        );
    }

    #[test]
    fn state_root_normalizes_spelling_without_resolving_parents() {
        let root = resolve_xdg_state_root(Some("/tmp/state//./review/../other"), Path::new("/h"));
        assert_eq!(root.as_os_str(), "/tmp/state/review/../other/ava-review");
    }

    #[test]
    fn relative_home_fallback_omits_leading_dot() {
        for (home, expected) in [
            ("./home", "home/.local/state/ava-review"),
            (".", ".local/state/ava-review"),
            ("./../home", "../home/.local/state/ava-review"),
        ] {
            let root = resolve_xdg_state_root(Some("relative"), Path::new(home));
            assert_eq!(root.as_os_str(), expected);
        }
    }
}
