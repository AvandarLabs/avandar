//! What a person can still do with the text of an edit that the server refused.

#[path = "conflicts/copies.rs"]
mod copies;
#[path = "conflicts/drafts.rs"]
mod drafts;
#[path = "conflicts/harness.rs"]
mod harness;
#[path = "conflicts/kept_versions.rs"]
mod kept_versions;

use std::collections::BTreeMap;
use std::path::PathBuf;

use harness::*;

use serde_json::{Value, json};
use sync_core::store::{MissingReason, MissingRecord, RefusedDraft, Resolution};
use sync_core::{
    Catalog, Change, ChangeKind, Core, DeliveryError, Operation, OperationRecord, OperationState,
    Read, Route, Row, SortDirection, SyncError, Transport, pull, send_next,
};
use tempfile::TempDir;
use uuid::Uuid;
