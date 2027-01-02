//! One computer's store, and the replies that a server gives it.

use super::*;

/// One computer's store file, reopened as often as a test needs.
pub struct Computer {
    pub _dir: TempDir,
    pub path: PathBuf,
    pub catalog: Catalog,
}

impl Computer {
    pub fn new(catalog: Catalog) -> Self {
        let dir = TempDir::new().expect("tempdir");
        Self {
            path: dir.path().join("data.sqlite"),
            _dir: dir,
            catalog,
        }
    }

    pub fn open(&self) -> Core {
        Core::open(&self.path, self.catalog.clone()).expect("open store")
    }

    /// Opens the store and downloads one note and one individual.
    pub fn download(&self) -> Core {
        let mut core = self.open();
        let note = json!({"id": NOTE, "workspace_id": WORKSPACE, "title": "on the server"});
        let other = json!({"id": OTHER, "workspace_id": WORKSPACE, "name": "on the server"});
        let changes = json!({
            "notes": [{"key": NOTE, "version": "1", "row": note}],
            "individuals": [{"key": OTHER, "version": "1", "row": other}],
        });
        download(&mut core, &changes);
        core
    }
}

pub fn downloaded_core() -> (Core, Computer) {
    let computer = Computer::new(catalog());
    (computer.download(), computer)
}

pub fn download(core: &mut Core, changes: &Value) {
    let server = Answers(|request: &Value| {
        let is_known = request["serverId"] == json!(SERVER);
        let changes = if is_known { changes } else { &json!({}) };
        Ok(
            json!({"serverId": SERVER, "changes": changes, "gone": {}, "more": {},
            "complete": is_known}),
        )
    });
    pull(core, &server).expect("download the workspace");
}

/// Answers every request from its content.
pub struct Answers<F>(pub F);

impl<F: Fn(&Value) -> Result<Value, DeliveryError>> Transport for Answers<F> {
    fn request(&self, _: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        let request = serde_json::from_slice(bytes).expect("request JSON");
        (self.0)(&request).map(|reply| reply.to_string().into_bytes())
    }
}

pub fn accept_next(core: &mut Core) {
    let server = Answers(|request: &Value| {
        Ok(json!({"operationId": request["operationId"], "status": "accepted", "rows": {}}))
    });
    send_next(core, &server).expect("settle the edit");
}

pub fn refuse_next(core: &mut Core, reason: &str) {
    let server = Answers(|request: &Value| {
        Ok(
            json!({"operationId": request["operationId"], "status": "refused",
            "reason": reason, "change": 0}),
        )
    });
    send_next(core, &server).expect("settle the refusal");
}
