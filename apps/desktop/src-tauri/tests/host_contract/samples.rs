//! Shared JSON fixture parity and event-queue ordering tests.

use avandar_desktop::host::{
    Action, HOST_EVENT_CHANNEL, HOST_EVENT_QUEUE_CAPACITY, HostEventKind, HostEventPayload,
    HostEventQueue, HostMenuPayload, HostPlatform, MAX_ERROR_DETAIL_ENTRIES, MAX_MENU_LABEL_LENGTH,
    MAX_PAYLOAD_BYTES, MAX_SAFE_WIRE_INT, MenuAction, REVIEWED_HOST_COMMANDS, next_action,
    parse_cancel_login_request_json, parse_close_reply_request_json, parse_error_json,
    parse_event_json, parse_retry_request_json, parse_session_snapshot_json,
    parse_set_menu_request_json, parse_snapshot_json,
};
use avandar_desktop::session::{LoginStatus, SessionState};

use super::support::{assert_all_rejected, load_samples};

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
        assert_eq!(
            serde_json::to_value(parsed).expect("event round trip"),
            *sample
        );
    }
    for sample in &samples.valid.errors {
        let json = serde_json::to_string(sample).expect("sample must serialize");
        let parsed = parse_error_json(&json).expect("valid error sample must parse");
        assert_eq!(
            serde_json::to_value(parsed).expect("error round trip"),
            *sample
        );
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
fn shared_session_samples_match_rust_wire_contract() {
    let samples = load_samples();
    let event_kinds = [
        HostEventKind::Parts,
        HostEventKind::Close,
        HostEventKind::Menu,
        HostEventKind::Session,
    ];
    assert_eq!(
        event_kinds.map(|kind| serde_json::json!(kind)).to_vec(),
        samples.wire.event_kinds
    );
    let session_states = [
        SessionState::SignedOut,
        SessionState::Refreshing,
        SessionState::Online,
        SessionState::OfflineKnown,
        SessionState::Rejected,
        SessionState::StoreLocked,
    ];
    assert_eq!(
        session_states
            .map(|state| serde_json::json!(state))
            .to_vec(),
        samples.wire.session_states
    );
    let login_statuses = [
        LoginStatus::Waiting,
        LoginStatus::Finishing,
        LoginStatus::Expired,
        LoginStatus::Refused,
        LoginStatus::BrowserNotOpened,
        LoginStatus::ConnectionFailed,
    ];
    assert_eq!(
        login_statuses
            .map(|status| serde_json::json!(status))
            .to_vec(),
        samples.wire.login_statuses
    );

    for sample in &samples.valid.session_snapshots {
        let json = serde_json::to_string(sample).expect("sample must serialize");
        let parsed = parse_session_snapshot_json(&json).expect("valid session sample must parse");
        assert_eq!(
            serde_json::to_value(parsed).expect("session round trip"),
            *sample
        );
    }
    for sample in &samples.valid.cancel_login_requests {
        let json = serde_json::to_string(sample).expect("sample must serialize");
        parse_cancel_login_request_json(&json).expect("valid cancelLogin sample must parse");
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
    assert_all_rejected(
        "session snapshot",
        &samples.malformed.session_snapshots,
        parse_session_snapshot_json,
    );
    assert_all_rejected(
        "cancelLogin request",
        &samples.malformed.cancel_login_requests,
        parse_cancel_login_request_json,
    );
}

#[test]
fn sequence_reconciliation_and_bounded_event_queue_enforce_order() {
    assert_eq!(next_action(7, 7), Action::IgnoreDuplicate);
    assert_eq!(next_action(7, 4), Action::IgnoreDuplicate);
    assert_eq!(next_action(7, 8), Action::Apply);
    assert_eq!(next_action(7, 9), Action::Resnapshot);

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

    let mut default_queue = HostEventQueue::with_capacity(HOST_EVENT_QUEUE_CAPACITY);
    for _ in 0..(HOST_EVENT_QUEUE_CAPACITY + 2) {
        let _ = default_queue
            .push(HostEventPayload::Menu(HostMenuPayload {
                action: MenuAction::About,
            }))
            .expect("default queue push must succeed");
    }
    assert_eq!(default_queue.len(), HOST_EVENT_QUEUE_CAPACITY);
    assert_eq!(default_queue.dropped_count(), 2);
}
