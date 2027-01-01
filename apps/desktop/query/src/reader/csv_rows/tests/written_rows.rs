//! Rows that are written at random are read as they were written, by these rows
//! and by the engine.

use std::path::Path;

use avandar_query::CsvDialect;
use duckdb::Connection;

use super::*;

/// Numbers that are the same in every run.
struct Random(u64);

impl Random {
    fn below(&mut self, limit: usize) -> usize {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        usize::try_from(self.0 % limit as u64).unwrap()
    }

    fn one<T: Copy>(&mut self, items: &[T]) -> T {
        items[self.below(items.len())]
    }

    /// Is true once in `times`.
    fn once_in(&mut self, times: usize) -> bool {
        self.below(times) == 0
    }

    fn cell(&mut self) -> String {
        const PARTS: [&str; 17] = [
            "a", "1", "é", "🦠", " ", ",", ";", "\t", "|", "-", "\"", "'", "\\", "#", "\n", "\r",
            "\r\n",
        ];
        (0..self.below(6)).map(|_| self.one(&PARTS)).collect()
    }
}

/// Writes a cell in one of the ways that keep its text.
fn write_cell(random: &mut Random, text: &mut String, cell: &str, dialect: &CsvDialect) {
    let quote = dialect.quote.as_deref().unwrap();
    let escape = dialect.escape.as_deref().unwrap();
    let has_mark =
        |character| "\n\r#\"'\\ ".contains(character) || dialect.delimiter.contains(character);
    if !cell.contains(has_mark) && !random.once_in(3) {
        *text += cell;
        return;
    }
    let can_have_spaces = dialect.delimiter != " ";
    if can_have_spaces && random.once_in(4) {
        *text += " ";
    }
    *text += quote;
    let is_mark = |character| quote.contains(character) || escape.contains(character);
    let mut characters = cell.chars().peekable();
    while let Some(character) = characters.next() {
        // Before any other character, an escape can stand alone.
        let is_clear =
            !quote.contains(character) && characters.peek().is_some_and(|&next| !is_mark(next));
        if is_mark(character) && !(is_clear && random.once_in(2)) {
            *text += escape;
        }
        text.push(character);
    }
    *text += quote;
    if can_have_spaces && random.once_in(4) {
        *text += random.one(&[" ", "   "]);
    }
}

/// Writes random tables in every way that keeps their cells, and reads them.
#[test]
fn what_was_written_is_read() {
    const LINE_ENDS: [&str; 3] = ["\n", "\r\n", "\r"];
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("table.csv");
    let mut random = Random(0x9e37_79b9_7f4a_7c15);
    for _ in 0..20_000 {
        let quote = random.one(&["\"", "'"]);
        let dialect = CsvDialect {
            comment: random.one(&[None, Some("#")]).map(str::to_owned),
            ..dialect(
                random.one(&[",", ";", "\t", "||", " ", "|-|", " | "]),
                quote,
                random.one(&[quote, "\\"]),
            )
        };
        let has_comments = dialect.comment.is_some();
        let line_end = random.one(&LINE_ENDS);
        let is_mixed = random.once_in(3);
        let num_columns = 2 + random.below(3);
        let mut text = String::from(random.one(&["", "\u{feff}"]));
        let (mut table, mut places) = (Table::new(), Vec::new());
        let mut line = 1;
        let mut last_end = "";
        for _ in 0..=random.below(6) {
            if has_comments && random.once_in(4) {
                text += random.one(&["# a \"b", "#", "#'',x"]);
                text += line_end;
                line += 1;
            }
            let (start, first) = (text.len(), line);
            let cells: Vec<_> = (0..num_columns).map(|_| random.cell()).collect();
            for (column, cell) in cells.iter().enumerate() {
                if column > 0 {
                    text += &dialect.delimiter;
                }
                write_cell(&mut random, &mut text, cell, &dialect);
                let breaks = cell.replace("\r\n", "\n");
                line += breaks.matches(['\n', '\r']).count() as u64;
            }
            // After nothing but spaces it would hide the whole line.
            let is_blank = text[start..].bytes().all(|byte| byte == b' ');
            if has_comments && random.once_in(5) && !is_blank {
                text += "# \" note";
            }
            table.push(cells);
            places.push(Row {
                lines: RowLines { first, last: line },
                bytes: start as u64..text.len() as u64,
                is_too_long: false,
            });
            last_end = if is_mixed {
                random.one(&LINE_ENDS)
            } else {
                line_end
            };
            text += last_end;
            line += 1;
        }
        if random.once_in(3) {
            text.truncate(text.len() - last_end.len());
        }

        let result = read(&path, &text, &dialect);

        assert_eq!(result, Ok((table, places)), "{text:?}");
    }
}

/// What the engine makes of a text with two columns, and how many rows it
/// rejects.
fn read_with_engine(connection: &Connection, path: &Path) -> (Table, usize) {
    connection
        .execute_batch(&format!(
            "DROP TABLE IF EXISTS reject_errors; DROP TABLE IF EXISTS reject_scans; \
             CREATE OR REPLACE TABLE kept AS FROM read_csv('{}', auto_detect = false, \
             header = true, parallel = false, columns = {{'h': 'VARCHAR', 'k': 'VARCHAR'}}, \
             store_rejects = true)",
            path.display()
        ))
        .unwrap();
    let select = "SELECT coalesce(h, ''), coalesce(k, '') FROM kept";
    let mut statement = connection.prepare(select).unwrap();
    let rows = statement.query_map([], |row| Ok(vec![row.get(0)?, row.get(1)?]));
    let select = "SELECT count(DISTINCT line)::UBIGINT FROM reject_errors";
    let num_rejected: u64 = connection.query_row(select, [], |row| row.get(0)).unwrap();
    (
        rows.unwrap().map(Result::unwrap).collect(),
        usize::try_from(num_rejected).unwrap(),
    )
}

/// Writes a cell that a program would hardly write.
fn write_odd_cell(random: &mut Random, text: &mut String, line_end: &str) {
    const QUOTED: [&str; 6] = [
        "\"a\"",
        "\"a,b\"",
        "\"a\"\"b\"",
        "\"\"",
        "\" a \"",
        "\"a\nb\"",
    ];
    const ODD: [&str; 6] = [" \"a\"", "\"a\" ", "  \"a\"", " a ", "a\"b\"", ""];
    match random.below(5) {
        0 => *text += "ab",
        1 => *text += &random.one(&QUOTED).replace('\n', line_end),
        2 => {
            for _ in 0..random.below(4) {
                *text += random.one(&["a", " ", "\"", "x"]);
            }
        }
        3 => *text += random.one(&ODD),
        _ => {}
    }
}

/// The engine loses nothing in a file as small as these, when all its lines
/// end in the same way.
#[test]
fn the_engine_reads_the_same_cells() {
    let folder = tempfile::tempdir().unwrap();
    let path = folder.path().join("text.csv");
    let connection = Connection::open_in_memory().unwrap();
    connection.execute_batch("SET threads = 1").unwrap();
    let dialect = dialect(",", QUOTE, QUOTE);
    let mut random = Random(0x1234_5678_9abc_def1);
    let mut num_compared = 0;
    for _ in 0..6_000 {
        let line_end = random.one(&["\n", "\r\n"]);
        let mut text = HEADER.replace('\n', line_end);
        for _ in 0..=random.below(4) {
            for column in 0..random.one(&[2, 2, 2, 2, 2, 1, 3]) {
                if column > 0 {
                    text += ",";
                }
                write_odd_cell(&mut random, &mut text, line_end);
            }
            text += line_end;
        }
        if random.once_in(4) {
            text.truncate(text.len() - line_end.len());
        }
        // The engine accepts some of the texts that are refused here.
        let Ok((table, places)) = read(&path, &text, &dialect) else {
            continue;
        };
        let rows = table.into_iter().zip(places).skip(1);
        let (mut kept, rejected): (Table, Table) = rows
            .filter(|(_, place)| !place.bytes.is_empty())
            .map(|(cells, _)| cells)
            .partition(|cells| cells.len() > 1 && cells[2..].iter().all(String::is_empty));
        for cells in &mut kept {
            cells.truncate(2);
        }

        let by_engine = read_with_engine(&connection, &path);

        assert_eq!((kept, rejected.len()), by_engine, "{text:?}");
        num_compared += 1;
    }
    assert!(num_compared >= 5_000, "{num_compared} texts");
}
