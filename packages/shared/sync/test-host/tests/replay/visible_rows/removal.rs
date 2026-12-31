//! What a computer still holds after one of its workspaces is removed.

use super::*;

/// The computer of a person who is a member of two workspaces. One account
/// store serves both.
struct TwoWorkspaces {
    removed: Workspace,
    kept: LocalDbFixture,
}

impl TwoWorkspaces {
    fn new() -> Self {
        let removed = Workspace::new();
        let kept = LocalDbFixture::create();
        let added = Client::connect(&kept.db_url, NoTls)
            .expect("connect")
            .execute(
                "INSERT INTO public.workspace_memberships (workspace_id, user_id, role_group_id)
                 SELECT workspace_id, $2, id FROM public.role_groups
                 WHERE workspace_id = $1 AND name = 'Global Admin'",
                &[&kept.workspace_id, &removed.fixture.author_id],
            )
            .expect("add the person to the second workspace");
        assert_eq!(added, 1);
        Self { removed, kept }
    }

    fn store_path(&self, name: &str) -> PathBuf {
        self.removed.dir.path().join(name)
    }

    fn spawn_removed(&self, start_disconnected: bool) -> SpawnedHost {
        self.spawn(start_disconnected, |_| {})
    }

    /// Starts the host on the second workspace. Of a repeated argument, the
    /// host uses the last one.
    fn spawn_kept(&self, start_disconnected: bool) -> SpawnedHost {
        self.spawn(start_disconnected, |command| {
            command
                .arg("--db-path")
                .arg(self.store_path("kept.sqlite"))
                .args(["--workspace-id", &self.kept.workspace_id.to_string()]);
        })
    }

    fn spawn(&self, start_disconnected: bool, configure: impl FnOnce(&mut Command)) -> SpawnedHost {
        self.removed.spawn(0, |command| {
            command
                .arg("--catalog")
                .arg(repo_root().join("shared/sync/catalog.gen.json"));
            if start_disconnected {
                command.arg("--start-disconnected");
            }
            configure(command);
        })
    }
}

/// Reads the bytes of a database and of its write-ahead log, if it has one.
/// The third file only coordinates open connections.
fn read_database_files(path: &Path) -> (Vec<u8>, Option<Vec<u8>>) {
    let mut log = path.as_os_str().to_owned();
    log.push("-wal");
    let main = fs::read(path).expect("read the database file");
    (main, fs::read(log).ok())
}

fn read_account_rows(host: &SpawnedHost) -> TableRows {
    let mut tables = generated_tables();
    tables.retain(|table| table["scope"]["account"] == true);
    read_tables(host, &tables)
}

#[test]
fn removing_a_workspace_leaves_the_account_and_other_workspaces_unchanged() {
    let computer = TwoWorkspaces::new();
    let kept_host = computer.spawn_kept(false);
    kept_host.download();
    let kept_rows = read_computer(&kept_host);
    assert_eq!(kept_rows["individuals"].len(), 1);
    kept_host.shutdown();

    let host = computer.spawn_removed(false);
    host.download();
    let account_rows = read_account_rows(&host);
    let workspaces: Vec<&String> = account_rows["workspaces"].keys().collect();
    let mut expected = [
        computer.removed.fixture.workspace_id.to_string(),
        computer.kept.workspace_id.to_string(),
    ];
    expected.sort_unstable();
    assert_eq!(workspaces, expected.iter().collect::<Vec<_>>());
    let read_other_files = || {
        ["account.sqlite", "kept.sqlite"]
            .map(|name| read_database_files(&computer.store_path(name)))
    };
    let other_files = read_other_files();

    let (status, body) = host.control_post("/control/remove");
    assert_eq!(status, 200, "remove: {body}");

    assert!(!computer.removed.db_path().exists());
    assert_eq!(read_account_rows(&host), account_rows);
    assert!(read_other_files() == other_files, "another store changed");
    host.shutdown();

    let reopened = computer.spawn_removed(true);
    let (status, body) = reopened.page_request(&json!({ "table": "individuals" }));
    assert_eq!((status, &body["code"]), (409, &json!("not_downloaded")));
    assert_eq!(read_account_rows(&reopened), account_rows);
    reopened.shutdown();

    let kept_host = computer.spawn_kept(true);
    let mut expected = kept_rows;
    expected.extend(account_rows);
    assert_eq!(read_computer(&kept_host), expected);
    kept_host.shutdown();
}
