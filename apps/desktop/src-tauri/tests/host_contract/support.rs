//! Shared fixtures and helpers for `host_contract` integration tests.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::PathBuf;

use avandar_desktop::host::{
    CallerContext, HostErrorCode, HostRequest, HostResponse, HostState, MAIN_WEBVIEW_LABEL,
    MAIN_WINDOW_LABEL, MenuLabels,
};
use serde::Deserialize;
use serde_json::Value;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WireConfig {
    pub event_channel: String,
    pub operations: Vec<String>,
    pub max_safe_integer: u64,
    pub max_payload_bytes: usize,
    pub max_menu_label_length: usize,
    pub max_error_detail_entries: usize,
    pub event_kinds: Vec<Value>,
    pub session_states: Vec<Value>,
    pub login_statuses: Vec<Value>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValidSamples {
    pub snapshots: Vec<Value>,
    pub events: Vec<Value>,
    pub errors: Vec<Value>,
    pub retry_requests: Vec<Value>,
    pub set_menu_requests: Vec<Value>,
    pub close_reply_requests: Vec<Value>,
    pub session_snapshots: Vec<Value>,
    pub cancel_login_requests: Vec<Value>,
}

#[derive(Deserialize)]
pub struct MalformedCase {
    pub name: String,
    pub value: Value,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MalformedSamples {
    pub snapshots: Vec<MalformedCase>,
    pub events: Vec<MalformedCase>,
    pub errors: Vec<MalformedCase>,
    pub retry_requests: Vec<MalformedCase>,
    pub set_menu_requests: Vec<MalformedCase>,
    pub close_reply_requests: Vec<MalformedCase>,
    pub session_snapshots: Vec<MalformedCase>,
    pub cancel_login_requests: Vec<MalformedCase>,
}

#[derive(Deserialize)]
pub struct HostSamples {
    pub wire: WireConfig,
    pub valid: ValidSamples,
    pub malformed: MalformedSamples,
}

pub fn manifest_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

pub fn load_samples() -> HostSamples {
    let samples_path =
        manifest_dir().join("../../../shared/platform/ipc/contracts/host.samples.json");
    let raw = fs::read_to_string(&samples_path)
        .expect("shared host.samples.json fixture must be readable");
    serde_json::from_str(&raw).expect("shared host.samples.json fixture must parse as JSON")
}

pub const fn platform_bundled_origin() -> &'static str {
    if cfg!(target_os = "windows") {
        "https://tauri.localhost"
    } else {
        "tauri://localhost"
    }
}

pub const fn platform_bundled_url() -> &'static str {
    if cfg!(target_os = "windows") {
        "https://tauri.localhost/"
    } else {
        "tauri://localhost/"
    }
}

pub const fn platform_bundled_index_url() -> &'static str {
    if cfg!(target_os = "windows") {
        "https://tauri.localhost/index.html"
    } else {
        "tauri://localhost/index.html"
    }
}

pub fn main_frame() -> CallerContext {
    CallerContext {
        window_label: MAIN_WINDOW_LABEL.to_owned(),
        webview_label: MAIN_WEBVIEW_LABEL.to_owned(),
        origin_url: platform_bundled_url().to_owned(),
        is_main_frame: true,
    }
}

pub fn subframe() -> CallerContext {
    CallerContext {
        window_label: MAIN_WINDOW_LABEL.to_owned(),
        webview_label: MAIN_WEBVIEW_LABEL.to_owned(),
        origin_url: platform_bundled_url().to_owned(),
        is_main_frame: false,
    }
}

pub fn second_window() -> CallerContext {
    CallerContext {
        window_label: "secondary".to_owned(),
        webview_label: "secondary".to_owned(),
        origin_url: platform_bundled_url().to_owned(),
        is_main_frame: true,
    }
}

pub fn second_webview_in_main_window() -> CallerContext {
    CallerContext {
        window_label: MAIN_WINDOW_LABEL.to_owned(),
        webview_label: "plugin-webview".to_owned(),
        origin_url: platform_bundled_url().to_owned(),
        is_main_frame: true,
    }
}

pub fn remote_page() -> CallerContext {
    CallerContext {
        window_label: MAIN_WINDOW_LABEL.to_owned(),
        webview_label: MAIN_WEBVIEW_LABEL.to_owned(),
        origin_url: "https://untrusted.example/app".to_owned(),
        is_main_frame: true,
    }
}

pub const fn snapshot() -> HostRequest {
    HostRequest::Snapshot
}

pub fn arbitrary_file_request() -> HostRequest {
    HostRequest::Raw {
        operation: "read_file".to_owned(),
        payload_json: r#"{"path":"/etc/passwd"}"#.to_owned(),
    }
}

pub fn dispatch(
    caller: &CallerContext,
    request: HostRequest,
) -> Result<HostResponse, HostErrorCode> {
    let mut host = HostState::default();
    host.dispatch(caller, request).map_err(|error| error.code)
}

pub fn assert_all_rejected<T, F>(kind: &str, cases: &[MalformedCase], parser: F)
where
    F: Fn(&str) -> Result<T, avandar_desktop::host::HostError>,
{
    for case in cases {
        let json = serde_json::to_string(&case.value).expect("case must serialize");
        assert!(
            parser(&json).is_err(),
            "malformed {kind} should be rejected: {}",
            case.name
        );
    }
}

pub fn read_dir_names(path: &std::path::Path) -> BTreeSet<String> {
    fs::read_dir(path)
        .expect("directory must be readable")
        .map(|entry| {
            entry
                .expect("dir entry must be readable")
                .file_name()
                .to_string_lossy()
                .into_owned()
        })
        .collect()
}

pub fn compiled_context() -> tauri::Context<tauri::Wry> {
    tauri::generate_context!()
}

pub fn sample_menu_labels(app_title: &str) -> MenuLabels {
    MenuLabels {
        app: app_title.to_owned(),
        file: "File".to_owned(),
        edit: "Edit".to_owned(),
        window: "Window".to_owned(),
        help: "Help".to_owned(),
        about: "About Avandar".to_owned(),
        close: "Close Window".to_owned(),
        quit: "Quit Avandar".to_owned(),
        undo: "Undo".to_owned(),
        redo: "Redo".to_owned(),
        cut: "Cut".to_owned(),
        copy: "Copy".to_owned(),
        paste: "Paste".to_owned(),
        select_all: "Select All".to_owned(),
        minimize: "Minimize".to_owned(),
        zoom: "Zoom".to_owned(),
    }
}

pub fn parse_csp_directive_map(csp: &str) -> BTreeMap<String, Vec<String>> {
    let mut directives = BTreeMap::new();
    for segment in csp.split(';') {
        let mut tokens = segment.split_whitespace();
        let Some(name) = tokens.next() else {
            continue;
        };
        let normalized_name = name.to_ascii_lowercase();
        let values = tokens.map(str::to_ascii_lowercase).collect::<Vec<_>>();
        let previous = directives.insert(normalized_name.clone(), values);
        assert!(
            previous.is_none(),
            "CSP must not repeat directive: {normalized_name}"
        );
    }
    directives
}
