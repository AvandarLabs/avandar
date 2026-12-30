//! Caller authorization, trusted origin verification, navigation guard, and CSP frame policy.

use std::collections::BTreeMap;

use tauri::Url;

use super::error::HostError;
use super::protocol::{MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL};

/// Caller identity observed directly from the native Tauri runtime.
///
/// Callers must never construct this struct from fields inside an IPC payload.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CallerContext {
    /// Label of the window owning the webview.
    pub window_label: String,
    /// Label of the originating webview.
    pub webview_label: String,
    /// Current document or request origin URL observed by the runtime.
    pub origin_url: String,
    /// Whether the request originated from the top-level document frame.
    pub is_main_frame: bool,
}

#[derive(Clone, Debug, Eq, PartialEq)]
pub(super) struct OriginTuple {
    scheme: String,
    host: String,
    port: Option<u16>,
}

impl OriginTuple {
    pub(super) fn from_url(url: &Url) -> Option<Self> {
        if !url.username().is_empty() || url.password().is_some() {
            return None;
        }
        let host = url.host_str()?.to_ascii_lowercase();
        Some(Self {
            scheme: url.scheme().to_ascii_lowercase(),
            host,
            port: url.port_or_known_default(),
        })
    }
}

/// Policy defining the exact origins allowed to invoke host operations or navigate the main webview.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct TrustedOriginPolicy {
    allow_tauri_scheme: bool,
    allow_https_tauri_localhost: bool,
    allow_http_tauri_localhost: bool,
    dev_origin: Option<OriginTuple>,
}

impl TrustedOriginPolicy {
    /// Builds an origin policy for the current target platform from runtime mode, optional
    /// `devUrl`, and HTTPS scheme preference.
    #[must_use]
    pub fn for_runtime(dev_url: Option<&str>, is_dev: bool, use_https_scheme: bool) -> Self {
        Self::for_platform_runtime(
            dev_url,
            is_dev,
            use_https_scheme,
            cfg!(target_os = "windows"),
        )
    }

    /// Builds an origin policy for an explicit target platform (`is_windows`), runtime mode,
    /// optional `devUrl`, and HTTPS scheme preference.
    #[must_use]
    pub fn for_platform_runtime(
        dev_url: Option<&str>,
        is_dev: bool,
        use_https_scheme: bool,
        is_windows: bool,
    ) -> Self {
        let dev_origin = if is_dev {
            dev_url
                .and_then(|raw| Url::parse(raw).ok())
                .and_then(|parsed| OriginTuple::from_url(&parsed))
        } else {
            None
        };
        Self {
            allow_tauri_scheme: !is_windows,
            allow_https_tauri_localhost: is_windows && use_https_scheme,
            allow_http_tauri_localhost: is_windows && !use_https_scheme,
            dev_origin,
        }
    }

    /// Returns `true` only when `raw_url` belongs to a trusted bundled app or active dev origin.
    #[must_use]
    pub fn is_trusted_url(&self, raw_url: &str) -> bool {
        let Ok(parsed) = Url::parse(raw_url) else {
            return false;
        };
        let Some(origin) = OriginTuple::from_url(&parsed) else {
            return false;
        };
        if self.allow_tauri_scheme
            && origin.scheme == "tauri"
            && origin.host == "localhost"
            && parsed.port().is_none()
        {
            return true;
        }
        if self.allow_https_tauri_localhost
            && origin.scheme == "https"
            && origin.host == "tauri.localhost"
            && parsed.port().is_none()
        {
            return true;
        }
        if self.allow_http_tauri_localhost
            && origin.scheme == "http"
            && origin.host == "tauri.localhost"
            && parsed.port().is_none()
        {
            return true;
        }
        self.dev_origin.as_ref() == Some(&origin)
    }

    /// Returns `true` only when `webview_label` is `main` and `url` stays on a trusted app origin.
    #[must_use]
    pub fn is_navigation_allowed(&self, webview_label: &str, url: &str) -> bool {
        webview_label == MAIN_WEBVIEW_LABEL && self.is_trusted_url(url)
    }
}

/// Validates that a Content Security Policy string blocks child frames, objects, and framing.
///
/// Follows CSP3 first-directive-wins semantics when a directive appears more than once.
#[must_use]
pub fn csp_disallows_child_frames(csp: &str) -> bool {
    let directives: BTreeMap<String, Vec<String>> =
        csp.split(';').fold(BTreeMap::new(), |mut acc, segment| {
            let mut tokens = segment.split_whitespace();
            if let Some(name) = tokens.next() {
                let values = tokens.map(str::to_ascii_lowercase).collect::<Vec<_>>();
                acc.entry(name.to_ascii_lowercase()).or_insert(values);
            }
            acc
        });

    let is_none_only = |values: Option<&Vec<String>>| matches!(values, Some(items) if items.len() == 1 && items[0] == "'none'");

    let default_src = directives.get("default-src");
    let frame_src_blocked = is_none_only(directives.get("frame-src").or(default_src));
    let child_src_blocked = is_none_only(directives.get("child-src").or(default_src));
    let object_src_blocked = is_none_only(directives.get("object-src").or(default_src));
    let ancestors_blocked = is_none_only(directives.get("frame-ancestors"));
    frame_src_blocked && child_src_blocked && object_src_blocked && ancestors_blocked
}

/// Re-verifies caller frame, window, webview, and origin identity before executing any host command.
///
/// # Errors
///
/// Returns [`super::HostErrorCode::SubframeDenied`], [`super::HostErrorCode::UnauthorizedWebview`],
/// or [`super::HostErrorCode::UnauthorizedOrigin`] when the caller fails any check.
pub fn authorize_caller(
    caller: &CallerContext,
    policy: &TrustedOriginPolicy,
) -> Result<(), HostError> {
    if !caller.is_main_frame {
        return Err(HostError::subframe_denied());
    }
    if caller.window_label != MAIN_WINDOW_LABEL || caller.webview_label != MAIN_WEBVIEW_LABEL {
        return Err(HostError::unauthorized_webview());
    }
    if !policy.is_trusted_url(&caller.origin_url) {
        return Err(HostError::unauthorized_origin());
    }
    Ok(())
}
