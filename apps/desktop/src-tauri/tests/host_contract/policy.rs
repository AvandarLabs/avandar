//! Navigation, CSP, capability, permission, and Tauri runtime authority tests.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;

use avandar_desktop::host::{
    MAIN_WEBVIEW_LABEL, MAIN_WINDOW_LABEL, REVIEWED_HOST_COMMANDS,
    REVIEWED_HOST_PERMISSION_IDENTIFIERS, REVIEWED_MAIN_CAPABILITY_PERMISSIONS,
    TrustedOriginPolicy, csp_disallows_child_frames,
};
use serde_json::Value;

use super::support::{compiled_context, manifest_dir, parse_csp_directive_map, read_dir_names};

#[test]
fn navigation_and_csp_policies_deny_remote_and_child_frame_access() {
    let macos_policy = TrustedOriginPolicy::for_platform_runtime(
        Some("http://127.0.0.1:5173"),
        false,
        true,
        false,
    );
    assert!(macos_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "tauri://localhost/index.html"));
    assert!(!macos_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://tauri.localhost/"));
    assert!(!macos_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://tauri.localhost/"));
    assert!(!macos_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:5173/"));
    assert!(!macos_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://evil.example/"));
    assert!(!macos_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "file:///etc/passwd"));
    assert!(!macos_policy.is_navigation_allowed("secondary", "tauri://localhost/index.html"));

    let windows_https_policy =
        TrustedOriginPolicy::for_platform_runtime(Some("http://127.0.0.1:5173"), false, true, true);
    assert!(
        windows_https_policy
            .is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://tauri.localhost/index.html")
    );
    assert!(!windows_https_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "tauri://localhost/"));
    assert!(
        !windows_https_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://tauri.localhost/")
    );
    assert!(
        !windows_https_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:5173/")
    );
    assert!(
        !windows_https_policy
            .is_navigation_allowed("secondary", "https://tauri.localhost/index.html")
    );

    let windows_plaintext_policy = TrustedOriginPolicy::for_platform_runtime(
        Some("http://127.0.0.1:5173"),
        false,
        false,
        true,
    );
    assert!(
        windows_plaintext_policy
            .is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://tauri.localhost/index.html")
    );
    assert!(
        !windows_plaintext_policy
            .is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://tauri.localhost/")
    );
    assert!(
        !windows_plaintext_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "tauri://localhost/")
    );
    assert!(
        !windows_plaintext_policy
            .is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:5173/")
    );

    let dev_policy = TrustedOriginPolicy::for_runtime(Some("http://127.0.0.1:5173"), true, false);
    assert!(
        dev_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:5173/desktop.html")
    );
    assert!(!dev_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "http://127.0.0.1:9999/"));
    assert!(!dev_policy.is_navigation_allowed(MAIN_WEBVIEW_LABEL, "https://127.0.0.1:5173/"));

    assert!(csp_disallows_child_frames(
        "default-src 'none'; script-src 'self'; frame-src 'none'; child-src 'none'; frame-ancestors 'none'"
    ));
    assert!(csp_disallows_child_frames(
        "default-src 'none'; frame-src 'none'; frame-src https://evil.example; child-src 'none'; object-src 'none'; frame-ancestors 'none'"
    ));
    assert!(!csp_disallows_child_frames(
        "frame-src 'self'; frame-src 'none'; child-src 'none'; object-src 'none'; frame-ancestors 'none'"
    ));
    assert!(!csp_disallows_child_frames(
        "default-src 'self'; frame-src 'self'"
    ));
    assert!(!csp_disallows_child_frames(
        "default-src 'none'; frame-src 'none'; child-src https://plugin.example; frame-ancestors 'none'"
    ));
    assert!(!csp_disallows_child_frames(
        "default-src 'none'; frame-src 'none'; child-src 'none'; object-src 'self'; frame-ancestors 'none'"
    ));
    assert!(!csp_disallows_child_frames(
        "default-src 'self'; frame-src 'none'; child-src 'none'; frame-ancestors 'none'"
    ));
}

#[test]
fn capability_file_matches_reviewed_least_privilege_list() {
    let capabilities_dir = manifest_dir().join("capabilities");
    assert_eq!(
        read_dir_names(&capabilities_dir),
        BTreeSet::from(["main.json".to_owned()]),
        "only capabilities/main.json may exist"
    );

    let main_cap_raw =
        fs::read_to_string(capabilities_dir.join("main.json")).expect("main.json must exist");
    let main_cap: Value = serde_json::from_str(&main_cap_raw).expect("main.json must parse");

    assert_eq!(main_cap["identifier"], "main");
    assert!(main_cap.get("remote").is_none() || main_cap["remote"].is_null());
    assert_eq!(main_cap["local"], true);
    assert!(
        main_cap.get("windows").is_none()
            || main_cap["windows"].as_array().is_some_and(Vec::is_empty),
        "main capability must bind to webviews instead of broad windows"
    );
    let granted_webviews = main_cap["webviews"]
        .as_array()
        .expect("main.json webviews must be an array")
        .iter()
        .map(|entry| entry.as_str().expect("webview entry must be a string"))
        .collect::<Vec<_>>();
    assert_eq!(granted_webviews, vec![MAIN_WEBVIEW_LABEL]);

    let granted_permissions = main_cap["permissions"]
        .as_array()
        .expect("main.json permissions must be an array")
        .iter()
        .map(|entry| entry.as_str().expect("permission entry must be a string"))
        .collect::<BTreeSet<_>>();
    assert_eq!(
        granted_permissions,
        REVIEWED_MAIN_CAPABILITY_PERMISSIONS
            .into_iter()
            .collect::<BTreeSet<_>>(),
        "capabilities/main.json permissions diverged from reviewed list"
    );

    for forbidden in [
        "core:default",
        "core:event:default",
        "core:event:allow-emit",
        "core:event:allow-emit-to",
        "core:window:default",
        "core:webview:default",
        "shell:",
        "fs:",
        "http:",
        "sql:",
        "dialog:",
        "process:",
        "updater:",
    ] {
        assert!(
            !granted_permissions
                .iter()
                .any(|permission| *permission == forbidden || permission.starts_with(forbidden)),
            "forbidden permission present: {forbidden}"
        );
    }
}

#[test]
fn permission_files_match_reviewed_host_commands() {
    let permissions_dir = manifest_dir().join("permissions");
    assert_eq!(
        read_dir_names(&permissions_dir),
        BTreeSet::from(["autogenerated".to_owned(), "host.toml".to_owned()]),
        "only permissions/host.toml and permissions/autogenerated may exist"
    );

    let expected_autogenerated = REVIEWED_HOST_COMMANDS
        .into_iter()
        .map(|command| format!("{command}.toml"))
        .collect::<BTreeSet<_>>();
    assert_eq!(
        read_dir_names(&permissions_dir.join("autogenerated")),
        expected_autogenerated
    );

    let host_toml_raw =
        fs::read_to_string(permissions_dir.join("host.toml")).expect("host.toml must exist");
    let mut parsed_identifiers = Vec::new();
    let mut parsed_allowed_commands = Vec::new();
    for line in host_toml_raw.lines() {
        let trimmed = line.trim();
        if let Some(rest) = trimmed.strip_prefix("identifier = ") {
            parsed_identifiers.push(rest.trim_matches('"').to_owned());
        }
        if let Some(rest) = trimmed.strip_prefix("commands.allow = ") {
            let commands: Vec<String> =
                serde_json::from_str(rest).expect("commands.allow must parse as string array");
            parsed_allowed_commands.extend(commands);
        }
    }

    assert_eq!(
        parsed_identifiers.into_iter().collect::<BTreeSet<_>>(),
        REVIEWED_HOST_PERMISSION_IDENTIFIERS
            .into_iter()
            .map(str::to_owned)
            .collect::<BTreeSet<_>>()
    );
    assert_eq!(
        parsed_allowed_commands.into_iter().collect::<BTreeSet<_>>(),
        REVIEWED_HOST_COMMANDS
            .into_iter()
            .map(str::to_owned)
            .collect::<BTreeSet<_>>()
    );
}

#[test]
fn compiled_tauri_runtime_authority_allows_only_main_local_host_and_core_commands() {
    let mut context = compiled_context();
    let authority = context.runtime_authority_mut();
    let remote_origin = tauri::ipc::Origin::Remote {
        url: tauri::Url::parse("https://untrusted.example/app").expect("remote URL must parse"),
    };

    for command in REVIEWED_HOST_COMMANDS {
        assert!(
            authority
                .resolve_access(
                    command,
                    MAIN_WINDOW_LABEL,
                    MAIN_WEBVIEW_LABEL,
                    &tauri::ipc::Origin::Local,
                )
                .is_some()
        );
        assert!(
            authority
                .resolve_access(
                    command,
                    MAIN_WINDOW_LABEL,
                    "plugin-webview",
                    &tauri::ipc::Origin::Local,
                )
                .is_none()
        );
        assert!(
            authority
                .resolve_access(
                    command,
                    "secondary",
                    "secondary",
                    &tauri::ipc::Origin::Local,
                )
                .is_none()
        );
        assert!(
            authority
                .resolve_access(
                    command,
                    MAIN_WINDOW_LABEL,
                    MAIN_WEBVIEW_LABEL,
                    &remote_origin
                )
                .is_none()
        );
    }

    for minimal_core_command in [
        "plugin:event|listen",
        "plugin:event|unlisten",
        "plugin:window|start_dragging",
        "plugin:window|internal_toggle_maximize",
    ] {
        assert!(
            authority
                .resolve_access(
                    minimal_core_command,
                    MAIN_WINDOW_LABEL,
                    MAIN_WEBVIEW_LABEL,
                    &tauri::ipc::Origin::Local,
                )
                .is_some()
        );
        assert!(
            authority
                .resolve_access(
                    minimal_core_command,
                    MAIN_WINDOW_LABEL,
                    "plugin-webview",
                    &tauri::ipc::Origin::Local,
                )
                .is_none()
        );
    }
}

#[test]
fn compiled_tauri_runtime_authority_denies_unreviewed_and_privileged_commands() {
    let mut context = compiled_context();
    let authority = context.runtime_authority_mut();

    for forbidden_command in [
        "read_file",
        "arbitrary_command",
        "plugin:event|emit",
        "plugin:event|emit_to",
        "plugin:window|close",
        "plugin:window|create",
        "plugin:webview|create_webview",
        "plugin:shell|execute",
        "plugin:fs|read_text_file",
        "plugin:http|fetch",
        "plugin:sql|execute",
        "plugin:dialog|open",
        "plugin:process|exit",
        "plugin:updater|check",
    ] {
        assert!(
            authority
                .resolve_access(
                    forbidden_command,
                    MAIN_WINDOW_LABEL,
                    MAIN_WEBVIEW_LABEL,
                    &tauri::ipc::Origin::Local,
                )
                .is_none(),
            "main webview must be denied unreviewed command {forbidden_command}"
        );
    }
}

#[test]
fn lib_preserves_spike_unsafe_forbid_and_single_tauri_builder() {
    let lib_source =
        fs::read_to_string(manifest_dir().join("src/lib.rs")).expect("src/lib.rs must exist");
    assert!(lib_source.contains("#![forbid(unsafe_code)]"));
    assert!(lib_source.contains("pub mod spike;"));
    assert_eq!(
        lib_source.matches("tauri::Builder::default()").count(),
        1,
        "lib.rs must contain exactly one literal tauri::Builder::default()"
    );
}

#[test]
fn tauri_config_enforces_strict_csp_and_windows_https_scheme() {
    let base_raw = fs::read_to_string(manifest_dir().join("tauri.conf.json"))
        .expect("tauri.conf.json must be readable");
    let base_config: Value =
        serde_json::from_str(&base_raw).expect("tauri.conf.json must parse as JSON");

    assert_eq!(
        base_config["build"]["beforeBuildCommand"].as_str(),
        Some("pnpm --dir ../.. exec vite build --config vite.desktop.config.ts")
    );
    assert_eq!(
        base_config["build"]["frontendDist"].as_str(),
        Some("../../../dist-desktop")
    );
    assert!(
        base_config["build"]["devUrl"]
            .as_str()
            .is_some_and(|url| url.ends_with("/desktop.html")),
        "devUrl must target the desktop entry page"
    );
    assert_eq!(
        base_config["bundle"]["macOS"]["minimumSystemVersion"].as_str(),
        Some("15.0")
    );

    let csp = base_config["app"]["security"]["csp"]
        .as_str()
        .expect("app.security.csp must be configured as a string");
    assert!(
        csp_disallows_child_frames(csp),
        "configured CSP must disallow child frames and objects"
    );

    let expected_csp: BTreeMap<String, Vec<String>> = BTreeMap::from([
        ("base-uri".to_owned(), vec!["'none'".to_owned()]),
        ("child-src".to_owned(), vec!["'none'".to_owned()]),
        (
            "connect-src".to_owned(),
            vec![
                "'self'".to_owned(),
                "ipc:".to_owned(),
                "https://ipc.localhost".to_owned(),
            ],
        ),
        ("default-src".to_owned(), vec!["'none'".to_owned()]),
        ("font-src".to_owned(), vec!["'self'".to_owned()]),
        ("form-action".to_owned(), vec!["'none'".to_owned()]),
        ("frame-ancestors".to_owned(), vec!["'none'".to_owned()]),
        ("frame-src".to_owned(), vec!["'none'".to_owned()]),
        (
            "img-src".to_owned(),
            vec!["'self'".to_owned(), "data:".to_owned()],
        ),
        ("object-src".to_owned(), vec!["'none'".to_owned()]),
        ("script-src".to_owned(), vec!["'self'".to_owned()]),
        ("style-src".to_owned(), vec!["'self'".to_owned()]),
        (
            "style-src-attr".to_owned(),
            vec!["'unsafe-inline'".to_owned()],
        ),
        ("worker-src".to_owned(), vec!["'self'".to_owned()]),
    ]);
    assert_eq!(
        parse_csp_directive_map(csp),
        expected_csp,
        "app.security.csp diverged from exact reviewed directives and tokens"
    );

    let windows_raw = fs::read_to_string(manifest_dir().join("tauri.windows.conf.json"))
        .expect("tauri.windows.conf.json must be readable");
    let windows_config: Value =
        serde_json::from_str(&windows_raw).expect("tauri.windows.conf.json must parse as JSON");
    let main_window = windows_config["app"]["windows"]
        .as_array()
        .expect("tauri.windows.conf.json must declare app.windows")
        .iter()
        .find(|window| window["label"].as_str() == Some(MAIN_WINDOW_LABEL))
        .expect("tauri.windows.conf.json must configure the main window");

    assert_eq!(main_window["useHttpsScheme"].as_bool(), Some(true));
    assert_eq!(main_window["decorations"].as_bool(), Some(true));
    assert_eq!(main_window["titleBarStyle"].as_str(), Some("Visible"));
    assert_eq!(main_window["hiddenTitle"].as_bool(), Some(false));
}
