use std::collections::BTreeMap;

use serde::Deserialize;
use serde_json::{Value, json};
use sync_core::{DeliveryError, PullRequest, PullResponse, Row};
use uuid::Uuid;

use crate::case_catalog::build_case_comment_catalog;

#[derive(Deserialize)]
pub(super) struct PullChange {
    key: String,
    version: String,
    row: Row,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(super) struct PullPage {
    pub(super) server_id: Uuid,
    pub(super) changes: BTreeMap<String, Vec<PullChange>>,
    pub(super) gone: BTreeMap<String, Vec<String>>,
    pub(super) more: BTreeMap<String, Vec<u8>>,
    pub(super) complete: bool,
}

/// Adapts public pull pages to one complete response for the case fixture.
/// Returns an error if the full comparison cannot finish.
pub(super) fn collect_grouped_pull(
    request: &PullRequest,
    person_id: Uuid,
    mut call: impl FnMut(&Value) -> Result<PullPage, DeliveryError>,
) -> Result<PullResponse, DeliveryError> {
    let workspace = Uuid::parse_str(&request.workspace_id)
        .map_err(|_| DeliveryError::never_sent("invalid pull workspace"))?;
    let catalog = build_case_comment_catalog(workspace, person_id);
    let groups: BTreeMap<_, _> = catalog
        .tables
        .iter()
        .map(|table| {
            let columns: Vec<_> = table.columns.iter().map(|column| &column.name).collect();
            (
                &table.name,
                json!({
                    "columns": columns,
                    "scope": {"column": table.workspace_column},
                    "digests": {},
                }),
            )
        })
        .collect();
    let mut staged: BTreeMap<_, BTreeMap<String, PullChange>> = groups
        .keys()
        .map(|name| ((*name).clone(), BTreeMap::new()))
        .collect();
    let mut server_id = None;

    for _ in 0..10 {
        let keys: BTreeMap<_, _> = staged
            .iter()
            .map(|(table, entries)| {
                let versions: BTreeMap<_, _> = entries
                    .iter()
                    .map(|(key, entry)| (key, &entry.version))
                    .collect();
                (table, versions)
            })
            .collect();
        let page = call(&json!({
            "contract": request.contract, "workspaceId": workspace,
            "serverId": server_id, "groups": groups, "keys": keys,
        }))?;
        if server_id != Some(page.server_id) {
            staged.values_mut().for_each(BTreeMap::clear);
            server_id = Some(page.server_id);
            continue;
        }
        if page.complete != page.more.is_empty()
            || page.more.keys().any(|name| !staged.contains_key(name))
        {
            return Err(DeliveryError::never_sent("inconsistent pull continuation"));
        }
        for (table, changes) in page.changes {
            let entries = staged
                .get_mut(&table)
                .ok_or_else(|| DeliveryError::never_sent("unexpected pull table"))?;
            for change in changes {
                if change.row.get("id").and_then(Value::as_str) != Some(&change.key) {
                    return Err(DeliveryError::never_sent("inconsistent pull key"));
                }
                entries.insert(change.key.clone(), change);
            }
        }
        for (table, gone) in page.gone {
            let entries = staged
                .get_mut(&table)
                .ok_or_else(|| DeliveryError::never_sent("unexpected pull table"))?;
            for key in gone {
                entries.remove(&key);
            }
        }
        if page.complete {
            let rows = staged
                .into_iter()
                .map(|(table, entries)| {
                    (
                        table,
                        entries.into_values().map(|entry| entry.row).collect(),
                    )
                })
                .collect();
            return Ok(PullResponse {
                rows,
                complete: true,
            });
        }
    }
    Err(DeliveryError::never_sent(
        "pull comparison did not complete",
    ))
}
