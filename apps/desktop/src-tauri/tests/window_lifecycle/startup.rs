//! Part launcher recovery, single-instance focus, and bootstrap setup tests.

use std::collections::BTreeMap;
use std::fs;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use avandar_desktop::host::{
    HostError, HostErrorCode, HostErrorDetail, HostParts, HostRequest, HostResponse,
    HostRetryRequest, MenuAction, Part, PartState, PartTransition, TrustedOriginPolicy,
};
use avandar_desktop::window::{
    APP_IDENTIFIER, FocusableWindow, GEOMETRY_FILENAME, ManagedWindowState, PartLauncher, Rect,
    bootstrap_host_parts, build_host_state, load_saved_geometry, restore_and_focus_window,
};
use tempfile::TempDir;

use super::support::main_frame;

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
        let host = settled_host(Arc::clone(&temporary_double), policy.clone());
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
        let action_host = settled_host(escalating_double, policy);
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
        let host = settled_host(launcher, policy.clone());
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

    let temp = TempDir::new().expect("tempdir must create");
    let path = temp.path().join(APP_IDENTIFIER).join(GEOMETRY_FILENAME);
    let state = ManagedWindowState::with_debounce(Some(path.clone()), Duration::from_secs(30));
    let rect = Rect::new(140.0, 90.0, 1240.0, 760.0);
    state.record_geometry(rect);
    state.flush_geometry();
    assert_eq!(load_saved_geometry(&path), Some(rect));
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
    let host = settled_host(launcher, policy);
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

fn handler_body<'a>(source: &'a str, name: &str) -> &'a str {
    let start = source.find(name).expect("handler exists");
    let body = &source[start..];
    let open = body.find('{').expect("handler body");
    let mut depth = 0;
    for (index, byte) in body[open..].bytes().enumerate() {
        match byte {
            b'{' => depth += 1,
            b'}' => depth -= 1,
            _ => {}
        }
        if depth == 0 {
            return &body[open..=open + index];
        }
    }
    panic!("balanced handler body");
}

#[test]
fn exit_arm_flushes_geometry_without_an_exit_request() {
    let source = fs::read_to_string(
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/window/runtime/handlers.rs"),
    )
    .expect("handlers");
    let body = handler_body(&source, "pub fn handle_run_event");
    let arm = handler_body(body, "RunEvent::Exit =>");
    let wired = |text: &str| text.contains("window_state.flush_geometry();");
    assert!(wired(arm));
    assert!(
        !wired(&arm.replace("window_state.flush_geometry();", "")),
        "isolated missing-flush mutation must fail"
    );
}

#[test]
fn page_load_reset_requires_main_webview_window_and_started_event() {
    let source = fs::read_to_string(
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/window/runtime/handlers.rs"),
    )
    .expect("handlers");
    let body = handler_body(&source, "pub fn handle_page_load");
    let wired = |text: &str| {
        let Some(call) = text.find("handle_main_document_load_start(") else {
            return false;
        };
        let guard = &text[..call];
        guard.contains("webview.label() != MAIN_WEBVIEW_LABEL")
            && guard.contains("webview.window().label() != MAIN_WINDOW_LABEL")
            && guard.contains("!matches!(payload.event(), PageLoadEvent::Started)")
            && guard.contains("return;")
    };
    assert!(wired(body));
    for removed in [
        "webview.label() != MAIN_WEBVIEW_LABEL",
        "webview.window().label() != MAIN_WINDOW_LABEL",
        "!matches!(payload.event(), PageLoadEvent::Started)",
        "handle_main_document_load_start(",
    ] {
        assert!(
            !wired(&body.replace(removed, "")),
            "isolated missing-guard mutation must fail"
        );
    }
}

struct SettledHost(avandar_desktop::host::ManagedHost);

fn settled_host<L: PartLauncher>(launcher: Arc<L>, policy: TrustedOriginPolicy) -> SettledHost {
    let host = SettledHost(avandar_desktop::host::ManagedHost::new(build_host_state(
        launcher, policy,
    )));
    let deadline = std::time::Instant::now() + Duration::from_secs(2);
    while host.snapshot().seq < 6 {
        assert!(
            std::time::Instant::now() < deadline,
            "initial launches must complete"
        );
        std::thread::yield_now();
    }
    host
}

impl SettledHost {
    fn snapshot(&self) -> avandar_desktop::host::HostSnapshot {
        self.0
            .with_state(|state| Ok(state.snapshot()))
            .expect("snapshot")
    }

    fn dispatch(
        &self,
        caller: &avandar_desktop::host::CallerContext,
        request: HostRequest,
    ) -> Result<HostResponse, HostError> {
        let part = match &request {
            HostRequest::Retry(retry) => Some(retry.part),
            _ => None,
        };
        let result = self.0.with_state(|state| state.dispatch(caller, request));
        if result.is_ok() {
            if let Some(part) = part {
                let deadline = std::time::Instant::now() + Duration::from_secs(2);
                while self.snapshot().parts.state_of(part) == PartState::Starting {
                    assert!(std::time::Instant::now() < deadline, "retry must complete");
                    std::thread::yield_now();
                }
            }
        }
        result
    }

    fn enqueue_menu_action(
        &self,
        action: MenuAction,
    ) -> Result<avandar_desktop::host::HostEvent, HostError> {
        self.0.with_state(|state| state.enqueue_menu_action(action))
    }
}
