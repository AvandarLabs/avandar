//! Workspace comparison that installs only complete snapshots.
//!
//! A pull takes several requests. [`prepare`] builds the first one and
//! [`install`] turns each reply into the next one, so a host can release the
//! core while the server answers. Pages wait in staging tables until the
//! server reports that the comparison is complete. An interrupted pull is not
//! resumed: the next [`prepare`] discards its pages and compares the last
//! complete snapshot again.

use std::collections::{BTreeMap, BTreeSet};
use std::io;

use rusqlite::Transaction;
use serde::{Deserialize, Serialize};
use serde_json::ser::Formatter;
use uuid::Uuid;

use crate::catalog::{Catalog, TableScope};
use crate::ports::{Route, Transport};
use crate::store::{Core, Row, SyncError, in_flight_operation_id};

pub(crate) mod staging;

use staging::HeldRows;

/// Digests of the row groups held for one table, by group number.
type GroupDigests = BTreeMap<u8, String>;

/// Row groups by table name.
type Groups = BTreeMap<String, BTreeSet<u8>>;

/// Unfinished replies, not counting those cut short, after which every table
/// that still differs is listed key by key.
const UNCUT_REPLIES_BEFORE_BUSY: usize = 3;

/// Replies that may end without finishing before a pull gives up. Replies cut
/// short by the server's size limits do not count.
const MAX_UNCUT_REPLIES: usize = 10;

/// Wire request comparing local rows with those the person may read now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PullRequest {
    /// Wire contract version.
    pub contract: u32,
    /// Server that supplied the held rows, or `None` when nothing is held.
    pub server_id: Option<Uuid>,
    /// Compared workspace, or `None` for account data.
    pub workspace_id: Option<Uuid>,
    /// Compared relations by name.
    pub groups: BTreeMap<String, PullRelation>,
    /// Versions of individually listed rows by relation and key.
    pub keys: BTreeMap<String, BTreeMap<String, String>>,
}

/// Projection, scope and group digests of one compared relation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PullRelation {
    /// Requested columns, including the key.
    pub columns: Vec<String>,
    /// Key of a view, which has no primary key for the server to look up.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key_columns: Option<Vec<String>>,
    /// Rule that ties each row to the workspace or the account.
    pub scope: PullScope,
    /// Lowercase hexadecimal digest of each held group.
    pub digests: BTreeMap<String, String>,
}

/// Wire form of a table's scope.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PullScope {
    /// Every row the person may read.
    Account,
    /// Rows whose own column names the workspace.
    #[serde(untagged)]
    Column {
        /// Workspace column on the row or its parent.
        column: String,
        /// Foreign-key columns leading to the parent that has the column.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        through: Option<Vec<String>>,
    },
}

impl From<&TableScope> for PullScope {
    fn from(scope: &TableScope) -> Self {
        match scope {
            TableScope::Account { .. } => Self::Account,
            TableScope::Workspace { column } => Self::Column {
                column: column.clone(),
                through: None,
            },
            TableScope::Through { through, column } => Self::Column {
                column: column.clone(),
                through: Some(through.clone()),
            },
        }
    }
}

/// Reply of the remote pull route.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum PullResponse {
    /// The server compared the request.
    Page(PullPage),
    /// The server did not compare the request.
    Rejected(PullRejection),
}

/// Reason why the server did not compare a request.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum PullRejection {
    /// The server no longer accepts this contract version.
    UpdateRequired,
    /// A size limit was passed.
    Error {
        /// Limit that was passed.
        reason: PullLimit,
    },
}

/// Size limit of the remote pull route.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PullLimit {
    /// The request is larger than the server accepts.
    RequestTooLarge,
    /// One row alone is larger than a reply may be.
    ResponseTooLarge,
}

/// One page of differences between the server and the computer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PullPage {
    /// Server that answered.
    pub server_id: Uuid,
    /// New and changed rows by relation.
    pub changes: BTreeMap<String, Vec<PullChange>>,
    /// Listed keys that the person can no longer read, by relation.
    pub gone: BTreeMap<String, Vec<String>>,
    /// Groups that still differ, by relation.
    pub more: BTreeMap<String, BTreeSet<u8>>,
    /// Whether the computer now holds everything the person may read.
    pub complete: bool,
}

/// New or changed row with its opaque server version.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PullChange {
    /// Key text built by the server.
    pub key: String,
    /// Version to repeat in later comparisons.
    pub version: String,
    /// Requested columns.
    pub row: Row,
}

impl PullResponse {
    /// Decodes a reply without echoing its content into an error.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError::InvalidResponse`] if the bytes are not a contract 1 reply.
    pub fn parse(bytes: &[u8]) -> Result<Self, SyncError> {
        serde_json::from_slice(bytes).map_err(|err| SyncError::InvalidResponse {
            detail: format!(
                "malformed pull response ({:?} at line {}, column {})",
                err.classify(),
                err.line(),
                err.column(),
            ),
        })
    }
}

/// One pull between requests. It owns everything the next reply needs, so no
/// core borrow is held while the server answers.
#[derive(Debug)]
pub struct PullRequestState {
    /// Fresh for every pull and kept only in the memory of the core that
    /// prepared it. A reply for another person, workspace, opening of the
    /// store or earlier pull therefore never matches.
    attempt: Uuid,
    accepted_seqs: Vec<i64>,
    held: HeldRows,
    digests: BTreeMap<String, GroupDigests>,
    /// Groups whose held keys the current request lists.
    listed: Groups,
    busy_tables: BTreeSet<String>,
    uncut_replies: usize,
    request_bytes: Vec<u8>,
}

impl PullRequestState {
    /// Exact bytes to send on [`Route::Pull`].
    #[must_use]
    pub fn request_bytes(&self) -> &[u8] {
        &self.request_bytes
    }
}

/// Progress after installing one reply.
#[derive(Debug)]
pub enum PullStep {
    /// The page is staged. Send the next request.
    Continue(PullRequestState),
    /// The complete snapshot is visible.
    Installed,
}

/// Starts a pull and builds its first request, replacing any unfinished pull.
///
/// # Errors
///
/// Returns [`SyncError::UnknownOperationInFlight`] if an operation still has an
/// unknown delivery outcome, [`SyncError::StoreRemoved`] if the workspace was
/// removed, or another [`SyncError`] if storage fails.
pub fn prepare(core: &mut Core) -> Result<PullRequestState, SyncError> {
    let limit = core.pull_request_limit;
    let (tx, catalog) = core.write_transaction()?;
    if let Some(operation_id) = in_flight_operation_id(&tx)? {
        return Err(SyncError::UnknownOperationInFlight { operation_id });
    }
    staging::clear(&tx)?;
    let held = HeldRows::load(&tx)?;
    let digests = catalog
        .tables
        .iter()
        .map(|table| Ok((table.name.clone(), held.digests(&tx, &table.name)?)))
        .collect::<Result<_, SyncError>>()?;
    let mut state = PullRequestState {
        attempt: Uuid::new_v4(),
        accepted_seqs: staging::accepted_operation_seqs(&tx)?,
        held,
        digests,
        listed: Groups::new(),
        busy_tables: BTreeSet::new(),
        uncut_replies: 0,
        request_bytes: Vec::new(),
    };
    state.write_request(&tx, catalog, limit, Groups::new())?;
    tx.commit()?;
    core.pull_attempt = Some(state.attempt);
    Ok(state)
}

/// Stages one reply, and installs the snapshot when the reply completes it.
///
/// Installing applies only the rows that changed, retires operations accepted
/// before the pull started and replays the remaining local edits on top, in
/// one transaction. Any error leaves the last complete snapshot in place.
///
/// # Errors
///
/// Returns [`SyncError::PullSuperseded`] if a newer pull was prepared,
/// [`SyncError::StoreRemoved`] if the workspace was removed meanwhile,
/// [`SyncError::TableBusy`] if a table does not settle, or another
/// [`SyncError`] if the reply is invalid, rejects the request or cannot be stored.
pub fn install(
    core: &mut Core,
    mut state: PullRequestState,
    response: PullResponse,
) -> Result<PullStep, SyncError> {
    let is_current = core.pull_attempt == Some(state.attempt);
    let limit = core.pull_request_limit;
    let (tx, catalog) = core.write_transaction()?;
    if !is_current {
        return Err(SyncError::PullSuperseded);
    }
    let page = match response {
        PullResponse::Page(page) => page,
        PullResponse::Rejected(rejection) => {
            drop(tx);
            return Err(rejected(core, &state, rejection));
        }
    };
    if state.held.server_id() != Some(page.server_id) {
        state.start_over(&tx, catalog, limit, &page)?;
        tx.commit()?;
        return Ok(PullStep::Continue(state));
    }

    check_page(catalog, &page)?;
    let touched = state.held.stage(&tx, catalog, &page)?;
    if page.complete {
        let event = staging::install(&tx, catalog, &state.held, &state.accepted_seqs)?;
        tx.commit()?;
        core.pull_attempt = None;
        core.publish_change(event);
        return Ok(PullStep::Installed);
    }

    state.count_reply(&page)?;
    for (table, groups) in &touched {
        let digests = state.digests.entry(table.clone()).or_default();
        for group in groups {
            match state.held.group_digest(&tx, table, *group)? {
                Some(digest) => digests.insert(*group, digest),
                None => digests.remove(group),
            };
        }
    }
    state.write_request(&tx, catalog, limit, page.more)?;
    tx.commit()?;
    Ok(PullStep::Continue(state))
}

/// Explains a rejected request and makes sure that it is not sent again.
fn rejected(core: &mut Core, state: &PullRequestState, rejection: PullRejection) -> SyncError {
    match rejection {
        PullRejection::UpdateRequired => SyncError::UpdateRequired,
        PullRejection::Error {
            reason: PullLimit::RequestTooLarge,
        } => {
            core.pull_request_limit = state.request_bytes.len().saturating_sub(1);
            SyncError::RequestTooLarge
        }
        PullRejection::Error {
            reason: PullLimit::ResponseTooLarge,
        } => SyncError::IncompletePull {
            detail: "one row is larger than a reply may be".to_owned(),
        },
    }
}

impl PullRequestState {
    /// Follows a server whose identity differs from the held rows. Nothing
    /// held can be compared with it, so the staging area starts empty.
    fn start_over(
        &mut self,
        tx: &Transaction<'_>,
        catalog: &Catalog,
        limit: usize,
        page: &PullPage,
    ) -> Result<(), SyncError> {
        let is_empty = page.changes.is_empty() && page.gone.is_empty() && page.more.is_empty();
        if page.complete || !is_empty {
            return Err(SyncError::InvalidResponse {
                detail: "pull response changed server with rows".to_owned(),
            });
        }
        self.count_reply(page)?;
        staging::clear(tx)?;
        self.held = HeldRows::replaced_by(page.server_id);
        self.digests.clear();
        self.write_request(tx, catalog, limit, Groups::new())
    }

    /// Counts a reply towards the limit unless the server's size limits cut it
    /// short. It then names a group that the request listed or left empty,
    /// because only a digest can fail to match. The limits always leave room for
    /// one row, so a cut without any would repeat forever.
    fn count_reply(&mut self, page: &PullPage) -> Result<(), SyncError> {
        let is_cut_short = page.more.iter().any(|(table, groups)| {
            let listed = self.listed.get(table);
            let digests = self.digests.get(table);
            groups.iter().any(|group| {
                listed.is_some_and(|listed| listed.contains(group))
                    || !digests.is_some_and(|digests| digests.contains_key(group))
            })
        });
        if is_cut_short {
            if page.changes.values().all(Vec::is_empty) {
                return Err(SyncError::InvalidResponse {
                    detail: "pull response was cut short before its first row".to_owned(),
                });
            }
            return Ok(());
        }
        self.uncut_replies += 1;
        if self.uncut_replies < MAX_UNCUT_REPLIES {
            return Ok(());
        }
        Err(page.more.keys().next().map_or_else(
            || SyncError::IncompletePull {
                detail: "the server kept changing its identity".to_owned(),
            },
            |table| SyncError::TableBusy {
                table: table.clone(),
            },
        ))
    }

    /// Builds the next request. It lists every key held in the groups that still
    /// differ, and in all groups of a busy table, and sends digests for the rest.
    ///
    /// A listing over the size limit first drops the finished groups of busy
    /// tables, then leaves part of the unfinished groups for a later request.
    fn write_request(
        &mut self,
        tx: &Transaction<'_>,
        catalog: &Catalog,
        limit: usize,
        unfinished: Groups,
    ) -> Result<(), SyncError> {
        if self.uncut_replies >= UNCUT_REPLIES_BEFORE_BUSY {
            self.busy_tables.extend(unfinished.keys().cloned());
        }
        let mut listed = unfinished.clone();
        for table in &self.busy_tables {
            listed.insert(table.clone(), (0..=u8::MAX).collect());
        }
        let mut request_bytes = self.encode_request(tx, catalog, &listed)?;
        if request_bytes.len() > limit && listed != unfinished {
            listed = unfinished;
            request_bytes = self.encode_request(tx, catalog, &listed)?;
        }
        while request_bytes.len() > limit {
            listed = first_half(&listed).ok_or(SyncError::RequestTooLarge)?;
            request_bytes = self.encode_request(tx, catalog, &listed)?;
        }
        self.listed = listed;
        self.request_bytes = request_bytes;
        Ok(())
    }

    fn encode_request(
        &self,
        tx: &Transaction<'_>,
        catalog: &Catalog,
        listed: &Groups,
    ) -> Result<Vec<u8>, SyncError> {
        let mut request = PullRequest {
            contract: catalog.contract,
            server_id: self.held.server_id(),
            workspace_id: catalog.workspace_id,
            groups: BTreeMap::new(),
            keys: BTreeMap::new(),
        };
        let no_groups = BTreeSet::new();
        for table in &catalog.tables {
            let listed = listed.get(&table.name).unwrap_or(&no_groups);
            let digests = self.digests.get(&table.name).into_iter().flatten();
            let relation = PullRelation {
                columns: table.columns.iter().map(|col| col.name.clone()).collect(),
                key_columns: catalog
                    .is_view(&table.name)
                    .then(|| vec![table.primary_key.clone()]),
                scope: PullScope::from(&table.scope),
                digests: digests
                    .filter(|(group, _)| !listed.contains(group))
                    .map(|(group, digest)| (group.to_string(), digest.clone()))
                    .collect(),
            };
            request.groups.insert(table.name.clone(), relation);
            let keys = self.held.versions(tx, &table.name, listed)?;
            if !keys.is_empty() {
                request.keys.insert(table.name.clone(), keys);
            }
        }
        encode_as_jsonb(&request)
    }
}

fn check_page(catalog: &Catalog, page: &PullPage) -> Result<(), SyncError> {
    let is_known = page.more.keys().all(|name| catalog.table(name).is_some());
    if page.complete != page.more.is_empty() || !is_known {
        return Err(SyncError::InvalidResponse {
            detail: "inconsistent pull continuation".to_owned(),
        });
    }
    Ok(())
}

/// Returns the first half of the groups, or `None` if at most one is left.
fn first_half(groups: &Groups) -> Option<Groups> {
    let count: usize = groups.values().map(BTreeSet::len).sum();
    let mut half = Groups::new();
    let pairs = groups
        .iter()
        .flat_map(|(table, groups)| groups.iter().map(move |group| (table, *group)));
    for (table, group) in pairs.take(count / 2) {
        half.entry(table.clone()).or_default().insert(group);
    }
    (!half.is_empty()).then_some(half)
}

/// Encodes a request exactly as Postgres prints a `jsonb` value, which is the
/// text that the server's size limit counts.
fn encode_as_jsonb(request: &PullRequest) -> Result<Vec<u8>, SyncError> {
    let mut bytes = Vec::new();
    request.serialize(&mut serde_json::Serializer::with_formatter(
        &mut bytes,
        JsonbSpacing,
    ))?;
    Ok(bytes)
}

/// Writes a space after each colon and after each comma between values.
struct JsonbSpacing;

impl Formatter for JsonbSpacing {
    fn begin_array_value<W: ?Sized + io::Write>(
        &mut self,
        writer: &mut W,
        first: bool,
    ) -> io::Result<()> {
        if first {
            return Ok(());
        }
        writer.write_all(b", ")
    }

    fn begin_object_key<W: ?Sized + io::Write>(
        &mut self,
        writer: &mut W,
        first: bool,
    ) -> io::Result<()> {
        self.begin_array_value(writer, first)
    }

    fn begin_object_value<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        writer.write_all(b": ")
    }
}

/// Pulls a complete snapshot while holding the core for the whole exchange.
///
/// Use it only where nothing else needs the core, such as in tests. Other
/// hosts call [`prepare`] and [`install`] around their own requests.
///
/// # Errors
///
/// Returns the first [`SyncError`] of a request, reply or install.
pub fn pull(core: &mut Core, transport: &dyn Transport) -> Result<(), SyncError> {
    let mut state = prepare(core)?;
    loop {
        let bytes = transport.request(Route::Pull, state.request_bytes())?;
        match install(core, state, PullResponse::parse(&bytes)?)? {
            PullStep::Continue(next) => state = next,
            PullStep::Installed => return Ok(()),
        }
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn request_spacing_matches_jsonb_text() {
        let request = PullRequest {
            contract: 1,
            server_id: None,
            workspace_id: None,
            groups: BTreeMap::from([(
                "labels".to_owned(),
                PullRelation {
                    columns: vec!["id".to_owned(), "text".to_owned()],
                    key_columns: None,
                    scope: PullScope::Account,
                    digests: BTreeMap::new(),
                },
            )]),
            keys: BTreeMap::from([(
                "labels".to_owned(),
                BTreeMap::from([("a:b,c \"é".to_owned(), "1".to_owned())]),
            )]),
        };
        let bytes = encode_as_jsonb(&request).expect("encode");
        assert_eq!(
            String::from_utf8(bytes).expect("UTF-8"),
            r#"{"contract": 1, "serverId": null, "workspaceId": null, "groups": {"labels": {"columns": ["id", "text"], "scope": "account", "digests": {}}}, "keys": {"labels": {"a:b,c \"é": "1"}}}"#
        );
    }

    #[test]
    fn rejections_and_pages_decode_to_separate_variants() {
        let rejection = json!({"status": "error", "reason": "response_too_large"});
        assert_eq!(
            PullResponse::parse(rejection.to_string().as_bytes()).expect("rejection"),
            PullResponse::Rejected(PullRejection::Error {
                reason: PullLimit::ResponseTooLarge
            })
        );
        PullResponse::parse(br#"{"status":"error","reason":"unheard_of"}"#)
            .expect_err("unknown rejections are not guessed");
    }
}
