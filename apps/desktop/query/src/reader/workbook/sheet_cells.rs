//! The cells of one sheet in the order of its file, and what each of them
//! holds.

use std::{borrow::Cow, fs::File, io::BufReader};

use avandar_query::ImportError;
use calamine::{CellErrorType, DataRef, XlsxCellReader};
use duckdb::types::{ToSqlOutput, Value as SqlValue};

use super::{
    book::Book,
    excel_moment::{Moment, WrittenMoment},
    number_format::NumberFormat,
};
use crate::reader::Reader;

/// How many cells are read between two checks for a cancelled run.
const CELLS_PER_CHECK: u64 = 10_000;

/// The largest sheet that Excel knows.
const MOST_ROWS: u32 = 1_048_576;
const MOST_COLUMNS: u32 = 16_384;

/// 2^53 - 1. A longer whole number can lose its last digits, because a cell is
/// read as a floating-point number.
const LARGEST_EXACT: f64 = 9_007_199_254_740_991.0;

pub(super) struct SheetCells<'a> {
    reader: &'a Reader<'a>,
    cells: XlsxCellReader<'a, BufReader<File>>,
    /// What the number format of each style says.
    formats: Vec<NumberFormat>,
    is_1904: bool,
    num_read: u64,
    last_position: Option<(u32, u32)>,
}

/// A cell, with its row and column counted from 0.
pub(super) struct Cell<'a> {
    pub(super) row: u64,
    pub(super) column: usize,
    /// Missing for a cell that looks empty, for example one with only a format.
    pub(super) value: Option<Value<'a>>,
}

impl<'a> SheetCells<'a> {
    pub(super) fn open(
        reader: &'a Reader<'a>,
        book: &'a mut Book,
        sheet: &str,
    ) -> Result<Self, ImportError> {
        let is_1904 = book.has_1904_epoch();
        let cells = book
            .worksheet_cells_reader(sheet)
            .map_err(|_| ImportError::BrokenFile)?;
        Ok(Self {
            reader,
            formats: cells.styles().iter().map(NumberFormat::of).collect(),
            cells,
            is_1904,
            num_read: 0,
            last_position: None,
        })
    }

    /// Returns the next cell. The cells of a sheet have to stand in order, or
    /// a table could not be read row by row.
    pub(super) fn next(&mut self) -> Result<Option<Cell<'a>>, ImportError> {
        if self.num_read.is_multiple_of(CELLS_PER_CHECK) {
            self.reader.go_on()?;
        }
        self.num_read += 1;
        let Some((cell, style)) = self
            .cells
            .next_cell_with_style_id()
            .map_err(|_| ImportError::BrokenFile)?
        else {
            return Ok(None);
        };
        let position = cell.get_position();
        let (row, column) = position;
        let is_in_order = self.last_position.is_none_or(|last| last < position);
        if row >= MOST_ROWS || column >= MOST_COLUMNS || !is_in_order {
            return Err(ImportError::BrokenFile);
        }
        self.last_position = Some(position);
        let format = self.formats.get(style).copied();
        Ok(Some(Cell {
            row: row.into(),
            column: column as usize,
            value: self.value(cell.get_value(), format.unwrap_or(NumberFormat::General))?,
        }))
    }

    /// Follows `getXlsxCellKindFromCell`. A text without characters is no value,
    /// because its cell looks empty.
    fn value(
        &self,
        data: &DataRef<'a>,
        format: NumberFormat,
    ) -> Result<Option<Value<'a>>, ImportError> {
        let value = match data {
            DataRef::Empty => return Ok(None),
            DataRef::DateTimeIso(text) => Moment::from_text(text).map_or_else(
                || Value::Text(text.clone().into()),
                |written| dated(&written, format),
            ),
            DataRef::String(text) | DataRef::DurationIso(text) => Value::Text(text.clone().into()),
            DataRef::SharedString(text) => Value::Text((*text).into()),
            // The library has another name for this one.
            DataRef::Error(CellErrorType::GettingData) => Value::Text("#GETTING_DATA".into()),
            DataRef::Error(error) => Value::Text(error.to_string().into()),
            DataRef::Bool(value) => Value::Boolean(*value),
            DataRef::DateTime(days) => self.number(days.as_f64(), format),
            DataRef::Float(value) => self.number(*value, format),
            // The library has no such number in an `.xlsx` file.
            DataRef::Int(_) => return Err(ImportError::BrokenFile),
        };
        let is_empty = matches!(&value, Value::Text(text) if text.is_empty());
        Ok((!is_empty).then_some(value))
    }

    /// Some programs write `NaN` or a number that is too large. Such a cell is
    /// text, so it does not keep the rest of the workbook out.
    fn number(&self, value: f64, format: NumberFormat) -> Value<'a> {
        if !value.is_finite() {
            return Value::Text(value.to_string().into());
        }
        let moment = match format {
            NumberFormat::Number => None,
            _ => Moment::from_days(value, self.is_1904),
        };
        match (moment, format) {
            (Some(moment), NumberFormat::Date) if value.fract() == 0.0 => Value::Date(moment),
            (Some(moment), NumberFormat::Date | NumberFormat::Timestamp) => {
                Value::Timestamp(moment)
            }
            _ => Value::Number(Number { value, moment }),
        }
    }
}

fn dated<'a>(written: &WrittenMoment, format: NumberFormat) -> Value<'a> {
    let moment = written.moment;
    let is_day = !written.has_clock || (format == NumberFormat::Date && moment.is_midnight());
    if is_day && format != NumberFormat::Timestamp {
        Value::Date(moment)
    } else {
        Value::Timestamp(moment)
    }
}

/// What a cell holds.
pub(super) enum Value<'a> {
    /// A text, an error, a day that no calendar has, or a number that is none or
    /// too large.
    Text(Cow<'a, str>),
    Boolean(bool),
    Number(Number),
    Date(Moment),
    Timestamp(Moment),
}

impl<'a> Value<'a> {
    /// Returns what the value is in a column of dates.
    pub(super) const fn moment(&self) -> Option<Moment> {
        match self {
            Self::Date(moment) | Self::Timestamp(moment) => Some(*moment),
            Self::Number(number) => number.moment,
            Self::Text(_) | Self::Boolean(_) => None,
        }
    }

    /// Returns what the value is in a column of text. The engine writes a
    /// number itself, so it looks the same as in every other table.
    pub(super) fn into_text(self) -> ToSqlOutput<'a> {
        let text = match self {
            Self::Text(Cow::Borrowed(text)) => return text.into(),
            Self::Text(Cow::Owned(text)) => text,
            Self::Boolean(value) => value.to_string(),
            Self::Date(day) => day.day_text(),
            Self::Timestamp(moment) => moment.text(),
            Self::Number(number) => {
                let number = number
                    .as_exact_whole()
                    .map_or(SqlValue::Double(number.value), SqlValue::BigInt);
                return ToSqlOutput::Owned(number);
            }
        };
        ToSqlOutput::Owned(SqlValue::Text(text))
    }
}

#[derive(Clone, Copy)]
pub(super) struct Number {
    pub(super) value: f64,
    /// The moment that the number means beside dates. It is missing when the
    /// number has a format of its own or is outside of Excel's calendar.
    pub(super) moment: Option<Moment>,
}

impl Number {
    /// Returns a whole number that has all its digits.
    pub(super) fn as_exact_whole(self) -> Option<i64> {
        #[expect(clippy::cast_possible_truncation, reason = "the range is checked")]
        let whole = self.value as i64;
        (self.value.fract() == 0.0 && self.value.abs() <= LARGEST_EXACT).then_some(whole)
    }

    /// Reports whether this is a whole number so long that its last digits can
    /// differ from those in the file.
    pub(super) fn is_rounded(self) -> bool {
        self.value.fract() == 0.0 && self.value.abs() > LARGEST_EXACT
    }
}
