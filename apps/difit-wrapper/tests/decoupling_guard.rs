//! Guard test ensuring `apps/difit-wrapper` remains decoupled from
//! `agent-skills/` and does not carry or reference a prebuilt `bin/dif` binary.

use std::fs;
use std::path::{Path, PathBuf};

const FORBIDDEN_PATTERNS: &[&str] = &[
    "agent-skills/",
    "../get-reviewer-name.sh",
    "scripts/get-reviewer-name.sh",
    "../ensure-command.py",
    "scripts/ensure-command.py",
    "../../SKILL.md",
    "../../contracts/",
    "../../modes/",
    "../../walkthrough/",
];

fn contains_prebuilt_bin_reference(line: &str) -> bool {
    let needle = "bin/dif";
    let bytes = line.as_bytes();
    let mut search_start = 0;
    while let Some(offset) = line[search_start..].find(needle) {
        let start = search_start + offset;
        let end = start + needle.len();
        let preceded_by_dot = start > 0 && bytes[start - 1] == b'.';
        let followed_by_identifier =
            end < bytes.len() && (bytes[end].is_ascii_alphanumeric() || bytes[end] == b'_');
        if !preceded_by_dot && !followed_by_identifier {
            return true;
        }
        search_start = end;
    }
    false
}

fn collect_files(root: &Path, collected: &mut Vec<PathBuf>) {
    let entries = fs::read_dir(root)
        .unwrap_or_else(|error| panic!("failed to read {}: {error}", root.display()));
    entries
        .map(|entry_result| {
            entry_result.unwrap_or_else(|error| {
                panic!("failed to read dir entry in {}: {error}", root.display())
            })
        })
        .for_each(|entry| {
            let path = entry.path();
            let file_name = entry.file_name();
            if path.is_dir() {
                if file_name != "target" && file_name != ".git" {
                    collect_files(&path, collected);
                }
            } else {
                collected.push(path);
            }
        });
}

fn find_line_violations(relative_path: &Path, line_number: usize, line: &str) -> Vec<String> {
    let pattern_violations = FORBIDDEN_PATTERNS
        .iter()
        .filter(|pattern| line.contains(**pattern))
        .map(|pattern| {
            format!(
                "{}:{line_number}: forbidden reference `{pattern}` -> {}",
                relative_path.display(),
                line.trim()
            )
        });
    let prebuilt_violation = contains_prebuilt_bin_reference(line).then(|| {
        format!(
            "{}:{line_number}: forbidden prebuilt binary reference `bin/dif` -> {}",
            relative_path.display(),
            line.trim()
        )
    });
    pattern_violations.chain(prebuilt_violation).collect()
}

fn find_file_violations(manifest_dir: &Path, file_path: &Path) -> Vec<String> {
    let relative_path = file_path
        .strip_prefix(manifest_dir)
        .expect("collected file lives under CARGO_MANIFEST_DIR");
    if relative_path == Path::new("tests/decoupling_guard.rs") {
        return Vec::new();
    }
    let Ok(contents) = fs::read_to_string(file_path) else {
        return Vec::new();
    };
    contents
        .lines()
        .enumerate()
        .flat_map(|(line_index, line)| find_line_violations(relative_path, line_index + 1, line))
        .collect()
}

#[test]
fn bin_directory_is_absent() {
    let manifest_dir = Path::new(env!("CARGO_MANIFEST_DIR"));
    assert!(
        !manifest_dir.join("bin").exists(),
        "prebuilt bin/ directory must not exist in apps/difit-wrapper"
    );
}

#[test]
fn no_upward_agent_skills_or_legacy_bundle_references() {
    let manifest_dir = Path::new(env!("CARGO_MANIFEST_DIR"));
    let mut files = Vec::new();
    collect_files(manifest_dir, &mut files);
    files.sort();

    let violations: Vec<String> = files
        .iter()
        .flat_map(|file_path| find_file_violations(manifest_dir, file_path))
        .collect();

    assert!(
        violations.is_empty(),
        "found forbidden upward or legacy-bundle references in apps/difit-wrapper:\n{}",
        violations.join("\n")
    );
}
