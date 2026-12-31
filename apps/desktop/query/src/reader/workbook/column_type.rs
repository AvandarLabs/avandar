//! The type that a column of a sheet needs to keep every cell.

use super::sheet_cells::Value;

#[derive(Clone, Copy, Eq, PartialEq)]
pub(super) enum ColumnType {
    Text,
    Boolean,
    Whole,
    Decimal,
    Date,
    Timestamp,
}

impl ColumnType {
    /// Returns the engine's name for the type.
    pub(super) const fn name(self) -> &'static str {
        match self {
            Self::Text => "VARCHAR",
            Self::Boolean => "BOOLEAN",
            Self::Whole => "BIGINT",
            Self::Decimal => "DOUBLE",
            Self::Date => "DATE",
            Self::Timestamp => "TIMESTAMP",
        }
    }
}

/// What the cells of a column have been so far, one bit for each.
#[derive(Clone, Copy, Default)]
pub(super) struct Evidence(u8);

const TEXT: u8 = 1;
const BOOLEAN: u8 = 1 << 1;
const DATE: u8 = 1 << 2;
const TIMESTAMP: u8 = 1 << 3;
/// A number that can be a date if its column has dates.
const PLAIN: u8 = 1 << 4;
/// Any other number.
const MEASURE: u8 = 1 << 5;
/// A number that is not whole.
const FRACTION: u8 = 1 << 6;
/// A whole number that can have lost its last digits.
const ROUNDED: u8 = 1 << 7;

impl Evidence {
    /// Follows `getXlsxCellKindFromCell`.
    pub(super) fn add(&mut self, value: &Value<'_>) {
        self.0 |= match value {
            Value::Text(_) => TEXT,
            Value::Boolean(_) => BOOLEAN,
            Value::Date(_) => DATE,
            Value::Timestamp(_) => TIMESTAMP,
            Value::Number(number) => {
                let kind = number.moment.map_or(MEASURE, |_| PLAIN);
                if number.as_exact_whole().is_some() {
                    kind
                } else if number.is_rounded() {
                    kind | ROUNDED
                } else {
                    kind | FRACTION
                }
            }
        };
    }

    /// Chooses the narrowest type. Follows `getXlsxColumnTypeFromEvidence`.
    ///
    /// Any text makes the column text, so a code such as `0012` stays as it is.
    /// Numbers without a format join the dates around them. One with a format
    /// of its own makes the column text instead of a wrong date.
    pub(super) fn column_type(self) -> ColumnType {
        let has = |bits| self.0 & bits != 0;
        if self.0 == 0 || has(TEXT) || (has(BOOLEAN) && self.0 != BOOLEAN) {
            ColumnType::Text
        } else if has(BOOLEAN) {
            ColumnType::Boolean
        } else if has(DATE | TIMESTAMP) {
            if has(MEASURE) {
                ColumnType::Text
            } else if has(TIMESTAMP | FRACTION) {
                ColumnType::Timestamp
            } else {
                ColumnType::Date
            }
        } else if has(FRACTION | ROUNDED) {
            ColumnType::Decimal
        } else {
            ColumnType::Whole
        }
    }
}
