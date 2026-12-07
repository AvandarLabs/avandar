//! RFC 3339 timestamps without a date-time dependency: the UTC `Z` form the
//! app writes, and the validity check the review protocol applies on read.

use std::time::{SystemTime, UNIX_EPOCH};

/// Now, as `YYYY-MM-DDTHH:MM:SSZ`.
#[must_use]
pub fn utc_now() -> String {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |elapsed| elapsed.as_secs());
    format_utc(seconds)
}

/// `seconds_since_epoch` as `YYYY-MM-DDTHH:MM:SSZ`.
#[must_use]
pub fn format_utc(seconds_since_epoch: u64) -> String {
    let (year, month, day) = civil_from_days(seconds_since_epoch / 86_400);
    let second_of_day = seconds_since_epoch % 86_400;
    format!(
        "{year:04}-{month:02}-{day:02}T{:02}:{:02}:{:02}Z",
        second_of_day / 3600,
        second_of_day % 3600 / 60,
        second_of_day % 60
    )
}

/// Days since 1970-01-01 to `(year, month, day)` (Howard Hinnant's algorithm).
fn civil_from_days(days: u64) -> (u64, u64, u64) {
    let shifted = days + 719_468;
    let era = shifted / 146_097;
    let day_of_era = shifted - era * 146_097;
    let year_of_era =
        (day_of_era - day_of_era / 1460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let month_index = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * month_index + 2) / 5 + 1;
    let month = if month_index < 10 {
        month_index + 3
    } else {
        month_index - 9
    };
    (year_of_era + era * 400 + u64::from(month <= 2), month, day)
}

/// Whether `value` is `YYYY-MM-DDTHH:MM:SS[.fraction](Z|±HH:MM)` naming a
/// real calendar date and time.
#[must_use]
pub fn is_rfc3339_with_tz(value: &str) -> bool {
    let bytes = value.as_bytes();
    if bytes.len() < 20 || !value.is_ascii() {
        return false;
    }
    let shape_ok = [(4, b'-'), (7, b'-'), (10, b'T'), (13, b':'), (16, b':')]
        .iter()
        .all(|(at, separator)| bytes[*at] == *separator)
        && [(0, 4), (5, 2), (8, 2), (11, 2), (14, 2), (17, 2)]
            .iter()
            .all(|(at, len)| bytes[*at..*at + *len].iter().all(u8::is_ascii_digit));
    shape_ok && date_time_in_range(bytes) && zone_ok(&bytes[19..])
}

/// A validated timestamp sorted by instant, preserving arbitrary fraction precision.
#[must_use]
pub fn chronological_key(value: &str) -> Option<(i64, &str)> {
    if !is_rfc3339_with_tz(value) {
        return None;
    }
    let bytes = value.as_bytes();
    let date = day_number(bytes);
    let hour = i64::from(number(bytes, 11, 2));
    let minute = i64::from(number(bytes, 14, 2));
    let second = i64::from(number(bytes, 17, 2));
    let rest = &value[19..];
    let zone_start = rest.find(['Z', '+', '-'])?;
    let fraction = rest[..zone_start]
        .trim_start_matches('.')
        .trim_end_matches('0');
    let offset = timezone_offset(&bytes[19 + zone_start..]);
    Some((
        date * 86_400 + hour * 3600 + minute * 60 + second - offset,
        fraction,
    ))
}

fn day_number(bytes: &[u8]) -> i64 {
    let year = i64::from(number(bytes, 0, 4));
    let month = number(bytes, 5, 2) as usize;
    let day = i64::from(number(bytes, 8, 2));
    let previous_year = year - 1;
    let days_before_month = [0_i64, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    previous_year * 365 + previous_year / 4 - previous_year / 100
        + previous_year / 400
        + days_before_month[month - 1]
        + i64::from(leap && month > 2)
        + day
        - 1
}

fn timezone_offset(zone: &[u8]) -> i64 {
    if zone == b"Z" {
        return 0;
    }
    let minutes = i64::from(number(zone, 1, 2)) * 60 + i64::from(number(zone, 4, 2));
    if zone[0] == b'-' {
        -minutes * 60
    } else {
        minutes * 60
    }
}

fn number(bytes: &[u8], at: usize, len: usize) -> u32 {
    bytes[at..at + len]
        .iter()
        .fold(0, |total, digit| total * 10 + u32::from(digit - b'0'))
}

fn date_time_in_range(bytes: &[u8]) -> bool {
    let (year, month, day) = (
        number(bytes, 0, 4),
        number(bytes, 5, 2),
        number(bytes, 8, 2),
    );
    let leap = (year % 4 == 0 && year % 100 != 0) || year % 400 == 0;
    let days_in_month = match month {
        2 if leap => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    };
    year >= 1
        && (1..=12).contains(&month)
        && (1..=days_in_month).contains(&day)
        && number(bytes, 11, 2) <= 23
        && number(bytes, 14, 2) <= 59
        && number(bytes, 17, 2) <= 59
}

fn zone_ok(rest: &[u8]) -> bool {
    let after_fraction = match rest.split_first() {
        Some((b'.', fraction)) => {
            let digits = fraction
                .iter()
                .take_while(|byte| byte.is_ascii_digit())
                .count();
            if digits == 0 {
                return false;
            }
            &fraction[digits..]
        }
        _ => rest,
    };
    match after_fraction {
        [b'Z'] => true,
        [b'+' | b'-', h1, h2, b':', m1, m2] => {
            [h1, h2, m1, m2].iter().all(|byte| byte.is_ascii_digit())
                && number(after_fraction, 1, 2) <= 23
                && number(after_fraction, 4, 2) <= 59
        }
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn formats_utc_with_a_trailing_z() {
        assert_eq!(format_utc(0), "1970-01-01T00:00:00Z");
        assert_eq!(format_utc(1_709_164_800), "2024-02-29T00:00:00Z");
        assert_eq!(format_utc(1_796_558_400), "2026-12-06T12:00:00Z");
        assert!(is_rfc3339_with_tz(&utc_now()));
    }

    #[test]
    fn accepts_zones_and_fractions_the_protocol_allows() {
        for valid in [
            "2026-12-06T12:00:00Z",
            "2026-12-06T12:00:00.123Z",
            "2026-12-06T12:02:00+00:00",
            "2024-02-29T23:59:59-07:30",
        ] {
            assert!(is_rfc3339_with_tz(valid), "{valid}");
        }
    }

    #[test]
    fn rejects_missing_zones_bad_ranges_and_other_shapes() {
        for invalid in [
            "2026-12-06 12:00:00",
            "2026-12-06T12:00:00",
            "2026-12-06t12:00:00Z",
            "2026-13-06T12:00:00Z",
            "2025-02-29T12:00:00Z",
            "2026-12-06T24:00:00Z",
            "2026-12-06T12:60:00Z",
            "2026-12-06T12:00:60Z",
            "2026-12-06T12:00:00.Z",
            "2026-12-06T12:00:00+24:00",
            "0000-01-01T00:00:00Z",
            "2026-12-06T12:00:00Z\n",
        ] {
            assert!(!is_rfc3339_with_tz(invalid), "{invalid:?}");
        }
    }
}
