//! The workspace on the local server, and queries as the person who pulls it.

use super::*;

/// Workspace on the local server, and a colleague who may read all of it
/// through a Viewer role instead of owning it.
pub struct Server {
    pub db_url: String,
    pub workspace_id: Uuid,
    pub owner_id: Uuid,
    pub person_id: Uuid,
}

impl Server {
    pub fn create() -> Self {
        let server = Self {
            db_url: discover_local_db_url(),
            workspace_id: Uuid::new_v4(),
            owner_id: Uuid::new_v4(),
            person_id: Uuid::new_v4(),
        };
        let slug = format!("sync-capacity-{}", server.workspace_id.simple());
        server.run_as_replica(&format!(
            "INSERT INTO auth.users (id, email, aud, role)
             SELECT id::uuid, id || '@test.dev', 'authenticated', 'authenticated'
             FROM (VALUES ('{owner}'), ('{person}')) AS people (id);
             INSERT INTO public.workspaces (id, owner_id, name, slug)
             VALUES ('{workspace}', '{owner}', 'Sync capacity', '{slug}');
             INSERT INTO public.role_groups (id, workspace_id, name, is_builtin)
             VALUES ('{person}', '{workspace}', 'Global Viewer', true);
             INSERT INTO public.role_group_app_roles (role_group_id, app, role)
             VALUES ('{person}', 'data_sources', 'viewer');
             INSERT INTO public.workspace_memberships (workspace_id, user_id, role_group_id)
             VALUES ('{workspace}', '{owner}', NULL), ('{workspace}', '{person}', '{person}');
             INSERT INTO public.datasets
               (id, workspace_id, owner_id, owner_profile_id, name, source_type)
             SELECT gen_random_uuid(), '{workspace}', '{owner}', '{owner}', 'Dataset ' || n, 'csv_file'
             FROM generate_series(1, {DATASET_COUNT}) n;
             INSERT INTO public.datasets__csv_file
               (dataset_id, workspace_id, size_in_bytes, delimiter)
             SELECT id, workspace_id, 1, ',' FROM public.datasets WHERE workspace_id = '{workspace}';
             INSERT INTO public.dataset_columns (
               dataset_id, workspace_id, original_name, name, original_data_type,
               detected_data_type, data_type, column_idx
             )
             SELECT id, workspace_id, 'column_' || n, 'column_' || n, 'VARCHAR', 'VARCHAR', 'varchar', n
             FROM public.datasets, generate_series(1, {columns}) n WHERE workspace_id = '{workspace}';
             ANALYZE public.datasets; ANALYZE public.dataset_columns; ANALYZE public.datasets__csv_file;",
            owner = server.owner_id,
            person = server.person_id,
            workspace = server.workspace_id,
            columns = COLUMN_COUNT / DATASET_COUNT,
        ));
        server
    }

    /// Runs statements without triggers and foreign keys, which would take
    /// longer than the measurements.
    pub fn run_as_replica(&self, statements: &str) {
        self.connect()
            .batch_execute(&format!(
                "BEGIN; SET LOCAL session_replication_role = replica; {statements} COMMIT;"
            ))
            .expect("change the fixture");
    }

    /// Connects again when an overloaded computer drops a new connection.
    pub fn connect(&self) -> Client {
        for attempt in 1..=20 {
            match Client::connect(&self.db_url, NoTls) {
                Ok(client) => return client,
                Err(error) => println!("connection attempt {attempt} failed: {error}"),
            }
            thread::sleep(Duration::from_millis(250));
        }
        panic!("the local database accepts no connection");
    }

    /// Renames random columns, as other people would while a pull runs.
    pub fn rename_columns(&self, count: i64) {
        self.connect()
            .execute(
                "UPDATE public.dataset_columns SET name = 'renamed_' || gen_random_uuid()
                 WHERE id IN (SELECT id FROM public.dataset_columns WHERE workspace_id = $1
                   ORDER BY random() LIMIT $2)",
                &[&self.workspace_id, &count],
            )
            .expect("rename columns");
    }

    /// Runs a query with the person's own rights.
    pub fn query_as_person(&self, query: &str, payload: &str) -> (Vec<postgres::Row>, QueryTime) {
        let started = Instant::now();
        let mut client = self.connect();
        let connect = started.elapsed();
        let started = Instant::now();
        let mut tx = client.transaction().expect("begin");
        let claims = json!({ "sub": self.person_id, "role": "authenticated" }).to_string();
        tx.execute(
            "SELECT set_config('request.jwt.claims', $1, true)",
            &[&claims],
        )
        .expect("set the claims");
        tx.batch_execute("SET LOCAL ROLE authenticated")
            .expect("take the person's role");
        let rows = tx.query(query, &[&payload]).expect("query as the person");
        let request = started.elapsed();
        (rows, QueryTime { connect, request })
    }

    /// Names by row ID in every table of the fixture.
    pub fn read_names(&self) -> Names {
        let (rows, _) = self.query_as_person(
            "SELECT 'dataset_columns', id::text, name FROM public.dataset_columns WHERE workspace_id = $1::text::uuid
             UNION ALL
             SELECT 'datasets', id::text, name FROM public.datasets WHERE workspace_id = $1::text::uuid
             UNION ALL
             SELECT 'datasets__csv_file', id::text, delimiter FROM public.datasets__csv_file
             WHERE workspace_id = $1::text::uuid",
            &self.workspace_id.to_string(),
        );
        rows.iter()
            .map(|row| {
                let table: &str = row.get(0);
                ((table.to_owned(), row.get(1)), row.get(2))
            })
            .collect()
    }
}

impl Drop for Server {
    fn drop(&mut self) {
        let workspace = self.workspace_id;
        self.run_as_replica(&format!(
            "DELETE FROM public.dataset_columns WHERE workspace_id = '{workspace}';
             DELETE FROM public.datasets__csv_file WHERE workspace_id = '{workspace}';
             DELETE FROM public.datasets WHERE workspace_id = '{workspace}';
             DELETE FROM public.workspace_memberships WHERE workspace_id = '{workspace}';
             DELETE FROM public.role_group_app_roles WHERE role_group_id IN
               (SELECT id FROM public.role_groups WHERE workspace_id = '{workspace}');
             DELETE FROM public.role_groups WHERE workspace_id = '{workspace}';
             DELETE FROM public.workspaces WHERE id = '{workspace}';
             DELETE FROM auth.users WHERE id IN ('{}', '{}');",
            self.owner_id, self.person_id,
        ));
    }
}

/// How long one query of the person took.
pub struct QueryTime {
    /// Includes failed attempts.
    pub connect: Duration,
    /// Includes taking the person's role, as the API does for each request.
    pub request: Duration,
}

/// Address of this checkout's own database. Any other computer is refused.
pub fn discover_local_db_url() -> String {
    let db_url = std::env::var("SUPABASE_POSTGRES_URL").unwrap_or_else(|_| {
        let status = Command::new("supabase")
            .args(["status", "-o", "json"])
            .current_dir(concat!(env!("CARGO_MANIFEST_DIR"), "/../../../.."))
            .output()
            .expect("run `supabase status -o json`");
        let status: Value = serde_json::from_slice(&status.stdout).expect("a running local stack");
        status["DB_URL"].as_str().expect("DB_URL").to_owned()
    });
    let config: Config = db_url.parse().expect("database address");
    let is_local = config.get_hosts().iter().all(|host| {
        matches!(host, Host::Tcp(name) if matches!(name.as_str(), "127.0.0.1" | "localhost"))
    });
    assert!(
        is_local && config.get_hostaddrs().is_empty(),
        "not a local database"
    );
    db_url
}
