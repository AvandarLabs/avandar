use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use avandar_desktop::host::{
    Action, CallerContext, CloseReason, EventReconciler, HOST_EVENT_CHANNEL,
    HOST_EVENT_QUEUE_CAPACITY, HostCloseReplyRequest, HostError, HostErrorCode, HostErrorDetail,
    HostEvent, HostEventPayload, HostEventQueue, HostMenuPayload, HostParts, HostPartsPayload,
    HostPlatform, HostRequest, HostResponse, HostRetryRequest, HostSetMenuRequest, HostSnapshot,
    HostState, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL, MAX_ERROR_DETAIL_ENTRIES,
    MAX_MENU_LABEL_LENGTH, MAX_PAYLOAD_BYTES, MAX_SAFE_WIRE_INT, ManagedHost, MenuAction,
    MenuLabels, Part, PartState, PartTransition, REVIEWED_HOST_COMMANDS,
    REVIEWED_HOST_PERMISSION_IDENTIFIERS, REVIEWED_MAIN_CAPABILITY_PERMISSIONS,
    TrustedOriginPolicy, authorize_caller, caller_context_from_parts, csp_disallows_child_frames,
    next_action, parse_close_reply_request_json, parse_error_json, parse_event_json,
    parse_retry_request_json, parse_set_menu_request_json, parse_snapshot_json,
    serialize_bounded_json_body,
};
use serde::Deserialize;
use serde_json::Value;
use tauri::http::{HeaderMap, HeaderValue};
use tauri::ipc::InvokeBody;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct WireConfig {
    event_channel: String,
    operations: Vec<String>,
    max_safe_integer: u64,
    max_payload_bytes: usize,
    max_menu_label_length: usize,
    max_error_detail_entries: usize,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ValidSamples {
    snapshots: Vec<Value>,
    events: Vec<Value>,
    errors: Vec<Value>,
    retry_requests: Vec<Value>,
    set_menu_requests: Vec<Value>,
    close_reply_requests: Vec<Value>,
}

#[derive(Deserialize)]
struct MalformedCase {
    name: String,
    value: Value,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct MalformedSamples {
    snapshots: Vec<MalformedCase>,
    events: Vec<MalformedCase>,
    errors: Vec<MalformedCase>,
    retry_requests: Vec<MalformedCase>,
    set_menu_requests: Vec<MalformedCase>,
    close_reply_requests: Vec<MalformedCase>,
}

#[derive(Deserialize)]
struct HostSamples {
    wire: WireConfig,
    valid: ValidSamples,
    malformed: MalformedSamples,
}

fn manifest_dir() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
}

fn load_samples() -> HostSamples {
    let samples_path =
        manifest_dir().join("../../../shared/platform/ipc/contracts/host.samples.json");
    let raw = fs::read_to_string(&samples_path)
        .expect("shared host.samples.json fixture must be readable");
    serde_json::from_str(&raw).expect("shared host.samples.json fixture must parse as JSON")
}

const fn platform_bundled_origin() -> &'static str {
    if cfg!(target_os = "windows") {
        "https://tauri.localhost"
    } else {
        "tauri://localhost"
    }
}

const fn platform_bundled_url() -> &'static str {
    if cfg!(target_os = "windows") {
        "https://tauri.localhost/"
    } else {
        "tauri://localhost/"
    }
}

const fn platform_bundled_index_url() -> &'static str {
    if cfg!(target_os = "windows") {
        "https://tauri.localhost/index.html"
    } else {
        "tauri://localhost/index.html"
    }
}

fn main_frame() -> CallerContext {
    CallerContext {
        window_label: MAIN_WINDOW_LABEL.to_owned(),
        webview_label: MAIN_WEBVIEW_LABEL.to_owned(),
        origin_url: platform_bundled_url().to_owned(),
        is_main_frame: true,
    }
}

fn subframe() -> CallerContext {
    CallerContext {
        window_label: MAIN_WINDOW_LABEL.to_owned(),
        webview_label: MAIN_WEBVIEW_LABEL.to_owned(),
        origin_url: platform_bundled_url().to_owned(),
        is_main_frame: false,
    }
}

fn second_window() -> CallerContext {
    CallerContext {
        window_label: "secondary".to_owned(),
        webview_label: "secondary".to_owned(),
        origin_url: platform_bundled_url().to_owned(),
        is_main_frame: true,
    }
}

fn second_webview_in_main_window() -> CallerContext {
    CallerContext {
        window_label: MAIN_WINDOW_LABEL.to_owned(),
        webview_label: "plugin-webview".to_owned(),
        origin_url: platform_bundled_url().to_owned(),
        is_main_frame: true,
    }
}

fn remote_page() -> CallerContext {
    CallerContext {
        window_label: MAIN_WINDOW_LABEL.to_owned(),
        webview_label: MAIN_WEBVIEW_LABEL.to_owned(),
        origin_url: "https://untrusted.example/app".to_owned(),
        is_main_frame: true,
    }
}

const fn snapshot() -> HostRequest {
    HostRequest::Snapshot
}

fn arbitrary_file_request() -> HostRequest {
    HostRequest::Raw {
        operation: "read_file".to_owned(),
        payload_json: r#"{"path":"/etc/passwd"}"#.to_owned(),
    }
}

fn dispatch(caller: &CallerContext, request: HostRequest) -> Result<HostResponse, HostErrorCode> {
    let mut host = HostState::default();
    host.dispatch(caller, request).map_err(|error| error.code)
}

fn assert_all_rejected<T, F>(kind: &str, cases: &[MalformedCase], parser: F)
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

fn read_dir_names(path: &std::path::Path) -> BTreeSet<String> {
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

#[test]
fn host_denies_untrusted_sources() {
    for source in [
        subframe(),
        second_window(),
        second_webview_in_main_window(),
        remote_page(),
    ] {
        assert!(
            dispatch(&source, snapshot()).is_err(),
            "expected untrusted caller to be denied: {source:?}"
        );
    }
    assert!(dispatch(&main_frame(), arbitrary_file_request()).is_err());
    assert_eq!(next_action(7, 9), Action::Resnapshot);
}

#[test]
fn host_ignores_spoofed_source_labels_in_payloads() {
    let mut host = HostState::default();
    let spoofed_snapshot_payload = r#"{"source":"main","webview":"main","isMainFrame":true}"#;
    let spoofed_retry_payload = r#"{"part":"session","source":"main"}"#;

    assert_eq!(
        host.dispatch_raw(&subframe(), "host_snapshot", spoofed_snapshot_payload)
            .expect_err("subframe with spoofed payload must fail")
            .code,
        HostErrorCode::SubframeDenied
    );
    assert_eq!(
        host.dispatch_raw(&second_window(), "host_retry", spoofed_retry_payload)
            .expect_err("second window with spoofed payload must fail")
            .code,
        HostErrorCode::UnauthorizedWebview
    );
    assert_eq!(
        host.dispatch_raw(&main_frame(), "host_retry", spoofed_retry_payload)
            .expect_err("extra source field in payload must be rejected")
            .code,
        HostErrorCode::InvalidPayload
    );
}

#[test]
fn shared_valid_samples_match_rust_wire_contract() {
    let samples = load_samples();

    assert_eq!(HOST_EVENT_CHANNEL, samples.wire.event_channel);
    assert_eq!(
        REVIEWED_HOST_COMMANDS
            .into_iter()
            .map(str::to_owned)
            .collect::<Vec<_>>(),
        samples.wire.operations
    );
    assert_eq!(MAX_SAFE_WIRE_INT, samples.wire.max_safe_integer);
    assert_eq!(MAX_PAYLOAD_BYTES, samples.wire.max_payload_bytes);
    assert_eq!(MAX_MENU_LABEL_LENGTH, samples.wire.max_menu_label_length);
    assert_eq!(
        MAX_ERROR_DETAIL_ENTRIES,
        samples.wire.max_error_detail_entries
    );

    for sample in &samples.valid.snapshots {
        let json = serde_json::to_string(sample).expect("sample must serialize");
        let parsed = parse_snapshot_json(&json).expect("valid snapshot sample must parse");
        assert_eq!(parsed.platform, HostPlatform::Desktop);
    }
    for sample in &samples.valid.events {
        let json = serde_json::to_string(sample).expect("sample must serialize");
        let parsed = parse_event_json(&json).expect("valid event sample must parse");
        assert!(parsed.seq >= 1);
    }
    for sample in &samples.valid.errors {
        let json = serde_json::to_string(sample).expect("sample must serialize");
        parse_error_json(&json).expect("valid error sample must parse");
    }
    for sample in &samples.valid.retry_requests {
        let json = serde_json::to_string(sample).expect("sample must serialize");
        parse_retry_request_json(&json).expect("valid retry sample must parse");
    }
    for sample in &samples.valid.set_menu_requests {
        let json = serde_json::to_string(sample).expect("sample must serialize");
        parse_set_menu_request_json(&json).expect("valid setMenu sample must parse");
    }
    for sample in &samples.valid.close_reply_requests {
        let json = serde_json::to_string(sample).expect("sample must serialize");
        parse_close_reply_request_json(&json).expect("valid closeReply sample must parse");
    }
}

#[test]
fn shared_malformed_samples_are_rejected_by_rust_wire_parsers() {
    let samples = load_samples();

    assert_all_rejected(
        "snapshot",
        &samples.malformed.snapshots,
        parse_snapshot_json,
    );
    assert_all_rejected("event", &samples.malformed.events, parse_event_json);
    assert_all_rejected("error", &samples.malformed.errors, parse_error_json);
    assert_all_rejected(
        "retry request",
        &samples.malformed.retry_requests,
        parse_retry_request_json,
    );
    assert_all_rejected(
        "setMenu request",
        &samples.malformed.set_menu_requests,
        parse_set_menu_request_json,
    );
    assert_all_rejected(
        "closeReply request",
        &samples.malformed.close_reply_requests,
        parse_close_reply_request_json,
    );
}

#[test]
fn sequence_reconciliation_and_bounded_event_queue_enforce_order() {
    assert_eq!(next_action(7, 7), Action::IgnoreDuplicate);
    assert_eq!(next_action(7, 4), Action::IgnoreDuplicate);
    assert_eq!(next_action(7, 8), Action::Apply);
    assert_eq!(next_action(7, 9), Action::Resnapshot);

    let mut reconciler = EventReconciler::new(7);
    let gapped_event = HostEvent {
        seq: 9,
        payload: HostEventPayload::Menu(HostMenuPayload {
            action: MenuAction::About,
        }),
    };
    let newer_event = HostEvent {
        seq: 10,
        payload: HostEventPayload::Menu(HostMenuPayload {
            action: MenuAction::About,
        }),
    };
    assert_eq!(reconciler.on_event(&gapped_event), Action::Resnapshot);
    assert!(reconciler.needs_resnapshot());
    assert_eq!(reconciler.on_event(&newer_event), Action::Resnapshot);
    assert_eq!(reconciler.last_seq(), 7);

    let fresh_snapshot = HostSnapshot {
        seq: 10,
        platform: HostPlatform::Desktop,
        parts: HostParts::default(),
        part_errors: BTreeMap::new(),
    };
    reconciler.apply_snapshot(&fresh_snapshot);
    assert!(!reconciler.needs_resnapshot());
    assert_eq!(reconciler.last_seq(), 10);
    assert_eq!(reconciler.on_event(&newer_event), Action::IgnoreDuplicate);

    let mut queue = HostEventQueue::with_capacity(4);
    for step in 0..7_u64 {
        let event = queue
            .push(HostEventPayload::Menu(HostMenuPayload {
                action: MenuAction::About,
            }))
            .expect("push must succeed");
        assert_eq!(event.seq, step + 1);
    }
    assert_eq!(queue.len(), 4);
    assert_eq!(queue.dropped_count(), 3);
    let drained_seqs = queue
        .drain()
        .into_iter()
        .map(|event| event.seq)
        .collect::<Vec<_>>();
    assert_eq!(drained_seqs, vec![4, 5, 6, 7]);
    assert_eq!(HOST_EVENT_QUEUE_CAPACITY, 64);
}

#[test]
fn host_state_uses_typed_part_states_and_validates_retry_and_close_reply() {
    let mut host = HostState::default();
    let failed_event = host
        .set_part_failed(Part::Query, HostError::internal())
        .expect("setting query part failed with retryable error must succeed");
    assert_eq!(failed_event.seq, 1);

    let snapshot_response = host
        .dispatch(&main_frame(), HostRequest::Snapshot)
        .expect("main frame snapshot must succeed");
    assert_eq!(
        snapshot_response,
        HostResponse::Snapshot(HostSnapshot {
            seq: 1,
            platform: HostPlatform::Desktop,
            parts: HostParts {
                session: PartState::Inactive,
                database: PartState::Inactive,
                query: PartState::Failed,
            },
            part_errors: BTreeMap::from([(Part::Query, HostError::internal())]),
        })
    );

    assert_eq!(
        host.dispatch(
            &main_frame(),
            HostRequest::Retry(HostRetryRequest {
                part: Part::Session
            })
        )
        .expect_err("non-failed part cannot be retried")
        .code,
        HostErrorCode::PartNotRetryable
    );

    host.dispatch(
        &main_frame(),
        HostRequest::Retry(HostRetryRequest { part: Part::Query }),
    )
    .expect("retryable failed part retry must succeed");
    assert_eq!(host.snapshot().parts.query, PartState::Starting);
    assert!(host.snapshot().part_errors.is_empty());
    assert_eq!(host.snapshot().seq, 2);

    let close_event = host
        .enqueue_close_request(11, CloseReason::Quit)
        .expect("close request must enqueue");
    assert_eq!(close_event.seq, 3);
    assert_eq!(
        host.dispatch(
            &main_frame(),
            HostRequest::CloseReply(HostCloseReplyRequest {
                id: 99,
                allow: true,
            })
        )
        .expect_err("unknown close reply id must fail")
        .code,
        HostErrorCode::CloseReplyUnknown
    );
    host.dispatch(
        &main_frame(),
        HostRequest::CloseReply(HostCloseReplyRequest {
            id: 11,
            allow: false,
        }),
    )
    .expect("matching close reply must succeed");
    assert_eq!(
        host.dispatch(
            &main_frame(),
            HostRequest::CloseReply(HostCloseReplyRequest {
                id: 11,
                allow: true,
            })
        )
        .expect_err("duplicate close reply must fail")
        .code,
        HostErrorCode::CloseReplyUnknown
    );

    let menu_event = host
        .enqueue_menu_action(MenuAction::About)
        .expect("menu action must enqueue");
    assert_eq!(menu_event.seq, 4);
    assert_eq!(host.drain_events().len(), 4);
}

#[test]
fn navigation_and_csp_policies_deny_remote_and_child_frame_access() {
    let macos_policy = TrustedOriginPolicy::for_platform_runtime(
        Some("http://127.0.0.1:5173"),
        false,
        true,
        false,
    );
    assert!(macos_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "tauri://localhost/index.html"));
    assert!(!macos_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://tauri.localhost/"));
    assert!(!macos_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://tauri.localhost/"));
    assert!(!macos_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:5173/"));
    assert!(!macos_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://evil.example/"));
    assert!(!macos_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "file:///etc/passwd"));
    assert!(!macos_policy.is_navigation_allowed("secondary", "tauri://localhost/index.html"));

    let windows_https_policy =
        TrustedOriginPolicy::for_platform_runtime(Some("http://127.0.0.1:5173"), false, true, true);
    assert!(
        windows_https_policy
            .is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://tauri.localhost/index.html")
    );
    assert!(!windows_https_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "tauri://localhost/"));
    assert!(
        !windows_https_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://tauri.localhost/")
    );
    assert!(
        !windows_https_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:5173/")
    );
    assert!(
        !windows_https_policy
            .is_navigation_allowed("secondary", "https://tauri.localhost/index.html")
    );

    let windows_plaintext_policy = TrustedOriginPolicy::for_platform_runtime(
        Some("http://127.0.0.1:5173"),
        false,
        false,
        true,
    );
    assert!(
        windows_plaintext_policy
            .is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://tauri.localhost/index.html")
    );
    assert!(
        !windows_plaintext_policy
            .is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://tauri.localhost/")
    );
    assert!(
        !windows_plaintext_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "tauri://localhost/")
    );
    assert!(
        !windows_plaintext_policy
            .is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:5173/")
    );

    let dev_policy = TrustedOriginPolicy::for_runtime(Some("http://127.0.0.1:5173"), true, false);
    assert!(
        dev_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:5173/desktop.html")
    );
    assert!(!dev_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:9999/"));
    assert!(!dev_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://127.0.0.1:5173/"));

    assert!(csp_disallows_child_frames(
        "default-src 'none'; script-src 'self'; frame-src 'none'; child-src 'none'; frame-ancestors 'none'"
    ));
    assert!(csp_disallows_child_frames(
        "default-src 'none'; frame-src 'none'; frame-src https://evil.example; child-src 'none'; object-src 'none'; frame-ancestors 'none'"
    ));
    assert!(!csp_disallows_child_frames(
        "frame-src 'self'; frame-src 'none'; child-src 'none'; object-src 'none'; frame-ancestors 'none'"
    ));
    assert!(!csp_disallows_child_frames(
        "default-src 'self'; frame-src 'self'"
    ));
    assert!(!csp_disallows_child_frames(
        "default-src 'none'; frame-src 'none'; child-src https://plugin.example; frame-ancestors 'none'"
    ));
    assert!(!csp_disallows_child_frames(
        "default-src 'none'; frame-src 'none'; child-src 'none'; object-src 'self'; frame-ancestors 'none'"
    ));
    assert!(!csp_disallows_child_frames(
        "default-src 'self'; frame-src 'none'; child-src 'none'; frame-ancestors 'none'"
    ));
}

#[test]
fn marker_secrets_never_reach_host_errors_or_logs() {
    let markers = [
        "MARKER_BEARER_TOKEN_9f8e7d",
        "MARKER_PASSWORD_hunter2_secret",
        "SELECT secret_col FROM private_users WHERE key = 'MARKER_SQL_77'",
        "/Users/alice/Library/Application Support/Avandar/MARKER_PRIVATE_PATH.db",
    ];
    let mut host = HostState::default();

    for marker in markers {
        let payload = serde_json::json!({
            "part": marker,
            "path": marker,
            "token": marker,
            "sql": marker,
        })
        .to_string();

        let err_unknown_op = host
            .dispatch_raw(&main_frame(), marker, &payload)
            .expect_err("unknown op with marker must fail");
        let err_invalid_payload = host
            .dispatch_raw(&main_frame(), "host_retry", &payload)
            .expect_err("invalid payload with marker must fail");
        let oversized_payload = format!(
            r#"{{"part":"{marker}","padding":"{}"}}"#,
            "x".repeat(MAX_PAYLOAD_BYTES + 32)
        );
        let err_oversized = host
            .dispatch_raw(&main_frame(), "host_retry", &oversized_payload)
            .expect_err("oversized payload with marker must fail");
        assert_eq!(err_oversized.code, HostErrorCode::PayloadTooLarge);
        assert_eq!(
            err_oversized.details.get("max_bytes"),
            Some(&HostErrorDetail::Integer(
                i64::try_from(MAX_PAYLOAD_BYTES).expect("budget fits i64")
            ))
        );

        let untrusted_caller = CallerContext {
            window_label: marker.to_owned(),
            webview_label: marker.to_owned(),
            origin_url: format!("https://evil.example/{marker}"),
            is_main_frame: true,
        };
        let err_untrusted = host
            .dispatch_raw(&untrusted_caller, "host_snapshot", &payload)
            .expect_err("untrusted caller with marker must fail");

        for error in [
            &err_unknown_op,
            &err_invalid_payload,
            &err_oversized,
            &err_untrusted,
        ] {
            let serialized = serde_json::to_string(error).expect("HostError must serialize");
            let debug_text = format!("{error:?}");
            let display_text = error.to_string();
            assert!(!serialized.contains(marker));
            assert!(!debug_text.contains(marker));
            assert!(!display_text.contains(marker));
        }
    }

    let diagnostics_debug = format!("{:?}", host.diagnostics());
    for marker in markers {
        assert!(!diagnostics_debug.contains(marker));
    }
}

#[test]
fn capability_file_matches_reviewed_least_privilege_list() {
    let capabilities_dir = manifest_dir().join("capabilities");
    assert_eq!(
        read_dir_names(&capabilities_dir),
        BTreeSet::from(["main.json".to_owned()]),
        "only capabilities/main.json may exist"
    );

    let main_cap_raw =
        fs::read_to_string(capabilities_dir.join("main.json")).expect("main.json must exist");
    let main_cap: Value = serde_json::from_str(&main_cap_raw).expect("main.json must parse");

    assert_eq!(main_cap["identifier"], "main");
    assert!(main_cap.get("remote").is_none() || main_cap["remote"].is_null());
    assert_eq!(main_cap["local"], true);
    assert!(
        main_cap.get("windows").is_none()
            || main_cap["windows"].as_array().is_some_and(Vec::is_empty),
        "main capability must bind to webviews instead of broad windows"
    );
    let granted_webviews = main_cap["webviews"]
        .as_array()
        .expect("main.json webviews must be an array")
        .iter()
        .map(|entry| entry.as_str().expect("webview entry must be a string"))
        .collect::<Vec<_>>();
    assert_eq!(granted_webviews, vec![MAIN_WEBVIEW_LABEL]);

    let granted_permissions = main_cap["permissions"]
        .as_array()
        .expect("main.json permissions must be an array")
        .iter()
        .map(|entry| entry.as_str().expect("permission entry must be a string"))
        .collect::<BTreeSet<_>>();
    assert_eq!(
        granted_permissions,
        REVIEWED_MAIN_CAPABILITY_PERMISSIONS
            .into_iter()
            .collect::<BTreeSet<_>>(),
        "capabilities/main.json permissions diverged from reviewed list"
    );

    for forbidden in [
        "core:default",
        "core:event:default",
        "core:event:allow-emit",
        "core:event:allow-emit-to",
        "core:window:default",
        "core:webview:default",
        "shell:",
        "fs:",
        "http:",
        "sql:",
        "dialog:",
        "process:",
        "updater:",
    ] {
        assert!(
            !granted_permissions
                .iter()
                .any(|permission| *permission == forbidden || permission.starts_with(forbidden)),
            "forbidden permission present: {forbidden}"
        );
    }
}

#[test]
fn permission_files_match_reviewed_host_commands() {
    let permissions_dir = manifest_dir().join("permissions");
    assert_eq!(
        read_dir_names(&permissions_dir),
        BTreeSet::from(["autogenerated".to_owned(), "host.toml".to_owned()]),
        "only permissions/host.toml and permissions/autogenerated may exist"
    );

    let expected_autogenerated = REVIEWED_HOST_COMMANDS
        .into_iter()
        .map(|command| format!("{command}.toml"))
        .collect::<BTreeSet<_>>();
    assert_eq!(
        read_dir_names(&permissions_dir.join("autogenerated")),
        expected_autogenerated
    );

    let host_toml_raw =
        fs::read_to_string(permissions_dir.join("host.toml")).expect("host.toml must exist");
    let mut parsed_identifiers = Vec::new();
    let mut parsed_allowed_commands = Vec::new();
    for line in host_toml_raw.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("identifier = ") {
            parsed_identifiers.push(rest.trim_matches('"').to_owned());
        }
        if let Some(rest) = trimmed.strip_prefix("commands.allow = ") {
            let commands: Vec<String> =
                serde_json::from_str(rest).expect("commands.allow must parse as string array");
            parsed_allowed_commands.extend(commands);
        }
    }

    assert_eq!(
        parsed_identifiers.into_iter().collect::<BTreeSet<_>>(),
        REVIEWED_HOST_PERMISSION_IDENTIFIERS
            .into_iter()
            .map(str::to_owned)
            .collect::<BTreeSet<_>>()
    );
    assert_eq!(
        parsed_allowed_commands.into_iter().collect::<BTreeSet<_>>(),
        REVIEWED_HOST_COMMANDS
            .into_iter()
            .map(str::to_owned)
            .collect::<BTreeSet<_>>()
    );
}

fn compiled_context() -> tauri::Context<tauri::Wry> {
    tauri::generate_context!()
}

#[test]
fn compiled_tauri_runtime_authority_allows_only_main_local_host_and_core_commands() {
    let mut context = compiled_context();
    let authority = context.runtime_authority_mut();
    let remote_origin = tauri::ipc::Origin::Remote {
        url: tauri::Url::parse("https://untrusted.example/app").expect("remote URL must parse"),
    };

    for command in REVIEWED_HOST_COMMANDS {
        assert!(
            authority
                .resolve_access(
                    command,
                    MAIN_WINDOW_LABEL,
                    MAIN_WEBVIEW_LABEL,
                    &tauri::ipc::Origin::Local,
                )
                .is_some()
        );
        assert!(
            authority
                .resolve_access(
                    command,
                    MAIN_WINDOW_LABEL,
                    "plugin-webview",
                    &tauri::ipc::Origin::Local,
                )
                .is_none()
        );
        assert!(
            authority
                .resolve_access(
                    command,
                    "secondary",
                    "secondary",
                    &tauri::ipc::Origin::Local,
                )
                .is_none()
        );
        assert!(
            authority
                .resolve_access(
                    command,
                    MAIN_WINDOW_LABEL,
                    MAIN_WEBVIEW_LABEL,
                    &remote_origin
                )
                .is_none()
        );
    }

    for minimal_core_command in [
        "plugin:event|listen",
        "plugin:event|unlisten",
        "plugin:window|start_dragging",
        "plugin:window|internal_toggle_maximize",
    ] {
        assert!(
            authority
                .resolve_access(
                    minimal_core_command,
                    MAIN_WINDOW_LABEL,
                    MAIN_WEBVIEW_LABEL,
                    &tauri::ipc::Origin::Local,
                )
                .is_some()
        );
        assert!(
            authority
                .resolve_access(
                    minimal_core_command,
                    MAIN_WINDOW_LABEL,
                    "plugin-webview",
                    &tauri::ipc::Origin::Local,
                )
                .is_none()
        );
    }
}

#[test]
fn compiled_tauri_runtime_authority_denies_unreviewed_and_privileged_commands() {
    let mut context = compiled_context();
    let authority = context.runtime_authority_mut();

    for forbidden_command in [
        "read_file",
        "arbitrary_command",
        "plugin:event|emit",
        "plugin:event|emit_to",
        "plugin:window|close",
        "plugin:window|create",
        "plugin:webview|create_webview",
        "plugin:shell|execute",
        "plugin:fs|read_text_file",
        "plugin:http|fetch",
        "plugin:sql|execute",
        "plugin:dialog|open",
        "plugin:process|exit",
        "plugin:updater|check",
    ] {
        assert!(
            authority
                .resolve_access(
                    forbidden_command,
                    MAIN_WINDOW_LABEL,
                    MAIN_WEBVIEW_LABEL,
                    &tauri::ipc::Origin::Local,
                )
                .is_none(),
            "main webview must be denied unreviewed command {forbidden_command}"
        );
    }
}

#[test]
fn lib_preserves_spike_unsafe_forbid_and_single_tauri_builder() {
    let lib_source =
        fs::read_to_string(manifest_dir().join("src/lib.rs")).expect("src/lib.rs must exist");
    assert!(lib_source.contains("#![forbid(unsafe_code)]"));
    assert!(lib_source.contains("pub mod spike;"));
    assert_eq!(
        lib_source.matches("tauri::Builder::default()").count(),
        1,
        "lib.rs must contain exactly one literal tauri::Builder::default()"
    );
}

fn sample_menu_labels(app_title: &str) -> MenuLabels {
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

#[test]
fn caller_context_from_parts_never_promotes_origin_header_over_webview_url() {
    let policy = TrustedOriginPolicy::for_runtime(None, false, true);
    let trusted_origin = HeaderValue::from_static(platform_bundled_origin());

    let mut trusted_origin_headers = HeaderMap::new();
    trusted_origin_headers.insert("origin", trusted_origin);

    // Unreadable or unparseable webview URL never promotes a trusted Origin header.
    let unreadable = caller_context_from_parts(
        MAIN_WINDOW_LABEL,
        MAIN_WEBVIEW_LABEL,
        None,
        &trusted_origin_headers,
    );
    assert_eq!(
        authorize_caller(&unreadable, &policy)
            .expect_err("unreadable webview URL must be denied")
            .code,
        HostErrorCode::UnauthorizedOrigin
    );

    let unparseable = caller_context_from_parts(
        MAIN_WINDOW_LABEL,
        MAIN_WEBVIEW_LABEL,
        Some("not-a-valid-url"),
        &trusted_origin_headers,
    );
    assert_eq!(
        authorize_caller(&unparseable, &policy)
            .expect_err("unparseable webview URL must be denied")
            .code,
        HostErrorCode::UnauthorizedOrigin
    );

    let untrusted_webview = caller_context_from_parts(
        MAIN_WINDOW_LABEL,
        MAIN_WEBVIEW_LABEL,
        Some("https://evil.example/app"),
        &trusted_origin_headers,
    );
    assert_eq!(
        authorize_caller(&untrusted_webview, &policy)
            .expect_err("untrusted webview URL must not be overridden by Origin header")
            .code,
        HostErrorCode::UnauthorizedOrigin
    );

    let mut untrusted_origin_headers = HeaderMap::new();
    untrusted_origin_headers.insert("origin", HeaderValue::from_static("https://evil.example"));
    let mismatched_origin = caller_context_from_parts(
        MAIN_WINDOW_LABEL,
        MAIN_WEBVIEW_LABEL,
        Some(platform_bundled_url()),
        &untrusted_origin_headers,
    );
    assert_eq!(
        authorize_caller(&mismatched_origin, &policy)
            .expect_err("mismatched Origin header must be denied")
            .code,
        HostErrorCode::UnauthorizedOrigin
    );

    let valid_with_header = caller_context_from_parts(
        MAIN_WINDOW_LABEL,
        MAIN_WEBVIEW_LABEL,
        Some(platform_bundled_index_url()),
        &trusted_origin_headers,
    );
    assert!(authorize_caller(&valid_with_header, &policy).is_ok());

    let valid_without_header = caller_context_from_parts(
        MAIN_WINDOW_LABEL,
        MAIN_WEBVIEW_LABEL,
        Some(platform_bundled_index_url()),
        &HeaderMap::new(),
    );
    assert!(authorize_caller(&valid_without_header, &policy).is_ok());
}

#[test]
fn caller_context_from_parts_rejects_malformed_origin_headers_and_wrong_labels() {
    let policy = TrustedOriginPolicy::for_runtime(None, false, true);
    let trusted_origin = HeaderValue::from_static(platform_bundled_origin());

    let mut duplicate_origin_headers = HeaderMap::new();
    duplicate_origin_headers.append("origin", trusted_origin.clone());
    duplicate_origin_headers.append("origin", trusted_origin.clone());
    let duplicate_origin = caller_context_from_parts(
        MAIN_WINDOW_LABEL,
        MAIN_WEBVIEW_LABEL,
        Some(platform_bundled_url()),
        &duplicate_origin_headers,
    );
    assert_eq!(
        authorize_caller(&duplicate_origin, &policy)
            .expect_err("duplicate Origin header must fail closed")
            .code,
        HostErrorCode::UnauthorizedOrigin
    );

    let mut empty_origin_headers = HeaderMap::new();
    empty_origin_headers.insert("origin", HeaderValue::from_static("   "));
    let empty_origin = caller_context_from_parts(
        MAIN_WINDOW_LABEL,
        MAIN_WEBVIEW_LABEL,
        Some(platform_bundled_url()),
        &empty_origin_headers,
    );
    assert_eq!(
        authorize_caller(&empty_origin, &policy)
            .expect_err("empty Origin header must fail closed")
            .code,
        HostErrorCode::UnauthorizedOrigin
    );

    let mut non_utf8_headers = HeaderMap::new();
    non_utf8_headers.insert(
        "origin",
        HeaderValue::from_bytes(b"tauri://\xff").expect("bytes header must build"),
    );
    let non_utf8_origin = caller_context_from_parts(
        MAIN_WINDOW_LABEL,
        MAIN_WEBVIEW_LABEL,
        Some(platform_bundled_url()),
        &non_utf8_headers,
    );
    assert_eq!(
        authorize_caller(&non_utf8_origin, &policy)
            .expect_err("non-UTF-8 Origin header must fail closed")
            .code,
        HostErrorCode::UnauthorizedOrigin
    );

    let mut null_origin_headers = HeaderMap::new();
    null_origin_headers.insert("origin", HeaderValue::from_static("null"));
    let null_origin = caller_context_from_parts(
        MAIN_WINDOW_LABEL,
        MAIN_WEBVIEW_LABEL,
        Some(platform_bundled_url()),
        &null_origin_headers,
    );
    assert!(!null_origin.is_main_frame);
    assert_eq!(
        authorize_caller(&null_origin, &policy)
            .expect_err("opaque null Origin header must be denied as subframe")
            .code,
        HostErrorCode::SubframeDenied
    );

    let mut trusted_origin_headers = HeaderMap::new();
    trusted_origin_headers.insert("origin", trusted_origin);
    let wrong_webview = caller_context_from_parts(
        MAIN_WINDOW_LABEL,
        "plugin-webview",
        Some(platform_bundled_url()),
        &trusted_origin_headers,
    );
    assert_eq!(
        authorize_caller(&wrong_webview, &policy)
            .expect_err("non-main webview label must be denied")
            .code,
        HostErrorCode::UnauthorizedWebview
    );

    let wrong_window = caller_context_from_parts(
        "secondary",
        MAIN_WEBVIEW_LABEL,
        Some(platform_bundled_url()),
        &trusted_origin_headers,
    );
    assert_eq!(
        authorize_caller(&wrong_window, &policy)
            .expect_err("non-main window label must be denied")
            .code,
        HostErrorCode::UnauthorizedWebview
    );
}

#[test]
fn invoke_body_authorizes_caller_before_payload_and_bounds_serialization() {
    assert_eq!(
        serialize_bounded_json_body(&InvokeBody::Raw(vec![1, 2, 3]))
            .expect_err("raw binary body must be rejected")
            .code,
        HostErrorCode::InvalidPayload
    );

    let oversized_value = serde_json::json!({
        "part": "session",
        "padding": "x".repeat(MAX_PAYLOAD_BYTES + 128),
    });
    let oversized_err = serialize_bounded_json_body(&InvokeBody::Json(oversized_value.clone()))
        .expect_err("oversized JSON body must be rejected");
    assert_eq!(oversized_err.code, HostErrorCode::PayloadTooLarge);

    let mut host = HostState::default();
    let raw_body = InvokeBody::Raw(vec![9, 8, 7]);
    let oversized_body = InvokeBody::Json(oversized_value);

    assert_eq!(
        host.dispatch_invoke_body(&remote_page(), "host_retry", &raw_body)
            .expect_err("remote caller with raw body must get caller denial first")
            .code,
        HostErrorCode::UnauthorizedOrigin
    );
    assert_eq!(
        host.diagnostics().last().map(|entry| entry.event),
        Some("caller_denied")
    );

    assert_eq!(
        host.dispatch_invoke_body(&subframe(), "host_retry", &oversized_body)
            .expect_err("subframe with oversized body must get subframe denial first")
            .code,
        HostErrorCode::SubframeDenied
    );
    assert_eq!(
        host.diagnostics().last().map(|entry| entry.event),
        Some("caller_denied")
    );

    assert_eq!(
        host.dispatch_invoke_body(&second_window(), "host_retry", &oversized_body)
            .expect_err("second window with oversized body must get webview denial first")
            .code,
        HostErrorCode::UnauthorizedWebview
    );

    assert_eq!(
        host.dispatch_invoke_body(&main_frame(), "host_retry", &raw_body)
            .expect_err("main frame with raw body must get invalid payload")
            .code,
        HostErrorCode::InvalidPayload
    );
    assert_eq!(
        host.diagnostics().last().map(|entry| entry.event),
        Some("payload_rejected")
    );
}

#[test]
fn payload_too_large_clamps_counts_to_safe_wire_integer() {
    let error = HostError::payload_too_large(usize::MAX, usize::MAX);
    let expected = HostErrorDetail::Integer(
        i64::try_from(MAX_SAFE_WIRE_INT).expect("MAX_SAFE_WIRE_INT fits i64"),
    );
    assert_eq!(error.details.get("bytes"), Some(&expected));
    assert_eq!(error.details.get("max_bytes"), Some(&expected));

    let serialized = serde_json::to_string(&error).expect("HostError must serialize");
    let round_tripped = parse_error_json(&serialized).expect("clamped error must round-trip");
    assert_eq!(round_tripped, error);
}

#[test]
fn stale_snapshot_after_gap_does_not_clear_resnapshot_requirement() {
    let mut reconciler = EventReconciler::new(7);
    let event_9 = HostEvent {
        seq: 9,
        payload: HostEventPayload::Menu(HostMenuPayload {
            action: MenuAction::About,
        }),
    };
    let event_10 = HostEvent {
        seq: 10,
        payload: HostEventPayload::Menu(HostMenuPayload {
            action: MenuAction::About,
        }),
    };
    let event_11 = HostEvent {
        seq: 11,
        payload: HostEventPayload::Menu(HostMenuPayload {
            action: MenuAction::About,
        }),
    };
    let event_12 = HostEvent {
        seq: 12,
        payload: HostEventPayload::Menu(HostMenuPayload {
            action: MenuAction::About,
        }),
    };

    assert_eq!(reconciler.on_event(&event_9), Action::Resnapshot);
    assert_eq!(reconciler.resnapshot_target_seq(), Some(9));
    assert_eq!(reconciler.on_event(&event_10), Action::Resnapshot);
    assert_eq!(reconciler.resnapshot_target_seq(), Some(10));

    let stale_snapshot_8 = HostSnapshot {
        seq: 8,
        platform: HostPlatform::Desktop,
        parts: HostParts::default(),
        part_errors: BTreeMap::new(),
    };
    reconciler.apply_snapshot(&stale_snapshot_8);
    assert!(reconciler.needs_resnapshot());
    assert_eq!(reconciler.last_seq(), 8);

    let stale_snapshot_9 = HostSnapshot {
        seq: 9,
        platform: HostPlatform::Desktop,
        parts: HostParts::default(),
        part_errors: BTreeMap::new(),
    };
    reconciler.apply_snapshot(&stale_snapshot_9);
    assert!(reconciler.needs_resnapshot());
    assert_eq!(reconciler.last_seq(), 9);
    assert_eq!(reconciler.on_event(&event_11), Action::Resnapshot);
    assert_eq!(reconciler.resnapshot_target_seq(), Some(11));

    let fresh_snapshot_11 = HostSnapshot {
        seq: 11,
        platform: HostPlatform::Desktop,
        parts: HostParts::default(),
        part_errors: BTreeMap::new(),
    };
    reconciler.apply_snapshot(&fresh_snapshot_11);
    assert!(!reconciler.needs_resnapshot());
    assert_eq!(reconciler.resnapshot_target_seq(), None);
    assert_eq!(reconciler.last_seq(), 11);
    assert_eq!(reconciler.on_event(&event_12), Action::Apply);
    assert_eq!(reconciler.last_seq(), 12);
}

#[test]
fn managed_host_serializes_event_emission_and_records_emit_failure() {
    let managed = ManagedHost::new(HostState::default());
    managed
        .with_state(|state| {
            let _ = state.enqueue_menu_action(MenuAction::About)?;
            let _ = state.enqueue_menu_action(MenuAction::About)?;
            Ok(())
        })
        .expect("enqueue must succeed");

    managed
        .flush_events_with(|event| {
            if event.seq == 1 {
                Err("simulated emit failure")
            } else {
                Ok(())
            }
        })
        .expect("flush must succeed");

    let diagnostics = managed
        .with_state(|state| Ok(state.diagnostics()))
        .expect("diagnostics read must succeed");
    assert!(diagnostics.iter().any(|entry| {
        entry.event == "event_emit_failed"
            && entry.code == Some(HostErrorCode::InternalError)
            && entry.seq == Some(1)
    }));

    let emitted_seqs = Arc::new(Mutex::new(Vec::<u64>::new()));
    std::thread::scope(|scope| {
        for _ in 0..4 {
            let managed_ref = &managed;
            let seqs_ref = Arc::clone(&emitted_seqs);
            scope.spawn(move || {
                for _ in 0..8 {
                    managed_ref
                        .with_state(|state| {
                            let _ = state.enqueue_menu_action(MenuAction::About)?;
                            let events = state.drain_events();
                            seqs_ref
                                .lock()
                                .expect("test log mutex must lock")
                                .extend(events.into_iter().map(|event| event.seq));
                            Ok(())
                        })
                        .expect("serialized enqueue and emit must succeed");
                }
            });
        }
    });

    let recorded = emitted_seqs.lock().expect("test log mutex must lock");
    assert_eq!(recorded.len(), 32);
    for pair in recorded.windows(2) {
        assert_eq!(pair[1], pair[0] + 1);
    }
}

#[test]
fn host_state_retry_and_menu_handlers_preserve_atomicity_on_failure() {
    let mut host = HostState::default();
    let _ = host
        .set_part_failed(Part::Session, HostError::internal())
        .expect("setting session failed must succeed");
    host.set_retry_handler(|_| PartTransition::from_state(PartState::Ready));

    host.dispatch(
        &main_frame(),
        HostRequest::Retry(HostRetryRequest {
            part: Part::Session,
        }),
    )
    .expect("retry with custom handler must succeed");
    assert_eq!(host.snapshot().parts.session, PartState::Ready);
    assert!(host.snapshot().part_errors.is_empty());

    let fail_menu = Arc::new(AtomicBool::new(true));
    let fail_menu_flag = Arc::clone(&fail_menu);
    host.set_menu_handler(move |_| {
        if fail_menu_flag.load(Ordering::SeqCst) {
            Err(HostError::internal())
        } else {
            Ok(())
        }
    });

    let first_labels = sample_menu_labels("Avandar");
    assert_eq!(
        host.dispatch(
            &main_frame(),
            HostRequest::SetMenu(Box::new(HostSetMenuRequest {
                labels: first_labels.clone(),
            })),
        )
        .expect_err("failing menu handler must fail dispatch")
        .code,
        HostErrorCode::InternalError
    );
    assert_eq!(host.current_menu_labels(), None);
    assert_eq!(
        host.diagnostics().last().map(|entry| entry.event),
        Some("menu_handler_failed")
    );

    fail_menu.store(false, Ordering::SeqCst);
    host.dispatch(
        &main_frame(),
        HostRequest::SetMenu(Box::new(HostSetMenuRequest {
            labels: first_labels.clone(),
        })),
    )
    .expect("succeeding menu handler must commit labels");
    assert_eq!(host.current_menu_labels(), Some(&first_labels));
}

#[test]
fn host_state_close_reply_handler_preserves_pending_id_on_failure() {
    let mut host = HostState::default();
    let _ = host
        .enqueue_close_request(21, CloseReason::Quit)
        .expect("close request must enqueue");
    let fail_close = Arc::new(AtomicBool::new(true));
    let fail_close_flag = Arc::clone(&fail_close);
    host.set_close_reply_handler(move |_, _| {
        if fail_close_flag.load(Ordering::SeqCst) {
            Err(HostError::internal())
        } else {
            Ok(())
        }
    });

    assert_eq!(
        host.dispatch(
            &main_frame(),
            HostRequest::CloseReply(HostCloseReplyRequest {
                id: 21,
                allow: true,
            }),
        )
        .expect_err("failing close reply handler must fail dispatch")
        .code,
        HostErrorCode::InternalError
    );
    assert_eq!(host.pending_close_id(), Some(21));
    assert_eq!(
        host.diagnostics().last().map(|entry| entry.event),
        Some("close_reply_handler_failed")
    );

    fail_close.store(false, Ordering::SeqCst);
    host.dispatch(
        &main_frame(),
        HostRequest::CloseReply(HostCloseReplyRequest {
            id: 21,
            allow: true,
        }),
    )
    .expect("retrying close reply after handler recovers must succeed");
    assert_eq!(host.pending_close_id(), None);
    assert_eq!(
        host.dispatch(
            &main_frame(),
            HostRequest::CloseReply(HostCloseReplyRequest {
                id: 21,
                allow: true,
            }),
        )
        .expect_err("duplicate close reply after commit must fail")
        .code,
        HostErrorCode::CloseReplyUnknown
    );
}

fn parse_csp_directive_map(csp: &str) -> BTreeMap<String, Vec<String>> {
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

#[test]
fn tauri_config_enforces_strict_csp_and_windows_https_scheme() {
    let base_raw = fs::read_to_string(manifest_dir().join("tauri.conf.json"))
        .expect("tauri.conf.json must be readable");
    let base_config: Value =
        serde_json::from_str(&base_raw).expect("tauri.conf.json must parse as JSON");

    assert_eq!(
        base_config["build"]["beforeBuildCommand"].as_str(),
        Some("pnpm --dir ../.. exec vite build --config vite.desktop.config.ts")
    );
    assert_eq!(
        base_config["build"]["frontendDist"].as_str(),
        Some("../../../dist-desktop")
    );
    assert!(
        base_config["build"]["devUrl"]
            .as_str()
            .is_some_and(|url| url.ends_with("/desktop.html")),
        "devUrl must target the desktop entry page"
    );
    assert_eq!(
        base_config["bundle"]["macOS"]["minimumSystemVersion"].as_str(),
        Some("15.0")
    );

    let csp = base_config["app"]["security"]["csp"]
        .as_str()
        .expect("app.security.csp must be configured as a string");
    assert!(
        csp_disallows_child_frames(csp),
        "configured CSP must disallow child frames and objects"
    );

    let expected_csp: BTreeMap<String, Vec<String>> = BTreeMap::from([
        ("base-uri".to_owned(), vec!["'none'".to_owned()]),
        ("child-src".to_owned(), vec!["'none'".to_owned()]),
        (
            "connect-src".to_owned(),
            vec![
                "'self'".to_owned(),
                "ipc:".to_owned(),
                "https://ipc.localhost".to_owned(),
            ],
        ),
        ("default-src".to_owned(), vec!["'none'".to_owned()]),
        ("font-src".to_owned(), vec!["'self'".to_owned()]),
        ("form-action".to_owned(), vec!["'none'".to_owned()]),
        ("frame-ancestors".to_owned(), vec!["'none'".to_owned()]),
        ("frame-src".to_owned(), vec!["'none'".to_owned()]),
        (
            "img-src".to_owned(),
            vec!["'self'".to_owned(), "data:".to_owned()],
        ),
        ("object-src".to_owned(), vec!["'none'".to_owned()]),
        ("script-src".to_owned(), vec!["'self'".to_owned()]),
        ("style-src".to_owned(), vec!["'self'".to_owned()]),
        (
            "style-src-attr".to_owned(),
            vec!["'unsafe-inline'".to_owned()],
        ),
        ("worker-src".to_owned(), vec!["'self'".to_owned()]),
    ]);
    assert_eq!(
        parse_csp_directive_map(csp),
        expected_csp,
        "app.security.csp diverged from exact reviewed directives and tokens"
    );

    let windows_raw = fs::read_to_string(manifest_dir().join("tauri.windows.conf.json"))
        .expect("tauri.windows.conf.json must be readable");
    let windows_config: Value =
        serde_json::from_str(&windows_raw).expect("tauri.windows.conf.json must parse as JSON");
    let main_window = windows_config["app"]["windows"]
        .as_array()
        .expect("tauri.windows.conf.json must declare app.windows")
        .iter()
        .find(|window| window["label"].as_str() == Some(MAIN_WINDOW_LABEL))
        .expect("tauri.windows.conf.json must configure the main window");

    assert_eq!(main_window["useHttpsScheme"].as_bool(), Some(true));
    assert_eq!(main_window["decorations"].as_bool(), Some(true));
    assert_eq!(main_window["titleBarStyle"].as_str(), Some("Visible"));
    assert_eq!(main_window["hiddenTitle"].as_bool(), Some(false));
}

#[test]
fn bare_failed_part_never_implies_retry_is_safe() {
    let mut host_from_new = HostState::new(
        HostParts {
            session: PartState::Failed,
            database: PartState::Ready,
            query: PartState::Ready,
        },
        TrustedOriginPolicy::for_runtime(None, false, true),
    );
    let err_from_new = host_from_new
        .dispatch(
            &main_frame(),
            HostRequest::Retry(HostRetryRequest {
                part: Part::Session,
            }),
        )
        .expect_err("bare failed state from HostState::new must refuse retry");
    assert_eq!(err_from_new.code, HostErrorCode::PartNotRetryable);
    assert_eq!(
        err_from_new.details.get("is_failed"),
        Some(&HostErrorDetail::Boolean(true))
    );
    assert_eq!(host_from_new.snapshot().parts.session, PartState::Failed);

    let mut host_from_setter = HostState::default();
    let _ = host_from_setter
        .set_part_state(Part::Query, PartState::Failed)
        .expect("bare failed part state update must succeed");
    let err_from_setter = host_from_setter
        .dispatch(
            &main_frame(),
            HostRequest::Retry(HostRetryRequest { part: Part::Query }),
        )
        .expect_err("bare failed state from set_part_state must refuse retry");
    assert_eq!(err_from_setter.code, HostErrorCode::PartNotRetryable);
    assert_eq!(
        err_from_setter.details.get("is_failed"),
        Some(&HostErrorDetail::Boolean(true))
    );
    assert_eq!(host_from_setter.snapshot().parts.query, PartState::Failed);
    let bare_json =
        serde_json::to_string(&host_from_setter.snapshot()).expect("bare snapshot must serialize");
    assert!(
        !bare_json.contains("partErrors"),
        "empty part_errors must be omitted from wire JSON: {bare_json}"
    );
}

#[test]
fn typed_part_errors_preserve_retryability_across_events_and_resnapshot() {
    let retryable_err = HostError::simple(HostErrorCode::InternalError, true);
    let manual_err = HostError::simple(HostErrorCode::InternalError, false);
    let mut host = HostState::default();

    let session_event = host
        .set_part_failed(Part::Session, retryable_err.clone())
        .expect("retryable session failure must enqueue");
    assert_eq!(
        session_event.payload,
        HostEventPayload::Parts(HostPartsPayload::new(
            HostParts {
                session: PartState::Failed,
                database: PartState::Inactive,
                query: PartState::Inactive,
            },
            BTreeMap::from([(Part::Session, retryable_err.clone())]),
        ))
    );

    let db_event = host
        .set_part_failed(Part::Database, manual_err.clone())
        .expect("non-retryable database failure must enqueue");
    let db_event_json = serde_json::to_string(&db_event).expect("parts event must serialize");
    assert!(db_event_json.contains("\"partErrors\""));
    let round_tripped_event =
        parse_event_json(&db_event_json).expect("serialized parts event must round-trip");
    assert_eq!(round_tripped_event, db_event);

    // Non-retryable part refuses host_retry even though it is Failed.
    let manual_retry_err = host
        .dispatch(
            &main_frame(),
            HostRequest::Retry(HostRetryRequest {
                part: Part::Database,
            }),
        )
        .expect_err("non-retryable part must reject host_retry");
    assert_eq!(manual_retry_err.code, HostErrorCode::PartNotRetryable);
    assert_eq!(
        manual_retry_err.details.get("is_failed"),
        Some(&HostErrorDetail::Boolean(true))
    );

    // Simulate missed events followed by a resnapshot: both typed errors persist.
    let _ = host
        .enqueue_menu_action(MenuAction::About)
        .expect("menu action must enqueue");
    let resnapshot = match host
        .dispatch(&main_frame(), HostRequest::Snapshot)
        .expect("resnapshot must succeed")
    {
        HostResponse::Snapshot(snapshot) => snapshot,
        HostResponse::Ack => panic!("expected Snapshot response"),
    };
    assert_eq!(
        resnapshot.part_errors.get(&Part::Session),
        Some(&retryable_err)
    );
    assert_eq!(
        resnapshot.part_errors.get(&Part::Database),
        Some(&manual_err)
    );
    assert!(!resnapshot.part_errors.contains_key(&Part::Query));
    let snap_json = serde_json::to_string(&resnapshot).expect("snapshot must serialize");
    assert_eq!(
        parse_snapshot_json(&snap_json).expect("resnapshot must round-trip"),
        resnapshot
    );
}

#[test]
fn positional_array_wire_requests_are_rejected_without_calling_handlers() {
    let mut host = HostState::default();
    let _ = host
        .set_part_failed(Part::Session, HostError::internal())
        .expect("setting session failed must succeed");
    let _ = host
        .enqueue_close_request(21, CloseReason::Quit)
        .expect("close request must enqueue");

    let retry_called = Arc::new(AtomicBool::new(false));
    let retry_flag = Arc::clone(&retry_called);
    host.set_retry_handler(move |_| {
        retry_flag.store(true, Ordering::SeqCst);
        PartTransition::from_state(PartState::Ready)
    });

    let menu_called = Arc::new(AtomicBool::new(false));
    let menu_flag = Arc::clone(&menu_called);
    host.set_menu_handler(move |_| {
        menu_flag.store(true, Ordering::SeqCst);
        Ok(())
    });

    let close_reply_called = Arc::new(AtomicBool::new(false));
    let close_reply_flag = Arc::clone(&close_reply_called);
    host.set_close_reply_handler(move |_, _| {
        close_reply_flag.store(true, Ordering::SeqCst);
        Ok(())
    });

    let caller = main_frame();
    let positional_menu_nested_json = r#"{"labels":["Avandar","File","Edit","Window","Help","About Avandar","Close Window","Quit Avandar","Undo","Redo","Cut","Copy","Paste","Select All","Minimize","Zoom"]}"#;
    let positional_menu_nested_value: Value =
        serde_json::from_str(positional_menu_nested_json).expect("fixture JSON must parse");
    let positional_menu_outer_json = r#"[["Avandar","File","Edit","Window","Help","About Avandar","Close Window","Quit Avandar","Undo","Redo","Cut","Copy","Paste","Select All","Minimize","Zoom"]]"#;
    let positional_menu_outer_value: Value =
        serde_json::from_str(positional_menu_outer_json).expect("fixture JSON must parse");

    let cases = [
        ("host_snapshot", "[]", serde_json::json!([])),
        (
            "host_retry",
            r#"["session"]"#,
            serde_json::json!(["session"]),
        ),
        (
            "host_set_menu",
            positional_menu_nested_json,
            positional_menu_nested_value,
        ),
        (
            "host_set_menu",
            positional_menu_outer_json,
            positional_menu_outer_value,
        ),
        (
            "host_close_reply",
            "[21,true]",
            serde_json::json!([21, true]),
        ),
    ];

    for (operation, raw_payload, json_value) in cases {
        assert_eq!(
            host.dispatch_raw(&caller, operation, raw_payload)
                .expect_err("dispatch_raw must reject positional array payload")
                .code,
            HostErrorCode::InvalidPayload,
            "dispatch_raw should reject {operation}"
        );
        let invoke_body = InvokeBody::Json(json_value);
        assert_eq!(
            host.dispatch_invoke_body(&caller, operation, &invoke_body)
                .expect_err("dispatch_invoke_body must reject positional array payload")
                .code,
            HostErrorCode::InvalidPayload,
            "dispatch_invoke_body should reject {operation}"
        );
    }

    assert_eq!(
        host.dispatch_raw(
            &caller,
            "host_retry",
            r#"{"part":"session","part":"database"}"#,
        )
        .expect_err("duplicate keys must remain rejected")
        .code,
        HostErrorCode::InvalidPayload
    );

    assert_eq!(host.pending_close_id(), Some(21));
    assert_eq!(host.current_menu_labels(), None);
    assert_eq!(host.snapshot().parts.session, PartState::Failed);
    assert!(!retry_called.load(Ordering::SeqCst));
    assert!(!menu_called.load(Ordering::SeqCst));
    assert!(!close_reply_called.load(Ordering::SeqCst));
}
