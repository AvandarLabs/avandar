//! Links the helper against one verified `DuckDB` kit.
//!
//! Every directive applies to the helper binary only. A `rustc-link-lib`
//! directive would attach the kit to the library as well, and so to every app
//! that uses the broker.

use std::{
    cmp::Ordering,
    env, fs,
    io::Write,
    path::{Path, PathBuf},
    process::Command,
};

use serde_json::Value;
use sha2::{Digest, Sha256};

const DUCKDB_VERSION: &str = "1.5.5";
const MACOS_DEPLOYMENT_TARGET: &str = "15.0";
const EXTENSIONS: [&str; 5] = ["core_functions", "icu", "json", "parquet", "spatial"];
const SYSTEM_LIBRARIES: [&str; 2] = ["-liconv", "-lc++"];
const GEOS_ARCHIVES: [&str; 2] = ["libgeos_c.a", "libgeos.a"];

/// Folder with a replacement `libgeos_c.a` and `libgeos.a`. The rest of the kit
/// is still verified.
const GEOS_OVERRIDE: &str = "AVANDAR_QUERY_GEOS_LIB_DIR";

/// Never exists, so a Windows link stops here while a check still passes.
const MISSING_WINDOWS_KIT: &str = "avandar-query-helper-needs-a-verified-windows-duckdb-kit.lib";

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    if env::var_os("CARGO_FEATURE_HELPER").is_none() {
        return;
    }
    match required("CARGO_CFG_TARGET_OS").as_str() {
        "macos" => link_macos_kit(),
        "windows" => println!("cargo:rustc-link-arg-bins={MISSING_WINDOWS_KIT}"),
        other => panic!("the query helper does not support {other}"),
    }
}

fn link_macos_kit() {
    expect_setting("DUCKDB_STATIC", "1");
    expect_setting("DUCKDB_NO_PKG_CONFIG", "1");
    expect_setting("MACOSX_DEPLOYMENT_TARGET", MACOS_DEPLOYMENT_TARGET);
    let kit = Kit::read(Path::new(&tracked("DUCKDB_LIB_DIR")));
    kit.verify();
    let replacement = replacement_geos();
    for archive in &replacement {
        assert!(
            kit.link_flags()
                .any(|flag| Path::new(flag).file_name() == archive.file_name()),
            "the kit links no archive that {} could replace",
            archive.display()
        );
    }
    for flag in kit.link_flags() {
        let file_name = Path::new(flag).file_name().unwrap_or_default();
        let replaced = replacement
            .iter()
            .find(|archive| archive.file_name() == Some(file_name));
        match replaced {
            Some(archive) => println!("cargo:rustc-link-arg-bins={}", archive.display()),
            None => println!("cargo:rustc-link-arg-bins={flag}"),
        }
    }
}

/// A manifest and the folder that holds it.
struct Kit {
    folder: PathBuf,
    manifest: Value,
}

impl Kit {
    fn read(lib_dir: &Path) -> Self {
        let folder = lib_dir
            .parent()
            .expect("DUCKDB_LIB_DIR must be the lib folder of a kit")
            .to_path_buf();
        let path = folder.join("kit.json");
        println!("cargo:rerun-if-changed={}", path.display());
        let text = fs::read_to_string(&path)
            .unwrap_or_else(|error| panic!("cannot read {}: {error}", path.display()));
        let manifest = serde_json::from_str(&text)
            .unwrap_or_else(|error| panic!("{} is not valid: {error}", path.display()));
        Self { folder, manifest }
    }

    fn verify(&self) {
        assert_eq!(self.text("/version"), DUCKDB_VERSION, "kit version");
        assert_eq!(self.text("/target"), required("TARGET"), "kit target");
        assert_eq!(
            self.text("/sdk/deploymentTarget"),
            MACOS_DEPLOYMENT_TARGET,
            "kit deployment target"
        );
        assert_eq!(
            self.folder.file_name().and_then(|name| name.to_str()),
            Some(self.text("/inputDigest")),
            "a kit folder is named after its input digest"
        );
        assert_eq!(
            self.texts("/extensions"),
            EXTENSIONS,
            "extensions in the kit"
        );
        let include_dir = tracked("DUCKDB_INCLUDE_DIR");
        assert_eq!(
            Path::new(&include_dir),
            self.folder.join("include"),
            "DUCKDB_INCLUDE_DIR must belong to the same kit as DUCKDB_LIB_DIR"
        );
        let core = self.text("/library");
        for archive in self.link_flags().chain([core]) {
            self.verify_link_flag(archive);
        }
        assert_eq!(
            self.artifact_digest(),
            self.text("/artifactDigest"),
            "the kit's files do not match its recorded digest"
        );
    }

    fn verify_link_flag(&self, flag: &str) {
        if SYSTEM_LIBRARIES.contains(&flag) {
            return;
        }
        let archive = Path::new(flag);
        assert_eq!(
            archive.parent(),
            Some(self.folder.join("lib").as_path()),
            "{flag} is outside the kit"
        );
        verify_archive(archive);
    }

    /// Link flags in their recorded order. `libduckdb-sys` links the core
    /// archive, which the manifest lists separately as `library`.
    fn link_flags(&self) -> impl Iterator<Item = &str> {
        self.texts("/linkFlags").into_iter()
    }

    /// Repeats the calculation in `native/duckdb/kitBuild/kitDigest.mjs`.
    fn artifact_digest(&self) -> String {
        let mut hasher = Sha256::new();
        for path in files_in_kit_order(&self.folder) {
            let name = path
                .strip_prefix(&self.folder)
                .ok()
                .and_then(Path::to_str)
                .expect("kit file names are ASCII");
            if name == "kit.json" {
                continue;
            }
            let bytes = fs::read(&path)
                .unwrap_or_else(|error| panic!("cannot read {}: {error}", path.display()));
            let digest = hex(&Sha256::digest(&bytes));
            writeln!(hasher, "{name}\0{}\0{digest}", bytes.len()).expect("hashing cannot fail");
        }
        hex(&hasher.finalize())
    }

    fn text(&self, pointer: &str) -> &str {
        self.manifest
            .pointer(pointer)
            .and_then(Value::as_str)
            .unwrap_or_else(|| panic!("kit.json has no text at {pointer}"))
    }

    fn texts(&self, pointer: &str) -> Vec<&str> {
        self.manifest
            .pointer(pointer)
            .and_then(Value::as_array)
            .unwrap_or_else(|| panic!("kit.json has no list at {pointer}"))
            .iter()
            .map(|entry| {
                entry.as_str().unwrap_or_else(|| {
                    panic!("kit.json has an entry that is not text at {pointer}")
                })
            })
            .collect()
    }
}

fn replacement_geos() -> Vec<PathBuf> {
    println!("cargo:rerun-if-env-changed={GEOS_OVERRIDE}");
    let Some(folder) = env::var_os(GEOS_OVERRIDE) else {
        return Vec::new();
    };
    GEOS_ARCHIVES
        .iter()
        .map(|name| {
            let archive = Path::new(&folder).join(name);
            assert!(archive.is_absolute(), "{GEOS_OVERRIDE} must be absolute");
            verify_archive(&archive);
            archive
        })
        .collect()
}

/// Checks that an archive holds code for the target CPU only, and relinks when
/// it changes.
fn verify_archive(archive: &Path) {
    println!("cargo:rerun-if-changed={}", archive.display());
    let output = Command::new("/usr/bin/lipo")
        .arg("-archs")
        .arg(archive)
        .output()
        .expect("lipo is part of the Xcode command line tools");
    let found = String::from_utf8_lossy(&output.stdout);
    let expected = match required("CARGO_CFG_TARGET_ARCH").as_str() {
        "aarch64" => "arm64",
        "x86_64" => "x86_64",
        other => panic!("no kit supports {other}"),
    };
    assert_eq!(found.trim(), expected, "CPU of {}", archive.display());
}

fn files_in_kit_order(folder: &Path) -> Vec<PathBuf> {
    let mut entries: Vec<_> = fs::read_dir(folder)
        .and_then(Iterator::collect::<Result<Vec<_>, _>>)
        .unwrap_or_else(|error| panic!("cannot list {}: {error}", folder.display()));
    entries.sort_by(|left, right| {
        compare_like_locale(
            &left.file_name().to_string_lossy(),
            &right.file_name().to_string_lossy(),
        )
    });
    entries
        .iter()
        .flat_map(|entry| {
            let path = entry.path();
            if path.is_dir() {
                files_in_kit_order(&path)
            } else {
                vec![path]
            }
        })
        .collect()
}

/// Orders ASCII names as JavaScript's `localeCompare` does: punctuation, then
/// digits, then letters, with case only breaking ties.
fn compare_like_locale(left: &str, right: &str) -> Ordering {
    left.chars()
        .map(collation_key)
        .cmp(right.chars().map(collation_key))
        .then_with(|| right.cmp(left))
}

fn collation_key(character: char) -> (usize, char) {
    const PUNCTUATION: &str = "_-,;:!?.'\"()[]{}@*/\\&#%`^+<=>|~$";
    PUNCTUATION.find(character).map_or_else(
        || (PUNCTUATION.len(), character.to_ascii_lowercase()),
        |position| (position, character),
    )
}

fn hex(bytes: &[u8]) -> String {
    const DIGITS: [char; 16] = [
        '0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'a', 'b', 'c', 'd', 'e', 'f',
    ];
    bytes
        .iter()
        .flat_map(|byte| [byte >> 4, byte & 15])
        .map(|digit| DIGITS[usize::from(digit)])
        .collect()
}

fn expect_setting(name: &str, expected: &str) {
    assert_eq!(
        tracked(name),
        expected,
        "{name} must be set before Cargo starts"
    );
}

/// Reads an environment variable and reruns this script when it changes.
fn tracked(name: &str) -> String {
    println!("cargo:rerun-if-env-changed={name}");
    required(name)
}

fn required(name: &str) -> String {
    env::var(name).unwrap_or_else(|_| panic!("{name} must be set before Cargo starts"))
}
