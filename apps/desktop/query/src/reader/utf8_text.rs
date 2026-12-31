//! Makes sure that the engine gets only UTF-8.
//!
//! The engine looks closely at the start of a file and later drops a row with
//! an invalid character. Its own way to read UTF-16 refuses some characters and
//! reads others wrongly. So the whole file is checked, and decoded if needed,
//! before the engine opens it.

use std::{
    fs::{self, File},
    io::{self, Read, Seek, SeekFrom, Write},
    path::{Path, PathBuf},
};

use avandar_query::{ImportError, QueryError};
use encoding_rs::{DecoderResult, Encoding, UTF_8, UTF_16BE, UTF_16LE};

use super::Reader;

/// The name of the UTF-8 copy in the scratch folder.
const DECODED_FILE: &str = "decoded.csv";

/// How much of a file is in memory at once.
const PIECE_BYTES: usize = 64 * 1024;

/// How much of a file each look for a quote reads.
const PROBE_BYTES: u64 = 64 * 1024;

/// A file that is valid UTF-8 from its first byte to its last. A decoded copy
/// is deleted with this.
pub(super) struct Utf8Text {
    path: PathBuf,
    is_copy: bool,
    /// Whether there is anything but a byte-order mark.
    pub(super) is_empty: bool,
}

impl Utf8Text {
    /// Checks the file at `source`, and decodes it when it starts with a
    /// byte-order mark of UTF-16.
    ///
    /// Returns [`ImportError::UnsupportedEncoding`] for an invalid character
    /// anywhere. It never tries another encoding.
    pub(super) fn open(reader: &Reader<'_>, source: &Path) -> Result<Self, ImportError> {
        let mut file = File::open(source).map_err(unreadable)?;
        let Some(encoding) = encoding_of(&mut file).map_err(unreadable)? else {
            return Err(ImportError::UnsupportedEncoding);
        };
        if encoding == UTF_8 {
            let is_empty = decode(reader, file, encoding, &mut io::sink())? == 0;
            return Ok(Self {
                path: source.to_path_buf(),
                is_copy: false,
                is_empty,
            });
        }
        // This deletes the copy also when the rest fails.
        let mut text = Self {
            path: reader.engine.scratch().join(DECODED_FILE),
            is_copy: true,
            is_empty: true,
        };
        let mut copy = File::create_new(&text.path).map_err(unwritable)?;
        text.is_empty = decode(reader, file, encoding, &mut copy)? == 0;
        Ok(text)
    }

    pub(super) fn path(&self) -> &Path {
        &self.path
    }

    /// Opens the text at its first byte.
    pub(super) fn read(&self) -> Result<File, ImportError> {
        File::open(&self.path).map_err(unreadable)
    }

    /// Looks for a quote at the start and after each quarter of the file, as
    /// `inferQuoteCharWhenSniffReportsEmpty` does.
    pub(super) fn has_quote(&self) -> Result<bool, ImportError> {
        let mut file = self.read()?;
        let length = file.metadata().map_err(unreadable)?.len();
        for quarter in 0..4 {
            let mut probe = Vec::new();
            file.seek(SeekFrom::Start(length * quarter / 4))
                .and_then(|_| {
                    Read::by_ref(&mut file)
                        .take(PROBE_BYTES)
                        .read_to_end(&mut probe)
                })
                .map_err(unreadable)?;
            if probe.contains(&b'"') {
                return Ok(true);
            }
        }
        Ok(false)
    }
}

impl Drop for Utf8Text {
    fn drop(&mut self) {
        if self.is_copy {
            // The rest of the scratch folder goes later in any case.
            let _ = fs::remove_file(&self.path);
        }
    }
}

/// Reads the byte-order mark, and returns to the start of the file. A file
/// without one counts as UTF-8.
///
/// Returns `None` for UTF-32 with a mark, and when one of the first two bytes
/// is zero. That shows UTF-16 without a mark when its first character is up to
/// U+00FF, or has a number that ends in 00. One with another start counts as
/// UTF-8 too, and is refused only when it has bytes that are not valid there.
fn encoding_of(file: &mut File) -> io::Result<Option<&'static Encoding>> {
    let mut start = Vec::new();
    Read::by_ref(file).take(4).read_to_end(&mut start)?;
    file.rewind()?;
    Ok(match start[..] {
        [0xff, 0xfe, 0, 0] | [0, ..] | [_, 0, ..] => None,
        [0xff, 0xfe, ..] => Some(UTF_16LE),
        [0xfe, 0xff, ..] => Some(UTF_16BE),
        _ => Some(UTF_8),
    })
}

/// Writes `file` as UTF-8 without a byte-order mark, and returns the length of
/// that.
fn decode(
    reader: &Reader<'_>,
    mut file: File,
    encoding: &'static Encoding,
    copy: &mut impl Write,
) -> Result<u64, ImportError> {
    let mut decoder = encoding.new_decoder_with_bom_removal();
    let mut piece = vec![0; PIECE_BYTES];
    let mut output = vec![0; PIECE_BYTES];
    let mut length = 0;
    loop {
        reader.go_on()?;
        let num_bytes_read = file.read(&mut piece).map_err(unreadable)?;
        let is_last = num_bytes_read == 0;
        let mut rest = &piece[..num_bytes_read];
        loop {
            let (result, num_bytes_taken, num_bytes_decoded) =
                decoder.decode_to_utf8_without_replacement(rest, &mut output, is_last);
            copy.write_all(&output[..num_bytes_decoded])
                .map_err(unwritable)?;
            length += num_bytes_decoded as u64;
            rest = &rest[num_bytes_taken..];
            match result {
                DecoderResult::InputEmpty => break,
                DecoderResult::OutputFull => {}
                DecoderResult::Malformed(..) => return Err(ImportError::UnsupportedEncoding),
            }
        }
        if is_last {
            return Ok(length);
        }
    }
}

fn unreadable(_: io::Error) -> ImportError {
    ImportError::SourceUnreadable
}

fn unwritable(_: io::Error) -> ImportError {
    QueryError::ScratchUnavailable.into()
}
