fn main() {
    let app_manifest = tauri_build::AppManifest::new().commands(&[
        "host_snapshot",
        "host_retry",
        "host_set_menu",
        "host_close_reply",
    ]);
    let attributes = tauri_build::Attributes::new().app_manifest(app_manifest);
    tauri_build::try_build(attributes).expect("tauri build script must succeed");
}
