//! Compares every table of the generated catalog, as one person's computer
//! holds it, with what the server lets the same person read directly.

#[path = "visible_rows/removal.rs"]
mod removal;
#[path = "visible_rows/roles.rs"]
mod roles;

use super::held_pull::Workspace;
use super::*;
use roles::Role;

/// Name of the dataset that follows the workspace-wide roles.
const OPEN_DATASET: &str = "Open list";

/// Name of the dataset that only its owner and shares can open.
const RESTRICTED_DATASET: &str = "Restricted list";

/// Comparable rows by table and row ID.
type TableRows = BTreeMap<String, BTreeMap<String, Value>>;

/// A workspace and the person whose computer is checked against it.
struct SharedWorkspace {
    workspace: Workspace,
    role: Role,
    other_workspace_id: Uuid,
    person_id: Uuid,
    readable_dataset: Uuid,
    restricted_dataset: Uuid,
    /// Holds the readable and the restricted dataset.
    mixed_layout: Uuid,
    /// Holds only the restricted dataset of the second crosswalk.
    restricted_layout: Uuid,
}

impl SharedWorkspace {
    /// Creates a workspace with a viewer, who sees only some of its datasets.
    fn new() -> Self {
        Self::with_role(Role::Viewer)
    }

    fn with_role(role: Role) -> Self {
        let workspace = Workspace::new();
        let person_id = match role {
            Role::Owner => workspace.fixture.author_id,
            Role::Admin | Role::Editor | Role::Viewer | Role::SingleShare | Role::Stranger => {
                Uuid::new_v4()
            }
        };
        let shared = Self {
            workspace,
            role,
            other_workspace_id: Uuid::new_v4(),
            person_id,
            readable_dataset: Uuid::new_v4(),
            restricted_dataset: Uuid::new_v4(),
            mixed_layout: Uuid::new_v4(),
            restricted_layout: Uuid::new_v4(),
        };
        let mut client = shared.connect();
        shared.insert_people(&mut client);
        shared.insert_datasets(&mut client);
        if role == Role::SingleShare {
            shared.share_dataset(shared.readable_dataset, Some(shared.person_id));
        }
        shared.insert_layout(&mut client, shared.mixed_layout, &shared.datasets());
        shared.insert_layout(
            &mut client,
            shared.restricted_layout,
            &[shared.restricted_dataset],
        );
        shared
    }

    const fn datasets(&self) -> [Uuid; 2] {
        [self.readable_dataset, self.restricted_dataset]
    }

    const fn fixture(&self) -> &LocalDbFixture {
        &self.workspace.fixture
    }

    fn connect(&self) -> Client {
        Client::connect(&self.fixture().db_url, NoTls).expect("connect")
    }

    fn insert_people(&self, client: &mut Client) {
        let (owner, workspace_id) = (self.fixture().author_id, self.fixture().workspace_id);
        let email = format!("sync-person-{}@test.dev", self.person_id.simple());
        client
            .execute(
                "INSERT INTO auth.users (id, email, aud, role)
                 VALUES ($1, $2, 'authenticated', 'authenticated')
                 ON CONFLICT (id) DO NOTHING",
                &[&self.person_id, &email],
            )
            .expect("insert the person");
        let slug = format!("sync-other-{}", self.other_workspace_id.simple());
        client
            .execute(
                "INSERT INTO public.workspaces (id, owner_id, name, slug)
                 VALUES ($1, $2, 'Other workspace', $3)",
                &[&self.other_workspace_id, &owner, &slug],
            )
            .expect("insert the other workspace");
        self.insert_membership(client);
        client
            .execute(
                "INSERT INTO public.user_profiles
                   (user_id, workspace_id, membership_id, full_name, display_name)
                 SELECT user_id, workspace_id, id, 'Sync Person', 'Sync Person'
                 FROM public.workspace_memberships
                 WHERE workspace_id = $1
                 ON CONFLICT DO NOTHING",
                &[&workspace_id],
            )
            .expect("insert the profiles");
    }

    fn insert_datasets(&self, client: &mut Client) {
        for (id, name, is_restricted) in [
            (self.readable_dataset, OPEN_DATASET, false),
            (self.restricted_dataset, RESTRICTED_DATASET, true),
        ] {
            client
                .execute(
                    "INSERT INTO public.datasets (
                       id, workspace_id, owner_id, owner_profile_id, name, source_type, is_restricted
                     )
                     SELECT $1, workspace_id, user_id, id, $5, 'csv_file', $4
                     FROM public.user_profiles WHERE workspace_id = $2 AND user_id = $3",
                    &[
                        &id,
                        &self.fixture().workspace_id,
                        &self.fixture().author_id,
                        &is_restricted,
                        &name,
                    ],
                )
                .expect("insert a dataset");
        }
    }

    /// Adds a crosswalk with one layout that holds the datasets and one mapping.
    fn insert_layout(&self, client: &mut Client, layout_id: Uuid, datasets: &[Uuid]) {
        let workspace_id = self.fixture().workspace_id;
        let (crosswalk_id, column_id) = (Uuid::new_v4(), Uuid::new_v4());
        client
            .execute(
                "INSERT INTO public.crosswalks (id, workspace_id, owner_id, owner_profile_id, name)
                 SELECT $1, workspace_id, user_id, id, 'Combined list'
                 FROM public.user_profiles WHERE workspace_id = $2 AND user_id = $3",
                &[&crosswalk_id, &workspace_id, &self.fixture().author_id],
            )
            .expect("insert a crosswalk");
        client
            .execute(
                "INSERT INTO public.crosswalks__layouts
                   (id, workspace_id, crosswalk_id, signature, column_names)
                 VALUES ($1, $2, $3, 'l1.0000000000000001', array['case_id'])",
                &[&layout_id, &workspace_id, &crosswalk_id],
            )
            .expect("insert a layout");
        client
            .execute(
                "INSERT INTO public.crosswalks__columns
                   (id, workspace_id, crosswalk_id, name, position, data_type)
                 VALUES ($1, $2, $3, 'case_id', 0, 'varchar')",
                &[&column_id, &workspace_id, &crosswalk_id],
            )
            .expect("insert a column");
        client
            .execute(
                "INSERT INTO public.crosswalks__mappings
                   (workspace_id, crosswalk_id, layout_id, column_id, fill, status, confidence, reason)
                 VALUES ($1, $2, $3, $4, '{\"version\":1,\"kind\":\"empty\"}',
                   'suggested', 0.9, 'name_and_type')",
                &[&workspace_id, &crosswalk_id, &layout_id, &column_id],
            )
            .expect("insert a mapping");
        for dataset_id in datasets {
            client
                .execute(
                    "INSERT INTO public.crosswalks__datasets
                       (workspace_id, crosswalk_id, dataset_id, layout_id)
                     VALUES ($1, $2, $3, $4)",
                    &[&workspace_id, &crosswalk_id, dataset_id, &layout_id],
                )
                .expect("add a dataset to the layout");
        }
    }

    fn share_restricted_dataset(&self) {
        self.share_dataset(self.restricted_dataset, Some(self.person_id));
    }

    /// Lets one person, or the whole workspace, view a dataset.
    fn share_dataset(&self, dataset_id: Uuid, person_id: Option<Uuid>) {
        let principal_type = person_id.map_or("workspace", |_| "user");
        self.connect()
            .execute(
                "INSERT INTO public.resource_shares
                   (workspace_id, resource_type, resource_id, principal_type, principal_id, role)
                 VALUES ($1, 'dataset', $2, $3::text::public.share_principal_type, $4, 'viewer')",
                &[
                    &self.fixture().workspace_id,
                    &dataset_id,
                    &principal_type,
                    &person_id,
                ],
            )
            .expect("share a dataset");
    }

    /// Saves a new name for the readable dataset on the person's computer.
    fn rename_dataset_locally(&self, host: &SpawnedHost, name: &str) {
        let (status, body) = host.page_request(&json!({
            "operationId": Uuid::new_v4(),
            "workspaceId": self.fixture().workspace_id,
            "changes": [{
                "table": "datasets",
                "key": self.readable_dataset,
                "kind": "update",
                "data": { "name": name },
            }],
        }));
        assert_eq!(status, 200, "save the edit: {body}");
    }

    /// Starts the person's computer with the generated catalog.
    fn spawn(&self, start_disconnected: bool) -> SpawnedHost {
        self.workspace.spawn_as(self.person_id, 0, |command| {
            command
                .arg("--catalog")
                .arg(repo_root().join("shared/sync/catalog.gen.json"));
            if start_disconnected {
                command.arg("--start-disconnected");
            }
        })
    }

    /// Reads a table on the server under the person's own row policies.
    fn read_directly(&self, client: &mut Client, table: &Value) -> BTreeMap<String, Value> {
        let columns: Vec<String> = columns_of(table)
            .map(|(name, _)| format!("\"{name}\""))
            .collect();
        let name = table["name"].as_str().expect("table name");
        let filter = table["scope"]["column"]
            .as_str()
            .map_or_else(String::new, |column| {
                format!("WHERE \"{column}\" = '{}'", self.fixture().workspace_id)
            });
        let claims = json!({ "sub": self.person_id, "role": "authenticated" }).to_string();
        let mut tx = client.transaction().expect("begin");
        tx.execute(
            "SELECT set_config('request.jwt.claims', $1, true)",
            &[&claims],
        )
        .expect("set the claims");
        tx.batch_execute("SET LOCAL TIME ZONE 'UTC'; SET LOCAL ROLE authenticated")
            .expect("take the person's role");
        let query = format!(
            "SELECT to_jsonb(r)::text FROM (SELECT {} FROM public.\"{name}\" {filter}) r",
            columns.join(", ")
        );
        let rows = tx.query(&query, &[]).expect("read directly");
        rows.iter()
            .map(|row| {
                let text: String = row.get(0);
                serde_json::from_str(&text).expect("row JSON")
            })
            .map(|row| comparable_row(table, &row))
            .collect()
    }

    /// Reads every table on the server under the person's own row policies.
    fn read_server(&self) -> TableRows {
        let mut client = self.connect();
        generated_tables()
            .iter()
            .map(|table| (name_of(table), self.read_directly(&mut client, table)))
            .collect()
    }

    /// Returns the tables whose rows differ between the computer and the server.
    fn find_differences(&self, host: &SpawnedHost) -> Vec<String> {
        differing_tables(&self.read_server(), &read_computer(host))
    }

    fn assert_same_as_server(&self, host: &SpawnedHost) {
        assert_eq!(self.find_differences(host), Vec::<String>::new());
    }

    /// Applies a server change to a downloaded copy, then checks that the next
    /// pull shows it, and that it is still there offline after a restart.
    fn assert_follows(&self, change: impl FnOnce(&mut Client)) -> SpawnedHost {
        let host = self.spawn(false);
        host.download();
        self.assert_same_as_server(&host);

        change(&mut self.connect());
        assert_ne!(
            self.find_differences(&host),
            Vec::<String>::new(),
            "the change must alter what the person can read"
        );
        host.download();
        self.assert_same_as_server(&host);
        host.shutdown();

        let reopened = self.spawn(true);
        self.assert_same_as_server(&reopened);
        reopened
    }
}

impl Drop for SharedWorkspace {
    fn drop(&mut self) {
        if let Ok(mut client) = Client::connect(&self.fixture().db_url, NoTls) {
            for workspace_id in [self.fixture().workspace_id, self.other_workspace_id] {
                let _ = client.execute(
                    "DELETE FROM public.subscriptions WHERE workspace_id = $1",
                    &[&workspace_id],
                );
                let _ = client.execute(
                    "DELETE FROM public.workspaces WHERE id = $1",
                    &[&workspace_id],
                );
            }
            let _ = client.execute("DELETE FROM auth.users WHERE id = $1", &[&self.person_id]);
        }
    }
}

fn generated_tables() -> Vec<Value> {
    let path = repo_root().join("shared/sync/catalog.gen.json");
    let text = fs::read_to_string(path).expect("generated catalog");
    let catalog: Value = serde_json::from_str(&text).expect("catalog JSON");
    catalog["tables"].as_array().expect("tables").clone()
}

fn name_of(table: &Value) -> String {
    table["name"].as_str().expect("table name").to_owned()
}

/// Reads every table from the computer's own copy.
fn read_computer(host: &SpawnedHost) -> TableRows {
    read_tables(host, &generated_tables())
}

fn read_tables(host: &SpawnedHost, tables: &[Value]) -> TableRows {
    tables
        .iter()
        .map(|table| {
            let name = name_of(table);
            let rows = read_table(host, &name);
            let rows = rows.iter().map(|row| comparable_row(table, row)).collect();
            (name, rows)
        })
        .collect()
}

/// Names each table that differs, with its first missing or different row.
fn differing_tables(expected: &TableRows, on_computer: &TableRows) -> Vec<String> {
    expected
        .iter()
        .filter(|(name, rows)| on_computer.get(*name) != Some(rows))
        .map(|(name, rows)| {
            let held = &on_computer[name];
            let first = rows.iter().find(|(key, row)| held.get(*key) != Some(row));
            format!("{name}: {first:?}")
        })
        .collect()
}

fn columns_of(table: &Value) -> impl Iterator<Item = (&str, &str)> {
    let columns = table["columns"].as_array().expect("columns");
    columns.iter().map(|column| {
        (
            column["name"].as_str().expect("column name"),
            column["columnType"].as_str().expect("column type"),
        )
    })
}

/// Returns the row by its ID, without differences that only concern how the
/// two sides print a time or a number.
fn comparable_row(table: &Value, row: &Value) -> (String, Value) {
    let key = row["id"]
        .as_str()
        .or_else(|| row[table["primaryKey"].as_str().expect("primary key")].as_str())
        .expect("row ID")
        .to_owned();
    let values = columns_of(table)
        .map(|(name, column_type)| (name.to_owned(), comparable_value(column_type, &row[name])))
        .collect();
    (key, Value::Object(values))
}

fn comparable_value(column_type: &str, value: &Value) -> Value {
    match (column_type, value) {
        ("timestamp", Value::String(text)) => {
            let text = text.trim_end_matches("+00:00").trim_end_matches('Z');
            let (seconds, fraction) = text.split_once('.').unwrap_or((text, ""));
            json!(format!("{seconds}.{fraction:0<6}"))
        }
        ("integer" | "numeric" | "real", Value::String(text)) => {
            json!(text.parse::<f64>().expect("number"))
        }
        ("integer" | "numeric" | "real", Value::Number(number)) => json!(number.as_f64()),
        _ => value.clone(),
    }
}

fn read_table(host: &SpawnedHost, table: &str) -> Vec<Value> {
    let (status, rows) = host.page_request(&json!({ "table": table }));
    assert_eq!(status, 200, "read {table}: {rows}");
    rows.as_array().expect("rows").clone()
}

fn has_row(host: &SpawnedHost, table: &str, column: &str, id: Uuid) -> bool {
    read_table(host, table)
        .iter()
        .any(|row| row[column] == json!(id))
}

/// Tells whether the person sees the layout, and checks its mapping agrees.
fn has_layout(host: &SpawnedHost, layout_id: Uuid) -> bool {
    let is_visible = has_row(host, "crosswalks__layouts", "id", layout_id);
    let has_mapping = has_row(host, "crosswalks__mappings", "layout_id", layout_id);
    assert_eq!(has_mapping, is_visible, "a mapping follows its layout");
    is_visible
}

#[test]
fn account_and_workspace_tables_answer_only_after_their_first_download() {
    let shared = SharedWorkspace::new();
    let host = shared.spawn(false);
    for table in ["workspaces", "concepts"] {
        let (status, body) = host.page_request(&json!({ "table": table }));
        assert_eq!((status, &body["code"]), (409, &json!("not_downloaded")));
    }

    host.download();

    let workspace_id = shared.fixture().workspace_id;
    assert!(has_row(&host, "workspaces", "id", workspace_id));
    assert!(!has_row(
        &host,
        "workspaces",
        "id",
        shared.other_workspace_id
    ));
    assert_eq!(read_table(&host, "concepts").len(), 1);
    shared.assert_same_as_server(&host);
}

#[test]
fn a_save_to_an_account_table_is_refused_and_leaves_nothing_waiting() {
    let shared = SharedWorkspace::new();
    let host = shared.spawn(false);
    host.download();
    let workspace_id = shared.fixture().workspace_id;

    let (status, body) = host.page_request(&json!({
        "operationId": Uuid::new_v4(),
        "workspaceId": workspace_id,
        "changes": [{
            "table": "workspaces",
            "key": workspace_id,
            "kind": "update",
            "data": { "name": "Renamed" },
        }],
    }));

    assert_eq!(
        (status, &body["code"]),
        (422, &json!("local_commit_failed"))
    );
    let (_, operations) = host.control_get("/control/operations");
    assert_eq!(operations, json!([]));
}

#[test]
fn account_data_updates_while_a_workspace_edit_cannot_be_sent() {
    let shared = SharedWorkspace::new();
    let host = shared.spawn(false);
    host.download();
    shared.rename_dataset_locally(&host, "Unsendable");
    // The server cannot read this request, so every attempt to send it fails.
    let damaged = rusqlite::Connection::open(shared.workspace.db_path())
        .expect("open the store")
        .execute(
            "UPDATE operations SET request_bytes = CAST('{}' AS BLOB)",
            [],
        )
        .expect("damage the waiting request");
    assert_eq!(damaged, 1);
    shared.rename_workspaces(&mut shared.connect(), "Renamed on the server");

    let (status, body) = host.control_post("/control/sync");

    assert_eq!(status, 503, "the send error is still reported: {body}");
    let names: Vec<Value> = read_table(&host, "workspaces")
        .iter()
        .map(|row| row["name"].clone())
        .collect();
    assert_eq!(names, ["Renamed on the server"]);
    let (_, operations) = host.control_get("/control/operations");
    assert_eq!(operations[0]["state"], "waiting", "{operations}");
}

#[test]
fn a_new_share_brings_the_dataset_and_its_layout() {
    let shared = SharedWorkspace::new();

    let host = shared.assert_follows(|_| shared.share_restricted_dataset());

    assert!(has_row(&host, "datasets", "id", shared.restricted_dataset));
    assert!(has_layout(&host, shared.restricted_layout));
}

#[test]
fn a_withdrawn_share_removes_the_dataset_and_its_layout() {
    let shared = SharedWorkspace::new();
    shared.share_restricted_dataset();

    let host = shared.assert_follows(|client| {
        client
            .execute(
                "DELETE FROM public.resource_shares WHERE principal_id = $1",
                &[&shared.person_id],
            )
            .expect("withdraw the share");
    });

    assert!(!has_row(&host, "datasets", "id", shared.restricted_dataset));
    assert!(!has_layout(&host, shared.restricted_layout));
    assert!(has_layout(&host, shared.mixed_layout));
}

#[test]
fn a_changed_plan_replaces_the_old_one() {
    let shared = SharedWorkspace::new();
    shared
        .connect()
        .execute(
            "INSERT INTO public.subscriptions (
               workspace_id, subscription_owner_id, feature_plan_type, subscription_status,
               max_seats_allowed
             ) VALUES ($1, $2, 'free', 'active', 2)",
            &[&shared.fixture().workspace_id, &shared.fixture().author_id],
        )
        .expect("insert the plan");

    let host = shared.assert_follows(|client| {
        client
            .execute(
                "UPDATE public.subscriptions
                 SET feature_plan_type = 'premium', max_seats_allowed = 9
                 WHERE workspace_id = $1",
                &[&shared.fixture().workspace_id],
            )
            .expect("change the plan");
    });

    let plans = read_table(&host, "subscriptions");
    assert_eq!(plans.len(), 1);
    assert_eq!(plans[0]["feature_plan_type"], "premium");
}

#[test]
fn moving_a_dataset_to_another_layout_hides_the_old_layout() {
    let shared = SharedWorkspace::new();
    let new_layout = Uuid::new_v4();
    shared
        .connect()
        .execute(
            "INSERT INTO public.crosswalks__layouts
               (id, workspace_id, crosswalk_id, signature, column_names)
             SELECT $1, workspace_id, crosswalk_id, 'l1.0000000000000002', array['CaseNo']
             FROM public.crosswalks__layouts WHERE id = $2",
            &[&new_layout, &shared.mixed_layout],
        )
        .expect("insert the new layout");

    let host = shared.assert_follows(|client| {
        client
            .execute(
                "UPDATE public.crosswalks__datasets SET layout_id = $1 WHERE dataset_id = $2",
                &[&new_layout, &shared.readable_dataset],
            )
            .expect("move the dataset");
    });

    assert!(!has_layout(&host, shared.mixed_layout));
    assert!(has_row(&host, "crosswalks__layouts", "id", new_layout));
}

#[test]
fn a_restored_server_replaces_what_the_computer_held() {
    let shared = SharedWorkspace::new();
    shared.share_restricted_dataset();
    let host = shared.spawn(false);
    host.download();
    host.shutdown();

    // A restored server has a new identity and lacks the later changes.
    for name in ["workspace.sqlite", "account.sqlite"] {
        let path = shared.workspace.dir.path().join(name);
        let updated = rusqlite::Connection::open(path)
            .expect("open the store")
            .execute(
                "UPDATE state SET server_id = ?1",
                [Uuid::new_v4().to_string()],
            )
            .expect("replace the known server");
        assert_eq!(updated, 1);
    }
    shared
        .connect()
        .execute(
            "DELETE FROM public.datasets WHERE id = $1",
            &[&shared.restricted_dataset],
        )
        .expect("lose the later dataset");
    let host = shared.spawn(false);
    assert!(has_row(&host, "datasets", "id", shared.restricted_dataset));

    host.download();
    shared.assert_same_as_server(&host);
    host.shutdown();
    shared.assert_same_as_server(&shared.spawn(true));
}

#[test]
fn a_deleted_dataset_takes_its_dependent_rows_with_it() {
    let shared = SharedWorkspace::new();
    shared
        .connect()
        .execute(
            "INSERT INTO public.dataset_columns (
               dataset_id, workspace_id, original_name, name, original_data_type,
               detected_data_type, data_type, column_idx
             ) VALUES ($1, $2, 'case_id', 'case_id', 'VARCHAR', 'VARCHAR', 'varchar', 0)",
            &[&shared.readable_dataset, &shared.fixture().workspace_id],
        )
        .expect("insert a dataset column");

    let host = shared.assert_follows(|client| {
        client
            .execute(
                "DELETE FROM public.datasets WHERE id = $1",
                &[&shared.readable_dataset],
            )
            .expect("delete the dataset");
    });

    for table in ["datasets", "dataset_columns", "crosswalks__datasets"] {
        assert_eq!(read_table(&host, table), Vec::<Value>::new(), "{table}");
    }
}

#[test]
fn losing_the_last_readable_dataset_hides_its_layout_while_an_edit_waits() {
    let shared = SharedWorkspace::new();
    let host = shared.spawn(false);
    host.download();
    assert!(has_layout(&host, shared.mixed_layout));
    shared.rename_dataset_locally(&host, "Renamed offline");

    shared
        .connect()
        .execute(
            "DELETE FROM public.crosswalks__datasets WHERE layout_id = $1 AND dataset_id = $2",
            &[&shared.mixed_layout, &shared.readable_dataset],
        )
        .expect("remove the last readable dataset");
    host.download();

    // Only the computer knows the edit, so it alone may differ from the server.
    let mut expected = shared.read_server();
    let dataset = expected
        .get_mut("datasets")
        .and_then(|rows| rows.get_mut(&shared.readable_dataset.to_string()))
        .expect("the dataset itself stays readable");
    dataset["name"] = json!("Renamed offline");
    let assert_expected = |host: &SpawnedHost| {
        assert!(!has_layout(host, shared.mixed_layout));
        let differences = differing_tables(&expected, &read_computer(host));
        assert_eq!(differences, Vec::<String>::new());
    };
    assert_expected(&host);
    host.shutdown();
    assert_expected(&shared.spawn(true));
}
