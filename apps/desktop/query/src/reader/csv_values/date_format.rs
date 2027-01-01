//! Reads the texts of a date or a moment that have a format.

use crate::engine::literal;

/// Selects the digits of the year in a text that has a format.
pub(super) fn year_with_format(text: &str, format: &str) -> String {
    let parts = parts_of(format);
    // The engine uses the last year. The year of a week counts only without a
    // day, a month or another year.
    let year = if parts.iter().any(|part| part.is_one_of("Yydmxc")) {
        parts.iter().rposition(|part| part.is_one_of("Yyxc"))
    } else {
        parts.iter().position(|part| part.is_one_of("G"))
    };
    let Some(year) = year else {
        // The engine then takes the year 1900.
        return "''".into();
    };
    let before = pattern_of(&parts[..year]);
    let pattern = literal(&format!("^{before}([0-9]{{1,4}})"));
    format!("regexp_extract({text}, {pattern}, 1)")
}

/// Reads the moment of a text that has a format. Digits after the sixth of a
/// second are cut from the text, because the engine refuses them or uses its
/// type for nanoseconds. That one has only the years 1677 to 2262, and a cast
/// rounds its moments before 1970 up.
pub(super) fn moment(text: &str, format: &str) -> String {
    let parts = parts_of(format);
    let six_digits: String = parts
        .iter()
        .map(|part| part.extra_digits.map_or(part.written, |_| "%f"))
        .collect();
    let read = |text: &str| {
        // With a format, the engine reads these words as 1900-01-01. Testing
        // only texts read as that day is much slower for many date columns.
        format!(
            r"CASE WHEN regexp_full_match({text}, '[\s\v]*(-?infinity|epoch)[\s\v]*', 'i')
              THEN TRY_CAST({text} AS TIMESTAMP) ELSE TRY_STRPTIME({text}, {}) END",
            literal(&six_digits)
        )
    };
    let fractions = parts.iter().enumerate().rev();
    let cut = fractions
        .filter_map(|(index, part)| Some((index, part.extra_digits?)))
        .fold(text.to_owned(), |text, (index, extra)| {
            let before = pattern_of(&parts[..index]);
            let pattern = literal(&format!("^({before}[0-9]{{1,6}}){extra}"));
            format!(r"regexp_replace({text}, {pattern}, '\1')")
        });
    let has_fixed_digits = parts
        .iter()
        .any(|part| part.extra_digits == Some(LAST_NANOSECONDS));
    if cut == text || has_fixed_digits {
        read(&cut)
    } else {
        // Cutting every text takes much longer than reading it.
        format!("coalesce({}, {})", read(text), read(&cut))
    }
}

/// The digits after the sixth in a fraction of nine digits.
const LAST_NANOSECONDS: &str = "[0-9]{3}";

/// A specifier of a date format, such as `%Y`, a run of spaces, or another
/// character.
struct FormatPart<'a> {
    /// The part as it stands in the format.
    written: &'a str,
    /// The letter of a specifier.
    letter: Option<char>,
    /// A regular expression for the texts of this part. The engine takes as
    /// many digits for a number as it can, and the first match does the same.
    pattern: String,
    /// The digits after the sixth that a fraction of a second can have.
    extra_digits: Option<&'static str>,
}

impl<'a> FormatPart<'a> {
    fn new(written: &'a str, letter: Option<char>) -> Self {
        let pattern = match (letter, written.as_bytes()) {
            (Some(letter), _) => pattern_of_specifier(letter).into(),
            (None, [space, ..]) if space.is_ascii_whitespace() => r"\s+".into(),
            (None, [mark]) if mark.is_ascii_punctuation() && *mark != b'_' => {
                format!(r"\{written}")
            }
            _ => written.into(),
        };
        let is_fraction = matches!(letter, Some('f' | 'g' | 'n'));
        Self {
            written,
            letter,
            pattern,
            extra_digits: is_fraction.then_some("[0-9]*"),
        }
    }

    fn is_one_of(&self, letters: &str) -> bool {
        self.letter.is_some_and(|letter| letters.contains(letter))
    }

    fn starts_with_a_digit(&self) -> bool {
        self.pattern.starts_with("[0-9]")
            || self
                .written
                .starts_with(|first: char| first.is_ascii_digit())
    }

    /// Gives a fraction the digits that the engine takes when a number follows
    /// without a mark between them.
    fn end_before_a_digit(&mut self) {
        let (pattern, extra_digits) = match self.letter {
            Some('g') => ("[0-9]{3}", None),
            Some('f') => ("[0-9]{6}", None),
            Some('n') => ("[0-9]{9}", Some(LAST_NANOSECONDS)),
            _ => return,
        };
        self.pattern = pattern.into();
        self.extra_digits = extra_digits;
    }
}

/// Divides a date format into its parts.
fn parts_of(format: &str) -> Vec<FormatPart<'_>> {
    let mut parts: Vec<FormatPart<'_>> = Vec::new();
    let mut rest = format;
    loop {
        let mut characters = rest.chars();
        let Some(first) = characters.next() else {
            return parts;
        };
        let mut letter = None;
        if first == '%' {
            letter = characters.next();
            if letter == Some('-') {
                // It changes only how a moment is written.
                letter = characters.next();
            }
        }
        let mut behind = characters.as_str();
        if first.is_ascii_whitespace() {
            behind = behind.trim_ascii_start();
        }
        let written = &rest[..rest.len() - behind.len()];
        let part = FormatPart::new(written, letter);
        if let Some(last) = parts.last_mut()
            && part.starts_with_a_digit()
        {
            last.end_before_a_digit();
        }
        parts.push(part);
        rest = behind;
    }
}

/// A regular expression for the start of a text that has these parts.
fn pattern_of(parts: &[FormatPart<'_>]) -> String {
    let patterns = parts.iter().map(|part| part.pattern.as_str());
    std::iter::once(r"\s*").chain(patterns).collect()
}

const fn pattern_of_specifier(letter: char) -> &'static str {
    match letter {
        '%' => "%",
        'w' | 'u' => "[0-9]",
        'd' | 'm' | 'y' | 'H' | 'I' | 'M' | 'S' | 'U' | 'W' | 'V' => "[0-9]{1,2}",
        'j' => "[0-9]{1,3}",
        'Y' | 'G' => "[0-9]{1,4}",
        'f' | 'g' | 'n' => "[0-9]+",
        'x' => "[0-9]{1,4}-[0-9]{1,2}-[0-9]{1,2}",
        'X' | 'T' => "[0-9]{1,2}:[0-9]{1,2}:[0-9]{1,2}",
        'c' => r"[0-9]{1,4}-[0-9]{1,2}-[0-9]{1,2}\s+[0-9]{1,2}:[0-9]{1,2}:[0-9]{1,2}",
        'z' => "[+-][0-9:]+",
        'Z' => r"\s*[A-Za-z0-9_/+:-]+",
        // Names of days and months, `AM` and `PM`. The engine refuses a format
        // with any other letter.
        _ => "[A-Za-z]+",
    }
}
