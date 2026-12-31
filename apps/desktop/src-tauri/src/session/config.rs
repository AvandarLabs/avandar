//! Checks the public addresses and IDs that a build puts into the app.
//!
//! `build.rs` compiles this file too, so it uses nothing else from this crate.

use std::fmt;
use std::net::IpAddr;

use url::{Host, Url};
use uuid::Uuid;

/// Variable with the address of the Supabase project.
pub const SUPABASE_API_URL: &str = "VITE_SUPABASE_API_URL";
/// Variable with the project's public key.
pub const SUPABASE_ANON_KEY: &str = "VITE_SUPABASE_ANON_KEY";
/// Variable with the address of the web app.
pub const APP_URL: &str = "VITE_APP_URL";
/// Variable with the desktop app's OAuth client ID.
pub const OAUTH_CLIENT_ID: &str = "AVANDAR_DESKTOP_OAUTH_CLIENT_ID";

const DEBUG_ADDRESS: &str =
    "an https address, or an http address on this computer, without a user name, query or fragment";
const RELEASE_ADDRESS: &str =
    "an https address outside this computer, without a user name, query or fragment";

/// Which addresses a build may contain.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum BuildKind {
    /// May use services on this computer, also over http.
    Debug,
    /// May use only https services on other computers.
    Release,
}

/// The four values as the build found them. An absent or empty value leaves
/// the app without sign-in.
#[derive(Clone, Copy, Debug, Default)]
pub struct BuildValues<'a> {
    /// Value of [`SUPABASE_API_URL`].
    pub supabase_api_url: Option<&'a str>,
    /// Value of [`SUPABASE_ANON_KEY`].
    pub supabase_anon_key: Option<&'a str>,
    /// Value of [`APP_URL`].
    pub app_url: Option<&'a str>,
    /// Value of [`OAUTH_CLIENT_ID`].
    pub oauth_client_id: Option<&'a str>,
}

/// A complete and checked set of values. All of them are public.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PublicSettings {
    /// Address of the Supabase project, without a path.
    pub supabase_api_url: Url,
    /// The project's public key.
    pub supabase_anon_key: String,
    /// Address of the web app.
    pub app_url: Url,
    /// The desktop app's OAuth client ID.
    pub oauth_client_id: Uuid,
}

/// A value that must not reach a build. It never carries the value itself.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub struct InvalidValue {
    variable: &'static str,
    expected: &'static str,
}

impl fmt::Display for InvalidValue {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "{} must be {}", self.variable, self.expected)
    }
}

impl std::error::Error for InvalidValue {}

/// Checks every value that is present. Returns settings only when all four
/// are.
///
/// # Errors
/// Returns the first variable whose value this kind of build must not contain.
pub fn check(
    values: &BuildValues<'_>,
    kind: BuildKind,
) -> Result<Option<PublicSettings>, InvalidValue> {
    let supabase_api_url = present(values.supabase_api_url)
        .map(|value| project_address(value, kind))
        .transpose()?;
    let supabase_anon_key = present(values.supabase_anon_key)
        .map(public_key)
        .transpose()?;
    let app_url = present(values.app_url)
        .map(|value| address(APP_URL, value, kind))
        .transpose()?;
    let oauth_client_id = present(values.oauth_client_id).map(client_id).transpose()?;
    let (Some(supabase_api_url), Some(supabase_anon_key), Some(app_url), Some(oauth_client_id)) = (
        supabase_api_url,
        supabase_anon_key,
        app_url,
        oauth_client_id,
    ) else {
        return Ok(None);
    };
    Ok(Some(PublicSettings {
        supabase_api_url,
        supabase_anon_key,
        app_url,
        oauth_client_id,
    }))
}

fn present(value: Option<&str>) -> Option<&str> {
    value.filter(|text| !text.is_empty())
}

/// The origin alone selects a person's local folder, so a path is refused
/// rather than ignored.
fn project_address(value: &str, kind: BuildKind) -> Result<Url, InvalidValue> {
    let url = address(SUPABASE_API_URL, value, kind)?;
    if url.path() == "/" {
        Ok(url)
    } else {
        Err(InvalidValue {
            variable: SUPABASE_API_URL,
            expected: "an address without a path",
        })
    }
}

fn address(variable: &'static str, value: &str, kind: BuildKind) -> Result<Url, InvalidValue> {
    let invalid = InvalidValue {
        variable,
        expected: match kind {
            BuildKind::Debug => DEBUG_ADDRESS,
            BuildKind::Release => RELEASE_ADDRESS,
        },
    };
    let url = Url::parse(value).map_err(|_| invalid)?;
    let has_allowed_origin = match (url.scheme(), kind) {
        ("https", BuildKind::Debug) => true,
        ("https", BuildKind::Release) => !is_loopback(&url) && !is_unspecified(&url),
        ("http", BuildKind::Debug) => is_loopback(&url),
        _ => false,
    };
    let is_plain = url.username().is_empty()
        && url.password().is_none()
        && url.query().is_none()
        && url.fragment().is_none();
    if has_allowed_origin && is_plain {
        Ok(url)
    } else {
        Err(invalid)
    }
}

fn is_loopback(url: &Url) -> bool {
    match url.host() {
        Some(Host::Domain(name)) => {
            let name = name.trim_end_matches('.');
            name == "localhost" || name.ends_with(".localhost")
        }
        _ => ip_address(url).is_some_and(|ip| ip.is_loopback()),
    }
}

/// Systems connect `0.0.0.0` and `[::]` to this computer too.
fn is_unspecified(url: &Url) -> bool {
    ip_address(url).is_some_and(|ip| ip.is_unspecified())
}

fn ip_address(url: &Url) -> Option<IpAddr> {
    match url.host()? {
        Host::Domain(_) => None,
        Host::Ipv4(ip) => Some(IpAddr::V4(ip)),
        // The IPv6 form of an IPv4 address means the same computer.
        Host::Ipv6(ip) => Some(IpAddr::V6(ip).to_canonical()),
    }
}

fn public_key(value: &str) -> Result<String, InvalidValue> {
    if value.bytes().all(|byte| byte.is_ascii_graphic()) {
        Ok(value.to_owned())
    } else {
        Err(InvalidValue {
            variable: SUPABASE_ANON_KEY,
            expected: "a public key without spaces",
        })
    }
}

fn client_id(value: &str) -> Result<Uuid, InvalidValue> {
    Uuid::try_parse(value)
        .ok()
        .filter(|id| !id.is_nil())
        .ok_or(InvalidValue {
            variable: OAUTH_CLIENT_ID,
            expected: "a client ID in UUID form",
        })
}
