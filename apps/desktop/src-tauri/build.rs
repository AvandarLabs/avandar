use std::env;
use std::ffi::OsString;

use config::{BuildKind, BuildValues};

#[path = "src/session/config.rs"]
mod config;

fn main() {
    check_session_values();
    let app_manifest = tauri_build::AppManifest::new().commands(&[
        "host_snapshot",
        "host_retry",
        "host_set_menu",
        "host_close_reply",
        "session_snapshot",
        "session_sign_out",
        "session_start_login",
        "session_cancel_login",
    ]);
    let attributes = tauri_build::Attributes::new().app_manifest(app_manifest);
    tauri_build::try_build(attributes).expect("tauri build script must succeed");
}

/// Stops the build on a wrong public value. The message names the variable
/// and never repeats the value.
fn check_session_values() {
    let read = |variable: &str| {
        println!("cargo:rerun-if-env-changed={variable}");
        env::var_os(variable)
            .map(OsString::into_string)
            .map(|text| text.unwrap_or_else(|_| panic!("{variable} must be plain text")))
    };
    let supabase_api_url = read(config::SUPABASE_API_URL);
    let supabase_anon_key = read(config::SUPABASE_ANON_KEY);
    let app_url = read(config::APP_URL);
    let oauth_client_id = read(config::OAUTH_CLIENT_ID);
    let kind = if env::var("PROFILE").as_deref() == Ok("release") {
        BuildKind::Release
    } else {
        BuildKind::Debug
    };
    let values = BuildValues {
        supabase_api_url: supabase_api_url.as_deref(),
        supabase_anon_key: supabase_anon_key.as_deref(),
        app_url: app_url.as_deref(),
        oauth_client_id: oauth_client_id.as_deref(),
    };
    if let Err(problem) = config::check(&values, kind) {
        panic!("{problem}");
    }
}
