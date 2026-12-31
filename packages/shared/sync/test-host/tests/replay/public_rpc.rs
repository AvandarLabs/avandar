use postgres::{Client, IsolationLevel, NoTls};
use serde_json::{Value, json};
use tempfile::TempDir;
use uuid::Uuid;

use super::{HostSpawnSpec, LocalDbFixture, SpawnedHost};

#[test]
fn public_pull_installs_records_from_both_pages_in_the_local_store() {
    let fixture = LocalDbFixture::create();
    let mut db = Client::connect(&fixture.db_url, NoTls).expect("connect to local fixture");
    let count = db.execute(
        "INSERT INTO public.individuals (workspace_id, name, concept_id, external_id, status_id)
         SELECT workspace_id, 'Case', concept_id, n::text, status_id
         FROM public.individuals CROSS JOIN generate_series(1, 1000) n
         WHERE id = $1",
        &[&fixture.individual_id],
    ).expect("populate two pages of records");
    assert_eq!(count, 1000);
    let dir = TempDir::new().expect("temporary store");
    let host = SpawnedHost::spawn(&HostSpawnSpec {
        db_url: &fixture.db_url,
        db_path: &dir.path().join("pages.sqlite"),
        workspace_id: fixture.workspace_id,
        person_id: fixture.author_id,
        page_token: &format!("page-{}", Uuid::new_v4().simple()),
        control_token: &format!("ctrl-{}", Uuid::new_v4().simple()),
        port: 0,
        dispatch_log: &dir.path().join("dispatch.jsonl"),
        barrier: None,
        start_disconnected: false,
    });
    assert_eq!(host.control_post("/control/sync").0, 200);
    let log = std::fs::read_to_string(dir.path().join("dispatch.jsonl")).expect("dispatch log");
    let pulls = log
        .lines()
        .filter(|line| line.contains(r#""route":"pull""#));
    assert_eq!(pulls.count(), 3, "server identity, then one request a page");
    let (status, rows) = host.page_request(&json!({ "table": "individuals" }));
    assert_eq!(status, 200);
    assert_eq!(rows.as_array().map(Vec::len), Some(1001));
    host.shutdown();
}

#[test]
fn public_apply_replay_returns_current_row_and_retains_previous_value() {
    let fixture = LocalDbFixture::create();
    let mut client = Client::connect(&fixture.db_url, NoTls).expect("connect local apply fixture");
    let mut transaction = client
        .build_transaction()
        .isolation_level(IsolationLevel::RepeatableRead)
        .start()
        .expect("begin caller transaction");
    transaction
        .batch_execute("SET LOCAL ROLE authenticated")
        .expect("assume caller role");
    transaction
        .query_one(
            "SELECT set_config('request.jwt.claims',$1,true)",
            &[&json!({"sub":fixture.author_id,"role":"authenticated"}).to_string()],
        )
        .expect("configure verified fixture caller");
    let mut operation = json!({
        "contract":1,"workspaceId":fixture.workspace_id,"operationId":Uuid::new_v4(),
        "changes":[{"table":"individuals","key":fixture.individual_id,"kind":"update",
            "from":{"name":"Replay Case Record"},"data":{"name":"First edit"}}]
    });
    let first_bytes = operation.to_string();
    let apply = |tx: &mut postgres::Transaction<'_>, request: &str| -> Value {
        let row = tx
            .query_one(
                "SELECT public.sync_apply(($1::text)::jsonb)::text",
                &[&request],
            )
            .expect("execute public caller apply");
        serde_json::from_str(&row.get::<_, String>(0)).expect("parse public apply response")
    };
    assert_eq!(apply(&mut transaction, &first_bytes)["status"], "accepted");
    operation["operationId"] = json!(Uuid::new_v4());
    operation["changes"][0]["data"]["name"] = json!("Later edit");
    assert_eq!(
        apply(&mut transaction, &operation.to_string())["status"],
        "accepted"
    );
    assert_eq!(
        apply(&mut transaction, &first_bytes)["rows"]["individuals"][0]["name"],
        "Later edit"
    );
    let kept: String = transaction.query_one(
        "SELECT value::text FROM public.sync_replaced_versions WHERE table_id='individuals' AND row_id=$1",
        &[&fixture.individual_id]).expect("read retained prior value").get(0);
    assert_eq!(kept, "\"First edit\"");
    transaction.commit().expect("commit caller operation");
}
