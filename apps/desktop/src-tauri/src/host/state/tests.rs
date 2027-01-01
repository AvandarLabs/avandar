//! Unit tests for `HostState` sequence overflow atomicity.

use std::collections::BTreeMap;

use super::super::error::{HostError, HostErrorCode};
use super::super::policy::{CallerContext, TrustedOriginPolicy};
use super::super::protocol::{
    CloseReason, HostParts, HostRetryRequest, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL,
    MAX_SAFE_WIRE_INT, Part, PartState,
};
use super::super::sequencing::HostEventQueue;
use super::{HostRequest, HostState};

fn trusted_caller() -> CallerContext {
    let origin_url = if cfg!(target_os = "windows") {
        "https://tauri.localhost/"
    } else {
        "tauri://localhost/"
    };
    CallerContext {
        window_label: MAIN_WINDOW_LABEL.to_owned(),
        webview_label: MAIN_WEBVIEW_LABEL.to_owned(),
        origin_url: origin_url.to_owned(),
        is_main_frame: true,
    }
}

fn overflowing_host_state() -> HostState {
    let mut part_errors = BTreeMap::new();
    part_errors.insert(Part::Session, HostError::internal());
    let mut host = HostState::with_part_errors(
        HostParts {
            session: PartState::Failed,
            database: PartState::Inactive,
            query: PartState::Inactive,
        },
        part_errors,
        TrustedOriginPolicy::for_runtime(None, false, true),
    );
    host.queue = HostEventQueue::with_capacity_and_seq(4, MAX_SAFE_WIRE_INT);
    host
}

#[test]
fn queue_overflow_leaves_parts_and_pending_close_unchanged() {
    let mut host = overflowing_host_state();
    assert_eq!(
        host.set_part_state(Part::Database, PartState::Ready)
            .expect_err("sequence overflow must fail")
            .code,
        HostErrorCode::InternalError
    );
    assert_eq!(host.snapshot().parts.database, PartState::Inactive);
    assert_eq!(
        host.dispatch(
            &trusted_caller(),
            HostRequest::Retry(HostRetryRequest {
                part: Part::Session,
            }),
        )
        .expect_err("retry sequence overflow must fail")
        .code,
        HostErrorCode::InternalError
    );
    assert_eq!(host.snapshot().parts.session, PartState::Failed);
    assert_eq!(
        host.snapshot().part_errors.get(&Part::Session),
        Some(&HostError::internal())
    );
    assert_eq!(
        host.enqueue_close_request(7, CloseReason::Quit)
            .expect_err("close request sequence overflow must fail")
            .code,
        HostErrorCode::InternalError
    );
    assert_eq!(host.pending_close_id(), None);
}
