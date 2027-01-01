//! The days and moments of a workbook, which has two ways to count them and one
//! to write them.

use chrono::{DateTime, NaiveDate, NaiveDateTime, NaiveTime, Timelike};

/// A day with a time on it, without a time zone.
#[derive(Clone, Copy)]
pub(super) struct Moment(NaiveDateTime);

/// A moment that is written as text.
pub(super) struct WrittenMoment {
    pub(super) moment: Moment,
    pub(super) has_clock: bool,
}

const DAY_MILLISECONDS: f64 = 86_400_000.0;

/// The milliseconds from the day that Excel counts from to 1970-01-01.
const FROM_1900: i64 = 25_569 * 86_400_000;
const FROM_1904: i64 = 24_107 * 86_400_000;

impl Moment {
    /// Reads a count of days, whose fraction is the time. Returns `None` for a
    /// number that Excel cannot show as a date.
    ///
    /// The older system starts with 1 and has 60 for 1900-02-29, a day that no
    /// calendar has. The days before that one are therefore off by one.
    pub(super) fn from_days(days: f64, is_1904: bool) -> Option<Self> {
        let is_date = if is_1904 {
            (0.0..2_957_004.0).contains(&days)
        } else {
            (1.0..60.0).contains(&days) || (61.0..2_958_466.0).contains(&days)
        };
        if !is_date {
            return None;
        }
        let (days, start) = match (is_1904, days < 60.0) {
            (true, _) => (days, FROM_1904),
            (false, true) => (days + 1.0, FROM_1900),
            (false, false) => (days, FROM_1900),
        };
        #[expect(clippy::cast_possible_truncation, reason = "the range is checked")]
        let milliseconds = (days * DAY_MILLISECONDS).round() as i64;
        let moment = DateTime::from_timestamp_millis(milliseconds - start)?;
        Some(Self(moment.naive_utc()))
    }

    /// Reads `2026-01-05` or `2026-01-05T12:00:00.5Z`. An offset is dropped,
    /// because the clock counts as it is written.
    pub(super) fn from_text(text: &str) -> Option<WrittenMoment> {
        let (day, clock) = match text.split_once('T') {
            Some((day, clock)) => (day, Some(clock)),
            None => (text, None),
        };
        if !has_shape(day, "0000-00-00") {
            return None;
        }
        let day = NaiveDate::parse_from_str(day, "%Y-%m-%d").ok()?;
        let time = clock.map_or(Some(NaiveTime::MIN), time)?;
        Some(WrittenMoment {
            moment: Self(day.and_time(time)),
            has_clock: clock.is_some(),
        })
    }

    pub(super) fn is_midnight(self) -> bool {
        self.0.time() == NaiveTime::MIN
    }

    /// Counts the days since 1970-01-01.
    pub(super) const fn day(self) -> i32 {
        self.0.date().to_epoch_days()
    }

    /// Counts the microseconds since 1970-01-01.
    pub(super) const fn microseconds(self) -> i64 {
        self.0.and_utc().timestamp_micros()
    }

    pub(super) fn day_text(self) -> String {
        self.0.format("%Y-%m-%d").to_string()
    }

    pub(super) fn text(self) -> String {
        self.0.format("%Y-%m-%d %H:%M:%S%.3f").to_string()
    }
}

fn time(clock: &str) -> Option<NaiveTime> {
    let clock = without_offset(clock);
    let (seconds, fraction) = clock.split_once('.').unwrap_or((clock, "0"));
    let is_fraction = !fraction.is_empty() && fraction.bytes().all(|digit| digit.is_ascii_digit());
    if !has_shape(seconds, "00:00:00") || !is_fraction {
        return None;
    }
    NaiveTime::parse_from_str(clock, "%H:%M:%S%.f")
        .ok()
        // This is how a second with the number 60 is kept.
        .filter(|time| time.nanosecond() < 1_000_000_000)
}

fn without_offset(clock: &str) -> &str {
    if let Some(clock) = clock.strip_suffix('Z') {
        return clock;
    }
    let start = clock.len().saturating_sub("+00:00".len());
    match clock.split_at_checked(start) {
        Some((clock, offset)) if has_shape(offset, "+00:00") || has_shape(offset, "-00:00") => {
            clock
        }
        _ => clock,
    }
}

/// Reports whether `text` has a digit for every zero of `shape`, and otherwise
/// the same characters.
fn has_shape(text: &str, shape: &str) -> bool {
    text.len() == shape.len()
        && text
            .bytes()
            .zip(shape.bytes())
            .all(|(byte, shape)| match shape {
                b'0' => byte.is_ascii_digit(),
                _ => byte == shape,
            })
}
