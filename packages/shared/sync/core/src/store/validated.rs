//! An operation after its changes were checked against the catalog.

use std::borrow::Cow;

use serde_json::Value;
use uuid::Uuid;

use super::stored::{decode_request, encode_request, parse_stored_id};
use super::{
    Catalog, Change, ChangeKind, Operation, OperationRecord, Row, SyncError, TableSpec,
    ValueOrigin, WireApplyRequest, WireChange, ensure_same_workspace, parse_uuid,
    validate_and_normalize_value, validate_change_data,
};
use crate::conflicts::ChildDigest;

pub(super) struct ValidatedChange {
    pub(super) table: String,
    pub(super) key: Uuid,
    pub(super) kind: ChangeKind,
    pub(super) data: Row,
    pub(super) from: Row,
    pub(super) only_if_unchanged: bool,
    pub(super) children: Vec<ChildDigest>,
}

impl ValidatedChange {
    /// Returns whether the change says how the person saw all of the record, and
    /// not only the fields that it changes.
    pub(super) fn names_whole_record(&self) -> bool {
        self.kind == ChangeKind::Delete || self.only_if_unchanged
    }
}

/// An operation for the store that checked it.
pub(super) struct ValidatedOperation {
    pub(super) operation_id: Uuid,
    pub(super) changes: Vec<ValidatedChange>,
    pub(super) request_bytes: Vec<u8>,
}

impl ValidatedOperation {
    fn new(
        catalog: &Catalog,
        operation_id: Uuid,
        changes: Vec<ValidatedChange>,
    ) -> Result<Self, SyncError> {
        let mut operation = Self {
            operation_id,
            changes,
            request_bytes: Vec::new(),
        };
        operation.write_request(catalog)?;
        Ok(operation)
    }

    /// Makes the request bytes say what the changes are now.
    pub(super) fn write_request(&mut self, catalog: &Catalog) -> Result<(), SyncError> {
        let changes = self.changes.iter().map(|change| WireChange {
            table: change.table.clone(),
            key: change.key.to_string(),
            kind: change.kind,
            data: &change.data,
            from: Cow::Borrowed(&change.from),
            only_if_unchanged: change.only_if_unchanged,
            children: Cow::Borrowed(&change.children),
        });
        self.request_bytes = encode_request(&WireApplyRequest {
            contract: catalog.contract,
            workspace_id: catalog.workspace_id.map(|id| id.to_string()),
            operation_id: self.operation_id.to_string(),
            changes: changes.collect(),
        })?;
        Ok(())
    }

    /// Returns whether a saved operation makes the same changes. What both say
    /// about the state before them does not count, because the core corrects that
    /// while the saved one waits.
    pub(super) fn is_repeat_of(&self, saved: &OperationRecord) -> Result<bool, SyncError> {
        let saved = decode_request::<Row>(saved.seq, &saved.request_bytes)?;
        let is_same = |(new, saved): (&ValidatedChange, &WireChange<Row>)| {
            (&new.table, &new.key.to_string(), new.kind) == (&saved.table, &saved.key, saved.kind)
                && new.data == saved.data
                && new.only_if_unchanged == saved.only_if_unchanged
        };
        Ok(self.changes.len() == saved.changes.len()
            && self.changes.iter().zip(&saved.changes).all(is_same))
    }
}

pub(super) fn validate_operation(
    catalog: &Catalog,
    op: Operation,
) -> Result<ValidatedOperation, SyncError> {
    let operation_id = parse_uuid("operation_id", &op.operation_id)?;
    ensure_same_workspace(catalog, op.workspace_id.as_deref())?;
    if op.changes.is_empty() {
        return Err(SyncError::EmptyChanges);
    }

    let validated_changes = op
        .changes
        .into_iter()
        .map(|change| validate_change(catalog, change))
        .collect::<Result<_, _>>()?;
    ValidatedOperation::new(catalog, operation_id, validated_changes)
}

fn validate_change(catalog: &Catalog, change: Change) -> Result<ValidatedChange, SyncError> {
    let table_spec = catalog
        .table(&change.table)
        .ok_or(SyncError::UnknownTable {
            table: change.table,
        })?;
    let table = || table_spec.name.clone();
    match change.kind {
        ChangeKind::Delete if !table_spec.deletable => {
            return Err(SyncError::TableNotDeletable { table: table() });
        }
        ChangeKind::Insert | ChangeKind::Update if !table_spec.writable => {
            return Err(SyncError::TableNotWritable { table: table() });
        }
        ChangeKind::Insert | ChangeKind::Update | ChangeKind::Delete => {}
    }

    let key = parse_uuid("key", &change.key)?;
    let normalized_data = validate_change_data(
        table_spec,
        catalog.workspace_id,
        key,
        change.kind,
        &change.data,
    )?;

    Ok(ValidatedChange {
        table: table_spec.name.clone(),
        key,
        kind: change.kind,
        data: normalized_data,
        from: validate_seen_values(table_spec, change.kind, &change.from)?,
        only_if_unchanged: change.only_if_unchanged,
        children: Vec::new(),
    })
}

/// Checks the values that the person saw before a change. A create has none, and
/// a delete must name all of them except the time of the last change.
fn validate_seen_values(
    table_spec: &TableSpec,
    kind: ChangeKind,
    from: &Row,
) -> Result<Row, SyncError> {
    let mut seen = Row::new();
    if kind == ChangeKind::Insert {
        return Ok(seen);
    }
    for (name, value) in from {
        let col_spec = table_spec
            .column(name)
            .ok_or_else(|| SyncError::UnknownColumn {
                table: table_spec.name.clone(),
                column: name.clone(),
            })?;
        // A record that is still waiting shows no value where the server fills one
        // in, also in a column that cannot be empty there.
        let value = if value.is_null() {
            Value::Null
        } else {
            validate_and_normalize_value(&table_spec.name, col_spec, value, ValueOrigin::Server)?
        };
        seen.insert(name.clone(), value);
    }
    if kind == ChangeKind::Delete {
        let change_time = table_spec.change_time_column.as_ref();
        if let Some(name) = change_time {
            seen.remove(name);
        }
        let mut columns = table_spec.columns.iter().map(|col| &col.name);
        if let Some(missing) =
            columns.find(|name| Some(*name) != change_time && !seen.contains_key(*name))
        {
            return Err(SyncError::MissingRequiredColumn {
                table: table_spec.name.clone(),
                column: missing.clone(),
            });
        }
    }
    Ok(seen)
}

impl TryFrom<WireChange<'_, Row>> for ValidatedChange {
    type Error = SyncError;

    /// Reads back a stored change, which was valid when it was saved.
    fn try_from(change: WireChange<'_, Row>) -> Result<Self, Self::Error> {
        Ok(Self {
            key: parse_stored_id(&change.key)?,
            table: change.table,
            kind: change.kind,
            data: change.data,
            from: change.from.into_owned(),
            only_if_unchanged: change.only_if_unchanged,
            children: change.children.into_owned(),
        })
    }
}
