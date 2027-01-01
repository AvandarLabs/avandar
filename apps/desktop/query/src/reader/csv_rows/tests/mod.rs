mod written_rows;

use std::{fs, path::Path};

use avandar_query::CsvDialect;

use super::*;
use crate::reader::csv_dialect::QUOTE;

/// The cells of each row.
type Table = Vec<Vec<String>>;

const HEADER: &str = "h,k\n";

fn dialect(delimiter: &str, quote: &str, escape: &str) -> CsvDialect {
    CsvDialect {
        delimiter: delimiter.into(),
        quote: Some(quote.into()),
        escape: Some(escape.into()),
        ..CsvDialect::default()
    }
}

/// Stores a text at `path` and reads it.
fn read(path: &Path, text: &str, dialect: &CsvDialect) -> Result<(Table, Vec<Row>), ImportError> {
    fs::write(path, text).unwrap();
    let marks = Marks::new(dialect).unwrap();
    let mut rows = Rows::new(File::open(path).unwrap(), marks, || Ok(()));
    let (mut table, mut places) = (Vec::new(), Vec::new());
    while let Some(row) = rows.next()? {
        let cells = rows.cells();
        table.push(
            cells
                .map(|cell| String::from_utf8(cell.to_vec()).unwrap())
                .collect(),
        );
        places.push(row);
    }
    Ok((table, places))
}

/// Reads a text in a folder of its own.
fn read_text(text: &str, dialect: &CsvDialect) -> Result<(Table, Vec<Row>), ImportError> {
    let folder = tempfile::tempdir().unwrap();
    read(&folder.path().join("text.csv"), text, dialect)
}

#[test]
fn a_broken_quotation_mark_names_its_line() {
    for (text, escape, line) in [
        ("h,k\n1,\"a\"b", QUOTE, 2),
        ("h,k\n1,\"a \"b\" c\"", QUOTE, 2),
        ("h,k\n1,\"a\\\"b\"", QUOTE, 2),
        ("h,k\n1,\"a\"\"b\"", "\\", 2),
        ("h,k\n1,\"a\n2,b", QUOTE, 2),
        ("h,k\n1,\"a\"\"\n2,b", QUOTE, 2),
        ("h,k\n1,b\n1,\"a\n2,b\n", QUOTE, 3),
        ("h,k\n\"", QUOTE, 2),
        // A second quoted part, which the engine takes into the cell.
        ("h,k\n1,\"a\" \"b\"\n", QUOTE, 2),
        ("h,k\n1,\"a\"  \"b\"\n", QUOTE, 2),
        ("h,k\n1,\"a\" \"\"\n", QUOTE, 2),
        ("h,k\n1,\"a\" \"\n2,b\"\n", QUOTE, 2),
        // Above the table and in its header.
        ("\"a\"b\nh,k\n1,a\n", QUOTE, 1),
        ("\"a\nh,k\n1,\"b, c\"\n", QUOTE, 1),
        ("a\n\"h\"x,k\n1,a\n", QUOTE, 2),
    ] {
        let result = read_text(text, &dialect(",", QUOTE, escape));

        assert_eq!(
            result.err(),
            Some(ImportError::BrokenLine { line }),
            "{text}"
        );
    }
}

/// The first bytes of a delimiter can be text of the cell before it. After a
/// closing quote there is no such text.
#[test]
fn the_first_bytes_of_a_delimiter_are_never_dropped() {
    let broken = Err(ImportError::BrokenLine { line: 1 });
    for (delimiter, text, expected) in [
        ("||", "a|||b", Ok(["a", "|b"])),
        ("|-|", "a|-|-|b", Ok(["a", "-|b"])),
        ("|-|", "a||-|b", Ok(["a|", "b"])),
        ("|-|", "\"a\"|-|b", Ok(["a", "b"])),
        ("|-|", "\"a\"||-|b", broken),
        ("|-|", "\"a\"|-b", broken),
        ("|-|", "\"a\"|-", broken),
        (" | ", "\"a\"  | b", Ok(["a", "b"])),
        (" | ", "\"a\" |b | c", broken),
        (" | ", "a |  \"b\" ", Ok(["a", "b"])),
        (" | ", "a |   \"b\"", Ok(["a", "  \"b\""])),
    ] {
        let result = read_text(text, &dialect(delimiter, QUOTE, QUOTE));

        let cells = result.map(|(table, _)| table.concat());
        let expected = expected.map(|cells| cells.map(str::to_owned).to_vec());
        assert_eq!(cells, expected, "{delimiter:?}, {text}");
    }
}

/// The spaces can be delimiters too, and then there are cells between them.
#[test]
fn a_line_with_only_spaces_before_a_comment_is_no_row() {
    for (delimiter, text, expected) in [
        (",", "# note", None),
        (",", "   # note", None),
        (",", ",# note", Some(["", ""].as_slice())),
        (" ", " # note", None),
        (" ", "     # note", None),
        ("  ", "   # note", None),
        (" | ", "  # note", None),
        (" ", "\"\" # note", Some(&["", ""])),
        (" ", " a # note", Some(&["", "a", ""])),
        (" ", "  a# note", Some(&["", "", "a"])),
    ] {
        for end in ["", "\n", "\r\n1\n"] {
            let dialect = CsvDialect {
                comment: Some("#".into()),
                ..dialect(delimiter, QUOTE, QUOTE)
            };

            let (table, places) = read_text(&format!("{text}{end}"), &dialect).unwrap();

            let following_row = end.ends_with("1\n").then_some(["1"].as_slice());
            let expected: Vec<_> = expected.into_iter().chain(following_row).collect();
            assert_eq!(table, expected, "{delimiter:?}, {text:?}, {end:?}");
            if following_row.is_some() {
                let lines = RowLines { first: 2, last: 2 };
                assert_eq!(places.last().unwrap().lines, lines);
            }
        }
    }
}

#[test]
fn two_marks_are_never_the_same() {
    for (delimiter, quote, escape, comment, is_clear) in [
        (",", "'", "'", "#", true),
        (",", ",", "\"", "#", false),
        (",", "\"", ",", "#", false),
        ("||", "\"", "|", "#", false),
        (",", "\"", "\"", ",", false),
        (",", "\"", "\\", "\"", false),
        (",", "\"", "\\", "\\", false),
        (",", "\n", "\"", "#", false),
        (",", "\"", "\"", "\r", false),
        ("\n", "\"", "\"", "#", false),
    ] {
        let dialect = CsvDialect {
            comment: Some(comment.into()),
            ..dialect(delimiter, quote, escape)
        };

        let marks = Marks::new(&dialect);

        let what = format!("{delimiter:?}, {quote:?}, {escape:?}, {comment:?}");
        assert_eq!(marks.is_some(), is_clear, "{what}");
    }
}

#[test]
fn a_row_with_too_much_text_is_read_to_its_end() {
    let long = "x".repeat(MOST_ROW_BYTES);
    let almost = &long[1..];
    for (delimiter, row, is_too_long) in [
        ("||", long.clone(), false),
        ("||", format!("{long}x"), true),
        // A delimiter is no text, but its first byte alone is.
        ("||", format!("{long}||"), false),
        ("||", format!("{long}||||"), false),
        ("||", format!("{long}|"), true),
        ("||", format!("{long}||a|b||c"), true),
        ("||", format!("\"{long}\n\"\"\"||\"a\""), true),
        // A space is text, unless a quote opens the cell after it.
        (",", format!("{long}, \"\""), false),
        ("||", format!("{long}|| \"\"||"), false),
        (" | ", format!("{long} |  \"\""), false),
        (",", format!("{long}, "), true),
        (" | ", format!("{long} |  "), true),
        // Which quote opens a cell does not depend on what is kept.
        (" | ", format!("{long}x |  \"p\nq | r\""), true),
        ("||", format!("{almost}|| x|\"y"), true),
        ("||", format!("{almost}|| a \"b"), true),
        (" | ", format!("{almost} |  a \"b"), true),
    ] {
        let text = format!("{row}\n1{delimiter}b\n");

        let result = read_text(&text, &dialect(delimiter, QUOTE, QUOTE));

        let end = &row[row.len() - 9..];
        let (table, places) = result.expect(end);
        assert_eq!(table.len(), 2, "{delimiter:?}, {end:?}");
        assert_eq!(table[1], ["1", "b"]);
        assert_eq!(places[0].is_too_long, is_too_long, "{delimiter:?}, {end:?}");
        assert_eq!(places[0].bytes, 0..row.len() as u64);
        assert!(!places[1].is_too_long);
    }
}
