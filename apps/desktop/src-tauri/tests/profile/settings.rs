//! Profile preferences and configured application directories.

use super::*;

#[test]
fn preferences_round_trip_locale_and_panel_sizes_and_reject_other_fields() {
    use avandar_desktop::settings::{Preferences, load_preferences, save_preferences};
    let temp = TempDir::new().expect("create fixture");
    let root = temp.path().canonicalize().expect("canonical fixture");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    let preferences = Preferences {
        locale: "fr".into(),
        panel_sizes: std::collections::BTreeMap::from([("sidebar".into(), 280)]),
    };
    save_preferences(&lease, &preferences).expect("save preferences");
    assert_eq!(
        load_preferences(&lease).expect("read preferences"),
        Some(preferences)
    );
    assert!(
        serde_json::from_str::<Preferences>(
            r#"{"locale":"fr","panel_sizes":{},"access_token":"private"}"#
        )
        .is_err()
    );
}

#[cfg(unix)]
#[test]
fn preference_load_preserves_read_only_mode() {
    use avandar_desktop::settings::{Preferences, load_preferences, save_preferences};
    use std::os::unix::fs::{MetadataExt, PermissionsExt};

    let temp = TempDir::new().expect("fixture");
    let root = temp.path().canonicalize().expect("canonical fixture");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    let preferences = Preferences {
        locale: "en".into(),
        panel_sizes: std::collections::BTreeMap::new(),
    };
    save_preferences(&lease, &preferences).expect("save preferences");
    let path = lease.root().join("preferences.json");
    fs::set_permissions(&path, fs::Permissions::from_mode(0o400)).expect("set mode");
    assert_eq!(
        load_preferences(&lease).expect("load preferences"),
        Some(preferences)
    );
    assert_eq!(
        fs::metadata(path).expect("preferences metadata").mode() & 0o777,
        0o400
    );
}

#[test]
fn storage_layout_is_isolated_by_application_project_person_and_workspace() {
    let temp = TempDir::new().expect("create fixture");
    let base = temp.path().canonicalize().expect("canonical fixture");
    let configs = application_configs();
    let production = Profile::app_root(&base, &configs[0].0);
    let development = Profile::app_root(&base, &configs[1].0);
    let test = Profile::app_root(&base, &configs[2].0);
    assert_ne!(production, development);
    assert_ne!(production, test);
    assert_ne!(development, test);
    let (project, person) = ids();
    let lease = Profile::open(&test, project, person).expect("open test profile");
    assert_eq!(
        lease.root(),
        test.join(project.to_string()).join(person.to_string())
    );
    assert_eq!(
        lease.account_path().expect("account"),
        lease.root().join("account.sqlite")
    );
    assert_eq!(
        lease.workspace_path(Uuid::from_u128(5)).expect("workspace"),
        lease
            .root()
            .join("workspaces/00000000-0000-0000-0000-000000000005/data.sqlite")
    );
    assert!(Profile::open(&test, Uuid::nil(), person).is_err());
}

fn application_configs() -> Vec<(tauri::Config, &'static str)> {
    let production: tauri::Config =
        serde_json::from_str(include_str!("../../tauri.conf.json")).expect("installed config");
    let development_overlay: serde_json::Value =
        serde_json::from_str(include_str!("../../tauri.dev.conf.json"))
            .expect("development config");
    let mut development = production.clone();
    development.identifier = development_overlay["identifier"]
        .as_str()
        .expect("development identifier")
        .into();
    let mut driver = production.clone();
    driver.identifier = format!("{}.test", production.identifier);
    let mut crash_driver = production.clone();
    crash_driver.identifier = format!("{}.test.crash", production.identifier);
    vec![
        (production, "com.avandarlabs.desktop"),
        (development, "com.avandarlabs.desktop.dev"),
        (driver, "com.avandarlabs.desktop.test"),
        (crash_driver, "com.avandarlabs.desktop.test.crash"),
    ]
}

#[test]
fn configured_app_roots_remain_distinct_without_opening_signed_out_profiles() {
    let temp = TempDir::new().expect("create fixture");
    let base = temp.path().canonicalize().expect("canonical fixture");
    let mut roots = std::collections::HashSet::new();
    for (config, identifier) in application_configs() {
        let root = Profile::app_root(&base, &config);
        let expected = base.join(identifier);
        #[cfg(target_os = "macos")]
        let expected = expected.join("profiles.noindex");
        assert_eq!(root, expected);
        assert!(
            roots.insert(root.clone()),
            "each application has its own root"
        );
        assert!(
            !root.exists(),
            "resolving a signed-out root must not create it"
        );
    }
    assert_eq!(fs::read_dir(&base).expect("fixture directory").count(), 0);
}

#[cfg(target_os = "macos")]
#[test]
fn mac_profile_uses_noindex_and_is_excluded_from_time_machine() {
    let temp = TempDir::new().expect("create fixture");
    let base = temp.path().canonicalize().expect("canonical fixture");
    let (project, person) = ids();
    for (config, identifier) in application_configs() {
        let root = Profile::app_root(&base, &config);
        let lease = Profile::open(&root, project, person).expect("open");
        assert_eq!(
            lease.root(),
            base.join(identifier)
                .join("profiles.noindex")
                .join(project.to_string())
                .join(person.to_string())
        );
        assert!(lease.root().is_dir());
        let result = Command::new("/usr/bin/tmutil")
            .arg("isexcluded")
            .arg(lease.root())
            .output()
            .expect("query backup exclusion");
        assert!(result.status.success());
        assert!(String::from_utf8_lossy(&result.stdout).starts_with("[Excluded]"));
    }
}

#[cfg(unix)]
#[test]
fn lost_profile_ownership_refuses_deletion_and_retains_preferences() {
    use avandar_desktop::settings::{Preferences, save_preferences};
    let temp = TempDir::new().expect("create fixture");
    let root = temp.path().canonicalize().expect("canonical fixture");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    save_preferences(
        &lease,
        &Preferences {
            locale: "fr".into(),
            panel_sizes: std::collections::BTreeMap::new(),
        },
    )
    .expect("save preferences");
    let lock_path = root
        .join(project.to_string())
        .join(format!(".{person}.lock"));
    fs::remove_file(&lock_path).expect("simulate lost lock identity");
    assert_eq!(
        lease
            .request_delete()
            .expect_err("lost ownership cannot delete")
            .code,
        HostErrorCode::ProfileLeaseLost
    );
    assert!(
        root.join(project.to_string())
            .join(person.to_string())
            .join("preferences.json")
            .exists()
    );
}

#[cfg(windows)]
#[test]
fn retained_windows_lock_blocks_replacement_and_competing_access() {
    let temp = TempDir::new().expect("create fixture");
    let root = temp.path().canonicalize().expect("canonical fixture");
    let (project, person) = ids();
    let lease = Profile::open(&root, project, person).expect("open");
    let lock_path = root
        .join(project.to_string())
        .join(format!(".{person}.lock"));
    assert!(
        fs::remove_file(&lock_path).is_err(),
        "live lock name cannot be replaced"
    );
    lease
        .ensure_active()
        .expect("protected lock remains active");
    let child = Command::new(std::env::current_exe().expect("test executable"))
        .args(["--ignored", "--exact", "profile_child", "--nocapture"])
        .env("AVANDAR_PROFILE_TEST_ROOT", &root)
        .output()
        .expect("competing process");
    assert!(child.status.success());
    assert!(String::from_utf8_lossy(&child.stdout).contains("profile_in_use"));
}
