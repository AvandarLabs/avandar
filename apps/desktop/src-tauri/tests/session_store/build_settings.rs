//! What a build may contain, and the address to which the browser returns.

use std::path::Path;

use avandar_desktop::session::config::{self, BuildKind, BuildValues};
use avandar_desktop::session::{self, NativeSettings, SessionError};
use serde_json::{Value, json};
use uuid::uuid;

const CLIENT_ID: &str = "11111111-1111-4111-8111-111111111111";

const COMPLETE: BuildValues<'static> = BuildValues {
    supabase_api_url: Some("https://example.supabase.co"),
    supabase_anon_key: Some("public-key"),
    app_url: Some("https://app.example.com/"),
    oauth_client_id: Some(CLIENT_ID),
};

#[test]
fn a_missing_or_empty_value_leaves_sign_in_unconfigured() {
    for kind in [BuildKind::Debug, BuildKind::Release] {
        assert!(matches!(config::check(&COMPLETE, kind), Ok(Some(_))));
        for absent in [None, Some("")] {
            for values in [
                BuildValues {
                    supabase_api_url: absent,
                    ..COMPLETE
                },
                BuildValues {
                    supabase_anon_key: absent,
                    ..COMPLETE
                },
                BuildValues {
                    app_url: absent,
                    ..COMPLETE
                },
                BuildValues {
                    oauth_client_id: absent,
                    ..COMPLETE
                },
            ] {
                assert_eq!(config::check(&values, kind), Ok(None));
                assert_eq!(
                    NativeSettings::from_values(&values),
                    Err(SessionError::SessionNotConfigured)
                );
            }
        }
    }
}

#[test]
fn a_malformed_value_is_named_but_never_repeated() {
    let bad_address = |value: &'static str| {
        [
            (
                config::SUPABASE_API_URL,
                BuildValues {
                    supabase_api_url: Some(value),
                    ..COMPLETE
                },
            ),
            (
                config::APP_URL,
                BuildValues {
                    app_url: Some(value),
                    ..COMPLETE
                },
            ),
        ]
    };
    let addresses = [
        "private-word",
        "ftp://private-word.example.com",
        "http://private-word.example.com",
        "https://private-word@example.com",
        "https://user:private-word@example.com",
        "https://example.com/?private-word",
        "https://example.com/#private-word",
    ]
    .into_iter()
    .flat_map(bad_address);
    let others = [
        (
            config::SUPABASE_API_URL,
            BuildValues {
                supabase_api_url: Some("https://example.com/private-word"),
                ..COMPLETE
            },
        ),
        (
            config::SUPABASE_ANON_KEY,
            BuildValues {
                supabase_anon_key: Some("private-word\n"),
                ..COMPLETE
            },
        ),
        (
            config::OAUTH_CLIENT_ID,
            BuildValues {
                oauth_client_id: Some("private-word"),
                ..COMPLETE
            },
        ),
        (
            config::OAUTH_CLIENT_ID,
            BuildValues {
                oauth_client_id: Some("00000000-0000-0000-0000-000000000000"),
                ..COMPLETE
            },
        ),
        // A wrong value counts even when another one is absent.
        (
            config::OAUTH_CLIENT_ID,
            BuildValues {
                app_url: None,
                oauth_client_id: Some("private-word"),
                ..COMPLETE
            },
        ),
    ];
    for (variable, values) in addresses.chain(others) {
        for kind in [BuildKind::Debug, BuildKind::Release] {
            let message = config::check(&values, kind)
                .expect_err("refused value")
                .to_string();
            assert!(message.starts_with(variable), "{message}");
            assert!(!message.contains("private-word"), "{message}");
        }
    }
}

#[test]
fn only_a_debug_build_may_use_services_on_this_computer() {
    for address in [
        "http://127.0.0.1:54321",
        "http://127.8.8.8",
        "http://localhost:5173",
        "http://app.localhost",
        "http://[::1]:54321",
        "https://localhost",
        "https://127.0.0.1:54321",
        "https://localhost.",
        "https://[::ffff:127.0.0.1]",
    ] {
        for values in [
            BuildValues {
                supabase_api_url: Some(address),
                ..COMPLETE
            },
            BuildValues {
                app_url: Some(address),
                ..COMPLETE
            },
        ] {
            assert!(
                matches!(config::check(&values, BuildKind::Debug), Ok(Some(_))),
                "{address}"
            );
            assert!(
                config::check(&values, BuildKind::Release).is_err(),
                "{address}"
            );
        }
    }
}

#[test]
fn a_release_never_uses_an_address_without_a_computer() {
    for address in [
        "https://0.0.0.0",
        "https://0",
        "https://[::]",
        "https://[::ffff:0.0.0.0]",
    ] {
        let supabase_api_url = BuildValues {
            supabase_api_url: Some(address),
            ..COMPLETE
        };
        let app_url = BuildValues {
            app_url: Some(address),
            ..COMPLETE
        };
        for values in [supabase_api_url, app_url] {
            assert!(
                config::check(&values, BuildKind::Release).is_err(),
                "{address}"
            );
        }
    }
}

#[test]
fn a_project_keeps_its_identifier() {
    let project = |address| {
        NativeSettings::from_values(&BuildValues {
            supabase_api_url: Some(address),
            ..COMPLETE
        })
        .expect("complete settings")
        .project()
    };
    let local = uuid!("1cc50544-e01e-5555-8377-86c2657ca86e");
    let hosted = uuid!("5f1a10e2-8270-5f0c-a408-2a87c5c1390f");
    assert_eq!(project("http://127.0.0.1:54321"), local);
    assert_eq!(project("https://example.supabase.co"), hosted);
    assert_eq!(project("https://EXAMPLE.supabase.co:443/"), hosted);
    assert_ne!(project("http://localhost:54321"), local);
}

fn tauri_config(overlay: &str) -> tauri::Config {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR"));
    let read = |name: &str| -> Value {
        serde_json::from_slice(&std::fs::read(folder.join(name)).expect("Tauri configuration"))
            .expect("valid JSON")
    };
    let mut config = read("tauri.conf.json");
    if !overlay.is_empty() {
        for (key, value) in read(overlay).as_object().expect("overlay object") {
            config[key] = value.clone();
        }
    }
    serde_json::from_value(config).expect("valid Tauri configuration")
}

#[test]
fn every_configuration_has_one_return_address() {
    let mut config = tauri_config("");
    assert_eq!(
        session::return_address(&config).as_deref(),
        Ok("avandar://auth")
    );
    assert_eq!(
        session::return_address(&tauri_config("tauri.dev.conf.json")).as_deref(),
        Ok("avandar-dev://auth")
    );
    for (schemes, expected) in [
        (json!(["avandar-test"]), Ok("avandar-test://auth")),
        (json!([]), Err(&SessionError::SessionNotConfigured)),
        (
            json!(["one", "two"]),
            Err(&SessionError::SessionNotConfigured),
        ),
        (json!("avandar"), Err(&SessionError::SessionNotConfigured)),
    ] {
        let plugin = json!({ "desktop": { "schemes": schemes } });
        config.plugins.0.insert("deep-link".to_owned(), plugin);
        assert_eq!(session::return_address(&config).as_deref(), expected);
    }
}
