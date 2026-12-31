//! How to read a chosen file, and what reading it found out.

use std::fmt;

use serde::{Deserialize, Serialize};

use super::SourceFormat;

/// How to read a CSV file.
#[derive(Clone, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct CsvOptions {}

/// How to read an Excel workbook.
#[derive(Clone, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct WorkbookOptions {}

/// How to read a chosen file. The variant has to match the file's format.
#[derive(Clone, Deserialize, Eq, PartialEq, Serialize)]
pub enum ImportOptions {
    Csv(CsvOptions),
    Workbook(WorkbookOptions),
    Parquet,
}

impl ImportOptions {
    /// Returns the format that a file needs for these options.
    pub(crate) const fn format(&self) -> SourceFormat {
        match self {
            Self::Csv(_) => SourceFormat::Csv,
            Self::Workbook(_) => SourceFormat::Workbook,
            Self::Parquet => SourceFormat::Parquet,
        }
    }
}

/// What reading a CSV file found out about it.
#[derive(Clone, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct CsvDetails {}

/// What reading a workbook found out about it.
#[derive(Clone, Default, Deserialize, Eq, PartialEq, Serialize)]
pub struct WorkbookDetails {}

/// What an import found out about its file besides columns and rows.
#[derive(Clone, Deserialize, Eq, PartialEq, Serialize)]
pub enum Details {
    Csv(CsvDetails),
    Workbook(WorkbookDetails),
    Parquet,
}

impl Details {
    /// Returns the format of the file that these details are about.
    pub(crate) const fn format(&self) -> SourceFormat {
        match self {
            Self::Csv(_) => SourceFormat::Csv,
            Self::Workbook(_) => SourceFormat::Workbook,
            Self::Parquet => SourceFormat::Parquet,
        }
    }
}

/// One column of an imported file.
#[derive(Clone, Deserialize, Eq, PartialEq, Serialize)]
pub struct Column {
    pub name: String,
    /// The engine's name for the type, for example `BIGINT`.
    pub data_type: String,
}

impl fmt::Debug for Column {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.debug_struct("Column").finish_non_exhaustive()
    }
}
