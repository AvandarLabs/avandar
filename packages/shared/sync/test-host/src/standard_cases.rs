//! Scripted standard-input host for exercising the real core without a server.

use std::cell::RefCell;
use std::collections::VecDeque;
use std::io::{self, BufRead, Write};
use std::path::PathBuf;
use std::process::ExitCode;
use std::time::Instant;

use serde::Deserialize;
use serde_json::{Value, json};
use sync_core::send::{claim, retry_now, settle};
use sync_core::{Catalog, Core, DeliveryError, Operation, Read, Route, SyncError, Transport, pull};
use thiserror::Error;
use uuid::Uuid;

use crate::stores::{Store, Stores};
use crate::{PageOperationInput, PageReadInput};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Config {
    db_path: PathBuf,
    workspace_id: Uuid,
    person_id: Uuid,
    catalog: String,
}

/// Answers each request with the next reply of one command.
struct ScriptedTransport {
    replies: RefCell<VecDeque<Value>>,
    requests: RefCell<Vec<Value>>,
}

impl ScriptedTransport {
    fn new(replies: Vec<Value>) -> Self {
        Self {
            replies: RefCell::new(replies.into()),
            requests: RefCell::new(Vec::new()),
        }
    }

    /// Returns the recorded requests, or an error if the script and the core
    /// disagree about how many replies the command needs.
    fn finish(self, reply_count: usize) -> Result<Vec<Value>, String> {
        let requests = self.requests.into_inner();
        if requests.len() == reply_count {
            return Ok(requests);
        }
        Err(format!(
            "the core sent {} requests for {reply_count} scripted replies",
            requests.len()
        ))
    }
}

impl Transport for ScriptedTransport {
    fn request(&self, route: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        self.requests.borrow_mut().push(json!({
            "route": match route { Route::Apply => "apply", Route::Pull => "pull" },
            "bytes": bytes,
        }));
        let Some(reply) = self.replies.borrow_mut().pop_front() else {
            return Err(DeliveryError::never_sent("no scripted reply left"));
        };
        if reply.get("unknown").and_then(Value::as_bool) == Some(true) {
            return Err(DeliveryError::unknown("scripted reply lost"));
        }
        serde_json::to_vec(&reply).map_err(|_| DeliveryError::never_sent("invalid scripted reply"))
    }
}

struct StandardHost {
    stores: Option<Stores>,
    path: PathBuf,
    catalog: Catalog,
}

impl StandardHost {
    fn open(config: Config) -> Result<Self, RunError> {
        let catalog = Catalog::parse(
            config.catalog.as_bytes(),
            config.workspace_id,
            config.person_id,
        )
        .map_err(RunError::OpenCatalog)?;
        let mut host = Self {
            stores: None,
            path: config.db_path,
            catalog,
        };
        host.open_stores().map_err(RunError::OpenStore)?;
        Ok(host)
    }

    fn open_stores(&mut self) -> Result<(), SyncError> {
        // Close the old connections before the files are opened again.
        drop(self.stores.take());
        self.stores = Some(Stores::open(&self.path, &self.catalog)?);
        Ok(())
    }

    fn stores(&self) -> Result<&Stores, String> {
        self.stores.as_ref().ok_or_else(|| "host is closed".into())
    }

    fn request(&self, request: Value) -> Result<Value, String> {
        let stores = self.stores()?;
        if request.get("changes").is_some() {
            let input: PageOperationInput =
                serde_json::from_value(request).map_err(|error| error.to_string())?;
            let tables = input.changes.iter().map(|change| change.table.as_str());
            let store = stores.holding(tables);
            let receipt = with_core(store, |core| {
                // The account store has no workspace to fill in.
                let store_id = core.catalog().workspace_id.map(|id| id.to_string());
                core.submit(Operation {
                    operation_id: input.operation_id,
                    workspace_id: input.workspace_id.or(store_id),
                    changes: input.changes,
                })
            })?;
            serde_json::to_value(receipt).map_err(|error| error.to_string())
        } else {
            let input: PageReadInput =
                serde_json::from_value(request).map_err(|error| error.to_string())?;
            let store = stores.holding(std::iter::once(input.table.as_str()));
            let read = Read {
                table: input.table,
                filters: input.filters,
                order_by: input.order_by,
                limit: input.limit,
                offset: input.offset,
            };
            let rows = with_core(store, |core| core.read(read))?;
            serde_json::to_value(rows).map_err(|error| error.to_string())
        }
    }

    fn command(&mut self, input: &Value) -> Result<Value, String> {
        match Command::parse(input)? {
            Command::Request => self.request(input["request"].clone()),
            Command::Restart => {
                self.open_stores().map_err(|error| error.to_string())?;
                Ok(Value::Null)
            }
            Command::Operations => {
                let operations = with_core(&self.stores()?.workspace, |core| core.operations())?;
                serde_json::to_value(operations).map_err(|error| error.to_string())
            }
            Command::Drafts => {
                let id = serde_json::from_value(input["operationId"].clone())
                    .map_err(|error| error.to_string())?;
                let drafts = with_core(&self.stores()?.workspace, |core| core.refused_drafts(id))?;
                serde_json::to_value(drafts).map_err(|error| error.to_string())
            }
            Command::Deliver(delivery) => self.deliver(&delivery, input),
        }
    }

    fn deliver(&self, delivery: &Delivery, input: &Value) -> Result<Value, String> {
        let stores = self.stores()?;
        let store = match input["scope"].as_str() {
            Some("workspace") => Some(&stores.workspace),
            Some("account") => stores.account.as_ref(),
            _ => None,
        };
        let store = store.ok_or("unknown scope")?;
        let replies: Vec<Value> = serde_json::from_value(input["replies"].clone())
            .map_err(|_| "replies must be a list")?;
        let reply_count = replies.len();
        let transport = ScriptedTransport::new(replies);
        let result = match delivery {
            Delivery::Send => send(store, &transport),
            Delivery::Pull => with_core(store, |core| pull(core, &transport)),
        };
        let requests = transport.finish(reply_count)?;
        Ok(json!({"error": result.err(), "requests": requests}))
    }
}

fn with_core<T>(
    store: &Store,
    step: impl FnOnce(&mut Core) -> Result<T, SyncError>,
) -> Result<T, String> {
    let mut core = store.lock().map_err(|error| error.to_string())?;
    let result = step(core.as_mut().ok_or("store is closed")?);
    drop(core);
    result.map_err(|error| error.to_string())
}

/// Sends the next edit of a store, also after a failure, without holding the
/// store while the script answers.
fn send(store: &Store, transport: &ScriptedTransport) -> Result<(), String> {
    let claimed = with_core(store, |core| {
        retry_now(core);
        claim(core, Instant::now())
    })?;
    let Some(attempt) = claimed else {
        return Ok(());
    };
    let reply = transport.request(Route::Apply, attempt.request_bytes());
    with_core(store, |core| settle(core, attempt, reply, Instant::now()))
}

enum Delivery {
    Send,
    Pull,
}

enum Command {
    Request,
    Restart,
    Operations,
    /// What a person can still do with the records of a refused edit.
    Drafts,
    Deliver(Delivery),
}

impl Command {
    fn parse(input: &Value) -> Result<Self, String> {
        match input.get("kind").and_then(Value::as_str) {
            Some("request") => Ok(Self::Request),
            Some("restart") => Ok(Self::Restart),
            Some("operations") => Ok(Self::Operations),
            Some("drafts") => Ok(Self::Drafts),
            Some("send") => Ok(Self::Deliver(Delivery::Send)),
            Some("pull") => Ok(Self::Deliver(Delivery::Pull)),
            _ => Err("unknown standard host command".to_owned()),
        }
    }
}

#[derive(Debug, Error)]
enum RunError {
    #[error("missing standard host configuration")]
    MissingConfiguration,
    #[error("could not read standard host input")]
    ReadInput(#[source] io::Error),
    #[error("invalid standard host configuration")]
    ParseConfiguration(#[source] serde_json::Error),
    #[error("invalid standard host catalog")]
    OpenCatalog(#[source] SyncError),
    #[error("could not open standard host store")]
    OpenStore(#[source] SyncError),
    #[error("could not write standard host output")]
    WriteOutput(#[source] io::Error),
}

fn write_reply(output: &mut impl Write, reply: Result<Value, String>) -> io::Result<()> {
    let envelope = match reply {
        Ok(value) => json!({"ok": true, "value": value}),
        Err(error) => json!({"ok": false, "error": error}),
    };
    serde_json::to_writer(&mut *output, &envelope)?;
    writeln!(output)?;
    output.flush()
}

fn run() -> Result<(), RunError> {
    let stdin = io::stdin();
    let mut lines = stdin.lock().lines();
    let line = lines
        .next()
        .ok_or(RunError::MissingConfiguration)?
        .map_err(RunError::ReadInput)?;
    let config: Config = serde_json::from_str(&line).map_err(RunError::ParseConfiguration)?;
    let mut host = StandardHost::open(config)?;
    let mut output = io::stdout().lock();
    write_reply(&mut output, Ok(Value::Null)).map_err(RunError::WriteOutput)?;
    for line in lines.by_ref() {
        let line = line.map_err(RunError::ReadInput)?;
        let reply = serde_json::from_str(&line)
            .map_err(|error| error.to_string())
            .and_then(|input| host.command(&input));
        write_reply(&mut output, reply).map_err(RunError::WriteOutput)?;
    }
    drop(lines);
    drop(output);
    Ok(())
}

pub fn run_standard_cases_stdio() -> ExitCode {
    if run().is_err() {
        eprintln!("standard host could not complete its scripted input");
        return ExitCode::FAILURE;
    }
    ExitCode::SUCCESS
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn scripted_transport_returns_exact_bytes_and_records_lost_reply_requests() {
        let transport = ScriptedTransport::new(vec![
            json!({"unknown": true}),
            json!({"complete": true, "more": {}}),
        ]);
        assert!(matches!(
            transport.request(Route::Apply, b"unchanged"),
            Err(DeliveryError::Unknown { .. })
        ));
        assert_eq!(
            transport
                .request(Route::Pull, b"request")
                .expect("scripted response"),
            br#"{"complete":true,"more":{}}"#
        );
        let requests = transport.finish(2).expect("two requests");
        assert_eq!(requests[0]["bytes"], json!(b"unchanged".to_vec()));
        assert_eq!(requests[1]["route"], "pull");
    }

    fn table(name: &str, scope: &Value, columns: &[(&str, &str)]) -> Value {
        let columns: Vec<_> = columns
            .iter()
            .map(|(name, column_type)| {
                json!({ "name": name, "columnType": column_type, "nullable": false,
                    "writePolicy": "insert_optional" })
            })
            .collect();
        json!({ "name": name, "primaryKey": "id", "writable": true, "deletable": false,
            "scope": scope, "columns": columns })
    }

    /// A host with one table for the account and one for the workspace.
    fn account_host(dir: &tempfile::TempDir) -> StandardHost {
        let (id, workspace_id) = (("id", "uuid"), ("workspace_id", "uuid"));
        let catalog = json!({ "contract": 1, "tables": [
            table("notes", &json!({ "column": "workspace_id" }), &[id, workspace_id]),
            table("workspaces", &json!({ "account": true }), &[id, ("name", "text")]),
        ] });
        StandardHost::open(Config {
            db_path: dir.path().join("workspace.sqlite"),
            workspace_id: Uuid::new_v4(),
            person_id: Uuid::new_v4(),
            catalog: catalog.to_string(),
        })
        .expect("open the host")
    }

    #[test]
    fn a_saved_account_edit_is_sent_from_the_account_line_without_a_workspace() {
        let dir = tempfile::tempdir().expect("temporary store");
        let mut host = account_host(&dir);
        let server_id = Uuid::new_v4();
        let page = |complete| {
            json!({ "serverId": server_id, "changes": {}, "gone": {}, "more": {},
                "complete": complete })
        };
        let pull = json!({ "kind": "pull", "scope": "account",
            "replies": [page(false), page(true)] });
        host.command(&pull).expect("download the account");
        let (operation_id, key) = (Uuid::new_v4(), Uuid::new_v4());
        let save = json!({ "kind": "request", "request": {
            "operationId": operation_id, "changes": [{ "table": "workspaces", "key": key,
                "kind": "insert", "data": { "id": key, "name": "New" } }],
        } });
        host.command(&save).expect("save the edit");

        let reply = json!({ "operationId": operation_id, "status": "accepted" });
        let [workspace_line, account_line] =
            [("workspace", json!([])), ("account", json!([reply]))].map(|(scope, replies)| {
                let command = json!({ "kind": "send", "scope": scope, "replies": replies });
                host.command(&command).expect("send")
            });

        assert_eq!(workspace_line, json!({ "error": null, "requests": [] }));
        assert_eq!(account_line["error"], Value::Null);
        let bytes = account_line["requests"][0]["bytes"].clone();
        let bytes: Vec<u8> = serde_json::from_value(bytes).expect("request bytes");
        let request: Value = serde_json::from_slice(&bytes).expect("request JSON");
        assert_eq!(request["operationId"], json!(operation_id));
        assert_eq!(request.get("workspaceId"), Some(&Value::Null));
    }

    #[test]
    fn a_script_with_too_few_or_too_many_replies_fails() {
        let transport = ScriptedTransport::new(Vec::new());
        assert!(matches!(
            transport.request(Route::Pull, b"request"),
            Err(DeliveryError::NeverSent { .. })
        ));
        assert!(transport.finish(0).is_err());
        assert!(ScriptedTransport::new(vec![json!({})]).finish(1).is_err());
    }
}
