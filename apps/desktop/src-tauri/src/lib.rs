#![forbid(unsafe_code)]

pub mod host;
pub mod spike;

use tauri::Manager;

/// Runs the Avandar desktop application with its Tauri configuration.
///
/// # Errors
///
/// Returns an error when Tauri cannot initialize or run the application.
pub fn run() -> tauri::Result<()> {
    tauri::Builder::default()
        .plugin(host::guard_plugin())
        .setup(|app| {
            let policy = host::policy_from_config(app.config());
            let managed =
                host::ManagedHost::new(host::HostState::new(host::HostParts::default(), policy));
            app.manage(managed);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            host::commands::host_snapshot,
            host::commands::host_retry,
            host::commands::host_set_menu,
            host::commands::host_close_reply,
        ])
        .run(tauri::generate_context!())
}
