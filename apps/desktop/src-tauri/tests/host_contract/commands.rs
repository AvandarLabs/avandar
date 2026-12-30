//! Caller authorization, bounded invoke-body serialization, and wire rejection tests.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use avandar_desktop::host::{
    Action, CloseReason, HostError, HostErrorCode, HostErrorDetail, HostState, MAIN_WEBVIEW_LABEL,
    MAIN_WINDOW_LABEL, MAX_PAYLOAD_BYTES, MAX_SAFE_WIRE_INT, ManagedHost, MenuAction, Part,
    PartState, PartTransition, TrustedOriginPolicy, authorize_caller, caller_context_from_parts,
    next_action, parse_error_json, serialize_bounded_json_body,
};
use serde_json::Value;
use tauri::http::{HeaderMap, HeaderValue};
use tauri::ipc::InvokeBody;

use super::support::{
    arbitrary_file_request, dispatch, main_frame, platform_bundled_index_url,
    platform_bundled_origin, platform_bundled_url, remote_page, second_webview_in_main_window,
    second_window, snapshot, subframe,
};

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
