use std::{fs, iter, path::Path};

use avandar_query::{
    ImportOptions, Limits,
    wire::{REJECTS_TABLE, STAGED_FILE},
};

use super::*;
use crate::{engine::Engine, reader::csv_values::TEXTS_TABLE};

/// Imports the file at `source`, and returns everything that a person gets to
/// see of it: the names, the rows and the list.
fn import_and_show(
    engine: &Engine,
    source: &Path,
    options: CsvOptions,
) -> Result<String, ImportError> {
    // A session has one import. The one before can have left these.
    for table in [TEXTS_TABLE, REJECTS_TABLE] {
        let drop = format!("DROP TABLE IF EXISTS temp.main.{table}");
        engine.connection().execute_batch(&drop).unwrap();
    }
    for entry in fs::read_dir(engine.scratch()).unwrap() {
        fs::remove_file(entry.unwrap().path()).unwrap();
    }
    let task = ImportTask {
        action: ImportAction::Convert,
        source: source.to_path_buf(),
        options: ImportOptions::Csv(options),
    };
    let imported = crate::reader::import(engine, &task, &|| false)?;
    let names = imported.columns.into_iter().map(|column| column.name);
    let staged = engine.scratch().join(STAGED_FILE);
    let texts = [
        format!("'{}'", staged.display()),
        format!("temp.main.{REJECTS_TABLE}"),
    ];
    let texts = texts.map(|table| {
        let select = format!("SELECT string_agg(row::VARCHAR, ' ') FROM {table} row");
        let text = engine.connection().query_row(&select, [], |row| row.get(0));
        text.map(Option::<String>::unwrap_or_default).unwrap()
    });
    Ok(names.chain(texts).collect::<Vec<_>>().join(" "))
}

/// Each row has a number of its own, so one that is missing is found.
#[test]
fn every_row_is_kept_or_listed_or_the_file_is_refused() {
    let folder = tempfile::tempdir().unwrap();
    let folder = fs::canonicalize(folder.path()).unwrap();
    let (source, scratch) = (folder.join("table.csv"), folder.join("scratch"));
    fs::create_dir(&scratch).unwrap();
    fs::write(&source, "").unwrap();
    let files = [source.clone()];
    let engine = Engine::open(&files, &scratch, Limits::default(), None).unwrap();
    let mut state = 0x9e37_79b9_7f4a_7c15_u64;
    let mut below = |limit: usize| {
        state ^= state << 13;
        state ^= state >> 7;
        state ^= state << 17;
        usize::try_from((state >> 11) % limit as u64).unwrap()
    };
    let mut num_imported = 0;
    for _ in 0..1_000 {
        let mut one = |texts: &[&'static str]| texts[below(texts.len())];
        let delimiter = one(&[",", ",", ";", "#", "||"]);
        let quote = one(&["", "", "\"", "#", "'"]);
        let skip_rows = one(&["", "", "0"]).parse().ok();
        let end = one(&["\n", "\r\n"]);
        let width = 1 + below(3);
        let numbers = 7_001..7_004 + below(8);
        let rows = numbers.clone().map(|number| {
            let mut one = |texts: &[&'static str]| texts[below(texts.len())];
            let start = one(&["", "", "", "#", "# ", "# \"", "\n"]);
            let first = format!("{start}{number}{}", one(&["", "", "", " x", "\""]));
            let num_others = if below(4) == 0 { below(5) } else { width };
            let mut one = |texts: &[&'static str]| texts[below(texts.len())];
            let others = iter::repeat_with(|| one(&["5", "a", "", "#b", "\"c\"", "'d'"]));
            let cells = iter::once(first).chain(others.take(num_others).map(str::to_owned));
            cells.collect::<Vec<_>>().join(delimiter)
        });
        let text = rows.collect::<Vec<_>>().join(end);
        fs::write(&source, &text).unwrap();
        let options = CsvOptions {
            delimiter: Some(delimiter.into()),
            quote: Some(quote.into()),
            skip_rows,
            ..CsvOptions::default()
        };

        let Ok(shown) = import_and_show(&engine, &source, options) else {
            continue;
        };

        num_imported += 1;
        for number in numbers {
            let is_shown = shown.contains(&number.to_string());
            assert!(is_shown, "{number} of {text:?}, {delimiter:?}, {quote:?}");
        }
    }
    assert!(num_imported >= 300, "{num_imported} files");
}
