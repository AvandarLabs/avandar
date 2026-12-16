use super::*;

#[test]
fn review_an_external_offline_unview_survives_a_relaunch() {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().head_sha = "head".to_owned();
    github.remote.lock().unwrap().files = vec![("a.rs".to_owned(), ViewedState::Viewed)];
    let mut harness = rig(github, "develop");
    let empty = snapshot_from_json(EMPTY);
    harness.sync.tick(&empty);
    harness.github.set_offline(true);
    write_local_view(&harness, "a.rs", ViewedStatus::Unviewed);
    harness.sync.tick(&empty);
    let reloaded = SharedRegistry::load(harness.registry.path().to_owned());
    assert_eq!(reloaded.snapshot().queued_viewed.get("a.rs"), Some(&false));

    let ports = SyncPorts {
        api: Box::new(harness.github.clone()),
        checkout: Box::new(harness.checkout.clone()),
        editor: Box::new(harness.editor.clone()),
    };
    let target = harness.sync.viewed.take().unwrap();
    harness.sync =
        GithubSync::new(reloaded, ComparisonKey::parse("develop"), ports).with_viewed(target);
    harness.github.set_offline(false);
    harness.sync.tick(&empty);
    harness.sync.tick(&empty);
    let ReadOutcome::Valid { doc, .. } = read_doc::<ViewedDoc>(&harness.viewed_path) else {
        panic!("expected readable viewed state");
    };
    assert_eq!(doc.files.get("a.rs").unwrap().state, ViewedStatus::Unviewed);
    assert!(
        harness
            .github
            .calls()
            .contains(&"viewed a.rs false".to_owned())
    );
}

#[test]
fn review_followup_external_viewed_changes_without_a_pr_stay_local() {
    assert_unview_stays_local(true);
}

#[test]
fn review_an_unobserved_edit_without_a_pr_stays_local_when_linked() {
    assert_unview_stays_local(false);
}

fn assert_unview_stays_local(observe_before_relink: bool) {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().head_sha = "head".to_owned();
    github.remote.lock().unwrap().files = vec![("a.rs".to_owned(), ViewedState::Viewed)];
    let mut harness = rig(github, "develop");
    let empty = snapshot_from_json(EMPTY);
    harness.sync.tick(&empty);
    harness.registry.session(|session| {
        session.pr = PrState::Unavailable("no open PR".to_owned());
    });
    write_local_view(&harness, "a.rs", ViewedStatus::Unviewed);
    if observe_before_relink {
        harness.sync.tick(&empty);
        assert!(harness.registry.snapshot().queued_viewed.is_empty());
    }
    harness
        .registry
        .session(|session| session.pull_requested = true);
    harness.sync.tick(&empty);
    harness.sync.tick(&empty);
    assert!(
        !harness
            .github
            .calls()
            .contains(&"viewed a.rs false".to_owned())
    );
}

#[test]
fn review_an_unview_written_during_pr_discovery_stays_local() {
    let on_resolve_path = Arc::new(Mutex::new(None::<PathBuf>));
    let github = github_unviewing_during_lookup(Arc::clone(&on_resolve_path));
    github.remote.lock().unwrap().head_sha = "head".to_owned();
    github.remote.lock().unwrap().files = vec![("a.rs".to_owned(), ViewedState::Viewed)];
    let mut harness = rig(github, "develop");
    let empty = snapshot_from_json(EMPTY);
    harness.sync.tick(&empty);
    harness.registry.session(|session| {
        session.pr = PrState::Unavailable("no open PR".to_owned());
        session.pull_requested = true;
        session.viewed.active = false;
    });
    harness.registry.update(|registry| {
        registry.queued_viewed.insert("a.rs".into(), true);
    });
    *on_resolve_path.lock().unwrap() = Some(harness.viewed_path.clone());
    harness.sync.tick(&empty);
    assert!(harness.registry.snapshot().queued_viewed.is_empty());
    assert!(
        !harness
            .github
            .calls()
            .contains(&"viewed a.rs false".to_owned())
    );
}

fn github_unviewing_during_lookup(hook_path: Arc<Mutex<Option<PathBuf>>>) -> FakeGithub {
    FakeGithub {
        on_resolve: Some(Arc::new(move || {
            let path = hook_path.lock().unwrap().take();
            if let Some(path) = path {
                update_doc::<ViewedDoc, ()>(&path, &LockOptions::default(), |doc| {
                    doc.files.insert(
                        "a.rs".into(),
                        ViewedEntry {
                            state: ViewedStatus::Unviewed,
                            content_hash: None,
                            source: ViewedSource::Local,
                            updated_at: "2026-12-07T00:03:00Z".into(),
                        },
                    );
                })
                .unwrap();
            }
        })),
        ..FakeGithub::default()
    }
}

#[test]
fn review_an_unobserved_no_pr_edit_stays_local_across_process_restart() {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().head_sha = "head".to_owned();
    github.remote.lock().unwrap().files = vec![("a.rs".to_owned(), ViewedState::Viewed)];
    let mut harness = rig(github, "develop");
    let empty = snapshot_from_json(EMPTY);
    harness.sync.tick(&empty);

    let no_pr = FakeGithub {
        no_pr: true,
        ..harness.github.clone()
    };
    restart_sync(&mut harness, no_pr);
    harness.sync.tick(&empty);
    assert!(
        harness
            .registry
            .read(|state| matches!(state.session.pr, PrState::Unavailable(_)))
    );
    write_local_view(&harness, "a.rs", ViewedStatus::Unviewed);

    let github = harness.github.clone();
    restart_sync(&mut harness, github);
    harness.sync.tick(&empty);
    harness.sync.tick(&empty);
    assert!(
        !harness
            .github
            .calls()
            .contains(&"viewed a.rs false".to_owned())
    );
}

fn restart_sync(harness: &mut Rig, github: FakeGithub) {
    harness.registry = SharedRegistry::load(harness.registry.path().to_owned());
    let ports = SyncPorts {
        api: Box::new(github),
        checkout: Box::new(harness.checkout.clone()),
        editor: Box::new(harness.editor.clone()),
    };
    let target = harness.sync.viewed.take().unwrap();
    harness.sync = GithubSync::new(
        harness.registry.clone(),
        ComparisonKey::parse("develop"),
        ports,
    )
    .with_viewed(target);
}

#[test]
fn review_a_lookup_error_does_not_discard_external_local_changes() {
    let github = FakeGithub::default();
    github.remote.lock().unwrap().head_sha = "head".to_owned();
    github.remote.lock().unwrap().files = vec![("a.rs".to_owned(), ViewedState::Viewed)];
    let mut harness = rig(github, "develop");
    let empty = snapshot_from_json(EMPTY);
    harness.sync.tick(&empty);
    let failure = FakeGithub {
        pr_lookup_error: Some("HTTP 401: Bad credentials".into()),
        ..harness.github.clone()
    };
    restart_sync(&mut harness, failure);
    harness.sync.tick(&empty);
    write_local_view(&harness, "a.rs", ViewedStatus::Unviewed);
    let github = harness.github.clone();
    restart_sync(&mut harness, github);
    harness.sync.tick(&empty);
    harness.sync.tick(&empty);
    assert!(
        harness
            .github
            .calls()
            .contains(&"viewed a.rs false".to_owned())
    );
}

#[test]
fn review_no_pr_external_unview_cancels_an_unknown_queue_without_a_baseline() {
    let mut harness = rig(FakeGithub::default(), "develop");
    harness.github.remote.lock().unwrap().head_sha = "head".into();
    harness.github.remote.lock().unwrap().files = vec![("a.rs".into(), ViewedState::Unviewed)];
    write_local_view(&harness, "a.rs", ViewedStatus::Viewed);
    harness.registry.update(|registry| {
        registry.queued_viewed.insert("a.rs".into(), true);
    });
    let no_pr = FakeGithub {
        no_pr: true,
        ..harness.github.clone()
    };
    restart_sync(&mut harness, no_pr);
    let empty = snapshot_from_json(EMPTY);
    harness.sync.tick(&empty);
    assert!(harness.registry.snapshot().viewed_baseline.is_none());
    write_local_view(&harness, "a.rs", ViewedStatus::Unviewed);
    let github = harness.github.clone();
    restart_sync(&mut harness, github);
    harness.sync.tick(&empty);
    assert!(harness.registry.snapshot().queued_viewed.is_empty());
}
