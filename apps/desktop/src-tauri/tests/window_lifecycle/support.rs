//! Shared test harnesses and helpers for `window_lifecycle` integration tests.

use std::sync::Arc;

use avandar_desktop::host::{
    CallerContext, CloseReason, HostCloseReplyRequest, HostError, HostEvent, HostEventPayload,
    HostRequest, HostState, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL, ManagedHost, MenuLabels,
};
use avandar_desktop::window::{
    CloseAction, ManagedWindowState, PendingClose, Rect, ShutdownCoordinator,
    deliver_close_request_with, reemit_pending_close_after_snapshot_with,
};

pub const fn primary() -> Rect {
    Rect::new(0.0, 0.0, 1920.0, 1080.0)
}

pub const fn secondary_right() -> Rect {
    Rect::new(1920.0, 0.0, 1440.0, 900.0)
}

pub const fn offscreen() -> Rect {
    Rect::new(4200.0, 2600.0, 1280.0, 800.0)
}

pub fn assert_approx_eq(actual: f64, expected: f64) {
    assert!(
        (actual - expected).abs() <= f64::EPSILON,
        "expected {expected}, got {actual}"
    );
}

pub fn visible(rect: Rect) -> bool {
    primary().contains_rect(rect)
}

pub fn main_frame() -> CallerContext {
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

pub fn english_menu_labels() -> MenuLabels {
    MenuLabels {
        app: "Avandar".to_owned(),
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

pub fn arabic_menu_labels() -> MenuLabels {
    MenuLabels {
        app: "أفندار".to_owned(),
        file: "ملف".to_owned(),
        edit: "تحرير".to_owned(),
        window: "نافذة".to_owned(),
        help: "مساعدة".to_owned(),
        about: "حول أفندار".to_owned(),
        close: "إغلاق النافذة".to_owned(),
        quit: "إنهاء أفندار".to_owned(),
        undo: "تراجع".to_owned(),
        redo: "إعادة".to_owned(),
        cut: "قص".to_owned(),
        copy: "نسخ".to_owned(),
        paste: "لصق".to_owned(),
        select_all: "تحديد الكل".to_owned(),
        minimize: "تصغير".to_owned(),
        zoom: "تكبير".to_owned(),
    }
}

pub struct DirtyImportHarness {
    pub coordinator: ShutdownCoordinator,
    pub dirty: bool,
    pub importing: bool,
}

impl DirtyImportHarness {
    pub fn request_quit(&mut self) -> u64 {
        match self
            .coordinator
            .request_close(CloseReason::Quit, self.dirty, self.importing)
        {
            CloseAction::Ask { id, reason } => {
                assert_eq!(reason, CloseReason::Quit);
                id
            }
            other => panic!("expected Ask confirmation for dirty import, got {other:?}"),
        }
    }

    pub const fn reply(&mut self, id: u64, allow: bool) -> CloseAction {
        let action = self.coordinator.finish_close(id, allow);
        if matches!(action, CloseAction::Proceed(_)) {
            self.dirty = false;
            self.importing = false;
        }
        action
    }

    pub const fn import_running(&self) -> bool {
        self.importing
    }

    pub const fn editor_dirty(&self) -> bool {
        self.dirty
    }
}

pub const fn dirty_import() -> DirtyImportHarness {
    DirtyImportHarness {
        coordinator: ShutdownCoordinator::new(),
        dirty: true,
        importing: true,
    }
}

pub fn make_host_wired_to_window_state(
    window_state: &Arc<ManagedWindowState>,
    fail_menu: bool,
) -> ManagedHost {
    let mut host_state = HostState::default();
    if fail_menu {
        host_state.set_menu_handler(|_labels| Err(HostError::internal()));
    }
    let window_for_close = Arc::clone(window_state);
    host_state.set_close_reply_handler(move |id, allow| {
        let _ = window_for_close.finish_close(id, allow)?;
        Ok(())
    });
    ManagedHost::new(host_state)
}

pub fn assert_single_close_event(
    events: &[HostEvent],
    expected_seq: u64,
    expected_id: u64,
    expected_reason: CloseReason,
) {
    assert_eq!(events.len(), 1);
    assert_eq!(events[0].seq, expected_seq);
    assert!(matches!(
        events[0].payload,
        HostEventPayload::Close(payload)
            if payload.id == expected_id && payload.reason == expected_reason
    ));
}

pub fn reply_stay_and_assert_cleared(
    host: &ManagedHost,
    window_state: &ManagedWindowState,
    id: u64,
) {
    host.with_state(|state| {
        let _ = state.dispatch(
            &main_frame(),
            HostRequest::CloseReply(HostCloseReplyRequest { id, allow: false }),
        )?;
        Ok(())
    })
    .expect("Stay reply must succeed");
    assert_eq!(window_state.pending_close(), None);
    assert_eq!(
        host.with_state(|state| Ok(state.pending_close_id()))
            .expect("host state readable"),
        None
    );
}

pub fn deliver_and_collect_close_events(
    host: &ManagedHost,
    window_state: &ManagedWindowState,
    id: u64,
    reason: CloseReason,
) -> (bool, Vec<HostEvent>) {
    let mut events = Vec::new();
    let delivered =
        deliver_close_request_with(host, window_state, id, reason, |event| -> Result<(), ()> {
            events.push(event.clone());
            Ok(())
        });
    (delivered, events)
}

pub fn reemit_and_collect_close_events(
    host: &ManagedHost,
    window_state: &ManagedWindowState,
    snapshot_seq: u64,
) -> (bool, Vec<HostEvent>) {
    let mut events = Vec::new();
    let emitted = reemit_pending_close_after_snapshot_with(
        host,
        window_state,
        snapshot_seq,
        |event| -> Result<(), ()> {
            events.push(event.clone());
            Ok(())
        },
    )
    .expect("post-snapshot re-emit check must succeed");
    (emitted, events)
}

pub fn assert_pending_close(
    host: &ManagedHost,
    window_state: &ManagedWindowState,
    expected_id: u64,
    expected_reason: CloseReason,
) {
    assert_eq!(
        window_state.pending_close(),
        Some(PendingClose {
            id: expected_id,
            reason: expected_reason,
        })
    );
    assert_eq!(
        host.with_state(|state| Ok(state.pending_close_id()))
            .expect("host state readable"),
        Some(expected_id)
    );
}

pub fn assert_reemit_suppressed(
    host: &ManagedHost,
    window_state: &ManagedWindowState,
    snapshot_seq: u64,
) {
    let (did_reemit, events) = reemit_and_collect_close_events(host, window_state, snapshot_seq);
    assert!(!did_reemit);
    assert!(events.is_empty());
}
