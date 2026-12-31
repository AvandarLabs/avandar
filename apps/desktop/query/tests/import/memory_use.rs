//! How much memory, scratch space and time a large import takes.

use std::io::{BufWriter, Write};

use super::*;

const MEBIBYTE: u64 = 1024 * 1024;

/// Writes a CSV of at least `length` bytes with text, numbers, dates and quoted
/// cells, and returns how many rows it has.
fn write_large_csv(path: &Path, length: u64) -> u64 {
    let mut file = BufWriter::new(fs::File::create(path).unwrap());
    let mut written = 0;
    let mut num_rows: u64 = 0;
    writeln!(file, "case_id,city,visited_on,seen_at,temperature,notes").unwrap();
    while written < length {
        let row = format!(
            "{num_rows},City {},{}-{:02}-{:02},2026-01-01 {:02}:{:02}:00,{}.{},\
             \"seen by \"\"{:x}\"\", then sent home\"\n",
            num_rows % 5000,
            2000 + num_rows % 27,
            1 + num_rows % 12,
            1 + num_rows % 28,
            num_rows % 24,
            num_rows % 60,
            35 + num_rows % 7,
            num_rows % 10,
            // Spreads the digits, so the text does not compress to nothing.
            num_rows.wrapping_mul(0x9e37_79b9_7f4a_7c15),
        );
        file.write_all(row.as_bytes()).unwrap();
        written += row.len() as u64;
        num_rows += 1;
    }
    file.flush().unwrap();
    num_rows
}

/// Takes minutes and 2 GB of disk space, and its numbers mean something only
/// when nothing else runs.
#[ignore = "run it alone, in a release build"]
#[test]
fn a_large_csv_is_imported_in_bounded_memory() {
    const FILE_BYTES: u64 = 1_000_000_000;
    let importer = importer();
    let limits = Limits::for_import();
    let path = importer.files().join("large.csv");
    let num_rows = write_large_csv(&path, FILE_BYTES);
    let file = importer.admit(&path).unwrap();
    let helper = || {
        let process = common::own_helpers_in(importer.root.path()).pop()?;
        Some((process.parse().ok()?, scratch_folders(&importer).pop()?))
    };

    let (staged, usage) = common::measured(helper, || convert(&importer, file));

    let staged = staged.unwrap();
    common::report("CSV", fs::metadata(path).unwrap().len(), limits, &usage);
    println!("{num_rows} rows, result {} MiB", staged.length() / MEBIBYTE);
    assert_eq!(staged.rows(), num_rows);
    assert!(usage.peak_footprint_mebibytes > 0, "nothing was measured");
    assert!(usage.peak_footprint_mebibytes < limits.helper_memory_bytes / MEBIBYTE);
}
