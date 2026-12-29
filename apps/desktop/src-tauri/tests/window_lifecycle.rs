use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Condvar, Mutex};
use std::time::{Duration, Instant};

use avandar_desktop::host::{
    CallerContext, CloseReason, HostCloseReplyRequest, HostErrorCode, HostEventPayload, HostParts,
    HostRequest, HostRetryRequest, HostState, MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL, MenuAction,
    MenuLabels, Part, PartState, TrustedOriginPolicy,
};
use avandar_desktop::window::{
    APP_IDENTIFIER, AboutDeliveryState, CleanupOutcome, CloseAction, DEFAULT_WINDOW_HEIGHT,
    DEFAULT_WINDOW_WIDTH, EditAction, FocusableWindow, GEOMETRY_FILENAME, MenuDispatch, MenuItemId,
    MenuPlatform, PartLaunchOutcome, PartLauncher, Rect, ShutdownCoordinator, WindowAction,
    WindowWorkState, bootstrap_host_parts, build_host_state, build_menu_spec,
    default_bootstrap_menu_labels, default_bounds, dispatch_menu_id, dispatch_menu_item,
    geometry_file_path, load_saved_geometry, rect_from_physical, restore_and_focus_window,
    restore_bounds, run_bounded_cleanup, save_geometry,
};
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
    let temp = TempDir::new().expect("tempdir must create");
    let path = geometry_file_path(temp.path(), APP_IDENTIFIER);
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
        let first_permit = clean.run_cleanup_and_permit(Duration::from_millis(200), move |_| {
            cleanup_calls_clone.fetch_add(1, Ordering::SeqCst);
            true
        });
        assert_eq!(first_permit, Some((reason, CleanupOutcome::Completed)));
        assert!(clean.is_close_permitted());
        assert_eq!(
            clean.run_cleanup_and_permit(Duration::from_millis(200), |_| true),
            None
        );
        assert_eq!(cleanup_calls.load(Ordering::SeqCst), 1);

        // Dirty or importing asks once; double quit keeps the single in-flight confirmation.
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
            CloseAction::Stay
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
    let permit = coordinator.run_cleanup_and_permit(Duration::from_millis(40), move |cancelled| {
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

    assert_eq!(permit, Some((CloseReason::Quit, CleanupOutcome::TimedOut)));
    assert!(
        elapsed < Duration::from_secs(1),
        "unresponsive cleanup must time out promptly, took {elapsed:?}"
    );
    assert!(coordinator.is_close_permitted());
    assert_eq!(
        coordinator.run_cleanup_and_permit(Duration::from_millis(40), |_| true),
        None
    );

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
    retry_results: Mutex<Vec<PartLaunchOutcome>>,
}

impl InjectedPartLauncher {
    const fn new(failing_part: Part, retry_results: Vec<PartLaunchOutcome>) -> Self {
        Self {
            failing_part,
            retry_results: Mutex::new(retry_results),
        }
    }
}

impl PartLauncher for InjectedPartLauncher {
    fn launch(&self, part: Part) -> PartLaunchOutcome {
        if part == self.failing_part {
            PartLaunchOutcome::RetryableFailure
        } else {
            PartLaunchOutcome::Ready
        }
    }

    fn retry(&self, part: Part) -> PartLaunchOutcome {
        if part != self.failing_part {
            return PartLaunchOutcome::Ready;
        }
        let mut queue = self
            .retry_results
            .lock()
            .expect("retry queue lock must succeed");
        if queue.is_empty() {
            PartLaunchOutcome::Ready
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
            vec![PartLaunchOutcome::Ready],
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

        // Action-required failure stays failed until prerequisite clears, then recovers.
        let persistent_double = Arc::new(InjectedPartLauncher::new(
            failing_part,
            vec![
                PartLaunchOutcome::ActionRequiredFailure,
                PartLaunchOutcome::Ready,
            ],
        ));
        let mut action_host = build_host_state(persistent_double, policy);
        action_host
            .dispatch(
                &main_frame(),
                HostRequest::Retry(HostRetryRequest { part: failing_part }),
            )
            .expect("first retry still returns ack with updated failed state");
        assert_eq!(action_host.snapshot().parts, expected_initial);

        action_host
            .dispatch(
                &main_frame(),
                HostRequest::Retry(HostRetryRequest { part: failing_part }),
            )
            .expect("second retry after user action must recover");
        assert_eq!(
            action_host.snapshot().parts,
            HostParts {
                session: PartState::Ready,
                database: PartState::Ready,
                query: PartState::Ready,
            }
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
