//! The workspace that each comparison runs against, and its server reads.

use super::*;

/// A workspace and the person whose computer is checked against it.
pub struct SharedWorkspace {
    pub workspace: Workspace,
    pub role: Role,
    pub other_workspace_id: Uuid,
    pub person_id: Uuid,
    pub readable_dataset: Uuid,
    pub restricted_dataset: Uuid,
    /// Holds the readable and the restricted dataset.
    pub mixed_layout: Uuid,
    /// Holds only the restricted dataset of the second crosswalk.
    pub restricted_layout: Uuid,
}

impl SharedWorkspace {
    /// Creates a workspace with a viewer, who sees only some of its datasets.
    pub fn new() -> Self {
        Self::with_role(Role::Viewer)
    }

    pub fn with_role(role: Role) -> Self {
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

    pub const fn datasets(&self) -> [Uuid; 2] {
        [self.readable_dataset, self.restricted_dataset]
    }

    pub const fn fixture(&self) -> &LocalDbFixture {
        &self.workspace.fixture
    }

    pub fn connect(&self) -> Client {
        Client::connect(&self.fixture().db_url, NoTls).expect("connect")
    }

    pub fn insert_people(&self, client: &mut Client) {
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

    pub fn insert_datasets(&self, client: &mut Client) {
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
    pub fn insert_layout(&self, client: &mut Client, layout_id: Uuid, datasets: &[Uuid]) {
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

    pub fn share_restricted_dataset(&self) {
        self.share_dataset(self.restricted_dataset, Some(self.person_id));
    }

    /// Lets one person, or the whole workspace, view a dataset.
    pub fn share_dataset(&self, dataset_id: Uuid, person_id: Option<Uuid>) {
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
    pub fn rename_dataset_locally(&self, host: &SpawnedHost, name: &str) {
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

    /// Saves a new name for the workspace on the person's computer. The edit
    /// belongs to the account, so it names no workspace.
    pub fn rename_workspace_locally(&self, host: &SpawnedHost, name: &str) {
        let (status, body) = host.page_request(&json!({
            "operationId": Uuid::new_v4(),
            "changes": [{
                "table": "workspaces",
                "key": self.fixture().workspace_id,
                "kind": "update",
                "data": { "name": name },
            }],
        }));
        assert_eq!(status, 200, "save the edit: {body}");
    }

    pub fn read_workspace_name(&self) -> String {
        self.connect()
            .query_one(
                "SELECT name FROM public.workspaces WHERE id = $1",
                &[&self.fixture().workspace_id],
            )
            .expect("read the workspace")
            .get(0)
    }

    /// Starts the person's computer with the generated catalog.
    pub fn spawn(&self, start_disconnected: bool) -> SpawnedHost {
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
    pub fn read_directly(&self, client: &mut Client, table: &Value) -> BTreeMap<String, Value> {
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
    pub fn read_server(&self) -> TableRows {
        let mut client = self.connect();
        generated_tables()
            .iter()
            .map(|table| (name_of(table), self.read_directly(&mut client, table)))
            .collect()
    }

    /// Returns the tables whose rows differ between the computer and the server.
    pub fn find_differences(&self, host: &SpawnedHost) -> Vec<String> {
        differing_tables(&self.read_server(), &read_computer(host))
    }

    pub fn assert_same_as_server(&self, host: &SpawnedHost) {
        assert_eq!(self.find_differences(host), Vec::<String>::new());
    }

    /// Applies a server change to a downloaded copy, then checks that the next
    /// pull shows it, and that it is still there offline after a restart.
    pub fn assert_follows(&self, change: impl FnOnce(&mut Client)) -> SpawnedHost {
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
