//! Review protocol v1 conformance against the app-local fixture copies:
//! addressing vectors here, schema documents in later sections.

use std::path::{Path, PathBuf};

use dif::protocol::addressing::{
    AddressInputs, create_review_paths_from_inputs, parse_origin_owner_repo, slugify,
};
use dif::protocol::guide::GuideDoc;
use dif::protocol::json_format::to_pretty_bytes;
use dif::protocol::store::{ProtocolDoc, ReadOutcome, parse_doc};
use dif::protocol::threads::ThreadsDoc;
use dif::protocol::validate::{Verdict, validate_guide, validate_threads, validate_viewed};
use dif::protocol::viewed::ViewedDoc;
use serde_json::Value;

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/review-protocol")
}

fn read_json(relative: &str) -> Value {
    let text = std::fs::read_to_string(fixtures().join(relative)).expect("fixture readable");
    serde_json::from_str(&text).expect("fixture is JSON")
}

fn text<'a>(case: &'a Value, key: &str) -> &'a str {
    case[key]
        .as_str()
        .unwrap_or_else(|| panic!("{key} missing in {case}"))
}

#[test]
fn slugify_matches_every_vector() {
    for case in read_json("paths.json")["slugifyCases"].as_array().unwrap() {
        let max_len = usize::try_from(case["maxLen"].as_u64().unwrap()).unwrap();
        let actual = slugify(text(case, "input"), max_len, text(case, "fallback"));
        assert_eq!(actual, text(case, "expected"), "{case}");
    }
}

#[test]
fn origin_parsing_matches_every_vector() {
    for case in read_json("paths.json")["originUrlCases"]
        .as_array()
        .unwrap()
    {
        let expected = case["expected"].as_array().map(|pair| {
            (
                pair[0].as_str().unwrap().to_owned(),
                pair[1].as_str().unwrap().to_owned(),
            )
        });
        assert_eq!(
            parse_origin_owner_repo(text(case, "url")),
            expected,
            "{case}"
        );
    }
}

#[test]
fn review_paths_match_every_vector() {
    for case in read_json("paths.json")["reviewPathCases"]
        .as_array()
        .unwrap()
    {
        let home = PathBuf::from(text(case, "home"));
        let common_git_dir = PathBuf::from(text(case, "commonGitDir"));
        let paths = create_review_paths_from_inputs(&AddressInputs {
            xdg_state_home: case["xdgStateHome"].as_str(),
            home: &home,
            origin_url: case["originUrl"].as_str(),
            common_git_dir: &common_git_dir,
            branch: text(case, "branch"),
            comparison: text(case, "comparison"),
        })
        .expect("valid inputs");
        let name = text(case, "name");
        assert_eq!(paths.repo_key, text(case, "expectedRepoKey"), "{name}");
        assert_eq!(paths.branch_key, text(case, "expectedBranchKey"), "{name}");
        assert_eq!(paths.scope_key, text(case, "expectedScopeKey"), "{name}");
        assert_eq!(paths.scope_slug, text(case, "expectedScopeSlug"), "{name}");
        assert_eq!(paths.pdf_name, text(case, "expectedPdfName"), "{name}");
        assert_eq!(
            paths.review_dir,
            PathBuf::from(text(case, "expectedReviewDir")),
            "{name}"
        );
    }
}

const KINDS: [&str; 3] = ["threads", "viewed", "guide"];

fn validator(kind: &str) -> fn(&Value) -> Verdict {
    match kind {
        "threads" => validate_threads,
        "viewed" => validate_viewed,
        "guide" => validate_guide,
        other => panic!("unknown kind {other}"),
    }
}

fn fixture_names(kind: &str, validity: &str) -> Vec<String> {
    let mut names: Vec<String> = std::fs::read_dir(fixtures().join(kind).join(validity))
        .unwrap()
        .flatten()
        .map(|entry| entry.file_name().to_string_lossy().into_owned())
        .filter(|name| {
            Path::new(name)
                .extension()
                .is_some_and(|extension| extension.eq_ignore_ascii_case("json"))
        })
        .collect();
    names.sort();
    names
}

#[test]
fn every_valid_fixture_validates() {
    for kind in KINDS {
        for name in fixture_names(kind, "valid") {
            let value = read_json(&format!("{kind}/valid/{name}"));
            assert_eq!(
                validator(kind)(&value),
                Verdict::Valid,
                "{kind}/valid/{name}"
            );
        }
    }
}

#[test]
fn every_invalid_fixture_fails_with_its_expected_substring() {
    let expectations = read_json("invalid_expectations.json");
    for kind in KINDS {
        let expected = expectations[kind].as_object().unwrap();
        let names = fixture_names(kind, "invalid");
        assert_eq!(
            names.len(),
            expected.len(),
            "{kind}: one expectation per fixture"
        );
        for name in names {
            let verdict = validator(kind)(&read_json(&format!("{kind}/invalid/{name}")));
            let substring = expected[&name].as_str().unwrap();
            let described = verdict
                .describe()
                .unwrap_or_else(|| panic!("{kind}/invalid/{name} validated"));
            assert!(
                described.contains(substring),
                "{kind}/invalid/{name}: {described:?} lacks {substring:?}"
            );
        }
    }
}

fn assert_round_trip<D: ProtocolDoc + std::fmt::Debug>(relative: &str) {
    let bytes = std::fs::read(fixtures().join(relative)).unwrap();
    let ReadOutcome::Valid { doc, .. } = parse_doc::<D>(bytes.clone()) else {
        panic!("{relative} did not parse");
    };
    assert_eq!(to_pretty_bytes(&doc).unwrap(), bytes, "{relative}");
}

#[test]
fn every_valid_fixture_round_trips_byte_for_byte() {
    for name in fixture_names("threads", "valid") {
        assert_round_trip::<ThreadsDoc>(&format!("threads/valid/{name}"));
    }
    for name in fixture_names("viewed", "valid") {
        assert_round_trip::<ViewedDoc>(&format!("viewed/valid/{name}"));
    }
    for name in fixture_names("guide", "valid") {
        assert_round_trip::<GuideDoc>(&format!("guide/valid/{name}"));
    }
}
