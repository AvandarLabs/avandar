//! One computer: its store beside the line that the store should hold.

use std::collections::BTreeSet;
use std::fs;
use std::path::PathBuf;
use std::sync::LazyLock;
use std::time::Instant;

use serde_json::json;
use sync_core::OperationState::{self, Accepted, Refused, Sending, Waiting};
use sync_core::pull::{PullRequestState, PullStep, install, prepare};
use sync_core::send::{SendAttempt, claim, next_send_at, settle};
use sync_core::store::Resolution;
use sync_core::{
    ApplyResponse, ApplyStatus, Change, Core, DeliveryError, Operation, OperationRecord,
    PullResponse, Read, SyncError,
};
use tempfile::TempDir;
use uuid::Uuid;

use super::faults;
use super::line::{Edit, Line, Moved};
use super::records::{RecordKey, Rows, TABLES, WORKSPACE, catalog, describe_record, number};
use super::server::Server;
use super::{Check, Rule, Step, Violation};

/// A store that was opened once and closed. Creating its tables again for each
/// computer would take a large part of the time of a schedule.
static EMPTY_STORE: LazyLock<Vec<u8>> = LazyLock::new(|| {
    let dir = TempDir::new().expect("tempdir");
    let path = dir.path().join("data.sqlite");
    drop(Core::open_without_flushing(&path, catalog()).expect("open store"));
    fs::read(&path).expect("store file")
});

/// A request that left this computer.
pub struct InFlight {
    pub attempt: SendAttempt,
    /// The server's answer, if the request has arrived.
    pub reply: Option<Vec<u8>>,
    /// Whether an earlier attempt may have reached the server.
    pub is_repeat: bool,
}

/// How an attempt ended for this computer.
pub enum Delivery {
    /// The server accepted or refused the edit.
    Answered(Vec<u8>),
    /// This attempt stored nothing, and the computer can tell.
    NothingStored(Result<Vec<u8>, DeliveryError>),
    /// The computer cannot tell.
    Unknown(Result<Vec<u8>, DeliveryError>),
}

/// A pull between two requests.
pub struct HeldPull {
    pub request: PullRequestState,
    /// Edits that were accepted before the pull started.
    accepted: Vec<Uuid>,
    /// The answer on its way, with the server's rows when it was given.
    pub answer: Option<(PullResponse, Rows)>,
}

pub struct Computer {
    pub name: &'static str,
    rule: Rule,
    _dir: TempDir,
    path: PathBuf,
    pub core: Core,
    pub line: Line,
    /// Time on this computer. It moves only when a step says so.
    pub now: Instant,
    pub in_flight: Option<InFlight>,
    /// Requests that a stopped app had sent.
    pub abandoned: Vec<InFlight>,
    pub pull: Option<HeldPull>,
    /// Pulls that a restart or a newer pull ended.
    pub stale_pulls: Vec<HeldPull>,
    /// Edits that were undone, discarded or corrected.
    taken_back: BTreeSet<Uuid>,
    /// The highest place that an edit has had.
    last_seq: i64,
}

impl Computer {
    pub fn new(name: &'static str, rule: Rule) -> Self {
        let dir = TempDir::new().expect("tempdir");
        let path = dir.path().join("data.sqlite");
        fs::write(&path, EMPTY_STORE.as_slice()).expect("store file");
        Self {
            name,
            rule,
            core: Core::open_without_flushing(&path, catalog()).expect("open store"),
            _dir: dir,
            path,
            line: Line::default(),
            now: Instant::now(),
            in_flight: None,
            abandoned: Vec::new(),
            pull: None,
            stale_pulls: Vec::new(),
            taken_back: BTreeSet::new(),
            last_seq: 0,
        }
    }

    /// Stops the app at once and starts it again. Everything that only its memory
    /// held is lost.
    pub fn restart(&mut self) {
        // The new store opens before the old one closes, so that closing tidies
        // up nothing that a stopped process would leave behind.
        self.core = Core::open_without_flushing(&self.path, catalog()).expect("reopen store");
        self.abandoned.extend(self.in_flight.take());
        self.stale_pulls.extend(self.pull.take());
    }

    pub fn save(&mut self, id: Uuid, changes: Vec<Change>, waits_for_file: bool) -> Step {
        let operation = Operation::new(id, Some(WORKSPACE), changes.clone());
        let saved = if waits_for_file {
            self.core.submit_waiting_for_file(operation)
        } else {
            self.core.submit(operation)
        };
        saved.map_err(|error| self.unexpected("save", &error))?;
        self.line.add(new_edit(id, changes, waits_for_file));
        self.take_places(&[id], Check::OrderHolds)
    }

    pub fn file_ready(&mut self, id: Uuid) -> Step {
        self.line.get_mut(id).waits_for_file = false;
        if self.rule == Rule::FileIsNeverReady {
            return Ok(());
        }
        let result = self.core.file_ready(id);
        result.map_err(|error| self.unexpected("file", &error))
    }

    /// Claims the next edit, if one may be sent now, and returns its ID.
    pub fn claim(&mut self) -> Result<Option<Uuid>, Violation> {
        if self.rule == Rule::QueueSkipsABlockedEdit {
            faults::release_all_but_the_first_blocked_edit(&self.path);
        }
        let has_to_wait = next_send_at(&self.core).is_some_and(|time| self.now < time);
        let may_send = self.in_flight.is_none() && !has_to_wait;
        let next = self.line.next_to_send().filter(|_| may_send);
        let expected = next.map(|edit| edit.id);
        let attempt = claim(&mut self.core, self.now);
        let attempt = attempt.map_err(|error| self.unexpected("claim", &error))?;
        let claimed = attempt.as_ref().map(SendAttempt::operation_id);
        if claimed != expected {
            let check = if claimed.is_none() {
                Check::EverythingArrives
            } else {
                Check::OrderHolds
            };
            let describe = |id: Option<Uuid>| id.map(number);
            let (claimed, expected) = (describe(claimed), describe(expected));
            let detail = format!("sends {claimed:?}, not {expected:?}");
            return Err(self.violation(check, &detail));
        }
        if let Some(attempt) = attempt {
            let edit = self.line.get_mut(attempt.operation_id());
            let is_repeat = edit.state == Sending;
            edit.state = Sending;
            self.in_flight = Some(InFlight {
                attempt,
                reply: None,
                is_repeat,
            });
        }
        Ok(claimed)
    }

    /// Ends the open attempt.
    pub fn settle(&mut self, in_flight: InFlight, delivery: Delivery) -> Step {
        let id = in_flight.attempt.operation_id();
        let is_unknown = matches!(delivery, Delivery::Unknown(_));
        let (result, state) = match delivery {
            Delivery::Answered(reply) => {
                let state = state_after(&reply);
                (Ok(reply), state)
            }
            Delivery::NothingStored(result) if in_flight.is_repeat => (result, Sending),
            Delivery::NothingStored(result) => (result, Waiting),
            Delivery::Unknown(_) if self.rule == Rule::TransportHidesUnknownDelivery => {
                (Err(DeliveryError::never_sent("connection lost")), Sending)
            }
            Delivery::Unknown(result) => (result, Sending),
        };
        let settled = settle(&mut self.core, in_flight.attempt, result, self.now);
        match (state, settled) {
            (Accepted | Refused, Ok(()))
            | (
                Waiting | Sending,
                Err(
                    SyncError::Delivery(_)
                    | SyncError::InvalidResponse { .. }
                    | SyncError::UpdateRequired,
                ),
            ) => {}
            (_, settled) => return Err(self.wrong_answer("settling", id, &settled)),
        }
        if is_unknown && self.rule == Rule::QueueDropsUnknownEdits {
            faults::drop_edits_with_unknown_delivery(&self.path);
        }
        if state == Refused {
            self.line.refuse(id);
        } else {
            self.line.get_mut(id).state = state;
        }
        Ok(())
    }

    /// Hands in the result of a request that the app sent before it was stopped.
    /// It must change nothing.
    pub fn settle_abandoned(&mut self, in_flight: InFlight) -> Step {
        let id = in_flight.attempt.operation_id();
        let result = in_flight
            .reply
            .ok_or_else(|| DeliveryError::unknown("reply lost"));
        let settled = settle(&mut self.core, in_flight.attempt, result, self.now);
        if matches!(settled, Err(SyncError::SendSuperseded)) {
            return Ok(());
        }
        Err(self.wrong_answer("settling the old attempt of", id, &settled))
    }

    /// Starts a pull. Returns `false` if an unknown delivery prevents it.
    pub fn start_pull(&mut self) -> Result<bool, Violation> {
        let request = match prepare(&mut self.core) {
            Ok(request) => request,
            Err(SyncError::UnknownOperationInFlight { .. }) if self.line.has_unknown_delivery() => {
                return Ok(false);
            }
            Err(error) => return Err(self.unexpected("start of a pull", &error)),
        };
        self.stale_pulls.extend(self.pull.take());
        self.pull = Some(HeldPull {
            request,
            accepted: self.line.ids_in(&[Accepted]),
            answer: None,
        });
        Ok(true)
    }

    /// Stores the answer to the open pull. Returns whether the pull is complete.
    pub fn install(&mut self, pull: HeldPull) -> Result<bool, Violation> {
        let (response, rows) = pull.answer.expect("an answer");
        match install(&mut self.core, pull.request, response) {
            Ok(PullStep::Continue(request)) => {
                self.pull = Some(HeldPull {
                    request,
                    accepted: pull.accepted,
                    answer: None,
                });
                Ok(false)
            }
            Ok(PullStep::Installed) if self.line.has_unknown_delivery() => {
                let detail = "installs a pull while a delivery is unknown";
                Err(self.violation(Check::PullWaitsForAnUnknownDelivery, detail))
            }
            Ok(PullStep::Installed) => {
                let edits = &mut self.line.edits;
                edits.retain(|edit| !pull.accepted.contains(&edit.id));
                self.line.pulled = rows;
                Ok(true)
            }
            Err(SyncError::UnknownOperationInFlight { .. }) if self.line.has_unknown_delivery() => {
                Ok(false)
            }
            Err(error) => Err(self.unexpected("pull", &error)),
        }
    }

    /// Hands in the answer to a pull that was ended. It must change nothing.
    pub fn install_stale(&mut self, pull: HeldPull) -> Step {
        let (response, _) = pull.answer.expect("an answer");
        match install(&mut self.core, pull.request, response) {
            Err(SyncError::PullSuperseded) => Ok(()),
            Err(error) => Err(self.unexpected("old pull", &error)),
            Ok(_) => {
                let detail = "goes on with a pull that was ended";
                Err(self.violation(Check::CallsAnswerAsDesigned, detail))
            }
        }
    }

    /// Asks which edits depend on this one.
    pub fn dependents(&self, id: Uuid) -> Result<Vec<Uuid>, Violation> {
        let found = self.core.dependents(id);
        let found = found.map_err(|error| self.unexpected("question for dependents", &error))?;
        let expected = self.line.dependents(id);
        if found == expected {
            return Ok(found);
        }
        let (edit, found) = (number(id), describe_ids(&found));
        let expected = describe_ids(&expected);
        let detail = format!("says that {found} depend on {edit}, not {expected}");
        Err(self.violation(Check::NoEditDisappears, &detail))
    }

    /// Undoes an edit with its dependents. Returns whether that was possible.
    pub fn undo(&mut self, id: Uuid, seen: &[Uuid], is_current: bool) -> Result<bool, Violation> {
        let is_possible = self.line.get(id).state == Waiting;
        let others = self.line.unsent_without(id);
        let result = self.core.undo(id, seen);
        match &result {
            Ok(()) if is_possible && is_current => {}
            Err(SyncError::NotUndoable) if !is_possible => return Ok(false),
            Err(SyncError::DependentsChanged) if is_possible && !is_current => return Ok(false),
            _ => return Err(self.wrong_answer("undoing", id, &result)),
        }
        self.take_out(id, &others)?;
        Ok(true)
    }

    /// Discards an edit with its dependents. Returns whether that was possible.
    pub fn discard(
        &mut self,
        id: Uuid,
        seen: &[Uuid],
        is_current: bool,
    ) -> Result<bool, Violation> {
        let is_possible = !matches!(self.line.get(id).state, Waiting | Sending | Accepted);
        let others = self.line.unsent_without(id);
        let resolution = Resolution::Discard {
            dependents: seen.to_vec(),
        };
        let result = self.core.resolve(id, resolution);
        match &result {
            Ok(()) if is_possible && is_current => {}
            Err(SyncError::NotRefused) if !is_possible => return Ok(false),
            Err(SyncError::DependentsChanged) if is_possible && !is_current => return Ok(false),
            _ => return Err(self.wrong_answer("discarding", id, &result)),
        }
        if let [first, _, ..] = others[..]
            && self.rule == Rule::DiscardMovesAnEdit
        {
            faults::move_edit(&self.path, first, self.last_seq + 1000);
        }
        self.take_out(id, &others)?;
        Ok(true)
    }

    /// Corrects a refused edit. Returns `false` if the records do not allow the
    /// correction any more.
    pub fn fix(&mut self, id: Uuid, fix: Uuid, changes: Vec<Change>) -> Result<bool, Violation> {
        let refused_seq = self.line.get(id).seq;
        let mut expected = self.line.unsent_without(id);
        expected.push(fix);
        expected.extend(self.line.dependents(id));
        let operation = Operation::new(fix, Some(WORKSPACE), changes.clone());
        let result = self.core.resolve(id, Resolution::Fix(operation));
        let is_impossible = matches!(
            result,
            Err(SyncError::RowNotFound { .. } | SyncError::RowAlreadyExists { .. })
        );
        if result.is_err() && !is_impossible {
            return Err(self.wrong_answer("correcting", id, &result));
        }
        if result.is_ok() && self.rule == Rule::CorrectionKeepsItsPlace {
            faults::move_edit(&self.path, fix, refused_seq);
        }
        let before = self.line.edits.clone();
        let Moved {
            dependents,
            released,
        } = self.line.take_out(id);
        let mut ids = self.add_all(released);
        if is_impossible == self.line.can_save(&changes) {
            return Err(self.wrong_answer("correcting", id, &result));
        }
        if is_impossible {
            self.line.edits = before;
            return Ok(false);
        }
        self.taken_back.insert(id);
        ids.extend(self.add_all(vec![new_edit(fix, changes, false)]));
        ids.extend(self.add_all(dependents));
        self.take_places(&ids, Check::CorrectionCountsFromNow)?;
        self.check_repaired_order(&expected)?;
        Ok(true)
    }

    /// Takes an edit with its dependents out of the line, as the store has done.
    /// These other unsent ones remain.
    fn take_out(&mut self, id: Uuid, others: &[Uuid]) -> Step {
        // First, because it knows nothing of the edits that `Line::take_out` moves.
        self.check_repaired_order(others)?;
        let Moved {
            dependents,
            released,
        } = self.line.take_out(id);
        self.taken_back.insert(id);
        self.taken_back
            .extend(dependents.iter().map(|edit| edit.id));
        let ids = self.add_all(released);
        self.take_places(&ids, Check::OrderHolds)
    }

    /// Compares the order of unsent edits after a repair with the one that follows
    /// from the line before it, whatever moved.
    fn check_repaired_order(&self, expected: &[Uuid]) -> Step {
        let stored = self.operations()?.into_iter();
        let stored = stored.map(|edit| edit.operation_id);
        let found: Vec<_> = stored.filter(|id| expected.contains(id)).collect();
        if found == expected {
            return Ok(());
        }
        let (found, expected) = (describe_ids(&found), describe_ids(expected));
        let detail = format!("has the unsent edits {found} after a repair, not {expected}");
        Err(self.violation(Check::RepairKeepsTheOrder, &detail))
    }

    /// Puts edits at the end of the line and returns their IDs.
    fn add_all(&mut self, edits: Vec<Edit>) -> Vec<Uuid> {
        let ids = edits.iter().map(|edit| edit.id).collect();
        for edit in edits {
            self.line.add(edit);
        }
        ids
    }

    /// Reads the places that the store gave to edits at the end of the line. They
    /// must come after every place that it gave before.
    fn take_places(&mut self, ids: &[Uuid], check: Check) -> Step {
        let stored = self.operations()?;
        for id in ids {
            let Some(found) = stored.iter().find(|edit| edit.operation_id == *id) else {
                let detail = format!("lost edit {}", number(*id));
                return Err(self.violation(Check::NoEditDisappears, &detail));
            };
            if found.seq <= self.last_seq {
                let detail = format!("puts edit {} before older ones", number(*id));
                return Err(self.violation(check, &detail));
            }
            self.last_seq = found.seq;
            let edit = self.line.get_mut(*id);
            edit.seq = found.seq;
            if edit.request_bytes.is_empty() {
                edit.request_bytes.clone_from(&found.request_bytes);
            }
        }
        Ok(())
    }

    /// Compares the store with everything that the person decided and the server
    /// answered.
    pub fn check(&self, server: &Server) -> Step {
        self.check_applied(server)?;
        self.check_line()?;
        let missing = self
            .line
            .find_edit_without_its_record(|record| server.has_known(record));
        if let Some((id, record)) = missing {
            let (edit, record) = (number(id), describe_record(&record));
            let detail = format!("may send edit {edit} before {record} exists");
            return Err(self.violation(Check::RecordComesFirst, &detail));
        }
        self.compare_rows(&self.line.rows())
    }

    /// The server has each accepted edit once, and none that was refused or taken
    /// back.
    fn check_applied(&self, server: &Server) -> Step {
        let in_line = self.line.edits.iter().map(|edit| (edit.id, edit.state));
        let expected = in_line.filter_map(|(id, state)| match state {
            Accepted => Some((id, 1)),
            Sending => None,
            _ => Some((id, 0)),
        });
        for (id, count) in expected.chain(self.taken_back.iter().map(|id| (*id, 0))) {
            let found = server.num_applied(id);
            if found != count {
                let edit = number(id);
                let detail = format!("has edit {edit}, applied {found} times and not {count}");
                return Err(self.violation(Check::AppliedOnce, &detail));
            }
        }
        Ok(())
    }

    fn check_line(&self) -> Step {
        let stored = self.operations()?;
        let stored_ids: Vec<_> = stored.iter().map(|edit| edit.operation_id).collect();
        let edits = &self.line.edits;
        if let Some(lost) = edits.iter().find(|edit| !stored_ids.contains(&edit.id)) {
            let detail = format!("lost edit {}", number(lost.id));
            return Err(self.violation(Check::NoEditDisappears, &detail));
        }
        let ids: Vec<_> = edits.iter().map(|edit| edit.id).collect();
        if stored_ids != ids {
            let (found, expected) = (describe_ids(&stored_ids), describe_ids(&ids));
            let detail = format!("has the line {found}, not {expected}");
            return Err(self.violation(Check::OrderHolds, &detail));
        }
        for (edit, stored) in edits.iter().zip(&stored) {
            let is_unsent = |state| matches!(state, Waiting | Sending);
            // Which of these two it is shows in what happens to the edit.
            let is_same_state =
                edit.state == stored.state || is_unsent(edit.state) && is_unsent(stored.state);
            if !is_same_state || edit.blocked_by != stored.blocked_by {
                let (found, by) = (stored.state, stored.blocked_by.map(number));
                let (expected, expected_by) = (edit.state, edit.blocked_by.map(number));
                let detail = format!(
                    "has edit {} as {found:?} by {by:?}, not {expected:?} by {expected_by:?}",
                    number(edit.id)
                );
                return Err(self.violation(Check::OrderHolds, &detail));
            }
            if edit.seq != stored.seq || edit.request_bytes != stored.request_bytes {
                let detail = format!("changed the place or bytes of edit {}", number(edit.id));
                return Err(self.violation(Check::OrderHolds, &detail));
            }
        }
        Ok(())
    }

    /// Fails unless the screen shows exactly these rows.
    pub fn compare_rows(&self, expected: &Rows) -> Step {
        let shown = self.read_rows()?;
        if shown == *expected {
            return Ok(());
        }
        let records: BTreeSet<_> = shown.keys().chain(expected.keys()).collect();
        let differs = |record: &&RecordKey| shown.get(*record) != expected.get(*record);
        let differences = records.into_iter().filter(differs).map(|record| {
            let (found, expected) = (json!(shown.get(record)), json!(expected.get(record)));
            let record = describe_record(record);
            format!("{record} as {found}, not {expected}")
        });
        let detail = format!("shows {}", differences.collect::<Vec<_>>().join("; "));
        Err(self.violation(Check::RowsAgree, &detail))
    }

    fn read_rows(&self) -> Result<Rows, Violation> {
        let mut shown = Rows::new();
        for (table, _) in TABLES {
            let rows = self.core.read(Read::table(table));
            for row in rows.map_err(|error| self.unexpected("read", &error))? {
                let key = row["id"].as_str().expect("a key").to_owned();
                shown.insert((table.to_owned(), key), row);
            }
        }
        Ok(shown)
    }

    fn operations(&self) -> Result<Vec<OperationRecord>, Violation> {
        let operations = self.core.operations();
        operations.map_err(|error| self.unexpected("list of edits", &error))
    }

    fn violation(&self, check: Check, detail: &str) -> Violation {
        let detail = format!("{} {detail}", self.name);
        Violation { check, detail }
    }

    fn unexpected(&self, call: &str, error: &SyncError) -> Violation {
        let detail = format!("fails a {call}: {error}");
        self.violation(Check::CallsAnswerAsDesigned, &detail)
    }

    fn wrong_answer(&self, call: &str, id: Uuid, answer: &Result<(), SyncError>) -> Violation {
        let state = self.line.edits.iter().find(|edit| edit.id == id);
        let state = state.map(|edit| edit.state);
        let edit = number(id);
        let detail = format!("answers {answer:?} to {call} edit {edit}, which was {state:?}");
        self.violation(Check::CallsAnswerAsDesigned, &detail)
    }
}

/// An edit that the store has not placed yet.
const fn new_edit(id: Uuid, changes: Vec<Change>, waits_for_file: bool) -> Edit {
    Edit {
        id,
        changes,
        waits_for_file,
        state: Waiting,
        blocked_by: None,
        seq: 0,
        request_bytes: Vec::new(),
    }
}

fn state_after(reply: &[u8]) -> OperationState {
    let reply: ApplyResponse = serde_json::from_slice(reply).expect("reply JSON");
    if reply.status == ApplyStatus::Accepted {
        Accepted
    } else {
        Refused
    }
}

fn describe_ids(ids: &[Uuid]) -> String {
    let numbers: Vec<_> = ids.iter().map(|id| number(*id).to_string()).collect();
    format!("[{}]", numbers.join(", "))
}
