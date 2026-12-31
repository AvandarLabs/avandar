//! `HostState` part transitions, typed error retryability, atomicity, and redaction tests.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use super::support::{main_frame, sample_menu_labels};
use avandar_desktop::host::{
    CallerContext, CloseReason, HostCloseReplyRequest, HostError, HostErrorCode, HostErrorDetail,
    HostEventPayload, HostParts, HostPartsPayload, HostPlatform, HostRequest, HostResponse,
    HostRetryRequest, HostSetMenuRequest, HostSnapshot, HostState, MAX_PAYLOAD_BYTES, MenuAction,
    Part, PartState, PartTransition, TrustedOriginPolicy, parse_event_json, parse_snapshot_json,
};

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
        HostResponse::Session(_) | HostResponse::CancelLogin(_) | HostResponse::Ack => {
            panic!("expected Snapshot response")
        }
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
fn profile_recovery_errors_remain_distinct_and_loss_of_ownership_is_not_retryable() {
    for (code, wire, retryable) in [
        (HostErrorCode::ProfileInUse, "profile_in_use", true),
        (
            HostErrorCode::StorageUnavailable,
            "storage_unavailable",
            true,
        ),
        (HostErrorCode::InsufficientSpace, "insufficient_space", true),
        (HostErrorCode::ProfileLeaseLost, "profile_lease_lost", false),
    ] {
        let error = HostError::simple(code, retryable);
        let value = serde_json::to_value(&error).expect("error wire value");
        assert_eq!(
            value,
            serde_json::json!({"code": wire, "retryable": retryable, "details": {}})
        );
        let mut host = HostState::default();
        host.set_part_failed(Part::Database, error.clone())
            .expect("failure event");
        assert_eq!(
            host.snapshot().part_errors.get(&Part::Database),
            Some(&error)
        );
        let result = host.dispatch(
            &main_frame(),
            HostRequest::Retry(HostRetryRequest {
                part: Part::Database,
            }),
        );
        assert_eq!(result.is_ok(), retryable);
    }
}
