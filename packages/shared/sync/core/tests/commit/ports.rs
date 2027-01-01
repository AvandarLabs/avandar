use super::*;

#[test]
fn six_ports_and_signal_control_preserve_lifecycle_order() {
    let input_json = r#"["start","foreground","wake","network","beforeClose","beforeUpdate"]"#;
    let events: Vec<SignalKind> = serde_json::from_str(input_json).expect("parse signal kinds");
    let mut control = SignalControl::from_events(events.clone());

    let observed = observe_signals(&mut control);
    assert_eq!(observed, events);
    assert_eq!(control.observed(), events.as_slice());
    assert_eq!(
        serde_json::to_string(&observed).expect("serialize observed signals"),
        input_json
    );

    let dir = TempDir::new().expect("tempdir");
    let db_path = dir.path().join("host.sqlite");
    let mut host = Core::open(&db_path, fixture_catalog()).expect("open host");
    assert_eq!(Host::change_seq(&host), 0);
    Host::submit(&mut host, insert_note_op(INSERT_ID, NOTE_ID, "via host")).expect("host submit");
    assert_eq!(Host::change_seq(&host), 1);
    let changes = Host::changes_since(&host, 0);
    assert_eq!(changes.len(), 1);
    assert_eq!(changes[0].tables, vec!["notes".to_owned()]);

    let person = parse_uuid(PERSON_ID);
    let session = StubSession::online(person);
    assert_eq!(session.state(), SessionState::Online { person_id: person });
    assert_eq!(session.person_id(), Some(person));

    let mut profile = StubProfile::new(dir.path());
    let loc = profile
        .open_exclusive("project-1", person)
        .expect("open exclusive profile");
    assert!(profile.open_exclusive("project-1", person).is_err());
    profile.close(&loc).expect("close profile");
    profile.delete(&loc).expect("delete profile");

    let mut files = StubFiles::new(1024 * 1024);
    let file_id = Uuid::new_v4();
    let published = files
        .publish_complete(file_id, b"parquet-bytes", "digest-abc")
        .expect("publish complete file");
    assert_eq!(published.byte_len, 13);
    assert_eq!(
        files.locate_complete(file_id).expect("locate"),
        Some(published.clone())
    );
    assert_eq!(files.free_space_bytes().expect("free space"), 1024 * 1024);

    let mut engine = StubLocalDataEngine::new();
    let imported = engine
        .import_file(file_id, "source-handle-1")
        .expect("stub import");
    assert_eq!(imported.output_file.file_id, file_id);
    let query = engine
        .open_query(std::slice::from_ref(&published))
        .expect("open query handle");
    assert_eq!(query.allowed_files, vec![published]);
    engine.close_query(&query).expect("close query handle");
}
