#![forbid(unsafe_code)]

pub mod spike;

/// Runs the Avandar desktop application with its Tauri configuration.
///
/// # Errors
///
/// Returns an error when Tauri cannot initialize or run the application.
pub fn run() -> tauri::Result<()> {
    tauri::Builder::default().run(tauri::generate_context!())
}
