use std::path::Path;
use std::sync::mpsc::{Receiver, Sender, channel};

use tempfile::TempDir;
use uuid::Uuid;

use super::super::{Identity, LoginAttempt, Token};
use super::*;

/// Reports each save and stops in it until the test answers.
struct PromptingStore {
    entry: Mutex<Option<StoredSession>>,
    attempt: Mutex<Option<LoginAttempt>>,
    saving: Sender<()>,
    answer: Mutex<Receiver<()>>,
}

impl SessionStore for PromptingStore {
    fn load(&self) -> Result<Option<StoredSession>, SessionError> {
        Ok(self.entry.lock().expect("entry").clone())
    }

    fn save(&self, session: &StoredSession) -> Result<(), SessionError> {
        self.saving.send(()).expect("observed save");
        self.answer
            .lock()
            .expect("answer")
            .recv_timeout(Duration::from_secs(5))
            .map_err(|_| SessionError::StoreLocked)?;
        *self.entry.lock().expect("entry") = Some(session.clone());
        Ok(())
    }

    fn clear(&self) -> Result<(), SessionError> {
        *self.entry.lock().expect("entry") = None;
        Ok(())
    }

    fn load_attempt(&self) -> Result<Option<LoginAttempt>, SessionError> {
        Ok(self.attempt.lock().expect("attempt").clone())
    }

    fn save_attempt(&self, attempt: &LoginAttempt) -> Result<(), SessionError> {
        *self.attempt.lock().expect("attempt") = Some(attempt.clone());
        Ok(())
    }

    fn clear_attempt(&self) -> Result<(), SessionError> {
        *self.attempt.lock().expect("attempt") = None;
        Ok(())
    }
}

fn session() -> StoredSession {
    StoredSession {
        refresh_token: Token::new("refresh-1"),
        identity: Identity {
            project: Uuid::from_u128(1),
            person: Uuid::from_u128(2),
            name: "Test Person".to_owned(),
            last_check: 1,
        },
    }
}

/// A store, the reports of its saves, and the answers to them.
fn prompting_store() -> (Arc<PromptingStore>, Receiver<()>, Sender<()>) {
    let (saving, saves) = channel();
    let (answer, answered) = channel();
    let store = PromptingStore {
        entry: Mutex::default(),
        attempt: Mutex::default(),
        saving,
        answer: Mutex::new(answered),
    };
    (Arc::new(store), saves, answer)
}

/// The save runs on another thread, so it is safe to block this one.
fn wait_for_save(saves: &Receiver<()>) {
    saves
        .recv_timeout(Duration::from_secs(5))
        .expect("a running save");
}

fn records_in(folder: &Path) -> Records {
    Records::new(Ok(folder.to_path_buf()))
}

fn has_sign_out_record(folder: &Path) -> bool {
    records_in(folder).sign_out.exists().expect("record")
}

fn profiles() -> (TempDir, std::path::PathBuf) {
    let folder = TempDir::new().expect("folder");
    let path = folder.path().canonicalize().expect("path");
    (folder, path)
}

#[tokio::test]
async fn a_late_save_keeps_the_record_of_a_newer_sign_out() {
    let (_folder, profiles) = profiles();
    let (store, saves, answer) = prompting_store();
    let vault = Vault::new(store.clone(), records_in(&profiles), Duration::from_secs(5));
    let has_record = || has_sign_out_record(&profiles);
    let (outcome, announced) = tokio::join!(vault.save(session()), async {
        wait_for_save(&saves);
        let announced = vault.announce_sign_out().await;
        answer.send(()).expect("answered prompt");
        announced
    });
    assert_eq!(outcome, Ok(()));
    assert!(store.load().expect("entry").is_some());
    assert!(announced.is_recorded && has_record());

    // The session that was open when the person signed out can still renew.
    answer.send(()).expect("answered prompt");
    assert_eq!(vault.save(session()).await, Ok(()));
    assert!(has_record());
    // So can the store confirm another removal.
    vault.request_removal();
    assert_eq!(vault.finish_change().await, Ok(()));
    assert!(has_record());

    vault.request_sign_out(announced);
    assert_eq!(vault.finish_change().await, Ok(()));
    assert!(!has_record());
}

#[tokio::test]
async fn a_late_save_keeps_the_record_of_a_newer_removal() {
    let (_folder, profiles) = profiles();
    let (store, saves, answer) = prompting_store();
    let vault = Vault::new(store, records_in(&profiles), Duration::from_secs(5));
    let (outcome, ()) = tokio::join!(vault.save(session()), async {
        wait_for_save(&saves);
        vault.request_removal();
        assert!(vault.record_removal().await);
        answer.send(()).expect("answered prompt");
    });
    assert_eq!(outcome, Ok(()));
    assert!(has_sign_out_record(&profiles));
}

#[tokio::test]
async fn only_a_first_save_can_be_cancelled() {
    let (_folder, profiles) = profiles();
    let (store, saves, answer) = prompting_store();
    let vault = Vault::new(store.clone(), records_in(&profiles), Duration::from_secs(5));
    let has_record = || has_sign_out_record(&profiles);
    let (outcome, ()) = tokio::join!(vault.save(session()), async {
        wait_for_save(&saves);
        assert_eq!(vault.cancel_first_save().await, Ok(false));
        assert!(!has_record());
        answer.send(()).expect("answered prompt");
    });
    assert_eq!(outcome, Ok(()));
    assert_eq!(store.load(), Ok(Some(session())));

    vault.request_first_save(session());
    let (outcome, ()) = tokio::join!(vault.finish_change(), async {
        wait_for_save(&saves);
        assert_eq!(vault.cancel_first_save().await, Ok(true));
        answer.send(()).expect("answered prompt");
    });
    assert_eq!(outcome, Ok(()));
    assert!(has_record(), "the late save removed the record");
    assert_eq!(vault.load().await, Ok(None));
    assert!(!has_record());

    vault.request_first_save(session());
    answer.send(()).expect("answered prompt");
    assert_eq!(vault.finish_change().await, Ok(()));
    assert_eq!(vault.cancel_first_save().await, Ok(false));
    assert_eq!(vault.load().await, Ok(Some(session())));
}

#[tokio::test]
async fn a_cancel_without_a_record_reports_a_storage_failure() {
    let (_folder, profiles) = profiles();
    let (store, _saves, answer) = prompting_store();
    let vault = Vault::new(store.clone(), records_in(&profiles), Duration::from_secs(5));
    let blocked_record = profiles.join(".signed-out");
    std::fs::create_dir(&blocked_record).expect("something that is no record");
    vault.request_first_save(session());
    assert_eq!(
        vault.cancel_first_save().await,
        Err(SessionError::StoreUnavailable)
    );

    std::fs::remove_dir(&blocked_record).expect("repaired folder");
    answer.send(()).expect("answered prompt");
    assert_eq!(vault.finish_change().await, Ok(()));
    assert_eq!(store.load(), Ok(Some(session())));
}

#[tokio::test]
async fn the_record_stays_until_the_last_of_two_sign_outs_has_ended() {
    let (_folder, profiles) = profiles();
    let (store, _saves, _answer) = prompting_store();
    let vault = Vault::new(store, records_in(&profiles), Duration::from_secs(5));
    let has_record = || has_sign_out_record(&profiles);
    let first = vault.announce_sign_out().await;
    let second = vault.announce_sign_out().await;
    vault.request_sign_out(first);
    assert_eq!(vault.finish_change().await, Ok(()));
    assert!(has_record());
    vault.request_sign_out(second);
    assert_eq!(vault.finish_change().await, Ok(()));
    assert!(!has_record());
}

#[tokio::test]
async fn a_slow_disk_is_not_taken_for_a_locked_store() {
    let (_folder, profiles) = profiles();
    let (store, _saves, _answer) = prompting_store();
    let vault = Vault::new(store, records_in(&profiles), Duration::from_millis(500));
    vault.request_removal();
    assert!(vault.record_removal().await);
    let disk = vault.pause_record();
    // The first call waits for the disk, and the second one for the first.
    for _ in 0..2 {
        assert_eq!(
            vault.finish_change().await,
            Err(SessionError::StoreUnavailable)
        );
    }
    drop(disk);
    assert_eq!(vault.finish_change().await, Ok(()));
    assert!(!has_sign_out_record(&profiles));
}

#[tokio::test]
async fn a_removal_that_has_ended_is_not_recorded_any_more() {
    let (_folder, profiles) = profiles();
    let (store, _saves, _answer) = prompting_store();
    let vault = Vault::new(store, records_in(&profiles), Duration::from_secs(5));
    let announced = vault.announce_sign_out().await;
    vault.request_sign_out(announced);
    assert!(vault.record_removal().await);
    assert_eq!(vault.finish_change().await, Ok(()));
    assert!(!vault.record_removal().await);
    assert!(!has_sign_out_record(&profiles));
}

#[tokio::test]
async fn a_save_that_nobody_awaits_cannot_land_after_a_later_removal() {
    let (_folder, profiles) = profiles();
    let (store, saves, answer) = prompting_store();
    let vault = Vault::new(
        store.clone(),
        records_in(&profiles),
        Duration::from_millis(50),
    );
    assert_eq!(vault.save(session()).await, Err(SessionError::StoreLocked));
    saves.try_recv().expect("the save still runs");
    vault.request_removal();
    assert_eq!(vault.finish_change().await, Err(SessionError::StoreLocked));

    answer.send(()).expect("answered prompt");
    let vault = Vault {
        limit: Duration::from_secs(5),
        ..vault
    };
    assert_eq!(vault.load().await, Ok(None));
    assert_eq!(store.load(), Ok(None));
    assert!(saves.try_recv().is_err(), "the replaced save ran again");
}

fn attempt() -> LoginAttempt {
    LoginAttempt::start(std::time::SystemTime::now())
}

#[tokio::test]
async fn an_attempt_that_is_saved_after_its_end_never_counts() {
    let (_folder, profiles) = profiles();
    let (store, saves, answer) = prompting_store();
    let vault = Vault::new(store.clone(), records_in(&profiles), Duration::from_secs(5));
    // The attempt waits for its turn behind the save.
    let (_, counts, _) = tokio::join!(
        vault.save(session()),
        vault.save_attempt(attempt()),
        async {
            wait_for_save(&saves);
            let announced = vault.announce_sign_out().await;
            answer.send(()).expect("answered prompt");
            announced
        }
    );
    assert_eq!(counts, Ok(false));
    assert!(store.load_attempt().expect("entry").is_some());

    // The app quits before the sign-out reaches the store.
    let restarted = Vault::new(store.clone(), records_in(&profiles), Duration::from_secs(5));
    assert_eq!(restarted.load_attempt().await, Ok(None));
    assert_eq!(store.load_attempt(), Ok(None));
}

#[tokio::test]
async fn an_attempt_that_starts_before_a_sign_out_begins_ends_with_it() {
    let (_folder, profiles) = profiles();
    let (store, _saves, _answer) = prompting_store();
    let vault = Vault::new(store.clone(), records_in(&profiles), Duration::from_secs(5));
    let announced = vault.announce_sign_out().await;
    assert_eq!(vault.save_attempt(attempt()).await, Ok(true));
    vault.request_sign_out(announced);
    assert_eq!(vault.finish_change().await, Ok(()));
    assert_eq!(store.load_attempt(), Ok(None));
}

#[tokio::test]
async fn an_attempt_outlasts_the_end_of_the_one_before_it() {
    let (_folder, profiles) = profiles();
    let (store, _saves, _answer) = prompting_store();
    let vault = Vault::new(store.clone(), records_in(&profiles), Duration::from_secs(5));
    let (earlier, newer) = (attempt(), attempt());
    assert_eq!(vault.save_attempt(earlier).await, Ok(true));
    vault.request_attempt_end();
    assert!(vault.record_attempt_end().await);
    assert_eq!(vault.save_attempt(newer.clone()).await, Ok(true));
    // The removal of the earlier one comes late.
    assert_eq!(vault.remove_attempt().await, Ok(()));

    let restarted = Vault::new(store, records_in(&profiles), Duration::from_secs(5));
    assert_eq!(restarted.load_attempt().await, Ok(Some(newer)));
}
