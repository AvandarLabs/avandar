//! Workspace comparison that installs only complete snapshots.
//!
//! A pull takes several requests. [`prepare`] builds the first one and
//! [`install`] turns each reply into the next one, so a host can release the
//! core while the server answers. Pages wait in staging tables until the
//! server reports that the comparison is complete. An interrupted pull is not
//! resumed: the next [`prepare`] discards its pages and compares the last
//! complete snapshot again.

use std::collections::{BTreeMap, BTreeSet};

use rusqlite::Transaction;
use uuid::Uuid;

use crate::catalog::Catalog;
use crate::ports::{Route, Transport};
use crate::store::{Core, SyncError, in_flight_operation_id};

pub(crate) mod staging;
mod wire;

use staging::HeldRows;
use wire::encode_as_jsonb;
pub use wire::{
    PullChange, PullLimit, PullPage, PullRejection, PullRelation, PullRequest, PullResponse,
    PullScope,
};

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
/// before the pull started, replays the remaining local edits on top and releases
/// those that were blocked for a record which the snapshot brings, in one
/// transaction. Any error leaves the last complete snapshot in place.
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
        let installed = staging::install(&tx, catalog, &state.held, &state.accepted_seqs)?;
        tx.commit()?;
        core.pull_attempt = None;
        core.send_line.follow_moves(&installed.new_seqs);
        core.publish_change(installed.event);
        return Ok(PullStep::Installed);
    }

    state.count_reply(&page)?;
    state.record_digests(&tx, &touched)?;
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
    /// Updates the digests of the groups that a reply changed.
    fn record_digests(&mut self, tx: &Transaction<'_>, touched: &Groups) -> Result<(), SyncError> {
        for (table, groups) in touched {
            let digests = self.digests.entry(table.clone()).or_default();
            for group in groups {
                match self.held.group_digest(tx, table, *group)? {
                    Some(digest) => digests.insert(*group, digest),
                    None => digests.remove(group),
                };
            }
        }
        Ok(())
    }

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
    /// short. Returns an error when the pull should give up.
    fn count_reply(&mut self, page: &PullPage) -> Result<(), SyncError> {
        // A cut reply names a group that the request listed or left empty,
        // because only a digest can fail to match.
        let is_cut_short = page.more.iter().any(|(table, groups)| {
            let listed = self.listed.get(table);
            let digests = self.digests.get(table);
            groups.iter().any(|group| {
                listed.is_some_and(|listed| listed.contains(group))
                    || !digests.is_some_and(|digests| digests.contains_key(group))
            })
        });
        if is_cut_short {
            // The limits always leave room for one row, so a cut without any
            // would repeat forever.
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
        // A listing over the size limit first drops the finished groups of busy
        // tables, then leaves part of the unfinished groups for a later request.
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
    let num_groups: usize = groups.values().map(BTreeSet::len).sum();
    let mut half = Groups::new();
    let pairs = groups
        .iter()
        .flat_map(|(table, groups)| groups.iter().map(move |group| (table, *group)));
    for (table, group) in pairs.take(num_groups / 2) {
        half.entry(table.clone()).or_default().insert(group);
    }
    (!half.is_empty()).then_some(half)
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
            PullStep::Continue(next_state) => state = next_state,
            PullStep::Installed => return Ok(()),
        }
    }
}
