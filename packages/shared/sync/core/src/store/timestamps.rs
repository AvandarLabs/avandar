//! Timestamp validation, formatting, and ordering for the `SQLite` store.

use std::cmp::Ordering;

use super::SyncError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum TimestampSortKey<'a> {
    NegInfinity,
    Finite(i128, u32),
    PosInfinity,
    Unparsed(&'a str),
}

fn timestamp_sort_key(input: &str) -> TimestampSortKey<'_> {
    match input {
        "-infinity" => TimestampSortKey::NegInfinity,
        "infinity" => TimestampSortKey::PosInfinity,
        _ => match parse_postgres_timestamp_utc_nanos(input) {
            Some((seconds, nanos)) => TimestampSortKey::Finite(seconds, nanos),
            None => TimestampSortKey::Unparsed(input),
        },
    }
}

pub(super) fn compare_rfc3339_utc(left: &str, right: &str) -> Ordering {
    timestamp_sort_key(left).cmp(&timestamp_sort_key(right))
}

pub(super) fn parse_rfc3339_utc_nanos(input: &str) -> Option<(i64, u32)> {
    let bytes = input.as_bytes();
    let year = parse_ascii_u32(bytes.get(..4)?)?;
    let tail = bytes.get(4..)?.strip_prefix(b"-")?;
    parse_timestamp_utc_nanos(i64::from(year), tail, false)
}

fn parse_postgres_timestamp_utc_nanos(input: &str) -> Option<(i128, u32)> {
    let (date_time, is_bc) = input
        .strip_suffix(" BC")
        .map_or((input, false), |date_time| (date_time, true));
    let (year, tail) = date_time.split_once('-')?;
    if !(4..=6).contains(&year.len()) {
        return None;
    }
    let year = match (is_bc, parse_ascii_u32(year.as_bytes())?) {
        (true, year @ 1..=4_714) => 1 - i64::from(year),
        (false, year @ 0..=294_276) => i64::from(year),
        _ => return None,
    };
    let (seconds, nanos) = parse_timestamp_utc_nanos(year, tail.as_bytes(), true)?;
    Some((i128::from(seconds), nanos))
}

fn parse_timestamp_utc_nanos(
    year: i64,
    bytes: &[u8],
    allow_postgres_format: bool,
) -> Option<(i64, u32)> {
    let rest = bytes.get(14..)?;
    if bytes[2] != b'-'
        || (bytes[5] != b'T' && !(allow_postgres_format && bytes[5] == b' '))
        || bytes[8] != b':'
        || bytes[11] != b':'
    {
        return None;
    }

    let month = parse_ascii_u32(&bytes[0..2])?;
    let day = parse_ascii_u32(&bytes[3..5])?;
    let hour = parse_ascii_u32(&bytes[6..8])?;
    let minute = parse_ascii_u32(&bytes[9..11])?;
    let second = parse_ascii_u32(&bytes[12..14])?;
    if !(1..=12).contains(&month)
        || day < 1
        || day > days_in_month(year, month)
        || hour > 23
        || minute > 59
        || second > 59
    {
        return None;
    }

    let mut pos = 0;
    let mut subsec_nanos = 0u32;
    if rest.first() == Some(&b'.') {
        pos = 1;
        let mut scale = 100_000_000u32;
        while pos < rest.len() && rest[pos].is_ascii_digit() {
            if scale == 0 {
                return None;
            }
            subsec_nanos += u32::from(rest[pos] - b'0') * scale;
            scale /= 10;
            pos += 1;
        }
        if pos == 1 {
            return None;
        }
    }

    let offset_seconds = parse_timestamp_offset(&rest[pos..], allow_postgres_format)?;
    let days = days_from_civil(year, i64::from(month), i64::from(day));
    let local_seconds =
        days * 86_400 + i64::from(hour) * 3_600 + i64::from(minute) * 60 + i64::from(second);
    Some((local_seconds - offset_seconds, subsec_nanos))
}

fn parse_timestamp_offset(bytes: &[u8], allow_postgres_format: bool) -> Option<i64> {
    if bytes == b"Z" {
        return Some(0);
    }
    let (&sign @ (b'+' | b'-'), offset) = bytes.split_first()? else {
        return None;
    };
    let hours = parse_ascii_u32(offset.get(..2)?)?;
    let (minutes, seconds) = match offset {
        [_, _, b':', _, _] => (parse_ascii_u32(&offset[3..5])?, 0),
        [_, _, b':', _, _, b':', _, _] if allow_postgres_format => (
            parse_ascii_u32(&offset[3..5])?,
            parse_ascii_u32(&offset[6..8])?,
        ),
        [_, _] if allow_postgres_format => (0, 0),
        _ => return None,
    };
    if hours > 23 || minutes > 59 || seconds > 59 {
        return None;
    }
    let magnitude = i64::from(hours) * 3_600 + i64::from(minutes) * 60 + i64::from(seconds);
    Some(if sign == b'+' { magnitude } else { -magnitude })
}

const fn days_from_civil(year: i64, month: i64, day: i64) -> i64 {
    let adjusted_year = if month <= 2 { year - 1 } else { year };
    let era = if adjusted_year >= 0 {
        adjusted_year
    } else {
        adjusted_year - 399
    } / 400;
    let yoe = adjusted_year - era * 400;
    let shifted_month = if month > 2 { month - 3 } else { month + 9 };
    let doy = (153 * shifted_month + 2) / 5 + day - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };
    (
        year,
        u32::try_from(m).unwrap_or(1),
        u32::try_from(d).unwrap_or(1),
    )
}

pub(super) fn format_rfc3339_utc_micros(epoch_micros: i128) -> Result<String, SyncError> {
    let total_secs =
        i64::try_from(epoch_micros.div_euclid(1_000_000)).map_err(|_| SyncError::CorruptState {
            detail: "timestamp seconds overflow".to_owned(),
        })?;
    let micros =
        u32::try_from(epoch_micros.rem_euclid(1_000_000)).map_err(|_| SyncError::CorruptState {
            detail: "timestamp microseconds overflow".to_owned(),
        })?;
    let days = total_secs.div_euclid(86_400);
    let secs_of_day = total_secs.rem_euclid(86_400);
    let (year, month, day) = civil_from_days(days);
    if !(0..=9_999).contains(&year) {
        return Err(SyncError::CorruptState {
            detail: "timestamp year out of RFC 3339 range".to_owned(),
        });
    }
    let hour = secs_of_day / 3_600;
    let minute = (secs_of_day % 3_600) / 60;
    let second = secs_of_day % 60;
    Ok(format!(
        "{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}.{micros:06}+00:00"
    ))
}

/// Writes a time as Postgres writes it in JSON: in UTC and without zeros at the
/// end. Returns `None` for anything but an RFC 3339 time.
pub(crate) fn format_like_postgres(time: &str) -> Option<String> {
    let (seconds, nanos) = parse_rfc3339_utc_nanos(time)?;
    let micros = i128::from(seconds) * 1_000_000 + i128::from(nanos / 1_000);
    let formatted = format_rfc3339_utc_micros(micros).ok()?;
    let digits = formatted.strip_suffix("+00:00")?;
    let digits = digits.trim_end_matches('0').trim_end_matches('.');
    Some(format!("{digits}+00:00"))
}

fn parse_ascii_u32(slice: &[u8]) -> Option<u32> {
    let mut acc = 0u32;
    for &b in slice {
        if !b.is_ascii_digit() {
            return None;
        }
        acc = acc * 10 + u32::from(b - b'0');
    }
    Some(acc)
}

const fn days_in_month(year: i64, month: u32) -> u32 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 => {
            if (year % 4 == 0 && year % 100 != 0) || year % 400 == 0 {
                29
            } else {
                28
            }
        }
        _ => 0,
    }
}

#[cfg(test)]
mod tests {
    use super::{
        TimestampSortKey, compare_rfc3339_utc, parse_rfc3339_utc_nanos, timestamp_sort_key,
    };

    #[test]
    fn timestamp_collation_orders_the_earliest_postgres_timestamp() {
        let minimum = "4714-11-24T00:00:00+00:00 BC";
        assert!(compare_rfc3339_utc("-infinity", minimum).is_lt());
        assert!(compare_rfc3339_utc(minimum, "0001-01-01T00:00:00+00:00 BC").is_lt());
        assert!(compare_rfc3339_utc(minimum, "infinity").is_lt());
    }

    #[test]
    fn timestamp_collation_validates_bc_leap_days() {
        for leap_date in [
            "0001-02-29T00:00:00+00:00 BC",
            "0005-02-29T00:00:00+00:00 BC",
        ] {
            assert!(matches!(
                timestamp_sort_key(leap_date),
                TimestampSortKey::Finite(..)
            ));
        }
        let invalid_date = "0004-02-29T00:00:00+00:00 BC";
        assert_eq!(
            timestamp_sort_key(invalid_date),
            TimestampSortKey::Unparsed(invalid_date)
        );
    }

    #[test]
    fn timestamp_collation_applies_postgres_offset_seconds() {
        for timestamp in [
            "1900-01-01T00:09:21+00:09:21",
            "1899-12-31T19:03:58-04:56:02",
        ] {
            assert!(compare_rfc3339_utc(timestamp, "1900-01-01T00:00:00Z").is_eq());
            assert!(compare_rfc3339_utc(timestamp, "1900-01-01T00:00:01Z").is_lt());
            assert!(compare_rfc3339_utc(timestamp, "infinity").is_lt());
            assert!(parse_rfc3339_utc_nanos(timestamp).is_none());
        }
        let invalid_offset = "1900-01-01T00:00:00+00:00:60";
        assert_eq!(
            timestamp_sort_key(invalid_offset),
            TimestampSortKey::Unparsed(invalid_offset)
        );
    }

    #[test]
    fn timestamp_collation_is_a_strict_total_order_across_parsed_and_unparsed_values() {
        let timestamps = [
            "-infinity",
            "4714-11-24T00:00:00+00:00 BC",
            "0001-01-01T00:00:00+00:00 BC",
            "0001-02-29T00:00:00+00:00 BC",
            "0004-02-29T00:00:00+00:00 BC",
            "0005-02-29T00:00:00+00:00 BC",
            "1899-12-31T19:03:58-04:56:02",
            "1900-01-01T00:00:00Z",
            "1900-01-01T00:00:01Z",
            "1900-01-01T00:00:00+00:00:60",
            "1900-01-01T00:09:21+00:09:21",
            "2026-12-29T11:00:00Z",
            "2026-12-29T07:00:00-05:00",
            "10000-01-01T00:00:00+00:00",
            "infinity",
            "2026-12-29T08:00:00",
            "not-a-timestamp",
        ];

        for a in timestamps {
            assert_eq!(compare_rfc3339_utc(a, a), std::cmp::Ordering::Equal);
            for b in timestamps {
                let ab = compare_rfc3339_utc(a, b);
                assert_eq!(ab, compare_rfc3339_utc(b, a).reverse(), "{a:?}, {b:?}");
                for c in timestamps {
                    if ab.is_le() && compare_rfc3339_utc(b, c).is_le() {
                        assert!(compare_rfc3339_utc(a, c).is_le(), "{a:?} <= {b:?} <= {c:?}");
                    }
                }
            }
        }
    }
}
