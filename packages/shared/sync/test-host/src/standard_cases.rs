//! Scripted standard-input host for exercising the real core without a server.

use std::cell::RefCell;
use std::io::{self, BufRead, Write};
use std::path::PathBuf;
use std::process::ExitCode;

use serde::Deserialize;
use serde_json::{Value, json};
use sync_core::{
    Catalog, Core, DeliveryError, Operation, Read, Route, SyncError, Transport, pull, send_next,
};
use thiserror::Error;
use uuid::Uuid;

use crate::{PageOperationInput, PageReadInput};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Config {
    db_path: PathBuf,
    workspace_id: Uuid,
    person_id: Uuid,
    catalog: String,
}

struct ScriptedTransport<'reply> {
    reply: &'reply Value,
    requests: RefCell<Vec<Value>>,
}

impl Transport for ScriptedTransport<'_> {
    fn request(&self, route: Route, bytes: &[u8]) -> Result<Vec<u8>, DeliveryError> {
        self.requests.borrow_mut().push(json!({
            "route": match route { Route::Apply => "apply", Route::Pull => "pull" },
            "bytes": bytes,
        }));
        if self.reply.get("unknown").and_then(Value::as_bool) == Some(true) {
            return Err(DeliveryError::unknown("scripted reply lost"));
        }
        serde_json::to_vec(self.reply)
            .map_err(|_| DeliveryError::never_sent("invalid scripted reply"))
    }
}

struct StandardHost {
    core: Option<Core>,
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
        let core = Core::open(&config.db_path, catalog.clone()).map_err(RunError::OpenStore)?;
        Ok(Self {
            core: Some(core),
            path: config.db_path,
            catalog,
        })
    }

    fn request(&mut self, request: Value) -> Result<Value, String> {
        let core = self.core.as_mut().ok_or("host is closed")?;
        if request.get("changes").is_some() {
            let input: PageOperationInput =
                serde_json::from_value(request).map_err(|error| error.to_string())?;
            let receipt = core
                .submit(Operation {
                    operation_id: input.operation_id,
                    workspace_id: input
                        .workspace_id
                        .unwrap_or_else(|| self.catalog.workspace_id.to_string()),
                    changes: input.changes,
                })
                .map_err(|error| error.to_string())?;
            serde_json::to_value(receipt).map_err(|error| error.to_string())
        } else {
            let input: PageReadInput =
                serde_json::from_value(request).map_err(|error| error.to_string())?;
            let rows = core
                .read(Read {
                    table: input.table,
                    filters: input.filters,
                    order_by: input.order_by,
                    limit: input.limit,
                    offset: input.offset,
                })
                .map_err(|error| error.to_string())?;
            serde_json::to_value(rows).map_err(|error| error.to_string())
        }
    }

    fn command(&mut self, input: &Value) -> Result<Value, String> {
        match Command::parse(input)? {
            Command::Request => self.request(input["request"].clone()),
            Command::Restart => {
                drop(self.core.take());
                self.core = Some(
                    Core::open(&self.path, self.catalog.clone())
                        .map_err(|error| error.to_string())?,
                );
                Ok(Value::Null)
            }
            Command::Operations => serde_json::to_value(
                self.core
                    .as_ref()
                    .ok_or("host is closed")?
                    .operations()
                    .map_err(|error| error.to_string())?,
            )
            .map_err(|error| error.to_string()),
            Command::Deliver(delivery) => {
                let transport = ScriptedTransport {
                    reply: &input["reply"],
                    requests: RefCell::new(Vec::new()),
                };
                let core = self.core.as_mut().ok_or("host is closed")?;
                let result = match delivery {
                    Delivery::Send => send_next(core, &transport),
                    Delivery::Pull => pull(core, &transport),
                };
                Ok(
                    json!({"error": result.err().map(|error| error.to_string()), "requests": transport.requests.into_inner()}),
                )
            }
        }
    }
}

enum Delivery {
    Send,
    Pull,
}

enum Command {
    Request,
    Restart,
    Operations,
    Deliver(Delivery),
}

impl Command {
    fn parse(input: &Value) -> Result<Self, String> {
        match input.get("kind").and_then(Value::as_str) {
            Some("request") => Ok(Self::Request),
            Some("restart") => Ok(Self::Restart),
            Some("operations") => Ok(Self::Operations),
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
        let transport = ScriptedTransport {
            reply: &json!({"unknown": true}),
            requests: RefCell::new(Vec::new()),
        };
        assert!(matches!(
            transport.request(Route::Apply, b"unchanged"),
            Err(DeliveryError::Unknown { .. })
        ));
        assert_eq!(
            transport.requests.borrow()[0]["bytes"],
            json!(b"unchanged".to_vec())
        );
        let transport = ScriptedTransport {
            reply: &json!({"complete": true, "rows": {}}),
            requests: RefCell::new(Vec::new()),
        };
        assert_eq!(
            transport
                .request(Route::Pull, b"request")
                .expect("scripted response"),
            br#"{"complete":true,"rows":{}}"#
        );
    }
}
