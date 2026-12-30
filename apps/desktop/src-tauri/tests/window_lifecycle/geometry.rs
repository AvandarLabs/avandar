//! Window bounds restoration, DPI clamping, and debounced persistence tests.

use std::fs;
use std::path::PathBuf;
use std::time::Duration;

use avandar_desktop::window::{
    APP_IDENTIFIER, DEFAULT_WINDOW_HEIGHT, DEFAULT_WINDOW_WIDTH, DebouncedGeometryWriter,
    GEOMETRY_FILENAME, Rect, content_area_within, default_bounds, load_saved_geometry,
    outer_bounds_from_content, rect_from_physical, rect_from_virtual_desktop_physical,
    restore_bounds, restore_framed_bounds, save_geometry, scaled_default_bounds,
    scaled_default_framed_bounds, should_capture_window_geometry,
};
use tempfile::TempDir;

use super::support::{assert_approx_eq, primary, secondary_right};

#[test]
fn restore_bounds_clamps_defaults_disconnected_displays_and_rejects_invalid_dpi() {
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
fn debounced_geometry_writer_coalesces_skips_maximized_and_scales_mixed_dpi_bounds() {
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
