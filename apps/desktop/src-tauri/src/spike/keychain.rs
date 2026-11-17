//! Safe adapter for the platform-native credential store.

/// A credential lookup result that distinguishes an absent credential from a backend failure.
pub enum CredentialLookup {
    /// A credential was found for the requested service and account.
    Found(String),
    /// No credential exists for the requested service and account.
    Missing,
}

/// Errors returned by a credential store backend.
#[derive(Debug, thiserror::Error)]
pub enum CredentialStoreError {
    /// The platform keychain rejected an operation other than a missing lookup.
    #[error("native keychain backend failed")]
    Backend {
        /// The original keyring error returned by the native backend.
        #[source]
        source: keyring::Error,
    },
}

/// Minimal credential operations used by native credential adapters.
pub trait CredentialStore {
    /// Stores or replaces the credential value.
    ///
    /// # Errors
    ///
    /// Returns a backend error when the native keychain cannot save the credential.
    fn set_password(&self, password: &str) -> Result<(), CredentialStoreError>;

    /// Looks up the credential value.
    ///
    /// # Errors
    ///
    /// Returns a backend error when the native keychain cannot complete the lookup.
    fn get_password(&self) -> Result<CredentialLookup, CredentialStoreError>;

    /// Removes the credential value.
    ///
    /// Deleting a missing credential succeeds.
    ///
    /// # Errors
    ///
    /// Returns a backend error when the native keychain cannot remove a present credential.
    fn delete_password(&self) -> Result<(), CredentialStoreError>;
}

/// A credential store implemented by the platform-native `keyring` backend.
pub struct NativeCredentialStore {
    entry: keyring::Entry,
}

impl NativeCredentialStore {
    /// Creates a native credential store entry without reading or writing the keychain.
    ///
    /// # Errors
    ///
    /// Returns a backend error when the service or account identifier is invalid.
    pub fn new(service: &str, account: &str) -> Result<Self, CredentialStoreError> {
        let entry = keyring::Entry::new(service, account)
            .map_err(|source| CredentialStoreError::Backend { source })?;
        Ok(Self { entry })
    }
}

impl CredentialStore for NativeCredentialStore {
    fn set_password(&self, password: &str) -> Result<(), CredentialStoreError> {
        self.entry
            .set_password(password)
            .map_err(|source| CredentialStoreError::Backend { source })
    }

    fn get_password(&self) -> Result<CredentialLookup, CredentialStoreError> {
        match self.entry.get_password() {
            Ok(password) => Ok(CredentialLookup::Found(password)),
            Err(keyring::Error::NoEntry) => Ok(CredentialLookup::Missing),
            Err(source) => Err(CredentialStoreError::Backend { source }),
        }
    }

    fn delete_password(&self) -> Result<(), CredentialStoreError> {
        map_delete_result(self.entry.delete_credential())
    }
}

fn map_delete_result(result: keyring::Result<()>) -> Result<(), CredentialStoreError> {
    match result {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(source) => Err(CredentialStoreError::Backend { source }),
    }
}

#[cfg(test)]
mod tests {
    use super::map_delete_result;

    #[test]
    fn delete_result_maps_missing_entry_to_success() {
        assert!(map_delete_result(Err(keyring::Error::NoEntry)).is_ok());
    }
}
