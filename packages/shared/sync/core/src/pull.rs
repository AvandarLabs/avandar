//! Transactional workspace snapshot pull and waiting-overlay installer.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::ports::{Route, Transport};
use crate::store::{Core, Row, SyncError, validate_pulled_row};

/// Wire request sent to the remote pull route.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PullRequest {
    /// Wire contract version.
    pub contract: u32,
    /// Target workspace UUID string.
    pub workspace_id: String,
}

/// Wire response returned by the remote pull route.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PullResponse {
    /// Snapshot rows keyed by catalog table name.
    pub rows: BTreeMap<String, Vec<Row>>,
    /// Whether the snapshot is complete and safe to install.
    pub complete: bool,
}

/// Pulls a complete workspace snapshot and installs it transactionally beneath waiting edits.
///
/// Refuses to pull or install while any operation is in `sending` (unknown) state. Installs
/// only responses with `complete == true` covering every table in the catalog, retires
/// operations that were already `accepted` when the pull started, refreshes `base_rows`,
/// and replays remaining `waiting` operations in order on top.
///
/// # Errors
///
/// Returns [`SyncError::UnknownOperationInFlight`] if an operation is still in an
/// unknown delivery state, [`SyncError::IncompletePull`] if the snapshot is incomplete,
/// or another [`SyncError`] on transport, validation, or storage failure.
pub fn pull(core: &mut Core, transport: &dyn Transport) -> Result<(), SyncError> {
    if let Some(operation_id) = core.in_flight_operation_id()? {
        return Err(SyncError::UnknownOperationInFlight { operation_id });
    }

    let accepted_before_pull = core.accepted_operation_seqs()?;

    let request = PullRequest {
        contract: core.catalog().contract,
        workspace_id: core.catalog().workspace_id.to_string(),
    };
    let request_bytes = serde_json::to_vec(&serde_json::to_value(&request)?)?;
    let response_bytes = transport.request(Route::Pull, &request_bytes)?;

    let response: PullResponse =
        serde_json::from_slice(&response_bytes).map_err(|err| SyncError::InvalidResponse {
            detail: format!(
                "malformed pull response ({:?} at line {}, column {})",
                err.classify(),
                err.line(),
                err.column(),
            ),
        })?;

    if !response.complete {
        return Err(SyncError::IncompletePull {
            detail: "pull response did not report complete: true".to_owned(),
        });
    }

    let catalog = core.catalog();
    let validated_tables = response
        .rows
        .iter()
        .map(|(table_name, rows)| {
            let table_spec = catalog
                .table(table_name)
                .ok_or_else(|| SyncError::UnknownTable {
                    table: table_name.clone(),
                })?;
            let validated_rows = rows
                .iter()
                .map(|row| validate_pulled_row(table_spec, catalog.workspace_id, row))
                .collect::<Result<Vec<_>, _>>()?;
            Ok((table_name.clone(), validated_rows))
        })
        .collect::<Result<BTreeMap<_, _>, SyncError>>()?;

    if let Some(missing_table) = catalog
        .tables
        .iter()
        .find(|table| !validated_tables.contains_key(&table.name))
    {
        return Err(SyncError::IncompletePull {
            detail: format!("pull response omitted catalog table {}", missing_table.name),
        });
    }

    core.install_pull_snapshot(&validated_tables, &accepted_before_pull)
}
