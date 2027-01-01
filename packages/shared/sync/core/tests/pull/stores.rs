use super::*;

const GENERATED: &[u8] = include_bytes!("../../../../../../shared/sync/catalog.gen.json");
const ACCOUNT_TABLES: [&str; 4] = [
    "data_catalog_drives",
    "data_catalog_listings",
    "data_catalog_listings__relation_columns",
    "workspaces",
];

fn generated() -> Catalog {
    Catalog::parse(GENERATED, uuid(WORKSPACE_ID), uuid(PERSON_ID)).expect("generated catalog")
}

/// Columns of a table in catalog order, read from the generated file itself.
fn relation(table: &Value) -> Value {
    let columns: Vec<_> = table["columns"]
        .as_array()
        .expect("columns")
        .iter()
        .map(|column| column["name"].clone())
        .collect();
    let scope = if table["scope"]["account"] == true {
        json!("account")
    } else {
        table["scope"].clone()
    };
    json!({"columns": columns, "scope": scope, "digests": {}})
}

#[test]
fn account_and_workspace_stores_send_separate_exact_requests() {
    let source: Value = serde_json::from_slice(GENERATED).expect("generated JSON");
    let tables = source["tables"].as_array().expect("tables");
    let stores = [
        (generated().for_account(), Value::Null, 4),
        (
            generated().for_workspace(),
            json!(WORKSPACE_ID),
            tables.len() - 4,
        ),
    ];
    for (catalog, workspace_id, count) in stores {
        let server = ComparisonServer::new(ServerRows::new());
        let mut core = Computer::new(catalog).open();
        pull(&mut core, &server).expect("pull one scope");

        let is_account = workspace_id.is_null();
        let groups: Map<String, Value> = tables
            .iter()
            .filter(|table| {
                ACCOUNT_TABLES.contains(&table["name"].as_str().expect("name")) == is_account
            })
            .map(|table| {
                (
                    table["name"].as_str().expect("name").to_owned(),
                    relation(table),
                )
            })
            .collect();
        assert_eq!(groups.len(), count);
        let expected = json!({"contract": 1, "serverId": null, "workspaceId": workspace_id,
            "groups": groups, "keys": {}});
        assert_eq!(server.take_requests()[0], expected);
        for name in ACCOUNT_TABLES {
            let read = core.read(Read::table(name));
            assert_eq!(read.is_ok(), is_account, "{name}: {read:?}");
        }
    }
}

#[test]
fn a_catalog_that_mixes_both_scopes_does_not_open() {
    let dir = TempDir::new().expect("tempdir");
    let path = dir.path().join("mixed.sqlite");
    let mut without_workspace = generated().for_workspace();
    without_workspace.workspace_id = None;
    let mut account_with_workspace = generated().for_account();
    account_with_workspace.workspace_id = Some(uuid(WORKSPACE_ID));
    for catalog in [generated(), without_workspace, account_with_workspace] {
        assert!(matches!(
            Core::open(&path, catalog),
            Err(SyncError::InvalidCatalog { .. })
        ));
    }
    assert!(!path.exists(), "a refused catalog leaves no file behind");
}

#[test]
fn an_account_edit_is_saved_only_in_the_account_store() {
    let server = ComparisonServer::new(ServerRows::new());
    let create = |workspace_id| {
        let data = json!({"name": "New", "slug": "new"});
        let data = serde_json::from_value(data).expect("column values");
        let create = Change::insert("workspaces", uuid(&id(1)), data);
        Operation::new(Uuid::new_v4(), workspace_id, vec![create])
    };
    let mut core = Computer::new(generated().for_account()).open();
    pull(&mut core, &server).expect("pull the account");
    let receipt = core.submit(create(None)).expect("save");
    assert_eq!(receipt.rows[0]["name"], "New");

    let mut core = Computer::new(generated().for_workspace()).open();
    let result = core.submit(create(Some(uuid(WORKSPACE_ID))));
    assert!(
        matches!(&result, Err(SyncError::UnknownTable { table }) if table == "workspaces"),
        "{result:?}"
    );
    assert!(core.operations().expect("operations").is_empty());
}

#[test]
fn a_view_names_its_key_columns_and_a_table_does_not() {
    let mut json = catalog_json();
    let view = json["tables"].as_array_mut().expect("tables").pop();
    json["views"] = json!([view]);
    let server = ComparisonServer::new(ServerRows::new());
    let mut core = Computer::new(catalog_from(&json)).open();
    pull(&mut core, &server).expect("pull a table and a view");
    let groups = &server.take_requests()[0]["groups"];
    assert_eq!(groups["labels"]["keyColumns"], json!(["id"]));
    assert_eq!(groups["folders"].get("keyColumns"), None);
}
