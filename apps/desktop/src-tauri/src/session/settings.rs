//! The project, client and link scheme that this build signs in with.

use serde_json::Value;
use url::Url;
use uuid::Uuid;

use super::SessionError;
use super::config::{self, BuildKind, BuildValues, PublicSettings};

const BUILD_KIND: BuildKind = if cfg!(debug_assertions) {
    BuildKind::Debug
} else {
    BuildKind::Release
};

/// Public values that were fixed when the app was built. The window can never
/// supply them.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct NativeSettings(PublicSettings);

impl NativeSettings {
    /// Reads the values that `build.rs` checked.
    ///
    /// # Errors
    /// Returns [`SessionError::SessionNotConfigured`] when a value was absent
    /// or empty.
    pub fn from_build() -> Result<Self, SessionError> {
        Self::from_values(&BuildValues {
            supabase_api_url: option_env!("VITE_SUPABASE_API_URL"),
            supabase_anon_key: option_env!("VITE_SUPABASE_ANON_KEY"),
            app_url: option_env!("VITE_APP_URL"),
            oauth_client_id: option_env!("AVANDAR_DESKTOP_OAUTH_CLIENT_ID"),
        })
    }

    /// Applies the build's own checks to other values, for example those of a
    /// local test server.
    ///
    /// # Errors
    /// Returns [`SessionError::SessionNotConfigured`] for a missing or refused
    /// value.
    pub fn from_values(values: &BuildValues<'_>) -> Result<Self, SessionError> {
        config::check(values, BUILD_KIND)
            .ok()
            .flatten()
            .map(Self)
            .ok_or(SessionError::SessionNotConfigured)
    }

    /// Identifies the project in storage. Only the address decides it, so a
    /// changed address opens a new folder.
    #[must_use]
    pub fn project(&self) -> Uuid {
        let origin = self.0.supabase_api_url.origin().ascii_serialization();
        Uuid::new_v5(&Uuid::NAMESPACE_URL, origin.as_bytes())
    }

    /// Address of the Supabase project, without a path.
    #[must_use]
    pub const fn supabase_api_url(&self) -> &Url {
        &self.0.supabase_api_url
    }

    /// The project's public key.
    #[must_use]
    pub fn supabase_anon_key(&self) -> &str {
        &self.0.supabase_anon_key
    }

    /// Address of the web app.
    #[must_use]
    pub const fn app_url(&self) -> &Url {
        &self.0.app_url
    }

    /// The desktop app's OAuth client ID.
    #[must_use]
    pub const fn oauth_client_id(&self) -> Uuid {
        self.0.oauth_client_id
    }
}

/// The one address that may bring a sign-in code back to this app. Its scheme
/// comes from the Tauri configuration, which also registers it with the system.
///
/// # Errors
/// Returns [`SessionError::SessionNotConfigured`] unless the configuration
/// declares exactly one scheme.
pub fn return_address(config: &tauri::Config) -> Result<String, SessionError> {
    let schemes = config
        .plugins
        .0
        .get("deep-link")
        .and_then(|plugin| plugin.pointer("/desktop/schemes"))
        .and_then(Value::as_array);
    match schemes.map(Vec::as_slice) {
        Some([Value::String(scheme)]) if !scheme.is_empty() => Ok(format!("{scheme}://auth")),
        _ => Err(SessionError::SessionNotConfigured),
    }
}
