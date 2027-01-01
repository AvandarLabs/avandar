//! The samples that the web app and the desktop app import, and what
//! `tests/data/native-import/expected.json` says about them.

use std::fmt::Write;

use arrow::{
    array::Array, datatypes::TimestampMicrosecondType, util::display::array_value_to_string,
};
use avandar_query::Column;
use serde::{Deserialize, de::DeserializeOwned};

use super::*;

/// How many rows `expected.json` lists before it has a digest instead.
const MOST_LISTED_ROWS: usize = 100;

const PREVIEW_ROWS: usize = 200;

/// A file and what both apps make of it. `Options` are those of its format.
#[derive(Deserialize)]
#[serde(bound = "Options: DeserializeOwned + Default")]
pub struct Sample<Options> {
    pub name: String,
    file: PathBuf,
    #[serde(default)]
    pub options: Options,
    web: Expected,
    desktop: Option<Expected>,
}

impl<Options> Sample<Options> {
    fn desktop_or_web(&self) -> &Expected {
        self.desktop.as_ref().unwrap_or(&self.web)
    }
}

#[derive(Debug, Deserialize, PartialEq)]
pub struct Expected {
    table: Outcome,
    /// Left out when the preview has the columns and the first rows of the
    /// table.
    preview: Option<Outcome>,
}

#[derive(Debug, Deserialize, PartialEq)]
#[serde(untagged)]
enum Outcome {
    Refused {
        error: String,
    },
    #[serde(rename_all = "camelCase")]
    Read {
        columns: Vec<(String, String)>,
        row_count: usize,
        /// Every value as the text of the engine.
        rows: Option<Vec<Vec<Option<String>>>>,
        rows_sha256: Option<String>,
    },
}

fn repository() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../../..")
}

/// Everything that `expected.json` says about the files of a format.
pub fn samples<Entry: DeserializeOwned>(format: &str) -> Vec<Entry> {
    let text = fs::read(repository().join("tests/data/native-import/expected.json")).unwrap();
    let mut samples: serde_json::Value = serde_json::from_slice(&text).unwrap();
    serde_json::from_value(samples[format].take()).unwrap()
}

/// One sample of a format.
pub fn sample<Options>(format: &str, name: &str) -> Sample<Options>
where
    Options: DeserializeOwned + Default,
{
    let samples: Vec<Sample<Options>> = samples(format);
    let mut samples = samples.into_iter();
    samples.find(|sample| sample.name == name).unwrap()
}

pub fn read_sample<Options>(sample: &Sample<Options>) -> Vec<u8> {
    fs::read(repository().join(&sample.file)).unwrap()
}

fn refused(error: ImportError) -> Outcome {
    Outcome::Refused {
        error: format!("{error:?}"),
    }
}

fn owned_columns(columns: &[Column]) -> Vec<(String, String)> {
    let columns = columns.iter().cloned();
    columns
        .map(|column| (column.name, column.data_type))
        .collect()
}

/// Every row of the staged file as JSON, with each value as the engine's text.
/// Moments are in UTC.
pub fn lines(importer: &Fixture, staged: &StagedDataset) -> Vec<String> {
    let texts: Vec<_> = columns(staged.columns())
        .into_iter()
        .map(|(name, data_type)| {
            let name = format!("\"{}\"", name.replace('"', "\"\""));
            if data_type == "TIMESTAMP WITH TIME ZONE" {
                format!("({name} AT TIME ZONE 'UTC')::VARCHAR")
            } else {
                format!("{name}::VARCHAR")
            }
        })
        .collect();
    let select = format!(
        "SELECT to_json([{}])::VARCHAR FROM staged",
        texts.join(", ")
    );
    texts_of(&read_staged(importer, staged, &select))
}

/// The first column, which is text without empty values.
pub fn texts_of(batches: &[RecordBatch]) -> Vec<String> {
    batches
        .iter()
        .flat_map(|batch| batch.column(0).as_string::<i32>().iter())
        .map(|text| text.unwrap().to_owned())
        .collect()
}

fn hex_digest(text: &str) -> String {
    let mut hex = String::new();
    for byte in Sha256::digest(text) {
        write!(hex, "{byte:02x}").unwrap();
    }
    hex
}

/// The values of a result in its order. A moment is a number, so the zone that
/// a session shows it in makes no difference.
pub fn cells(batches: &[RecordBatch]) -> Vec<Vec<Option<String>>> {
    let rows = batches
        .iter()
        .flat_map(|batch| (0..batch.num_rows()).map(move |row| (batch, row)));
    rows.map(|(batch, row)| {
        let columns = batch.columns().iter();
        columns
            .map(|column| {
                column.is_valid(row).then(|| {
                    column
                        .as_primitive_opt::<TimestampMicrosecondType>()
                        .map_or_else(
                            || array_value_to_string(column, row).unwrap(),
                            |moments| moments.value(row).to_string(),
                        )
                })
            })
            .collect()
    })
    .collect()
}

/// Imports and previews each sample, and compares both with `expected.json`.
pub fn assert_samples_match<Options: Clone>(
    samples: &[Sample<Options>],
    options: fn(Options) -> ImportOptions,
) {
    let importer = importer();
    for sample in samples {
        assert_eq!(
            &imported(&importer, sample, &options(sample.options.clone())),
            sample.desktop_or_web(),
            "{}",
            sample.name
        );
    }
    importer.assert_nothing_left();
}

fn imported<Options>(
    importer: &Fixture,
    sample: &Sample<Options>,
    options: &ImportOptions,
) -> Expected {
    let extension = sample.file.extension().unwrap().to_str().unwrap();
    let path = importer.store(
        &format!("{}.{extension}", sample.name),
        &read_sample(sample),
    );
    let file = importer.admit(&path).unwrap();
    let job = ImportJob::default();
    let staged = importer.convert(scope("a"), file, options, &job);
    let preview = importer.inspect(scope("a"), file, options, &job);

    let first_rows = staged.as_ref().ok().map(|staged| {
        let select = format!("SELECT * FROM staged LIMIT {PREVIEW_ROWS}");
        (
            owned_columns(staged.columns()),
            cells(&read_staged(importer, staged, &select)),
        )
    });
    let table = staged.map_or_else(refused, |staged| {
        outcome_of(importer, sample.name.as_str(), &staged)
    });
    let preview = preview_unlike(preview, first_rows.as_ref());
    Expected { table, preview }
}

/// What an import kept, with the digest of its rows when they are many.
fn outcome_of(importer: &Fixture, name: &str, staged: &StagedDataset) -> Outcome {
    let lines = lines(importer, staged);
    assert_eq!(staged.rows(), lines.len() as u64, "{name}");
    let is_listed = lines.len() <= MOST_LISTED_ROWS;
    Outcome::Read {
        columns: owned_columns(staged.columns()),
        row_count: lines.len(),
        rows: is_listed.then(|| {
            let rows = lines.iter();
            rows.map(|row| serde_json::from_str(row).unwrap()).collect()
        }),
        rows_sha256: (!is_listed).then(|| hex_digest(&lines.join("\n"))),
    }
}

/// The names and types of the columns, and the rows.
type Shown = (Vec<(String, String)>, Vec<Vec<Option<String>>>);

/// What a preview shows, unless it is the columns and `first_rows` of the
/// result.
fn preview_unlike(
    preview: Result<Preview, ImportError>,
    first_rows: Option<&Shown>,
) -> Option<Outcome> {
    match preview {
        Err(error) => Some(refused(error)),
        Ok(preview) => {
            let columns = owned_columns(&preview.columns);
            let rows = cells(&preview_batches(preview));
            let row_count = rows.len();
            let shown = (columns, rows);
            (first_rows != Some(&shown)).then_some(Outcome::Read {
                columns: shown.0,
                row_count,
                rows: None,
                rows_sha256: None,
            })
        }
    }
}
