//! What a build may contain, and what survives a restart.

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Receiver, channel};
use std::sync::{Arc, Mutex, MutexGuard};
use std::time::{Duration, SystemTime};

use avandar_desktop::session::config::{self, BuildKind, BuildValues};
use avandar_desktop::session::{
    self, Identity, LoginAttempt, NativeSettings, SessionError, SessionStore, StoredSession, Token,
    with_store,
};
use serde_json::{Value, json};
use uuid::{Uuid, uuid};

// The driver build embeds the same file.
include!("../../scripts/driver/fixtures/file_session_store.rs");
use file_session_store::FileSessionStore;

const CLIENT_ID: &str = "11111111-1111-4111-8111-111111111111";

#[derive(Debug, Eq, PartialEq)]
enum State {
    SignedOut,
    StoreLocked,
    Known(Identity),
}

#[derive(Default)]
struct FakeStore {
    is_locked: AtomicBool,
    entry: Mutex<Option<Vec<u8>>>,
    attempt: Mutex<Option<Vec<u8>>>,
}

impl FakeStore {
    fn entry(&self) -> Result<MutexGuard<'_, Option<Vec<u8>>>, SessionError> {
        self.unlocked(&self.entry)
    }

    fn attempt(&self) -> Result<MutexGuard<'_, Option<Vec<u8>>>, SessionError> {
        self.unlocked(&self.attempt)
    }

    fn unlocked<'a>(
        &self,
        entry: &'a Mutex<Option<Vec<u8>>>,
    ) -> Result<MutexGuard<'a, Option<Vec<u8>>>, SessionError> {
        if self.is_locked.load(Ordering::SeqCst) {
            return Err(SessionError::StoreLocked);
        }
        Ok(entry.lock().unwrap())
    }
}

impl SessionStore for FakeStore {
    fn load(&self) -> Result<Option<StoredSession>, SessionError> {
        Ok(self.entry()?.as_deref().and_then(StoredSession::from_entry))
    }

    fn save(&self, session: &StoredSession) -> Result<(), SessionError> {
        *self.entry()? = Some(session.to_entry());
        Ok(())
    }

    fn clear(&self) -> Result<(), SessionError> {
        *self.entry()? = None;
        Ok(())
    }

    fn load_attempt(&self) -> Result<Option<LoginAttempt>, SessionError> {
        let entry = self.attempt()?;
        Ok(entry.as_deref().and_then(LoginAttempt::from_entry))
    }

    fn save_attempt(&self, attempt: &LoginAttempt) -> Result<(), SessionError> {
        *self.attempt()? = Some(attempt.to_entry());
        Ok(())
    }

    fn clear_attempt(&self) -> Result<(), SessionError> {
        *self.attempt()? = None;
        Ok(())
    }
}

fn stored_session() -> StoredSession {
    StoredSession {
        refresh_token: Token::new("refresh-1"),
        identity: Identity {
            project: Uuid::from_u128(1),
            person: Uuid::from_u128(2),
            name: "Zoë Person".to_owned(),
            last_check: 1_800_000_000_000,
        },
    }
}

async fn start(store: &Arc<FakeStore>) -> State {
    match with_store(store.clone(), |store| store.load()).await {
        Ok(Some(session)) => State::Known(session.identity),
        Ok(None) => State::SignedOut,
        Err(SessionError::StoreLocked) => State::StoreLocked,
        Err(error) => panic!("unexpected store failure: {error}"),
    }
}

#[tokio::test]
async fn a_locked_store_preserves_identity_for_retry() {
    let store = Arc::new(FakeStore::default());
    assert_eq!(start(&store).await, State::SignedOut);
    store.save(&stored_session()).expect("unlocked store");

    store.is_locked.store(true, Ordering::SeqCst);
    assert_eq!(start(&store).await, State::StoreLocked);

    store.is_locked.store(false, Ordering::SeqCst);
    assert_eq!(start(&store).await, State::Known(stored_session().identity));
}

/// A store whose prompt stays open until the test answers it.
struct PromptingStore(Mutex<Receiver<()>>);

impl SessionStore for PromptingStore {
    fn load(&self) -> Result<Option<StoredSession>, SessionError> {
        self.0
            .lock()
            .unwrap()
            .recv_timeout(Duration::from_secs(5))
            .map(|()| Some(stored_session()))
            .map_err(|_| SessionError::StoreLocked)
    }

    fn save(&self, _session: &StoredSession) -> Result<(), SessionError> {
        Err(SessionError::StoreUnavailable)
    }

    fn clear(&self) -> Result<(), SessionError> {
        Err(SessionError::StoreUnavailable)
    }

    fn load_attempt(&self) -> Result<Option<LoginAttempt>, SessionError> {
        Err(SessionError::StoreUnavailable)
    }

    fn save_attempt(&self, _attempt: &LoginAttempt) -> Result<(), SessionError> {
        Err(SessionError::StoreUnavailable)
    }

    fn clear_attempt(&self) -> Result<(), SessionError> {
        Err(SessionError::StoreUnavailable)
    }
}

#[tokio::test]
async fn an_unanswered_prompt_holds_up_no_other_work() {
    let (answer, prompt) = channel();
    let store = Arc::new(PromptingStore(Mutex::new(prompt)));
    // Both run on this one thread, so the answer can only be sent while the
    // store call waits somewhere else.
    let (loaded, ()) = tokio::join!(with_store(store, |store| store.load()), async {
        answer.send(()).expect("waiting prompt");
    });
    assert_eq!(loaded, Ok(Some(stored_session())));
}

#[test]
fn an_unreadable_entry_counts_as_signed_out() {
    let complete = stored_session().to_entry();
    assert_eq!(StoredSession::from_entry(&complete), Some(stored_session()));
    let mut with_access_token: Value = serde_json::from_slice(&complete).unwrap();
    with_access_token["accessToken"] = json!("live");
    for entry in [
        Vec::new(),
        b"not json".to_vec(),
        complete[..complete.len() - 1].to_vec(),
        with_access_token.to_string().into_bytes(),
    ] {
        assert_eq!(StoredSession::from_entry(&entry), None);
    }
}

fn attempt() -> LoginAttempt {
    LoginAttempt::start(SystemTime::now())
}

#[test]
fn an_unreadable_entry_counts_as_no_attempt() {
    let waiting = attempt();
    let complete = waiting.to_entry();
    assert_eq!(LoginAttempt::from_entry(&complete), Some(waiting));
    let changed = |change: fn(&mut Value)| {
        let mut entry: Value = serde_json::from_slice(&complete).unwrap();
        change(&mut entry);
        entry.to_string().into_bytes()
    };
    let store = FakeStore::default();
    for entry in [
        Vec::new(),
        b"not json".to_vec(),
        complete[..complete.len() - 1].to_vec(),
        changed(|entry| entry["code"] = json!("extra")),
        changed(|entry| entry["state"] = json!("")),
        changed(|entry| entry["verifier"] = json!("")),
        changed(|entry| entry["expiresAt"] = json!("soon")),
    ] {
        *store.attempt.lock().unwrap() = Some(entry);
        assert_eq!(store.load_attempt(), Ok(None));
    }
}

#[test]
fn the_driver_store_survives_an_app_restart() {
    let run_folder = tempfile::tempdir().expect("run folder");
    let store = FileSessionStore::in_run_folder(run_folder.path());
    assert_eq!((store.load(), store.load_attempt()), (Ok(None), Ok(None)));
    assert_eq!((store.clear(), store.clear_attempt()), (Ok(()), Ok(())));
    let waiting = attempt();
    store.save(&stored_session()).expect("saved session");
    store.save_attempt(&waiting).expect("saved attempt");

    let after_restart = FileSessionStore::in_run_folder(run_folder.path());
    assert_eq!(after_restart.load(), Ok(Some(stored_session())));
    after_restart.clear().expect("cleared session");
    assert_eq!(store.load(), Ok(None));
    assert_eq!(after_restart.load_attempt(), Ok(Some(waiting)));
    after_restart.clear_attempt().expect("cleared attempt");
    assert_eq!(store.load_attempt(), Ok(None));
    assert_eq!(std::fs::read_dir(run_folder.path()).unwrap().count(), 0);
}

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

/// Uses the real credential store under a service name of its own.
///
/// The Mac Keychain gives an entry to the program that wrote it, and it knows a
/// program by its signature. Cargo's own signature changes with every build, so
/// after an interrupted run the next build would have to ask for the leftover
/// entry. Sign each build with one certificate and one identifier instead.
/// `security find-identity -v -p codesigning` lists the certificates. From
/// `apps/desktop/src-tauri`:
///
/// ```sh
/// test=$(cargo test --test session_store --no-run --message-format=json |
///   jq -r 'select(.target.name == "session_store" and .executable).executable')
/// codesign --force --sign "$SIGNING_CERTIFICATE" \
///   --identifier com.avandarlabs.desktop.session-store-test "$test"
/// "$test" --ignored --exact the_real_store_keeps_replaces_and_removes_its_entries
/// ```
#[cfg(any(target_os = "macos", target_os = "windows"))]
#[test]
#[ignore = "writes two entries to the real credential store of the signed-in account"]
fn the_real_store_keeps_replaces_and_removes_its_entries() {
    use avandar_desktop::session::NativeSessionStore;

    struct RemoveEntry(NativeSessionStore);
    impl Drop for RemoveEntry {
        fn drop(&mut self) {
            let _ = self.0.clear();
            let _ = self.0.clear_attempt();
        }
    }

    let service = "com.avandarlabs.desktop.session-store-test";
    let store = RemoveEntry(NativeSessionStore::new(service).expect("entry name"));
    store.0.clear().expect("no entry from an earlier run");
    store
        .0
        .clear_attempt()
        .expect("no entry from an earlier run");
    assert_eq!(store.0.load(), Ok(None));
    assert_eq!(store.0.load_attempt(), Ok(None));

    store.0.save(&stored_session()).expect("saved entry");
    let mut renewed = stored_session();
    renewed.refresh_token = Token::new("refresh-2");
    store.0.save(&renewed).expect("replaced entry");
    let reopened = NativeSessionStore::new(service).expect("entry name");
    assert_eq!(reopened.load(), Ok(Some(renewed)));

    // The entries are apart.
    let waiting = attempt();
    store.0.save_attempt(&waiting).expect("saved attempt");
    assert_eq!(store.0.clear(), Ok(()));
    assert_eq!(reopened.load(), Ok(None));
    assert_eq!(reopened.load_attempt(), Ok(Some(waiting)));
    assert_eq!(store.0.clear(), Ok(()));

    assert_eq!(store.0.clear_attempt(), Ok(()));
    assert_eq!(reopened.load_attempt(), Ok(None));
    assert_eq!(store.0.clear_attempt(), Ok(()));
}
