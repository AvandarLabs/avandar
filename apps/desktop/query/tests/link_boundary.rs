//! Proves which native libraries reach the helper and which reach an app that
//! only uses the broker.
#![cfg(target_os = "macos")]

mod common;

use std::{
    collections::BTreeSet,
    env, fs,
    path::{Path, PathBuf},
    process::{Command, Output},
};

use avandar_query::{Broker, HelperProgram, Limits};

const HELPER: &str = env!("CARGO_BIN_EXE_avandar-query-helper");
const PACKAGE: &str = env!("CARGO_MANIFEST_DIR");

/// Text that GEOS contains and every helper with spatial functions keeps.
const GEOS_TEXT: &[u8] = b"Self-intersection";

fn cargo() -> Command {
    Command::new(env!("CARGO"))
}

fn target() -> String {
    format!("{}-apple-darwin", env::consts::ARCH)
}

fn text(output: Output) -> String {
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    String::from_utf8(output.stdout).unwrap()
}

fn defined_symbols(program: &Path) -> Vec<String> {
    let listing = text(Command::new("nm").arg("-U").arg(program).output().unwrap());
    listing
        .lines()
        .filter_map(|line| line.split_whitespace().last())
        .map(str::to_owned)
        .collect()
}

fn count(symbols: &[String], name: &str) -> usize {
    symbols.iter().filter(|symbol| *symbol == name).count()
}

fn contains(bytes: &[u8], text: &[u8]) -> bool {
    bytes.windows(text.len()).any(|window| window == text)
}

#[test]
fn an_app_that_uses_the_broker_links_nothing_from_the_kit() {
    let folder = tempfile::tempdir().unwrap();
    let manifest = Path::new(PACKAGE).join("tests/fixtures/broker_host/Cargo.toml");
    let mut build = cargo();
    build
        .args(["build", "--locked", "--target", &target()])
        .arg("--manifest-path")
        .arg(manifest)
        .arg("--target-dir")
        .arg(folder.path());
    env::vars_os().for_each(|(name, _)| {
        if name.to_string_lossy().starts_with("DUCKDB_") {
            build.env_remove(name);
        }
    });
    text(build.output().unwrap());
    let program = folder.path().join(target()).join("debug/broker-host");

    let answer = text(Command::new(&program).output().unwrap());
    let symbols = defined_symbols(&program);

    assert_eq!(answer, "answer=42\n");
    assert_eq!(count(&symbols, "_duckdb_open"), 0);
    assert_eq!(count(&symbols, "_GEOSversion"), 0);
    assert_eq!(count(&symbols, "_sqlite3_open"), 1);

    // A linker takes only what it needs from a library, so look inside the
    // broker as well.
    let library = built_library(&folder.path().join(target()).join("debug/deps"));
    let symbols = defined_symbols(&library);
    assert!(!symbols.is_empty());
    assert_eq!(count(&symbols, "_GEOSversion"), 0);
    assert_eq!(count(&symbols, "_sqlite3_open"), 0);
}

fn built_library(folder: &Path) -> PathBuf {
    let mut libraries = fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .filter(|path| {
            let name = path.file_stem().unwrap().to_str().unwrap();
            name.starts_with("libavandar_query-")
                && path.extension().is_some_and(|suffix| suffix == "rlib")
        });
    let library = libraries.next().unwrap();
    assert_eq!(libraries.next(), None);
    library
}

/// The names of the crates that a package needs on any system, itself included.
fn crates_of(manifest: &str, features: &[&str]) -> BTreeSet<String> {
    let mut command = cargo();
    command
        .args(["tree", "--locked", "--prefix", "none", "--target", "all"])
        .args(["--edges", "normal,build", "--manifest-path"])
        .arg(Path::new(PACKAGE).join(manifest))
        .args(features);
    text(command.output().unwrap())
        .lines()
        .filter_map(|line| line.split_whitespace().next())
        .map(str::to_owned)
        .collect()
}

#[test]
fn the_broker_alone_depends_on_nothing_that_reads_a_file() {
    const READERS: [&str; 6] = [
        "arrow",
        "calamine",
        "duckdb",
        "encoding_rs",
        "libduckdb-sys",
        "zip",
    ];
    let library = "Cargo.toml";
    let host = "tests/fixtures/broker_host/Cargo.toml";

    let with_helper = crates_of(library, &[]);
    assert!(READERS.iter().all(|reader| with_helper.contains(*reader)));
    for (manifest, features) in [(library, ["--no-default-features"].as_slice()), (host, &[])] {
        let crates = crates_of(manifest, features);
        assert!(crates.contains("avandar-query"), "{manifest}");
        let readers: Vec<_> = READERS
            .iter()
            .filter(|reader| crates.contains(**reader))
            .collect();
        assert!(readers.is_empty(), "{manifest} needs {readers:?}");
    }
}

#[test]
fn the_helper_needs_only_system_libraries_and_macos_15() {
    let otool = |flag: &str| text(Command::new("otool").args([flag, HELPER]).output().unwrap());

    let libraries = otool("-L");
    let libraries: Vec<_> = libraries.lines().skip(1).map(str::trim).collect();
    let minimum = otool("-l");
    let minimum: Vec<_> = minimum
        .lines()
        .filter_map(|line| line.trim().strip_prefix("minos "))
        .collect();

    assert!(!libraries.is_empty());
    assert!(
        libraries
            .iter()
            .all(|library| library.starts_with("/usr/lib/")
                || library.starts_with("/System/Library/")),
        "{libraries:?}"
    );
    assert_eq!(minimum, ["15.0"]);
}

/// Copies the kit's GEOS archives with one text replaced by `marker`, which
/// has the same length.
fn write_marked_geos(folder: &Path, marker: &[u8]) {
    assert_eq!(marker.len(), GEOS_TEXT.len());
    let kit = PathBuf::from(env::var_os("DUCKDB_LIB_DIR").unwrap());
    for name in ["libgeos.a", "libgeos_c.a"] {
        let mut bytes = fs::read(kit.join(name)).unwrap();
        for start in 0..=bytes.len() - marker.len() {
            if bytes[start..].starts_with(GEOS_TEXT) {
                bytes[start..start + marker.len()].copy_from_slice(marker);
            }
        }
        fs::write(folder.join(name), bytes).unwrap();
    }
}

fn helper_with_geos_from(geos: &Path) -> PathBuf {
    let target_dir = Path::new(env!("CARGO_TARGET_TMPDIR")).join("replacement");
    let mut build = cargo();
    build
        .args(["build", "--locked", "--bin", "avandar-query-helper"])
        .args(["--target", &target()])
        .arg("--manifest-path")
        .arg(Path::new(PACKAGE).join("Cargo.toml"))
        .arg("--target-dir")
        .arg(&target_dir)
        .env("AVANDAR_QUERY_GEOS_LIB_DIR", geos);
    text(build.output().unwrap());
    target_dir.join(target()).join("debug/avandar-query-helper")
}

#[test]
fn replacing_geos_relinks_the_helper_without_a_clean_build() {
    let geos = tempfile::tempdir().unwrap();
    let first: &[u8] = b"Marker-of-first-A";
    let second: &[u8] = b"Marker-of-secondB";
    assert!(contains(&fs::read(HELPER).unwrap(), GEOS_TEXT));

    write_marked_geos(geos.path(), first);
    let helper = helper_with_geos_from(geos.path());
    let bytes = fs::read(&helper).unwrap();
    assert!(contains(&bytes, first));
    assert!(!contains(&bytes, GEOS_TEXT));

    write_marked_geos(geos.path(), second);
    let helper = helper_with_geos_from(geos.path());
    let bytes = fs::read(&helper).unwrap();
    assert!(contains(&bytes, second));
    assert!(!contains(&bytes, first));

    let scratch = tempfile::tempdir().unwrap();
    let broker = Broker::new(HelperProgram::new(helper).unwrap(), scratch.path()).unwrap();
    let session = broker
        .open(common::scope("a"), &[], Limits::default())
        .unwrap();
    let spatial = "SELECT round(ST_Area(ST_Buffer(ST_Point(0, 0), 1.0)), 2) || ' ' || \
                   round(ST_X(ST_Transform(ST_Point(-73.9857, 40.7484), 'EPSG:4326', \
                   'EPSG:2263', always_xy := true)))::BIGINT";
    assert_eq!(
        common::run(&broker, session, spatial),
        Ok(Some("3.12 988212".into()))
    );
}
