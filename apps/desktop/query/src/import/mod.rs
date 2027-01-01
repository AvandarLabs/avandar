//! Turns a file that the person chose into a new Parquet file.
//!
//! The library holds the handles, the system's dialog, the limits and the
//! checks. Everything that reads what is in a chosen file runs in a confined
//! helper, in a session of its own for each call.

mod error;
mod importer;
mod job;
mod options;
mod sources;
mod staged;

pub use self::{
    error::ImportError,
    importer::{Importer, Preview},
    job::{ImportJob, ImportProgress, ImportStep},
    options::{
        Column, CsvDetails, CsvDialect, CsvOptions, Details, ImportOptions, RowsBelow,
        WorkbookDetails, WorkbookOptions,
    },
    sources::{FileHandle, SourceFormat, SourceInfo},
    staged::StagedDataset,
};
