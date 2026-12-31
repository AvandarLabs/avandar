//! Admits a file only as it was recorded.

use std::{
    fs::{self, File},
    io::{self, Read},
    path::PathBuf,
};

use sha2::{Digest, Sha256};

use crate::{ApprovedFile, QueryError};

const HASH_BUFFER_BYTES: usize = 64 * 1024;

/// Resolves links and checks the file against its record.
pub(super) fn verified_path(file: &ApprovedFile) -> Result<PathBuf, QueryError> {
    if !file.path.is_absolute() {
        return Err(QueryError::FileUnavailable);
    }
    let path = fs::canonicalize(&file.path).map_err(|_| QueryError::FileUnavailable)?;
    let mut contents = File::open(&path).map_err(|_| QueryError::FileUnavailable)?;
    let metadata = contents
        .metadata()
        .map_err(|_| QueryError::FileUnavailable)?;
    if !metadata.is_file() {
        return Err(QueryError::FileUnavailable);
    }
    if metadata.len() != file.length {
        return Err(QueryError::FileChanged);
    }
    let digest = digest_of(&mut contents).map_err(|_| QueryError::FileUnavailable)?;
    if digest == file.digest {
        Ok(path)
    } else {
        Err(QueryError::FileChanged)
    }
}

fn digest_of(contents: &mut impl Read) -> io::Result<[u8; 32]> {
    let mut hasher = Sha256::new();
    let mut buffer = vec![0; HASH_BUFFER_BYTES];
    loop {
        let num_bytes_read = contents.read(&mut buffer)?;
        if num_bytes_read == 0 {
            return Ok(hasher.finalize().into());
        }
        hasher.update(&buffer[..num_bytes_read]);
    }
}
