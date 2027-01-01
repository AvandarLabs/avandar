//! The computer of the person who pulls, and what it can read meanwhile.

use super::*;

/// The person's computer. Like a host, it shares one core between the pull and
/// everything else, and never keeps it during a request.
pub struct Computer<'a> {
    pub server: &'a Server,
    pub dir: TempDir,
    pub core: Mutex<Core>,
}

impl<'a> Computer<'a> {
    pub fn new(server: &'a Server) -> Self {
        let dir = TempDir::new().expect("tempdir");
        let core = open_store(server, &dir.path().join("data.sqlite"));
        Self {
            server,
            dir,
            core: Mutex::new(core),
        }
    }

    pub fn core(&self) -> MutexGuard<'_, Core> {
        self.core.lock().expect("core lock")
    }

    pub fn read_names(&self) -> Names {
        read_names(&self.core()).expect("read the complete copy")
    }

    /// Opens the store as it would be found if the core stopped right now.
    pub fn read_after_stopping_here(&self) -> Result<Names, SyncError> {
        let copy = TempDir::new().expect("tempdir");
        for name in ["data.sqlite", "data.sqlite-wal"] {
            fs::copy(self.dir.path().join(name), copy.path().join(name)).expect("copy the store");
        }
        read_names(&open_store(self.server, &copy.path().join("data.sqlite")))
    }

    /// Pulls until the copy is complete. `before_request` runs ahead of each
    /// request with the number of replies so far.
    pub fn pull(&self, before_request: impl FnMut(usize)) -> Measurements {
        self.measure_pull(Measurements::default(), before_request)
    }

    /// Pulls everything again, as after the server was restored from a backup.
    /// A read and a save arrive while the last reply is installed.
    pub fn replace_all(&self) -> Measurements {
        let updated = rusqlite::Connection::open(self.dir.path().join("data.sqlite"))
            .and_then(|store| {
                let other_server = Uuid::new_v4().to_string();
                store.execute("UPDATE state SET server_id = ?1", [other_server])
            })
            .expect("replace the known server");
        assert_eq!(updated, 1);
        let measured = Measurements {
            is_used_during_install: true,
            ..Measurements::default()
        };
        self.measure_pull(measured, |_| {})
    }

    pub fn measure_pull(
        &self,
        mut measured: Measurements,
        mut before_request: impl FnMut(usize),
    ) -> Measurements {
        let started = Instant::now();
        let mut state = {
            let mut core = self.core();
            pull::prepare(&mut core).expect("prepare")
        };
        measured.prepare = started.elapsed();
        loop {
            before_request(measured.request_count);
            let reply = measured.send(self.server, &state);
            let (step, install_time) = self.install(state, reply, &mut measured);
            measured.longest_install = measured.longest_install.max(install_time);
            match step {
                PullStep::Continue(next_state) => state = next_state,
                PullStep::Installed => return measured,
            }
        }
    }

    /// Installs one reply, and measures how long a read and a save that arrive
    /// meanwhile wait for the core.
    pub fn install(
        &self,
        state: PullRequestState,
        reply: PullResponse,
        measured: &mut Measurements,
    ) -> (PullStep, Duration) {
        let is_last = matches!(&reply, PullResponse::Page(page) if page.complete);
        let mut core = self.core();
        thread::scope(|scope| {
            let waiting = (is_last && measured.is_used_during_install).then(|| {
                (
                    scope.spawn(|| timed(|| self.read_one_dataset())),
                    scope.spawn(|| timed(|| self.save_one_dataset())),
                )
            });
            let started = Instant::now();
            let step = pull::install(&mut core, state, reply).expect("install");
            let install_time = started.elapsed();
            drop(core);
            if let Some((read, save)) = waiting {
                measured.read_wait = read.join().expect("read during the install");
                measured.save_wait = save.join().expect("save during the install");
            }
            (step, install_time)
        })
    }

    pub fn read_one_dataset(&self) {
        let read = Read::table("datasets__csv_file").filter_eq("delimiter", json!("none"));
        let result = self.core().read(read);
        match result {
            Ok(_) | Err(SyncError::NotDownloaded) => {}
            Err(error) => panic!("read while pulling: {error}"),
        }
    }

    pub fn save_one_dataset(&self) {
        let mut core = self.core();
        let dataset = &core.read(Read::table("datasets")).expect("datasets")[0];
        let key = dataset["id"].as_str().expect("ID").parse().expect("UUID");
        let edit = Row::from_iter([("description".to_owned(), json!("Edited offline"))]);
        core.submit(Operation::new(
            Uuid::new_v4(),
            Some(self.server.workspace_id),
            vec![Change::update("datasets", key, edit)],
        ))
        .expect("save while pulling");
    }

    /// Reads at the rate of a screen until `work` ends. Returns the longest
    /// time that one of these reads took.
    pub fn with_heartbeat<T>(&self, work: impl FnOnce() -> T) -> (T, Duration) {
        let is_done = AtomicBool::new(false);
        thread::scope(|scope| {
            let heartbeat = scope.spawn(|| {
                let mut longest = Duration::ZERO;
                while !is_done.load(Ordering::SeqCst) {
                    longest = longest.max(timed(|| self.read_one_dataset()));
                    thread::sleep(Duration::from_millis(16));
                }
                longest
            });
            let result = {
                let _stop = StopOnDrop(&is_done);
                work()
            };
            (result, heartbeat.join().expect("heartbeat"))
        })
    }
}

/// Ends the heartbeat also when an assertion fails, which would otherwise wait
/// for it forever.
pub struct StopOnDrop<'a>(&'a AtomicBool);

impl Drop for StopOnDrop<'_> {
    fn drop(&mut self) {
        self.0.store(true, Ordering::SeqCst);
    }
}

pub fn open_store(server: &Server, path: &Path) -> Core {
    let catalog = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("../../../..")
        .join("shared/sync/catalog.gen.json");
    let bytes = fs::read(catalog).expect("generated catalog");
    let catalog = Catalog::parse(&bytes, server.workspace_id, server.person_id).expect("catalog");
    Core::open(path, catalog.for_workspace()).expect("open the store")
}

pub fn read_names(core: &Core) -> Result<Names, SyncError> {
    let mut names = Names::new();
    for (table, column) in [
        ("dataset_columns", "name"),
        ("datasets", "name"),
        ("datasets__csv_file", "delimiter"),
    ] {
        for row in core.read(Read::table(table))? {
            let text = |name: &str| row[name].as_str().expect("text").to_owned();
            names.insert((table.to_owned(), text("id")), text(column));
        }
    }
    Ok(names)
}
