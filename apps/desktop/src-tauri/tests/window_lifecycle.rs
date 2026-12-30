use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

use avandar_desktop::host::{
    CallerContext, CloseReason, HostCloseReplyRequest, HostError, HostErrorCode, HostErrorDetail,
    HostEvent, HostEventPayload, HostParts, HostRequest, HostResponse, HostRetryRequest,
    HostSetMenuRequest, HostState, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL, ManagedHost, MenuAction,
    MenuLabels, Part, PartState, PartTransition, TrustedOriginPolicy,
};
use avandar_desktop::window::{
    APP_IDENTIFIER, AboutDeliveryState, CleanupOutcome, CloseAction, CloseExitMode,
    DEFAULT_WINDOW_HEIGHT, DEFAULT_WINDOW_WIDTH, DebouncedGeometryWriter, EditAction,
    FocusableWindow, GEOMETRY_FILENAME, ManagedWindowState, MenuDispatch, MenuItemId, MenuPlatform,
    PartLauncher, PendingClose, Rect, ShutdownCoordinator, WindowAction, WindowWorkState,
    bootstrap_host_parts, build_host_state, build_menu_spec, content_area_within,
    default_bootstrap_menu_labels, default_bounds, deliver_close_request_with, dispatch_menu_id,
    dispatch_menu_item, exit_mode_for_reason, flush_deferred_about_with,
    handle_main_document_load_start, load_saved_geometry, outer_bounds_from_content,
    rect_from_physical, rect_from_virtual_desktop_physical,
    reemit_pending_close_after_snapshot_with, restore_and_focus_window, restore_bounds,
    restore_framed_bounds, run_bounded_cleanup, save_geometry, scaled_default_bounds,
    scaled_default_framed_bounds, should_capture_window_geometry,
};
use tauri::menu::{HELP_SUBMENU_ID, WINDOW_SUBMENU_ID};
use tempfile::TempDir;

const fn primary() -> Rect {
    Rect::new(0.0, 0.0, 1920.0, 1080.0)
}

const fn secondary_right() -> Rect {
    Rect::new(1920.0, 0.0, 1440.0, 900.0)
}

const fn offscreen() -> Rect {
    Rect::new(4200.0, 2600.0, 1280.0, 800.0)
}

fn assert_approx_eq(actual: f64, expected: f64) {
    assert!(
        (actual - expected).abs() <= f64::EPSILON,
        "expected {expected}, got {actual}"
    );
}

fn visible(rect: Rect) -> bool {
    primary().contains_rect(rect)
}

fn main_frame() -> CallerContext {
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

fn english_menu_labels() -> MenuLabels {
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

fn arabic_menu_labels() -> MenuLabels {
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

struct DirtyImportHarness {
    coordinator: ShutdownCoordinator,
    dirty: bool,
    importing: bool,
}

impl DirtyImportHarness {
    fn request_quit(&mut self) -> u64 {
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

    const fn reply(&mut self, id: u64, allow: bool) -> CloseAction {
        let action = self.coordinator.finish_close(id, allow);
        if matches!(action, CloseAction::Proceed(_)) {
            self.dirty = false;
            self.importing = false;
        }
        action
    }

    const fn import_running(&self) -> bool {
        self.importing
    }

    const fn editor_dirty(&self) -> bool {
        self.dirty
    }
}

const fn dirty_import() -> DirtyImportHarness {
    DirtyImportHarness {
        coordinator: ShutdownCoordinator::new(),
        dirty: true,
        importing: true,
    }
}

#[test]
fn stay_preserves_work_and_rejects_stale_answers() {
    let mut h = dirty_import();
    let id = h.request_quit();
    assert_eq!(h.reply(id, false), CloseAction::Stay);
    assert_eq!(h.reply(id, true), CloseAction::Stay);
    assert!(h.import_running());
    assert!(h.editor_dirty());
    assert!(visible(restore_bounds(offscreen(), &[primary()])));
}

#[test]
fn restore_bounds_handles_dpi_defaults_non_finite_and_disconnected_displays() {
    let small_work_area = Rect::new(0.0, 24.0, 1024.0, 680.0);
    let default_rect = default_bounds(&[small_work_area]);
    assert!(small_work_area.contains_rect(default_rect));
    assert_approx_eq(default_rect.width, 1024.0);
    assert_approx_eq(default_rect.height, 680.0);

    let full_default = default_bounds(&[primary()]);
    assert!(primary().contains_rect(full_default));
    assert_approx_eq(full_default.width, DEFAULT_WINDOW_WIDTH);
    assert_approx_eq(full_default.height, DEFAULT_WINDOW_HEIGHT);

    // Connected secondary display stays on that display.
    let on_secondary = Rect::new(2020.0, 40.0, 1200.0, 760.0);
    let restored_secondary = restore_bounds(on_secondary, &[primary(), secondary_right()]);
    assert_eq!(restored_secondary, on_secondary);
    assert!(secondary_right().contains_rect(restored_secondary));

    // Disconnected negative-origin monitor clamps cleanly onto primary.
    let disconnected_left = Rect::new(-1800.0, -400.0, 1280.0, 800.0);
    let clamped_left = restore_bounds(disconnected_left, &[primary()]);
    assert!(primary().contains_rect(clamped_left));
    assert_approx_eq(clamped_left.x, 0.0);
    assert_approx_eq(clamped_left.y, 0.0);

    // Non-finite and non-positive saved geometry falls back to finite clamped defaults.
    let corrupt = Rect::new(f64::NAN, f64::INFINITY, -20.0, f64::NEG_INFINITY);
    let recovered = restore_bounds(corrupt, &[primary()]);
    assert!(recovered.is_valid_area());
    assert!(primary().contains_rect(recovered));
    assert_approx_eq(recovered.width, DEFAULT_WINDOW_WIDTH);
    assert_approx_eq(recovered.height, DEFAULT_WINDOW_HEIGHT);

    // Physical-to-logical DPI conversion under 2.0x Retina and 1.25x Windows scaling.
    let retina = rect_from_physical(0, 50, 2880, 1800, 2.0).expect("valid 2x DPI must convert");
    assert_eq!(retina, Rect::new(0.0, 25.0, 1440.0, 900.0));
    let windows_125 =
        rect_from_physical(250, 125, 1600, 1000, 1.25).expect("valid 1.25x DPI must convert");
    assert_eq!(windows_125, Rect::new(200.0, 100.0, 1280.0, 800.0));
    assert_eq!(rect_from_physical(0, 0, 1280, 800, 0.0), None);
    assert_eq!(rect_from_physical(0, 0, 1280, 800, f64::NAN), None);
    assert_eq!(rect_from_physical(0, 0, 0, 800, 1.0), None);
}

#[test]
fn geometry_persistence_stores_only_geometry_under_app_identifier() {
    let tauri_conf_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tauri.conf.json");
    let tauri_conf: serde_json::Value = serde_json::from_str(
        &fs::read_to_string(&tauri_conf_path).expect("tauri.conf.json must exist"),
    )
    .expect("tauri.conf.json must parse");
    assert_eq!(tauri_conf["identifier"].as_str(), Some(APP_IDENTIFIER));

    let lib_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/lib.rs");
    let lib_source = fs::read_to_string(&lib_path).expect("lib.rs must exist");
    assert!(lib_source.contains("app_config_dir()"));
    assert!(lib_source.contains("window::GEOMETRY_FILENAME"));

    let temp = TempDir::new().expect("tempdir must create");
    let path = temp.path().join(APP_IDENTIFIER).join(GEOMETRY_FILENAME);
    assert!(
        path.ends_with(PathBuf::from(APP_IDENTIFIER).join(GEOMETRY_FILENAME)),
        "geometry path must sit under com.avandarlabs.desktop: {path:?}"
    );

    let saved = Rect::new(120.0, 90.0, 1280.0, 800.0);
    save_geometry(&path, saved).expect("saving valid geometry must succeed");
    assert_eq!(load_saved_geometry(&path), Some(saved));

    let raw_json: serde_json::Value =
        serde_json::from_str(&fs::read_to_string(&path).expect("geometry file must read"))
            .expect("geometry file must be valid JSON");
    let object = raw_json
        .as_object()
        .expect("geometry JSON must be an object");
    assert_eq!(
        object.keys().cloned().collect::<Vec<_>>(),
        vec!["height", "width", "x", "y"]
    );

    // Non-finite geometry is refused rather than corrupting disk state.
    assert!(save_geometry(&path, Rect::new(f64::NAN, 0.0, 1280.0, 800.0)).is_err());
    assert_eq!(load_saved_geometry(&path), Some(saved));

    // Corrupt or extra-field files fail closed to None.
    fs::write(
        &path,
        r#"{"x":10,"y":10,"width":1280,"height":800,"secret":"nope"}"#,
    )
    .expect("test write must succeed");
    assert_eq!(load_saved_geometry(&path), None);
}

#[test]
fn shutdown_coordinator_handles_all_reasons_double_quit_and_single_close_permit() {
    for reason in [
        CloseReason::Window,
        CloseReason::Quit,
        CloseReason::Restart,
        CloseReason::Update,
    ] {
        // Clean state proceeds immediately and permits only one close.
        let mut clean = ShutdownCoordinator::new();
        assert_eq!(
            clean.request_close(reason, false, false),
            CloseAction::Proceed(reason)
        );
        assert!(clean.is_closing());
        assert_eq!(
            clean.request_close(CloseReason::Quit, false, false),
            CloseAction::Stay
        );

        let cleanup_calls = Arc::new(AtomicUsize::new(0));
        let cleanup_calls_clone = Arc::clone(&cleanup_calls);
        assert_eq!(clean.begin_cleanup(), Some(reason));
        assert_eq!(clean.begin_cleanup(), None);
        let outcome = run_bounded_cleanup(Duration::from_millis(200), move |_| {
            cleanup_calls_clone.fetch_add(1, Ordering::SeqCst);
            true
        });
        assert_eq!(outcome, CleanupOutcome::Completed);
        assert_eq!(clean.mark_close_permitted(), Some(reason));
        assert!(clean.is_close_permitted());
        assert_eq!(clean.mark_close_permitted(), None);
        assert_eq!(cleanup_calls.load(Ordering::SeqCst), 1);

        // Dirty or importing keeps one in-flight confirmation and re-asks with the same ID and reason.
        let mut guarded = ShutdownCoordinator::new();
        let first_id = match guarded.request_close(reason, true, false) {
            CloseAction::Ask { id, reason: r } => {
                assert_eq!(r, reason);
                id
            }
            other => panic!("expected Ask for {reason:?}, got {other:?}"),
        };
        assert_eq!(
            guarded.request_close(CloseReason::Quit, true, true),
            CloseAction::Ask {
                id: first_id,
                reason,
            }
        );
        assert_eq!(guarded.pending().map(|p| p.id), Some(first_id));

        // Wrong reply ID is ignored without clearing the active confirmation.
        assert_eq!(guarded.finish_close(first_id + 99, true), CloseAction::Stay);
        assert_eq!(guarded.pending().map(|p| p.id), Some(first_id));

        // Approval proceeds once; duplicate approval is rejected.
        assert_eq!(
            guarded.finish_close(first_id, true),
            CloseAction::Proceed(reason)
        );
        assert_eq!(guarded.finish_close(first_id, true), CloseAction::Stay);
        assert_eq!(
            guarded.request_close(CloseReason::Quit, false, false),
            CloseAction::Stay
        );
    }
}

#[test]
fn unresponsive_cleanup_times_out_within_budget_and_still_permits_single_close() {
    let release = Arc::new((Mutex::new(false), Condvar::new()));
    let release_worker = Arc::clone(&release);
    let cancel_seen = Arc::new(AtomicBool::new(false));
    let cancel_seen_worker = Arc::clone(&cancel_seen);

    let mut coordinator = ShutdownCoordinator::new();
    let id = match coordinator.request_close(CloseReason::Quit, true, false) {
        CloseAction::Ask { id, .. } => id,
        other => panic!("expected Ask, got {other:?}"),
    };
    assert_eq!(
        coordinator.finish_close(id, true),
        CloseAction::Proceed(CloseReason::Quit)
    );

    let started = Instant::now();
    assert_eq!(coordinator.begin_cleanup(), Some(CloseReason::Quit));
    assert_eq!(coordinator.begin_cleanup(), None);
    let outcome = run_bounded_cleanup(Duration::from_millis(40), move |cancelled| {
        let (lock, condvar) = &*release_worker;
        let mut guard = lock.lock().expect("test lock must succeed");
        while !*guard {
            guard = condvar.wait(guard).expect("condvar wait must succeed");
        }
        drop(guard);
        cancel_seen_worker.store(cancelled.load(Ordering::Acquire), Ordering::SeqCst);
        true
    });
    let elapsed = started.elapsed();

    assert_eq!(outcome, CleanupOutcome::TimedOut);
    assert!(
        elapsed < Duration::from_secs(1),
        "unresponsive cleanup must time out promptly, took {elapsed:?}"
    );
    assert_eq!(coordinator.mark_close_permitted(), Some(CloseReason::Quit));
    assert!(coordinator.is_close_permitted());
    assert_eq!(coordinator.mark_close_permitted(), None);

    // Release the blocked test thread so no worker leaks at process exit.
    {
        let (lock, condvar) = &*release;
        *lock.lock().expect("test lock must succeed") = true;
        condvar.notify_all();
    }
    let deadline = Instant::now() + Duration::from_secs(1);
    while !cancel_seen.load(Ordering::SeqCst) && Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(5));
    }
    assert!(cancel_seen.load(Ordering::SeqCst));

    // Direct helper check for failing cleanup.
    assert_eq!(
        run_bounded_cleanup(Duration::from_millis(100), |_| false),
        CleanupOutcome::Failed
    );
}

#[test]
fn host_state_close_reply_integrates_with_shutdown_coordinator() {
    let coordinator = Arc::new(Mutex::new(ShutdownCoordinator::new()));
    let mut host = HostState::default();

    let coordinator_for_reply = Arc::clone(&coordinator);
    let approved_reasons = Arc::new(Mutex::new(Vec::<CloseReason>::new()));
    let approved_reasons_for_reply = Arc::clone(&approved_reasons);
    host.set_close_reply_handler(move |id, allow| {
        let action = coordinator_for_reply
            .lock()
            .expect("coordinator lock must succeed")
            .finish_close(id, allow);
        if let CloseAction::Proceed(reason) = action {
            approved_reasons_for_reply
                .lock()
                .expect("reasons lock must succeed")
                .push(reason);
        }
        Ok(())
    });

    let close_action = coordinator
        .lock()
        .expect("coordinator lock must succeed")
        .request_close(CloseReason::Update, true, true);
    let id = match close_action {
        CloseAction::Ask { id, .. } => id,
        other => panic!("expected Ask, got {other:?}"),
    };
    let close_event = host
        .enqueue_close_request(id, CloseReason::Update)
        .expect("enqueue close request must succeed");
    assert!(matches!(
        close_event.payload,
        HostEventPayload::Close(payload) if payload.id == id && payload.reason == CloseReason::Update
    ));

    host.dispatch(
        &main_frame(),
        HostRequest::CloseReply(HostCloseReplyRequest { id, allow: false }),
    )
    .expect("Stay reply must succeed");
    assert!(
        approved_reasons
            .lock()
            .expect("reasons lock must succeed")
            .is_empty()
    );
    assert_eq!(
        host.dispatch(
            &main_frame(),
            HostRequest::CloseReply(HostCloseReplyRequest { id, allow: true }),
        )
        .expect_err("stale approval after Stay must be rejected")
        .code,
        HostErrorCode::CloseReplyUnknown
    );
}

#[test]
fn native_menu_spec_and_dispatch_cover_all_items_and_platform_shortcuts() {
    let labels = english_menu_labels();

    for (platform, expected_shortcuts) in [
        (
            MenuPlatform::MacOs,
            BTreeMap::from([
                ("menu.about", None),
                ("menu.close", Some("Cmd+W")),
                ("menu.quit", Some("Cmd+Q")),
                ("menu.undo", Some("Cmd+Z")),
                ("menu.redo", Some("Shift+Cmd+Z")),
                ("menu.cut", Some("Cmd+X")),
                ("menu.copy", Some("Cmd+C")),
                ("menu.paste", Some("Cmd+V")),
                ("menu.select_all", Some("Cmd+A")),
                ("menu.minimize", Some("Cmd+M")),
                ("menu.zoom", None),
            ]),
        ),
        (
            MenuPlatform::Windows,
            BTreeMap::from([
                ("menu.about", None),
                ("menu.close", Some("Ctrl+W")),
                ("menu.quit", Some("Ctrl+Q")),
                ("menu.undo", Some("Ctrl+Z")),
                ("menu.redo", Some("Ctrl+Y")),
                ("menu.cut", Some("Ctrl+X")),
                ("menu.copy", Some("Ctrl+C")),
                ("menu.paste", Some("Ctrl+V")),
                ("menu.select_all", Some("Ctrl+A")),
                ("menu.minimize", Some("Ctrl+M")),
                ("menu.zoom", None),
            ]),
        ),
    ] {
        let spec = build_menu_spec(&labels, platform);
        let window_submenu = spec
            .submenus
            .iter()
            .find(|submenu| submenu.title == labels.window)
            .expect("Window submenu must exist");
        assert_eq!(window_submenu.id, Some(WINDOW_SUBMENU_ID));
        let help_submenu = spec
            .submenus
            .iter()
            .find(|submenu| submenu.title == labels.help)
            .expect("Help submenu must exist");
        assert_eq!(help_submenu.id, Some(HELP_SUBMENU_ID));

        let items = spec.items();
        assert_eq!(
            items.len(),
            MenuItemId::ALL.len(),
            "all 11 menu items must be built for {platform:?}"
        );

        let actual_shortcuts: BTreeMap<&str, Option<&str>> = items
            .iter()
            .map(|item| (item.id.as_id(), item.accelerator))
            .collect();
        assert_eq!(actual_shortcuts, expected_shortcuts);
    }

    // Localized RTL Arabic labels flow verbatim into menu titles and items.
    let arabic = arabic_menu_labels();
    let arabic_spec = build_menu_spec(&arabic, MenuPlatform::MacOs);
    assert_eq!(arabic_spec.submenus[0].title, arabic.app);
    assert!(
        arabic_spec
            .items()
            .iter()
            .any(|item| item.id == MenuItemId::About && item.label == arabic.about)
    );
    assert!(
        arabic_spec
            .items()
            .iter()
            .any(|item| item.id == MenuItemId::Quit && item.label == arabic.quit)
    );
}

#[test]
fn native_menu_dispatch_maps_every_item_and_rejects_unknown_ids() {
    // Dispatch covers every fixed item and rejects unknown IDs.
    let expected_dispatches = [
        (
            MenuItemId::About,
            MenuDispatch::EmitHostMenu(MenuAction::About),
        ),
        (
            MenuItemId::Close,
            MenuDispatch::RequestClose(CloseReason::Window),
        ),
        (
            MenuItemId::Quit,
            MenuDispatch::RequestClose(CloseReason::Quit),
        ),
        (MenuItemId::Undo, MenuDispatch::Edit(EditAction::Undo)),
        (MenuItemId::Redo, MenuDispatch::Edit(EditAction::Redo)),
        (MenuItemId::Cut, MenuDispatch::Edit(EditAction::Cut)),
        (MenuItemId::Copy, MenuDispatch::Edit(EditAction::Copy)),
        (MenuItemId::Paste, MenuDispatch::Edit(EditAction::Paste)),
        (
            MenuItemId::SelectAll,
            MenuDispatch::Edit(EditAction::SelectAll),
        ),
        (
            MenuItemId::Minimize,
            MenuDispatch::Window(WindowAction::Minimize),
        ),
        (MenuItemId::Zoom, MenuDispatch::Window(WindowAction::Zoom)),
    ];
    for (item, expected) in expected_dispatches {
        assert_eq!(dispatch_menu_item(item), expected);
        assert_eq!(MenuItemId::from_id(item.as_id()), Some(item));
        assert_eq!(dispatch_menu_id(item.as_id()), Some(expected));
    }
    assert_eq!(dispatch_menu_id("menu.unknown"), None);
}

struct InjectedPartLauncher {
    failing_part: Part,
    retry_results: Mutex<Vec<PartTransition>>,
}

impl InjectedPartLauncher {
    const fn new(failing_part: Part, retry_results: Vec<PartTransition>) -> Self {
        Self {
            failing_part,
            retry_results: Mutex::new(retry_results),
        }
    }
}

impl PartLauncher for InjectedPartLauncher {
    fn launch(&self, part: Part) -> PartTransition {
        if part == self.failing_part {
            PartTransition::failed(HostError::simple(HostErrorCode::InternalError, true))
        } else {
            PartTransition::from_state(PartState::Ready)
        }
    }

    fn retry(&self, part: Part) -> PartTransition {
        if part != self.failing_part {
            return PartTransition::from_state(PartState::Ready);
        }
        let mut queue = self
            .retry_results
            .lock()
            .expect("retry queue lock must succeed");
        if queue.is_empty() {
            PartTransition::from_state(PartState::Ready)
        } else {
            queue.remove(0)
        }
    }
}

#[test]
fn forced_part_launch_failure_via_injected_doubles_recovers_independently() {
    for failing_part in [Part::Session, Part::Database, Part::Query] {
        // Temporary failure recovers on first retry while other parts remain ready.
        let temporary_double = Arc::new(InjectedPartLauncher::new(
            failing_part,
            vec![PartTransition::from_state(PartState::Ready)],
        ));
        let initial_parts = bootstrap_host_parts(temporary_double.as_ref());
        let expected_initial = HostParts {
            session: if failing_part == Part::Session {
                PartState::Failed
            } else {
                PartState::Ready
            },
            database: if failing_part == Part::Database {
                PartState::Failed
            } else {
                PartState::Ready
            },
            query: if failing_part == Part::Query {
                PartState::Failed
            } else {
                PartState::Ready
            },
        };
        assert_eq!(initial_parts, expected_initial);

        let policy = TrustedOriginPolicy::for_runtime(None, false, true);
        let mut host = build_host_state(Arc::clone(&temporary_double), policy.clone());
        assert_eq!(host.snapshot().parts, expected_initial);
        assert_eq!(
            host.snapshot().part_errors.get(&failing_part),
            Some(&HostError::simple(HostErrorCode::InternalError, true))
        );

        host.dispatch(
            &main_frame(),
            HostRequest::Retry(HostRetryRequest { part: failing_part }),
        )
        .expect("retrying failed part must succeed");
        assert_eq!(
            host.snapshot().parts,
            HostParts {
                session: PartState::Ready,
                database: PartState::Ready,
                query: PartState::Ready,
            }
        );
        assert!(host.snapshot().part_errors.is_empty());

        // Retry transitioning to ActionRequiredFailure updates part_errors to retryable: false
        // and rejects any further host_retry until external recovery clears the part.
        let escalating_double = Arc::new(InjectedPartLauncher::new(
            failing_part,
            vec![PartTransition::failed(HostError::simple(
                HostErrorCode::InternalError,
                false,
            ))],
        ));
        let mut action_host = build_host_state(escalating_double, policy);
        action_host
            .dispatch(
                &main_frame(),
                HostRequest::Retry(HostRetryRequest { part: failing_part }),
            )
            .expect("first retry from RetryableFailure returns ack and updates error");
        let after_escalation = action_host.snapshot();
        assert_eq!(after_escalation.parts, expected_initial);
        assert_eq!(
            after_escalation.part_errors.get(&failing_part),
            Some(&HostError::simple(HostErrorCode::InternalError, false))
        );

        let rejected = action_host
            .dispatch(
                &main_frame(),
                HostRequest::Retry(HostRetryRequest { part: failing_part }),
            )
            .expect_err("second retry after ActionRequiredFailure must be rejected");
        assert_eq!(rejected.code, HostErrorCode::PartNotRetryable);
        assert_eq!(
            rejected.details.get("is_failed"),
            Some(&HostErrorDetail::Boolean(true))
        );

        // Resnapshot continues to preserve the non-retryable HostError.
        let resnap = match action_host
            .dispatch(&main_frame(), HostRequest::Snapshot)
            .expect("resnapshot must succeed")
        {
            HostResponse::Snapshot(snapshot) => snapshot,
            HostResponse::Ack => panic!("expected Snapshot response"),
        };
        assert_eq!(
            resnap.part_errors.get(&failing_part),
            Some(&HostError::simple(HostErrorCode::InternalError, false))
        );
    }
}

struct FakeFocusableWindow {
    minimized: bool,
    calls: Vec<&'static str>,
}

impl FocusableWindow for FakeFocusableWindow {
    fn is_minimized(&self) -> bool {
        self.minimized
    }

    fn unminimize(&mut self) {
        self.minimized = false;
        self.calls.push("unminimize");
    }

    fn show(&mut self) {
        self.calls.push("show");
    }

    fn set_focus(&mut self) {
        self.calls.push("set_focus");
    }
}

#[test]
fn second_launch_unminimizes_and_focuses_main_without_interpreting_arguments() {
    let mut minimized_window = FakeFocusableWindow {
        minimized: true,
        calls: Vec::new(),
    };
    restore_and_focus_window(&mut minimized_window);
    assert!(!minimized_window.minimized);
    assert_eq!(
        minimized_window.calls,
        vec!["unminimize", "show", "set_focus"]
    );

    let mut visible_window = FakeFocusableWindow {
        minimized: false,
        calls: Vec::new(),
    };
    restore_and_focus_window(&mut visible_window);
    assert_eq!(visible_window.calls, vec!["show", "set_focus"]);

    // Verify lib.rs registers tauri-plugin-single-instance FIRST and preserves invariants.
    let lib_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/lib.rs");
    let lib_source = fs::read_to_string(&lib_path).expect("src/lib.rs must exist");
    assert!(lib_source.contains("#![forbid(unsafe_code)]"));
    assert!(lib_source.contains("pub mod spike;"));
    assert_eq!(lib_source.matches("tauri::Builder::default()").count(), 1);

    let first_plugin_pos = lib_source
        .find(".plugin(")
        .expect("lib.rs must register plugins");
    let single_instance_pos = lib_source
        .find(".plugin(tauri_plugin_single_instance::init(")
        .expect("lib.rs must register tauri_plugin_single_instance::init");
    assert_eq!(
        single_instance_pos, first_plugin_pos,
        "tauri-plugin-single-instance must be registered FIRST in tauri::Builder::default()"
    );

    // Verify focus_main_window delegates to restore_and_focus_window without duplicating calls.
    let startup_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/window/startup.rs");
    let startup_source =
        fs::read_to_string(&startup_path).expect("src/window/startup.rs must exist");
    let focus_fn_start = startup_source
        .find("pub fn focus_main_window")
        .expect("focus_main_window must exist");
    let focus_fn_body = &startup_source[focus_fn_start..];
    assert!(
        focus_fn_body.contains("restore_and_focus_window("),
        "focus_main_window must delegate to restore_and_focus_window"
    );
    assert!(
        !focus_fn_body.contains("window.unminimize()")
            && !focus_fn_body.contains("window.show()")
            && !focus_fn_body.contains("window.set_focus()"),
        "focus_main_window must not duplicate direct window focus calls"
    );
}

#[test]
fn about_trigger_before_renderer_mounts_is_retained_until_ready() {
    assert!(default_bootstrap_menu_labels("Avandar").validate().is_ok());

    let mut work_state = WindowWorkState::default();
    assert!(!work_state.record_about_trigger());
    assert_eq!(work_state.about_delivery, AboutDeliveryState::Deferred);

    // First readiness transition flushes the buffered pre-mount About once.
    assert!(work_state.mark_renderer_ready());
    assert_eq!(work_state.about_delivery, AboutDeliveryState::Ready);
    assert!(!work_state.mark_renderer_ready());

    // Once ready, subsequent About menu triggers emit immediately.
    assert!(work_state.record_about_trigger());
}

#[test]
fn same_thread_menu_sync_and_close_reply_do_not_deadlock() {
    let window_state = Arc::new(ManagedWindowState::new(None));
    assert!(!window_state.record_about_trigger());

    let mut host_state = HostState::default();
    let window_for_menu = Arc::clone(&window_state);
    host_state.set_menu_handler(move |_labels| {
        // Mirror apply_menu_labels: never re-acquire ManagedHost while locked.
        let _ = window_for_menu.geometry_path();
        Ok(())
    });
    let window_for_close = Arc::clone(&window_state);
    host_state.set_close_reply_handler(move |id, allow| {
        let _ = window_for_close.finish_close(id, allow)?;
        Ok(())
    });
    let host = ManagedHost::new(host_state);

    // Same-thread host_set_menu followed by post-unlock deferred About flush.
    host.with_state(|state| {
        let _ = state.dispatch(
            &main_frame(),
            HostRequest::SetMenu(Box::new(HostSetMenuRequest {
                labels: english_menu_labels(),
            })),
        )?;
        Ok(())
    })
    .expect("host_set_menu dispatch must succeed");

    let mut emitted_about = Vec::<HostEvent>::new();
    let flushed = flush_deferred_about_with(&host, &window_state, |event| -> Result<(), ()> {
        emitted_about.push(event.clone());
        Ok(())
    })
    .expect("post-unlock deferred About flush must succeed without deadlocking");
    assert!(flushed);
    assert_eq!(emitted_about.len(), 1);
    assert!(matches!(
        emitted_about[0].payload,
        HostEventPayload::Menu(payload) if payload.action == MenuAction::About
    ));
    assert!(
        !flush_deferred_about_with(&host, &window_state, |_event| -> Result<(), ()> { Ok(()) })
            .expect("second flush must be a no-op")
    );

    // Same-thread close request, approved reply, pending_close_id cleared before shutdown.
    window_state.set_work_flags(true, true);
    let close_id = match window_state.request_close(CloseReason::Quit) {
        CloseAction::Ask { id, reason } => {
            assert_eq!(reason, CloseReason::Quit);
            id
        }
        other => panic!("expected Ask after renderer ready, got {other:?}"),
    };
    assert!(deliver_close_request_with(
        &host,
        &window_state,
        close_id,
        CloseReason::Quit,
        |_event| -> Result<(), ()> { Ok(()) },
    ));

    host.with_state(|state| {
        let _ = state.dispatch(
            &main_frame(),
            HostRequest::CloseReply(HostCloseReplyRequest {
                id: close_id,
                allow: true,
            }),
        )?;
        Ok(())
    })
    .expect("approved host_close_reply must succeed");

    // HostState cleared pending_close_id and released its lock before shutdown starts.
    assert_eq!(
        host.with_state(|state| Ok(state.pending_close_id()))
            .expect("host state must not be locked or poisoned"),
        None
    );
    assert_eq!(window_state.begin_cleanup(), Some(CloseReason::Quit));
    assert_eq!(window_state.begin_cleanup(), None);
    assert_eq!(
        run_bounded_cleanup(Duration::from_millis(100), |_| true),
        CleanupOutcome::Completed
    );
    assert_eq!(window_state.mark_close_permitted(), Some(CloseReason::Quit));
    assert!(window_state.is_close_permitted());
}

#[test]
fn close_emit_failure_and_pre_mount_dirty_close_never_wedge_coordinator() {
    let window_state = ManagedWindowState::new(None);
    let host = ManagedHost::new(HostState::default());

    // Before renderer mounts, dirty close refuses entering Pending so nothing wedges.
    window_state.set_work_flags(true, false);
    assert_eq!(
        window_state.request_close(CloseReason::Quit),
        CloseAction::Stay
    );
    assert_eq!(window_state.pending_close(), None);

    // Clean close still proceeds before renderer mounts so failed startup can close.
    let clean_pre_mount = ManagedWindowState::new(None);
    assert_eq!(
        clean_pre_mount.request_close(CloseReason::Window),
        CloseAction::Proceed(CloseReason::Window)
    );

    // Once renderer is ready, emit failure rolls back both HostState and ShutdownCoordinator.
    assert!(!window_state.mark_renderer_ready());
    let first_id = match window_state.request_close(CloseReason::Window) {
        CloseAction::Ask { id, reason } => {
            assert_eq!(reason, CloseReason::Window);
            id
        }
        other => panic!("expected Ask, got {other:?}"),
    };
    let emitted = deliver_close_request_with(
        &host,
        &window_state,
        first_id,
        CloseReason::Window,
        |_event| -> Result<(), &'static str> { Err("simulated_emit_failure") },
    );
    assert!(!emitted);
    assert_eq!(window_state.pending_close(), None);
    assert_eq!(
        host.with_state(|state| Ok(state.pending_close_id()))
            .expect("host state readable"),
        None
    );
    assert!(
        host.with_state(|state| Ok(state.diagnostics()))
            .expect("diagnostics readable")
            .iter()
            .any(|entry| entry.event == "event_emit_failed")
    );

    // A subsequent close request succeeds cleanly because nothing stayed wedged.
    let retry_id = match window_state.request_close(CloseReason::Quit) {
        CloseAction::Ask { id, reason } => {
            assert_eq!(reason, CloseReason::Quit);
            id
        }
        other => panic!("expected fresh Ask after emit rollback, got {other:?}"),
    };
    assert!(retry_id > first_id);
    assert!(deliver_close_request_with(
        &host,
        &window_state,
        retry_id,
        CloseReason::Quit,
        |_event| -> Result<(), ()> { Ok(()) },
    ));
    assert_eq!(
        window_state.pending_close().map(|pending| pending.id),
        Some(retry_id)
    );
    assert_eq!(
        host.with_state(|state| Ok(state.pending_close_id()))
            .expect("host state readable"),
        Some(retry_id)
    );
}

#[test]
fn restart_and_update_use_request_restart_for_single_instance_cleanup() {
    assert_eq!(
        exit_mode_for_reason(CloseReason::Window),
        CloseExitMode::DestroyMainWindow
    );
    assert_eq!(
        exit_mode_for_reason(CloseReason::Quit),
        CloseExitMode::ExitApp
    );
    assert_eq!(
        exit_mode_for_reason(CloseReason::Restart),
        CloseExitMode::RequestRestart
    );
    assert_eq!(
        exit_mode_for_reason(CloseReason::Update),
        CloseExitMode::RequestRestart
    );

    let runtime_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/window/runtime.rs");
    let runtime_source = fs::read_to_string(&runtime_path).expect("runtime.rs must exist");
    assert!(runtime_source.contains("app.request_restart()"));
    assert!(
        !runtime_source.contains("app.restart()"),
        "runtime.rs must call app.request_restart() so RunEvent::Exit cleans single-instance state"
    );
}

#[test]
fn debounced_geometry_writer_coalesces_skips_maximized_and_handles_windows_mixed_dpi() {
    assert!(should_capture_window_geometry(false, false, false));
    assert!(!should_capture_window_geometry(true, false, false));
    assert!(!should_capture_window_geometry(false, true, false));
    assert!(!should_capture_window_geometry(false, false, true));

    let temp = TempDir::new().expect("tempdir must create");
    let path = temp.path().join(APP_IDENTIFIER).join(GEOMETRY_FILENAME);
    let writer = DebouncedGeometryWriter::new(path.clone(), Duration::from_secs(30));
    writer.record(Rect::new(10.0, 20.0, 1000.0, 700.0));
    writer.record(Rect::new(50.0, 60.0, 1200.0, 780.0));
    let final_rect = Rect::new(120.0, 80.0, 1280.0, 800.0);
    writer.record(final_rect);
    // Debounce has not expired yet, so flush writes the single coalesced final rect.
    writer.flush();
    assert_eq!(load_saved_geometry(&path), Some(final_rect));
    drop(writer);

    // Windows mixed-DPI virtual desktop: 200% 4K primary beside 100% 1080p secondary.
    let win_primary =
        rect_from_virtual_desktop_physical(0, 0, 3840, 2160).expect("valid win primary");
    let win_secondary =
        rect_from_virtual_desktop_physical(3840, 0, 1920, 1080).expect("valid win secondary");
    let win_default = scaled_default_bounds(&[win_primary, win_secondary], 2.0);
    assert!(win_primary.contains_rect(win_default));
    assert_approx_eq(win_default.width, 2560.0);
    assert_approx_eq(win_default.height, 1600.0);

    let on_win_secondary = Rect::new(3940.0, 100.0, 1280.0, 800.0);
    let restored = restore_bounds(on_win_secondary, &[win_primary, win_secondary]);
    assert_eq!(restored, on_win_secondary);
    assert!(win_secondary.contains_rect(restored));

    // Verify restore_window_geometry sets position before size on both platforms.
    let bounds_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/window/bounds.rs");
    let bounds_source = fs::read_to_string(&bounds_path).expect("bounds.rs must exist");
    let fn_start = bounds_source
        .find("pub fn restore_window_geometry")
        .expect("restore_window_geometry must exist");
    let fn_body = &bounds_source[fn_start..];
    let first_pos = fn_body
        .find("window.set_position(")
        .expect("set_position call must exist");
    let first_size = fn_body
        .find("window.set_size(")
        .expect("set_size call must exist");
    assert!(
        first_pos < first_size,
        "restore_window_geometry must call set_position before set_size"
    );
}

struct ActionRequiredPartLauncher {
    failing_part: Part,
}

impl PartLauncher for ActionRequiredPartLauncher {
    fn launch(&self, part: Part) -> PartTransition {
        if part == self.failing_part {
            PartTransition::failed(HostError::simple(HostErrorCode::InternalError, false))
        } else {
            PartTransition::from_state(PartState::Ready)
        }
    }
}

#[test]
fn action_required_launch_failure_refuses_retry_and_keeps_other_parts_ready() {
    let policy = TrustedOriginPolicy::for_runtime(None, false, true);
    let expected_error = HostError::simple(HostErrorCode::InternalError, false);
    for failing_part in [Part::Session, Part::Database, Part::Query] {
        let launcher = Arc::new(ActionRequiredPartLauncher { failing_part });
        let mut host = build_host_state(launcher, policy.clone());
        let initial = host.snapshot();
        assert_eq!(
            initial.part_errors.get(&failing_part),
            Some(&expected_error)
        );
        assert_eq!(initial.part_errors.len(), 1);

        let err = host
            .dispatch(
                &main_frame(),
                HostRequest::Retry(HostRetryRequest { part: failing_part }),
            )
            .expect_err("ActionRequiredFailure must reject host_retry");
        assert_eq!(err.code, HostErrorCode::PartNotRetryable);
        assert_eq!(
            err.details.get("is_failed"),
            Some(&HostErrorDetail::Boolean(true))
        );

        let _ = host
            .enqueue_menu_action(MenuAction::About)
            .expect("unrelated event must enqueue");
        let resnapshot = match host
            .dispatch(&main_frame(), HostRequest::Snapshot)
            .expect("resnapshot must succeed")
        {
            HostResponse::Snapshot(snapshot) => snapshot,
            HostResponse::Ack => panic!("expected Snapshot response"),
        };
        assert_eq!(
            resnapshot.part_errors.get(&failing_part),
            Some(&expected_error)
        );
        for part in [Part::Session, Part::Database, Part::Query] {
            let state = resnapshot.parts.state_of(part);
            if part == failing_part {
                assert_eq!(state, PartState::Failed);
            } else {
                assert_eq!(state, PartState::Ready);
            }
        }
    }
}

#[test]
fn windows_framed_bounds_fit_work_area_and_stay_stable_on_repeat_restore() {
    // Saved 1280x800 content on a 1366x720 work area with Win32 frame + menu bar (16x59).
    let laptop_area = Rect::new(0.0, 0.0, 1366.0, 720.0);
    let saved = Rect::new(0.0, 0.0, 1280.0, 800.0);
    let restored_laptop = restore_framed_bounds(saved, &[laptop_area], 16.0, 59.0);
    assert!(restored_laptop.height + 59.0 <= laptop_area.height);
    assert!(laptop_area.contains_rect(outer_bounds_from_content(restored_laptop, 16.0, 59.0)));

    // 1280x720 work area: default launch, disconnected monitor restore, and repeat-restore stability.
    let hd_area = Rect::new(0.0, 0.0, 1280.0, 720.0);
    let default_hd = scaled_default_framed_bounds(&[hd_area], 1.0, 16.0, 59.0);
    assert!(hd_area.contains_rect(outer_bounds_from_content(default_hd, 16.0, 59.0)));
    assert_eq!(
        restore_framed_bounds(default_hd, &[hd_area], 16.0, 59.0),
        default_hd
    );

    let removed_monitor_saved = Rect::new(3000.0, 50.0, 1280.0, 800.0);
    let recovered = restore_framed_bounds(removed_monitor_saved, &[hd_area], 16.0, 59.0);
    assert!(hd_area.contains_rect(outer_bounds_from_content(recovered, 16.0, 59.0)));
    assert_eq!(
        restore_framed_bounds(recovered, &[hd_area], 16.0, 59.0),
        recovered
    );

    // Mixed-DPI secondary monitor with larger frame (24x89).
    let primary_area = Rect::new(0.0, 0.0, 1920.0, 1040.0);
    let secondary_area = Rect::new(1920.0, 0.0, 1920.0, 1040.0);
    let on_secondary = Rect::new(1940.0, 40.0, 1920.0, 1040.0);
    let restored_secondary =
        restore_framed_bounds(on_secondary, &[primary_area, secondary_area], 24.0, 89.0);
    assert!(secondary_area.contains_rect(outer_bounds_from_content(
        restored_secondary,
        24.0,
        89.0
    )));
    assert_eq!(
        restore_framed_bounds(
            restored_secondary,
            &[primary_area, secondary_area],
            24.0,
            89.0
        ),
        restored_secondary
    );

    // Non-finite and negative frame extents sanitize to zero.
    assert_eq!(content_area_within(hd_area, -10.0, f64::NAN), hd_area);
    assert_eq!(
        outer_bounds_from_content(hd_area, f64::INFINITY, -5.0),
        hd_area
    );
}

#[test]
fn setup_installs_non_fatal_menu_before_window_restore_and_exit_flushes_geometry() {
    let lib_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/lib.rs");
    let lib_source = fs::read_to_string(&lib_path).expect("lib.rs must exist");
    let set_menu_pos = lib_source
        .find("set_menu(")
        .expect("lib.rs must attach the bootstrap menu");
    let restore_pos = lib_source
        .find("window::restore_main_window(")
        .expect("lib.rs must restore the main window");
    assert!(
        set_menu_pos < restore_pos,
        "lib.rs must install the bootstrap menu before restore_main_window"
    );

    for line in lib_source.lines() {
        if line.contains("build_tauri_menu(") || line.contains("set_menu(") {
            assert!(
                !line.contains('?'),
                "bootstrap menu setup must be non-fatal: {line}"
            );
        }
    }

    assert_eq!(lib_source.matches("tauri::Builder::default()").count(), 1);
    let single_instance_pos = lib_source
        .find("tauri_plugin_single_instance::init")
        .expect("single-instance plugin must be registered");
    let first_plugin_pos = lib_source
        .find(".plugin(")
        .expect("at least one plugin must be registered");
    assert!(
        first_plugin_pos < single_instance_pos
            && !lib_source[first_plugin_pos..single_instance_pos].contains(").plugin("),
        "single-instance plugin must remain first"
    );

    assert!(
        lib_source.contains(".on_page_load(window::handle_page_load)"),
        "lib.rs must register window::handle_page_load on the Tauri builder"
    );

    let runtime_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/window/runtime.rs");
    let runtime_source = fs::read_to_string(&runtime_path).expect("runtime.rs must exist");
    let handler_start = runtime_source
        .find("pub fn handle_run_event")
        .expect("handle_run_event must exist");
    let handler = &runtime_source[handler_start..];
    let exit_arm_start = handler
        .find("RunEvent::Exit =>")
        .expect("handle_run_event must handle RunEvent::Exit");
    let after_exit_arm = &handler[exit_arm_start + "RunEvent::Exit =>".len()..];
    let exit_arm_end = after_exit_arm
        .find("RunEvent::")
        .or_else(|| after_exit_arm.find("_ =>"))
        .unwrap_or(after_exit_arm.len());
    let exit_arm = &after_exit_arm[..exit_arm_end];
    assert!(
        exit_arm.contains("flush_geometry()"),
        "RunEvent::Exit arm must flush pending window geometry"
    );

    let page_load_start = runtime_source
        .find("pub fn handle_page_load")
        .expect("handle_page_load must exist");
    let after_page_load = &runtime_source[page_load_start..];
    let page_load_end = after_page_load
        .find("\npub fn ")
        .or_else(|| after_page_load.find("\nfn "))
        .unwrap_or(after_page_load.len());
    let page_load_body = &after_page_load[..page_load_end];
    assert!(
        page_load_body.contains("MAIN_WEBVIEW_LABEL")
            && page_load_body.contains("MAIN_WINDOW_LABEL")
            && page_load_body.contains("PageLoadEvent::Started")
            && page_load_body.contains("handle_main_document_load_start("),
        "handle_page_load must guard main webview/window PageLoadEvent::Started and reset replay state"
    );

    let temp = TempDir::new().expect("tempdir must create");
    let path = temp.path().join(APP_IDENTIFIER).join(GEOMETRY_FILENAME);
    let state = ManagedWindowState::with_debounce(Some(path.clone()), Duration::from_secs(30));
    let rect = Rect::new(140.0, 90.0, 1240.0, 760.0);
    state.record_geometry(rect);
    state.flush_geometry();
    assert_eq!(load_saved_geometry(&path), Some(rect));
}

fn make_host_wired_to_window_state(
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

fn assert_single_close_event(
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

fn assert_commands_readiness_decoupled_from_menu() {
    let commands_path = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/host/commands.rs");
    let commands_source = fs::read_to_string(&commands_path).expect("commands.rs must exist");
    let snapshot_start = commands_source
        .find("pub fn host_snapshot(")
        .expect("host_snapshot command must exist");
    let retry_start = commands_source
        .find("pub fn host_retry(")
        .expect("host_retry command must exist");
    let snapshot_body = &commands_source[snapshot_start..retry_start];
    assert!(
        snapshot_body.contains("finish_renderer_snapshot("),
        "host_snapshot must call finish_renderer_snapshot after releasing ManagedHost"
    );

    let set_menu_start = commands_source
        .find("pub fn host_set_menu(")
        .expect("host_set_menu command must exist");
    let close_reply_start = commands_source
        .find("pub fn host_close_reply(")
        .expect("host_close_reply command must exist");
    let set_menu_body = &commands_source[set_menu_start..close_reply_start];
    assert!(
        !set_menu_body.contains("finish_menu_sync")
            && !set_menu_body.contains("finish_renderer_snapshot"),
        "host_set_menu must not call finish_menu_sync or finish_renderer_snapshot"
    );
}

fn reply_stay_and_assert_cleared(host: &ManagedHost, window_state: &ManagedWindowState, id: u64) {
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

fn deliver_and_collect_close_events(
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

fn reemit_and_collect_close_events(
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

fn assert_pending_close(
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

fn assert_reemit_suppressed(
    host: &ManagedHost,
    window_state: &ManagedWindowState,
    snapshot_seq: u64,
) {
    let (did_reemit, events) = reemit_and_collect_close_events(host, window_state, snapshot_seq);
    assert!(!did_reemit);
    assert!(events.is_empty());
}

#[test]
fn lost_close_prompt_recovers_on_repeated_request_and_post_snapshot_without_livelock() {
    let window_state = Arc::new(ManagedWindowState::new(None));
    let host = make_host_wired_to_window_state(&window_state, false);
    assert!(!window_state.mark_renderer_ready());
    window_state.set_work_flags(true, false);

    let id1 = match window_state.request_close(CloseReason::Quit) {
        CloseAction::Ask { id, reason } => {
            assert_eq!(reason, CloseReason::Quit);
            id
        }
        other => panic!("expected Ask for dirty quit, got {other:?}"),
    };
    let (initial_delivered, _) =
        deliver_and_collect_close_events(&host, &window_state, id1, CloseReason::Quit);
    assert!(initial_delivered);

    // Simulate a later About event at seq 2, then a snapshot at seq 2.
    let about_event = host
        .with_state(|state| {
            let event = state.enqueue_menu_action(MenuAction::About)?;
            let _ = state.drain_events();
            Ok(event)
        })
        .expect("About event must enqueue");
    assert_eq!(about_event.seq, 2);
    let snap = match host
        .with_state(|state| state.dispatch(&main_frame(), HostRequest::Snapshot))
        .expect("snapshot must succeed")
    {
        HostResponse::Snapshot(snapshot) => snapshot,
        HostResponse::Ack => panic!("expected Snapshot response"),
    };
    assert_eq!(snap.seq, 2);

    // Post-snapshot re-emission emits close(id1) at seq 3; immediate seq 3 check does not re-emit.
    let (did_reemit, reemitted) = reemit_and_collect_close_events(&host, &window_state, snap.seq);
    assert!(did_reemit);
    assert_single_close_event(&reemitted, 3, id1, CloseReason::Quit);
    assert_reemit_suppressed(&host, &window_state, 3);

    // A fresh main document load clears only the replay guard, preserving pending close and work flags.
    handle_main_document_load_start(&host);
    assert_pending_close(&host, &window_state, id1, CloseReason::Quit);
    let (did_reload_reemit, reload_reemitted) =
        reemit_and_collect_close_events(&host, &window_state, 3);
    assert!(did_reload_reemit);
    assert_single_close_event(&reload_reemitted, 4, id1, CloseReason::Quit);

    // An immediate same-document follow-up at seq 4 remains suppressed.
    assert_reemit_suppressed(&host, &window_state, 4);

    // Repeated Quit re-asks with id1 at seq 5; a failing re-emit preserves pending state.
    assert_eq!(
        window_state.request_close(CloseReason::Quit),
        CloseAction::Ask {
            id: id1,
            reason: CloseReason::Quit,
        }
    );
    let (repeated_ok, repeated) =
        deliver_and_collect_close_events(&host, &window_state, id1, CloseReason::Quit);
    assert!(repeated_ok);
    assert_single_close_event(&repeated, 5, id1, CloseReason::Quit);

    assert!(!deliver_close_request_with(
        &host,
        &window_state,
        id1,
        CloseReason::Quit,
        |_event| -> Result<(), &'static str> { Err("simulated_reemit_failure") },
    ));
    assert_pending_close(&host, &window_state, id1, CloseReason::Quit);

    // Stay clears both coordinator and host; stale delivery or reload cannot resurrect pending_close_id.
    reply_stay_and_assert_cleared(&host, &window_state, id1);
    handle_main_document_load_start(&host);
    assert_reemit_suppressed(&host, &window_state, 5);
    let (stale_ok, stale_events) =
        deliver_and_collect_close_events(&host, &window_state, id1, CloseReason::Quit);
    assert!(!stale_ok);
    assert!(stale_events.is_empty());
    assert_eq!(
        host.with_state(|state| Ok(state.pending_close_id()))
            .expect("host state readable"),
        None
    );

    let id2 = match window_state.request_close(CloseReason::Quit) {
        CloseAction::Ask { id, reason } => {
            assert_eq!(reason, CloseReason::Quit);
            id
        }
        other => panic!("expected fresh Ask after Stay, got {other:?}"),
    };
    assert!(id2 > id1);
}

#[test]
fn failed_menu_sync_does_not_block_about_or_guarded_close() {
    let window_state = Arc::new(ManagedWindowState::new(None));
    let host = make_host_wired_to_window_state(&window_state, true);

    assert!(!window_state.record_about_trigger());
    let menu_err = host
        .with_state(|state| {
            state.dispatch(
                &main_frame(),
                HostRequest::SetMenu(Box::new(HostSetMenuRequest {
                    labels: english_menu_labels(),
                })),
            )
        })
        .expect_err("failing menu handler must reject host_set_menu");
    assert_eq!(menu_err.code, HostErrorCode::InternalError);

    let snapshot = match host
        .with_state(|state| state.dispatch(&main_frame(), HostRequest::Snapshot))
        .expect("authorized host_snapshot must succeed")
    {
        HostResponse::Snapshot(snap) => snap,
        HostResponse::Ack => panic!("expected Snapshot response"),
    };
    let mut emitted_about = Vec::<HostEvent>::new();
    let flushed = flush_deferred_about_with(&host, &window_state, |event| -> Result<(), ()> {
        emitted_about.push(event.clone());
        Ok(())
    })
    .expect("post-snapshot deferred About flush must succeed");
    assert!(flushed);
    assert_eq!(emitted_about.len(), 1);
    assert!(matches!(
        emitted_about[0].payload,
        HostEventPayload::Menu(payload) if payload.action == MenuAction::About
    ));
    assert!(
        !reemit_pending_close_after_snapshot_with(
            &host,
            &window_state,
            snapshot.seq,
            |_event| -> Result<(), ()> { Ok(()) },
        )
        .expect("post-snapshot close check with no pending close must be a no-op")
    );

    window_state.set_work_flags(true, false);
    let close_id = match window_state.request_close(CloseReason::Quit) {
        CloseAction::Ask { id, reason } => {
            assert_eq!(reason, CloseReason::Quit);
            id
        }
        other => panic!("expected Ask after snapshot readiness, got {other:?}"),
    };
    assert!(deliver_close_request_with(
        &host,
        &window_state,
        close_id,
        CloseReason::Quit,
        |_event| -> Result<(), ()> { Ok(()) },
    ));
    reply_stay_and_assert_cleared(&host, &window_state, close_id);
    let next_id = match window_state.request_close(CloseReason::Quit) {
        CloseAction::Ask { id, .. } => id,
        other => panic!("dirty flag must persist after Stay, got {other:?}"),
    };
    assert!(next_id > close_id);

    assert_commands_readiness_decoupled_from_menu();
}

struct CustomTransitionPartLauncher {
    database_error: HostError,
}

impl PartLauncher for CustomTransitionPartLauncher {
    fn launch(&self, part: Part) -> PartTransition {
        match part {
            Part::Session => PartTransition::from_state(PartState::Ready),
            Part::Database => PartTransition::failed(self.database_error.clone()),
            Part::Query => PartTransition::from_state(PartState::Starting),
        }
    }
}

#[test]
fn part_launcher_preserves_custom_error_code_details_and_starting_state() {
    let custom_error = HostError {
        code: HostErrorCode::PayloadTooLarge,
        retryable: false,
        details: BTreeMap::from([("bytes".to_owned(), HostErrorDetail::Integer(4096))]),
    };
    let launcher = Arc::new(CustomTransitionPartLauncher {
        database_error: custom_error.clone(),
    });
    let policy = TrustedOriginPolicy::for_runtime(None, false, true);
    let host = build_host_state(launcher, policy);
    let snapshot = host.snapshot();

    assert_eq!(snapshot.parts.session, PartState::Ready);
    assert_eq!(snapshot.parts.database, PartState::Failed);
    assert_eq!(snapshot.parts.query, PartState::Starting);
    assert_eq!(
        snapshot.part_errors.get(&Part::Database),
        Some(&custom_error)
    );
    assert_eq!(snapshot.part_errors.len(), 1);
}
