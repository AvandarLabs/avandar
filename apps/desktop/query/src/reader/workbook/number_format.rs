//! What a number format of Excel says about the numbers that have it.

use calamine::{NumberFormat as Format, Style};

/// The kinds of number format that decide how a number is read.
#[derive(Clone, Copy, Eq, PartialEq)]
pub(super) enum NumberFormat {
    /// Excel decides how to show the number, so it can be anything.
    General,
    Number,
    Date,
    Timestamp,
}

/// The formats that Excel defines by number instead of by code.
const DATE_IDS: [u32; 20] = [
    14, 15, 16, 17, 27, 28, 29, 30, 31, 36, 50, 51, 54, 57, 58, 71, 72, 73, 74, 81,
];
const TIMESTAMP_IDS: [u32; 2] = [22, 77];

/// The first number of a format that the workbook defines itself.
const FIRST_OWN_ID: u32 = 164;

impl NumberFormat {
    pub(super) fn of(style: &Style) -> Self {
        match &style.number_format {
            // The library also says this for a format that it does not know.
            Some(format) if format.format_code.eq_ignore_ascii_case("general") => {
                Self::from_id(format)
            }
            Some(format) => Self::from_code(&format.format_code),
            None => Self::General,
        }
    }

    fn from_id(format: &Format) -> Self {
        match format.format_id {
            None | Some(0 | FIRST_OWN_ID..) => Self::General,
            Some(id) if TIMESTAMP_IDS.contains(&id) => Self::Timestamp,
            Some(id) if DATE_IDS.contains(&id) => Self::Date,
            Some(_) => Self::Number,
        }
    }

    /// Only the first section decides, because Excel applies it to positive
    /// numbers and every date is one. A lone `m` is a month unless hours or
    /// seconds are there, when it is minutes.
    fn from_code(code: &str) -> Self {
        let code = without_literals(code).to_lowercase();
        let section = code.split(';').next().unwrap_or_default();
        if section.contains(['"', '\\', '_', '*']) {
            return Self::Number;
        }
        let has_clock = section.contains(['h', 's']) || counts_minutes(section);
        let has_calendar = section.contains(['y', 'd'])
            || section.contains("mmm")
            || (!has_clock && section.contains('m'));
        match (has_calendar, has_clock) {
            (false, _) => Self::Number,
            (true, false) => Self::Date,
            (true, true) => Self::Timestamp,
        }
    }
}

/// Removes quoted text, escaped characters, padding, and colors or conditions.
fn without_literals(code: &str) -> String {
    let mut kept = String::new();
    let mut rest = code;
    // A long code can have many brackets and none that closes them. It must not
    // be searched to its end for each.
    let mut has_closing = true;
    while let Some(first) = rest.chars().next() {
        let after = &rest[first.len_utf8()..];
        let end = match first {
            '"' => after.find('"').map(|end| end + 1),
            '\\' | '_' | '*' => after.chars().next().map(char::len_utf8),
            '[' if has_closing => {
                let end = after.find(']');
                has_closing = end.is_some();
                end.filter(|end| !is_duration(&after[..*end]))
                    .map(|end| end + 1)
            }
            _ => None,
        };
        if end.is_none() {
            kept.push(first);
        }
        rest = &after[end.unwrap_or(0)..];
    }
    kept
}

/// Reports whether a part in brackets counts hours, minutes or seconds beyond a
/// day or an hour.
fn is_duration(part: &str) -> bool {
    !part.is_empty() && part.chars().all(|unit| "hmsHMS".contains(unit))
}

fn counts_minutes(section: &str) -> bool {
    section
        .split('[')
        .skip(1)
        .filter_map(|part| part.split_once(']'))
        .any(|(part, _)| !part.is_empty() && part.chars().all(|unit| unit == 'm'))
}
