#![forbid(unsafe_code)]

mod backoff;
pub mod files;
pub mod host;
pub mod profile;
pub mod session;
pub mod settings;
pub mod signals;
pub mod spike;
pub mod window;

use std::sync::Arc;

use tauri::{Emitter, EventTarget, Manager};

fn setup_app(app: &tauri::App) {
    signals::app_signals().record_now(signals::SignalKind::Start);
    app.manage(profile::ProfileRoot::from_app(app.handle()));
    let app_name = app.config().product_name.as_deref().unwrap_or("Avandar");
    let initial_labels = window::default_bootstrap_menu_labels(app_name);
    if let Ok(initial_menu) = window::build_tauri_menu(app.handle(), &initial_labels) {
        let _ = app.set_menu(initial_menu);
    }

    let geometry_path = app
        .path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join(window::GEOMETRY_FILENAME));
    window::restore_main_window(app.handle(), geometry_path.as_deref());
    let window_state = window::ManagedWindowState::new(geometry_path);
    app.manage(window_state);
    app.manage(signals::SystemSignals::start());
    manage_host(app);
}

/// Builds the host with its session launcher and window handlers, and hands it
/// to Tauri.
fn manage_host(app: &tauri::App) {
    let policy = host::policy_from_config(app.config());
    let mut host_state =
        window::build_host_state(Arc::new(session::launcher(app.handle())), policy);

    // The launcher made the session available to the commands.
    let session = app.state::<session::Session>().inner().clone();
    let shown_session = session.clone();
    host_state.set_session_source(move || shown_session.state());

    let menu_app_handle = app.handle().clone();
    host_state.set_menu_handler(move |labels| window::apply_menu_labels(&menu_app_handle, labels));

    let close_app_handle = app.handle().clone();
    host_state.set_close_reply_handler(move |id, allow| {
        window::apply_close_reply(&close_app_handle, id, allow)
    });

    let event_app = app.handle().clone();
    let host = host::ManagedHost::with_event_sink(host_state, move |event| {
        event_app
            .emit_to(
                EventTarget::webview(host::MAIN_WEBVIEW_LABEL),
                host::HOST_EVENT_CHANNEL,
                event,
            )
            .map_err(|_| host::HostError::internal())
    });
    host.follow_session(&session);
    app.manage(host);
}

/// Runs the Avandar desktop application with its Tauri configuration.
///
/// # Errors
///
/// Returns an error when Tauri cannot initialize or build the application.
pub fn run() -> tauri::Result<()> {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            window::focus_main_window(app);
        }))
        .plugin(host::guard_plugin())
        .setup(|app| {
            setup_app(app);
            Ok(())
        })
        .on_menu_event(|app, event| {
            window::handle_menu_event(app, event.id().as_ref());
        })
        .on_window_event(window::handle_window_event)
        .on_page_load(window::handle_page_load)
        .invoke_handler(tauri::generate_handler![
            host::commands::host_snapshot,
            host::commands::host_retry,
            host::commands::host_set_menu,
            host::commands::host_close_reply,
            session::commands::session_snapshot,
            session::commands::session_sign_out,
        ])
        .build(tauri::generate_context!())?;

    #[cfg(target_os = "macos")]
    let _wake_monitor = signals::attach_wake_monitor();
    app.run(|app_handle, event| {
        window::handle_run_event(app_handle, &event);
    });
    Ok(())
}
