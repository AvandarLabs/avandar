//! Where the session and a waiting browser sign-in survive a restart: the
//! system's credential store.

use std::sync::Arc;

use super::{LoginAttempt, SessionError, StoredSession};

#[cfg(target_os = "macos")]
use mac as platform;
#[cfg(target_os = "windows")]
use windows as platform;

/// One entry for the session, and one for a waiting browser sign-in.
///
/// Every call may block, because the system can wait for the person to
/// answer a prompt. Use [`with_store`] from async code.
pub trait SessionStore: Send + Sync {
    /// Reads the session. A missing entry means nobody is signed in.
    ///
    /// # Errors
    /// Returns a store failure. It never means that nobody is signed in.
    fn load(&self) -> Result<Option<StoredSession>, SessionError>;

    /// Writes or replaces the session.
    ///
    /// By the time a renewed session is saved, the server has already replaced
    /// its refresh token, and it still accepts only the direct predecessor of
    /// the newest token. After a failure the caller therefore keeps the unsaved
    /// session in memory and saves it before the next renewal. A second renewal
    /// without that save would leave a dead token in the store.
    ///
    /// # Errors
    /// Returns a store failure. The previous entry may still be there.
    fn save(&self, session: &StoredSession) -> Result<(), SessionError>;

    /// Removes the session. Removing a missing entry succeeds.
    ///
    /// # Errors
    /// Returns a store failure. The entry may still be there.
    fn clear(&self) -> Result<(), SessionError>;

    /// Reads the attempt. An unreadable entry counts as none.
    ///
    /// # Errors
    /// Returns a store failure. It never means that there is no attempt.
    fn load_attempt(&self) -> Result<Option<LoginAttempt>, SessionError>;

    /// Writes or replaces the attempt.
    ///
    /// # Errors
    /// Returns a store failure. The previous entry may still be there.
    fn save_attempt(&self, attempt: &LoginAttempt) -> Result<(), SessionError>;

    /// Removes the attempt. Removing a missing entry succeeds.
    ///
    /// # Errors
    /// Returns a store failure. The entry may still be there.
    fn clear_attempt(&self) -> Result<(), SessionError>;
}

/// Runs one store call on a blocking worker, so that a prompt which nobody
/// answers holds up no other work.
///
/// Dropping the returned future does not stop the call. It still reads, writes
/// or removes the entry later. Await each call before starting the next one, or
/// an earlier save can land after a later removal.
///
/// # Errors
/// Returns the call's own failure, or [`SessionError::StoreUnavailable`] when
/// the call did not finish.
pub async fn with_store<T: Send + 'static>(
    store: Arc<dyn SessionStore>,
    call: impl FnOnce(&dyn SessionStore) -> Result<T, SessionError> + Send + 'static,
) -> Result<T, SessionError> {
    tokio::task::spawn_blocking(move || call(store.as_ref()))
        .await
        .unwrap_or(Err(SessionError::StoreUnavailable))
}

/// The entries in the Mac Keychain or the Windows Credential Manager. They are
/// apart, because Windows keeps at most 2,560 bytes in one.
#[cfg(any(target_os = "macos", target_os = "windows"))]
pub struct NativeSessionStore {
    session: platform::Entry,
    attempt: platform::Entry,
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
impl NativeSessionStore {
    /// Names the entries after the app identifier, so that development and test
    /// builds never share one with the installed app. Nothing is read yet.
    ///
    /// # Errors
    /// Returns [`SessionError::StoreUnavailable`] for a name that the system
    /// does not accept.
    pub fn new(app_identifier: &str) -> Result<Self, SessionError> {
        let entry = |account| {
            platform::entry(app_identifier, account).map_err(|error| platform::store_error(&error))
        };
        Ok(Self {
            session: entry("session")?,
            attempt: entry("sign-in")?,
        })
    }
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
impl SessionStore for NativeSessionStore {
    fn load(&self) -> Result<Option<StoredSession>, SessionError> {
        let bytes = read(&self.session)?;
        Ok(bytes.as_deref().and_then(StoredSession::from_entry))
    }

    fn save(&self, session: &StoredSession) -> Result<(), SessionError> {
        write(&self.session, &session.to_entry())
    }

    fn clear(&self) -> Result<(), SessionError> {
        remove(&self.session)
    }

    fn load_attempt(&self) -> Result<Option<LoginAttempt>, SessionError> {
        let bytes = read(&self.attempt)?;
        Ok(bytes.as_deref().and_then(LoginAttempt::from_entry))
    }

    fn save_attempt(&self, attempt: &LoginAttempt) -> Result<(), SessionError> {
        write(&self.attempt, &attempt.to_entry())
    }

    fn clear_attempt(&self) -> Result<(), SessionError> {
        remove(&self.attempt)
    }
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
fn read(entry: &platform::Entry) -> Result<Option<Vec<u8>>, SessionError> {
    match entry.get_secret() {
        Ok(bytes) => Ok(Some(bytes)),
        Err(platform::Error::NoEntry) => Ok(None),
        Err(error) => Err(platform::store_error(&error)),
    }
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
fn write(entry: &platform::Entry, bytes: &[u8]) -> Result<(), SessionError> {
    entry
        .set_secret(bytes)
        .map_err(|error| platform::store_error(&error))
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
fn remove(entry: &platform::Entry) -> Result<(), SessionError> {
    match entry.delete_credential() {
        Ok(()) | Err(platform::Error::NoEntry) => {}
        Err(error) => return Err(platform::store_error(&error)),
    }
    // The Mac library reports success even when the Keychain kept the entry, so
    // only a second look proves that it is gone.
    match read(entry)? {
        None => Ok(()),
        Some(_) => Err(SessionError::StoreDenied {
            can_ask_again: false,
        }),
    }
}

#[cfg(target_os = "macos")]
mod mac {
    use security_framework::base::Error as StatusError;

    use super::SessionError;
    pub(super) use keyring::{Entry, Error};

    pub(super) fn entry(service: &str, account: &str) -> keyring::Result<Entry> {
        Entry::new(service, account)
    }

    /// Keeps only what the person can act on. The system's own text stays here.
    pub(super) fn store_error(error: &Error) -> SessionError {
        let (Error::PlatformFailure(source) | Error::NoStorageAccess(source)) = error else {
            return SessionError::StoreUnavailable;
        };
        match source.downcast_ref::<StatusError>().map(|e| e.code()) {
            // errSecInteractionNotAllowed, errSecInteractionRequired: the
            // Keychain is locked and no prompt could appear.
            Some(-25308 | -25315) => SessionError::StoreLocked,
            // errSecUserCanceled, errSecAuthFailed: the person closed the
            // system's prompt or mistyped the password. errSecDuplicateItem:
            // on a save, the Mac library takes a refused look at the entry for
            // a missing one and tries to add it again.
            Some(-128 | -25293 | -25299) => SessionError::StoreDenied {
                can_ask_again: true,
            },
            // errSecWrPerm, errSecNoAccessForItem, errSecReadOnly,
            // errSecMissingEntitlement.
            Some(-61 | -25243 | -25292 | -34018) => SessionError::StoreDenied {
                can_ask_again: false,
            },
            _ => SessionError::StoreUnavailable,
        }
    }

    #[cfg(test)]
    mod tests {
        use super::{Error, SessionError, StatusError, store_error};

        fn from_status(code: i32) -> SessionError {
            store_error(&Error::PlatformFailure(Box::new(StatusError::from_code(
                code,
            ))))
        }

        #[test]
        fn a_locked_keychain_is_recognized() {
            assert_eq!(from_status(-25308), SessionError::StoreLocked);
        }

        #[test]
        fn denied_access_says_whether_another_attempt_asks_again() {
            for (codes, can_ask_again) in [
                ([-128, -25293, -25299].as_slice(), true),
                ([-61, -25243, -25292, -34018].as_slice(), false),
            ] {
                for code in codes {
                    assert_eq!(
                        from_status(*code),
                        SessionError::StoreDenied { can_ask_again },
                        "{code}"
                    );
                }
            }
        }

        #[test]
        fn a_missing_or_damaged_keychain_is_neither_locked_nor_denied() {
            // errSecNoSuchKeychain, errSecNoDefaultKeychain, errSecIO.
            for code in [-25294, -25307, -36] {
                assert_eq!(from_status(code), SessionError::StoreUnavailable);
            }
        }
    }
}

#[cfg(target_os = "windows")]
mod windows {
    use std::collections::HashMap;

    use keyring_core::api::CredentialStoreApi;
    use windows_native_keyring_store::Store;

    use super::SessionError;
    pub(super) use keyring_core::{Entry, Error};

    /// `Local` keeps the entry on this computer. By default it would roam with
    /// the Windows account.
    pub(super) fn entry(service: &str, account: &str) -> keyring_core::Result<Entry> {
        Store::new()?.build(
            service,
            account,
            Some(&HashMap::from([("persistence", "Local")])),
        )
    }

    /// Keeps only what the person can act on. The system's own text stays here.
    pub(super) fn store_error(error: &Error) -> SessionError {
        let (Error::PlatformFailure(source) | Error::NoStorageAccess(source)) = error else {
            return SessionError::StoreUnavailable;
        };
        // The store keeps its error type private, so the code is only in its
        // text. Its version is pinned exactly. ERROR_ACCESS_DENIED is 5.
        if source.to_string() == "Windows error code 5" {
            return SessionError::StoreDenied {
                can_ask_again: false,
            };
        }
        // Windows unlocks the store with the account, so it has no locked
        // state of its own.
        SessionError::StoreUnavailable
    }

    #[cfg(test)]
    mod tests {
        use super::{Error, SessionError, store_error};

        #[test]
        fn denied_access_differs_from_a_missing_store() {
            assert_eq!(
                store_error(&Error::PlatformFailure("Windows error code 5".into())),
                SessionError::StoreDenied {
                    can_ask_again: false
                }
            );
            assert_eq!(
                store_error(&Error::NoStorageAccess(
                    "Windows ERROR_NO_SUCH_LOGON_SESSION".into()
                )),
                SessionError::StoreUnavailable
            );
        }
    }
}
