//! Finds out what a workbook unpacks to and whether it is whole, before
//! anything of it is kept.

use std::{
    fs::File,
    io::{BufReader, Read, Seek},
    path::Path,
};

use avandar_query::ImportError;
use flate2::{Crc, read::DeflateDecoder};
use zip::{CompressionMethod, ZipArchive, read::ZipFile};

use crate::reader::Reader;

/// How many files a workbook may pack. A real one has a few hundred at most.
const MOST_ENTRIES: usize = 10_000;

/// How the file starts that Excel writes for a workbook with a password. An
/// `.xls` file with another name starts the same.
const PROTECTED_START: [u8; 4] = [0xd0, 0xcf, 0x11, 0xe0];

/// How much is unpacked between two checks for a cancelled run.
const PIECE_BYTES: usize = 64 * 1024;

/// Unpacks everything once and keeps nothing. Only the bytes that arrive count,
/// because the sizes that the archive claims can be wrong.
///
/// Also compares each part with its checksum. The workbook library stops at the
/// end of a sheet's cells, before it would notice a wrong digit in one of them.
pub(super) fn check(reader: &Reader<'_>, path: &Path) -> Result<(), ImportError> {
    let mut file = File::open(path).map_err(|_| ImportError::SourceUnreadable)?;
    if is_protected(&mut file)? {
        return Err(ImportError::ProtectedWorkbook);
    }
    let mut archive = ZipArchive::new(BufReader::new(file)).map_err(|_| ImportError::BrokenFile)?;
    if archive.len() > MOST_ENTRIES {
        return Err(ImportError::UnpackedLimit);
    }
    let mut room = reader.engine.limits().workbook_bytes;
    let mut piece = vec![0; PIECE_BYTES];
    for index in 0..archive.len() {
        let entry = archive
            .by_index_raw(index)
            .map_err(|_| ImportError::BrokenFile)?;
        let expected = entry.crc32();
        let mut contents = unpacked(entry)?;
        let mut checksum = Crc::new();
        loop {
            reader.go_on()?;
            let num_bytes = contents
                .read(&mut piece)
                .map_err(|_| ImportError::BrokenFile)?;
            if num_bytes == 0 {
                break;
            }
            room = room
                .checked_sub(num_bytes as u64)
                .ok_or(ImportError::UnpackedLimit)?;
            checksum.update(&piece[..num_bytes]);
        }
        if checksum.sum() != expected {
            return Err(ImportError::BrokenFile);
        }
    }
    Ok(())
}

/// Unpacks an entry without comparing it with its claimed size, which the
/// archive library would do first.
fn unpacked<'a, R: Read>(entry: ZipFile<'a, R>) -> Result<Box<dyn Read + 'a>, ImportError> {
    match entry.compression() {
        CompressionMethod::Stored => Ok(Box::new(entry)),
        CompressionMethod::Deflated => Ok(Box::new(DeflateDecoder::new(entry))),
        // Excel uses no other.
        _ => Err(ImportError::BrokenFile),
    }
}

fn is_protected(file: &mut File) -> Result<bool, ImportError> {
    let mut start = Vec::new();
    file.take(PROTECTED_START.len() as u64)
        .read_to_end(&mut start)
        .and_then(|_| file.rewind())
        .map_err(|_| ImportError::SourceUnreadable)?;
    Ok(start == PROTECTED_START)
}
