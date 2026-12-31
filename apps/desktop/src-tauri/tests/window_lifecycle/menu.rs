//! Native menu specification, dispatch, About delivery, and menu-sync decoupling tests.

use std::collections::BTreeMap;
use std::sync::Arc;
use std::time::Duration;

use avandar_desktop::host::{
    CloseReason, HostCloseReplyRequest, HostErrorCode, HostEvent, HostEventPayload, HostRequest,
    HostResponse, HostSetMenuRequest, HostState, ManagedHost, MenuAction,
};
use avandar_desktop::window::{
    AboutDeliveryState, CleanupOutcome, CloseAction, EditAction, ManagedWindowState, MenuDispatch,
    MenuItemId, MenuPlatform, WindowAction, WindowWorkState, build_menu_spec,
    default_bootstrap_menu_labels, deliver_close_request_with, dispatch_menu_id,
    dispatch_menu_item, flush_deferred_about_with, reemit_pending_close_after_snapshot_with,
    run_bounded_cleanup,
};
use tauri::menu::{HELP_SUBMENU_ID, WINDOW_SUBMENU_ID};

use super::support::{
    arabic_menu_labels, english_menu_labels, main_frame, make_host_wired_to_window_state,
    reply_stay_and_assert_cleared,
};

#[test]
fn native_menu_spec_includes_all_items_platform_shortcuts_and_rtl_labels() {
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
        HostResponse::Session(_) | HostResponse::CancelLogin(_) | HostResponse::Ack => {
            panic!("expected Snapshot response")
        }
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
}

#[test]
fn renderer_readiness_is_finished_after_snapshot_lock_and_never_by_menu_sync() {
    let source = std::fs::read_to_string(
        std::path::PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("src/host/commands.rs"),
    )
    .expect("commands");
    let snapshot = source
        .split("pub fn host_snapshot(")
        .nth(1)
        .expect("snapshot handler")
        .split("#[tauri::command]")
        .next()
        .expect("snapshot body");
    let menu = source
        .split("pub fn host_set_menu(")
        .nth(1)
        .expect("menu handler")
        .split("#[tauri::command]")
        .next()
        .expect("menu body");
    let wired = |text: &str| {
        text.contains("};\n    crate::window::finish_renderer_snapshot(&app_handle, snapshot.seq);")
    };
    assert!(wired(snapshot));
    assert!(!wired(&snapshot.replace(
        "crate::window::finish_renderer_snapshot(&app_handle, snapshot.seq);",
        ""
    )));
    assert!(!menu.contains("finish_menu_sync("));
    assert!(!menu.contains("finish_renderer_snapshot("));
}
