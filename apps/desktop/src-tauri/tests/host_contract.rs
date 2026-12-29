use std::collections::BTreeSet;
use std::fs;
use std::path::PathBuf;

use avandar_desktop::host::{
    Action, CallerContext, CloseReason, EventReconciler, HOST_EVENT_CHANNEL,
    HOST_EVENT_QUEUE_CAPACITY, HostCloseReplyRequest, HostErrorCode, HostErrorDetail, HostEvent,
    HostEventPayload, HostEventQueue, HostMenuPayload, HostParts, HostPlatform, HostRequest,
    HostResponse, HostRetryRequest, HostSnapshot, HostState, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL,
    MAX_ERROR_DETAIL_ENTRIES, MAX_MENU_LABEL_LENGTH, MAX_PAYLOAD_BYTES, MAX_SAFE_WIRE_INT,
    MenuAction, Part, PartState, REVIEWED_HOST_COMMANDS, REVIEWED_HOST_PERMISSION_IDENTIFIERS,
    REVIEWED_MAIN_CAPABILITY_PERMISSIONS, TrustedOriginPolicy, csp_disallows_child_frames,
    next_action, parse_close_reply_request_json, parse_error_json, parse_event_json,
    parse_retry_request_json, parse_set_menu_request_json, parse_snapshot_json,
};
use serde::Deserialize;
use serde_json::Value;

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

fn main_frame() -> CallerContext {
    CallerContext {
        window_label: MAIN_WINDOW_LABEL.to_owned(),
        webview_label: MAIN_WEBVIEW_LABEL.to_owned(),
        origin_url: "tauri://localhost/".to_owned(),
        is_main_frame: true,
    }
}

fn subframe() -> CallerContext {
    CallerContext {
        window_label: MAIN_WINDOW_LABEL.to_owned(),
        webview_label: MAIN_WEBVIEW_LABEL.to_owned(),
        origin_url: "tauri://localhost/".to_owned(),
        is_main_frame: false,
    }
}

fn second_window() -> CallerContext {
    CallerContext {
        window_label: "secondary".to_owned(),
        webview_label: "secondary".to_owned(),
        origin_url: "tauri://localhost/".to_owned(),
        is_main_frame: true,
    }
}

fn second_webview_in_main_window() -> CallerContext {
    CallerContext {
        window_label: MAIN_WINDOW_LABEL.to_owned(),
        webview_label: "plugin-webview".to_owned(),
        origin_url: "tauri://localhost/".to_owned(),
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
        .set_part_state(Part::Query, PartState::Failed)
        .expect("setting query part failed must succeed");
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
    .expect("failed part retry must succeed");
    assert_eq!(host.snapshot().parts.query, PartState::Starting);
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
    let release_policy =
        TrustedOriginPolicy::for_runtime(Some("http://127.0.0.1:5173"), false, true);
    assert!(
        release_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "tauri://localhost/index.html")
    );
    assert!(release_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://tauri.localhost/"));
    assert!(!release_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:5173/"));
    assert!(!release_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://evil.example/"));
    assert!(!release_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "file:///etc/passwd"));
    assert!(!release_policy.is_navigation_allowed("secondary", "tauri://localhost/index.html"));

    let dev_policy = TrustedOriginPolicy::for_runtime(Some("http://127.0.0.1:5173"), true, false);
    assert!(
        dev_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:5173/desktop.html")
    );
    assert!(!dev_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:9999/"));
    assert!(!dev_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://127.0.0.1:5173/"));

    assert!(csp_disallows_child_frames(
        "default-src 'none'; script-src 'self'; frame-src 'none'; child-src 'none'; frame-ancestors 'none'"
    ));
    assert!(!csp_disallows_child_frames(
        "default-src 'self'; frame-src 'self'"
    ));
    assert!(!csp_disallows_child_frames(
        "default-src 'none'; frame-src 'none'; child-src https://plugin.example"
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
