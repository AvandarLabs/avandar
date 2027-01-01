//! What a CSV file becomes. `tests/data/native-import/expected.json` says it
//! for every sample, and the web app is tested against the same file.

mod limits;
mod options;
mod rejects;

use avandar_query::{Column, CsvDetails};

use super::{
    samples::{self, Sample, assert_samples_match, cells, lines, read_sample, samples, texts_of},
    workbook_files::different_texts,
    *,
};

fn sample(name: &str) -> Sample<CsvOptions> {
    samples::sample("csv", name)
}

#[test]
fn every_csv_sample_gives_the_recorded_columns_types_and_rows() {
    assert_samples_match(&samples("csv"), ImportOptions::Csv);
}

pub fn admit_csv(importer: &Fixture, contents: impl AsRef<[u8]>) -> FileHandle {
    let path = importer.store("file.csv", contents.as_ref());
    importer.admit(&path).unwrap()
}

pub fn convert_csv(
    importer: &Fixture,
    file: FileHandle,
    options: CsvOptions,
) -> Result<StagedDataset, ImportError> {
    let options = ImportOptions::Csv(options);
    importer.convert(scope("a"), file, &options, &ImportJob::default())
}

pub fn csv_details(staged: &StagedDataset) -> &CsvDetails {
    match staged.details() {
        Details::Csv(details) => details,
        Details::Workbook(_) | Details::Parquet => panic!("the file is CSV"),
    }
}

/// Imports one column of moments and returns them in microseconds.
fn moments(rows: &str) -> Vec<i64> {
    let importer = importer();
    let file = admit_csv(&importer, format!("moment\n{rows}"));
    let staged = convert(&importer, file).unwrap();
    let select = "SELECT epoch_us(moment)::VARCHAR FROM staged";
    texts_of(&read_staged(&importer, &staged, select))
        .iter()
        .map(|moment| moment.parse().unwrap())
        .collect()
}

/// Proves something only where the computer's zone is not UTC.
#[test]
fn a_saved_moment_does_not_depend_on_the_computers_zone() {
    assert_eq!(
        moments("2026-07-05T04:30:00Z\n2026-07-05T04:30:00\n"),
        [1_783_225_800_000_000; 2]
    );
}

/// The text, and its UTF-16 form in both byte orders.
fn in_every_encoding(text: &str) -> [Vec<u8>; 3] {
    let units = || "\u{feff}".encode_utf16().chain(text.encode_utf16());
    [
        text.into(),
        units().flat_map(u16::to_le_bytes).collect(),
        units().flat_map(u16::to_be_bytes).collect(),
    ]
}

/// Long enough that some characters lie across two pieces of the file.
#[test]
fn a_long_file_is_the_same_in_every_encoding() {
    const ROWS: usize = 80_000;
    let importer = importer();
    let text = format!("a\n{}", "🦠\n".repeat(ROWS));

    for contents in in_every_encoding(&text) {
        let staged = convert(&importer, admit_csv(&importer, contents)).unwrap();

        assert_eq!(lines(&importer, &staged), vec![r#"["🦠"]"#; ROWS]);
    }
}

#[test]
fn an_invalid_character_at_the_very_end_refuses_the_file() {
    let importer = importer();
    let [utf8, little_endian, _] = in_every_encoding("a\n🦠");
    for contents in [
        &utf8[..utf8.len() - 1],
        &little_endian[..little_endian.len() - 1],
    ] {
        let results = both(&importer, admit_csv(&importer, contents));

        assert_eq!(results, [Err(ImportError::UnsupportedEncoding); 2]);
    }
    importer.assert_nothing_left();
}

#[test]
fn a_file_with_nothing_but_a_byte_order_mark_has_no_rows() {
    let importer = importer();
    let [_, little_endian, big_endian] = in_every_encoding("");
    for contents in ["\u{feff}".into(), little_endian, big_endian] {
        let results = both(&importer, admit_csv(&importer, contents));

        assert_eq!(results, [Err(ImportError::NoRows); 2]);
    }
}

#[cfg(unix)]
#[test]
fn only_the_result_of_a_decoded_file_is_kept() {
    let importer = importer();
    let [_, contents, _] = in_every_encoding("a\n1\n");

    let _staged = convert(&importer, admit_csv(&importer, contents)).unwrap();

    let [scratch] = &scratch_folders(&importer)[..] else {
        panic!("there is one result");
    };
    let names: Vec<_> = fs::read_dir(scratch)
        .unwrap()
        .map(|entry| entry.unwrap().file_name())
        .collect();
    assert_eq!(names, ["staged.parquet"]);
}

#[test]
fn cancelling_while_a_file_is_decoded_leaves_no_file() {
    let importer = importer();
    let [_, contents, _] = in_every_encoding(&format!("a\n{}", "🦠\n".repeat(8_000_000)));
    let file = admit_csv(&importer, contents);
    let job = ImportJob::default();

    let result = thread::scope(|threads| {
        let import = threads.spawn(|| convert_with(&importer, file, &job));
        wait_until("nothing was decoded", || {
            let mut folders = scratch_folders(&importer).into_iter();
            folders.any(|folder| folder.join("decoded.csv").exists())
        });
        job.cancel();
        import.join().unwrap()
    });

    assert_eq!(result.err(), Some(ImportError::Cancelled));
    importer.assert_nothing_left();
}

pub fn column(name: &str, data_type: &str) -> Column {
    Column {
        name: name.into(),
        data_type: data_type.into(),
    }
}
