//! Versions that the server keeps of values that an edit replaced.

use super::*;

#[test]
fn a_kept_version_can_hold_an_empty_value() {
    let mut computer = computer_with_empty_version();
    let versions = Read::table("versions");
    let row = computer.core().read(versions).expect("read").pop();
    assert_eq!(row.expect("a kept version")["value"], Value::Null);
}

#[test]
fn a_kept_version_accepts_only_a_review() {
    let mut computer = computer_with_empty_version();
    let time = "2027-01-01T10:00:00+00:00";
    let review = Change::update("versions", VERSION, object(json!({"reviewed_at": time})))
        .with_from(object(json!({"reviewed_at": null})));
    computer.save(vec![review]);

    let data = object(json!({"reviewed_at": time}));
    let create = Change::insert("versions", id(31), data);
    assert_eq!(refused_column(&mut computer, create), "reviewed_at");

    let rewrite = Change::update("versions", VERSION, object(json!({"value": "Mine"})));
    assert_eq!(refused_column(&mut computer, rewrite), "value");
}

/// A computer that has downloaded a kept version of an empty value.
fn computer_with_empty_version() -> Computer {
    let mut computer = Computer::with_books();
    let version = json!({"id": VERSION, "workspace_id": WORKSPACE, "value": null,
        "reviewed_at": null});
    computer.download(&[("versions", vec![version])], &[]);
    computer
}

/// Saves a change that the catalog does not allow, and names the column.
fn refused_column(computer: &mut Computer, change: Change) -> String {
    let edit = Operation::new(Uuid::new_v4(), Some(WORKSPACE), vec![change]);
    match computer.core().submit(edit) {
        Err(SyncError::ColumnNotWritable { column, .. }) => column,
        result => panic!("the column is writable: {result:?}"),
    }
}

#[test]
fn a_version_without_a_workspace_never_reaches_a_workspace_store() {
    let mut computer = Computer::with_books();
    let version = json!({"id": VERSION, "workspace_id": null, "value": "Kept",
        "reviewed_at": null});
    let server = Answers(|_: &Value| {
        let rows = json!([{"key": VERSION, "version": "9", "row": version}]);
        json!({"serverId": SERVER, "changes": {"versions": rows}, "gone": {}, "more": {},
            "complete": true})
    });
    let error = pull(computer.core(), &server).expect_err("a row of no workspace");
    assert!(matches!(error, SyncError::InvalidValue { .. }), "{error:?}");
    let rows = computer.core().read(Read::table("versions"));
    assert_eq!(rows.expect("read"), Vec::<Row>::new());
}
