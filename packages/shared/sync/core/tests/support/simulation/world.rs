//! Chooses each step from the seed and carries it out.

use std::collections::BTreeSet;

use serde_json::{Value, json};
use sync_core::OperationState::{Accepted, Blocked, Refused, Sending, Waiting};
use sync_core::send::{next_send_at, retry_now};
use sync_core::{Change, DeliveryError, Row};
use uuid::Uuid;

use super::computer::{Computer, Delivery, InFlight};
use super::line::Line;
use super::random::Random;
use super::records::{
    COMMENTS, INDIVIDUALS, REACTIONS, RecordKey, TABLES, changed_records, columns_of,
    created_records, describe_changes, describe_record, id, number, record_of,
};
use super::server::Server;
use super::{Check, Event, Rule, Step, Trace, Violation};

/// Requests of which the server refuses one without a reason in the records.
const REFUSE_ONE_IN: usize = 4;

/// Sends and repairs after which one line must be empty at the end.
const MAX_FINAL_STEPS: usize = 300;

pub struct World {
    rule: Rule,
    random: Random,
    server: Server,
    computers: [Computer; 2],
    /// Requests that were given up by their computer but can still arrive.
    late_requests: Vec<Vec<u8>>,
    last_number: u128,
    pub trace: Trace,
}

impl World {
    pub fn new(seed: u64, rule: Rule) -> Self {
        let mut random = Random::new(seed);
        // Small pages make a pull take several requests.
        let max_changes_per_page = 1 + random.below(6);
        Self {
            rule,
            random,
            server: Server::new(rule, id(3), max_changes_per_page),
            computers: [
                Computer::new("the laptop", rule),
                Computer::new("the desktop", rule),
            ],
            late_requests: Vec::new(),
            last_number: 9,
            trace: Trace::default(),
        }
    }

    pub fn run(&mut self, steps: usize) -> Step {
        for table in [INDIVIDUALS, COMMENTS, REACTIONS] {
            let create = self.choose_create(table);
            self.web_change(&create);
        }
        for index in 0..self.computers.len() {
            self.pull_all(index)?;
        }
        if self.random.one_in(3) {
            self.start_with_refusal(0)?;
        }
        for _ in 0..steps {
            let index = self.random.below(self.computers.len());
            while !self.step(index)? {}
            self.check(index)?;
        }
        self.deliver_everything()
    }

    /// Carries out one random step. Returns `false` if it was not possible.
    fn step(&mut self, index: usize) -> Result<bool, Violation> {
        match self.random.below(100) {
            0..=17 => self.save(index),
            18..=23 => self.release_blocked_edits(index),
            24..=49 => self.send(index),
            50..=57 => self.pull_all(index),
            58..=66 => self.pull_one_request(index),
            67..=78 => Ok(self.web_step()),
            79..=84 => self.fix(index),
            85..=88 => self.discard(index),
            89..=92 => self.undo(index),
            93..=95 => Ok(self.restart(index)),
            96..=97 => self.receive_file(index),
            _ => self.receive_something_old(index),
        }
    }

    fn check(&self, index: usize) -> Step {
        if let Some(operation) = self.server.find_applied_twice() {
            let detail = format!("the server applied edit {} twice", number(operation));
            let check = Check::AppliedOnce;
            return Err(Violation { check, detail });
        }
        self.computers[index].check(&self.server)
    }

    fn note(&mut self, index: usize, description: &str) {
        let name = self.computers[index].name;
        self.trace.step(format!("{name} {description}"));
    }

    const fn next_id(&mut self) -> Uuid {
        self.last_number += 1;
        id(self.last_number)
    }

    // Saves and repairs.

    /// Lets the server refuse the first edit of a computer. What can happen to the
    /// edits behind a refused one takes many steps.
    fn start_with_refusal(&mut self, index: usize) -> Step {
        let changes = [INDIVIDUALS, COMMENTS].map(|table| self.choose_create(table));
        self.save_changes(index, changes.to_vec(), false)?;
        self.claim(index)?;
        let in_flight = self.computers[index].in_flight.take();
        let in_flight = self.arrive(index, in_flight.expect("a request"), Some(1));
        self.receive_reply(index, in_flight)
    }

    fn save(&mut self, index: usize) -> Result<bool, Violation> {
        let line = &self.computers[index].line;
        let hidden: Vec<_> = line.hidden_records().into_iter().collect();
        let mut known: Vec<_> = line.known_records().into_iter().collect();

        let mut changes = vec![self.choose_change(&known, &hidden)];
        if self.random.one_in(4) {
            known.push(record_of(&changes[0]));
            let second = self.choose_change(&known, &hidden);
            if record_of(&second) != record_of(&changes[0]) {
                changes.push(second);
            }
        }
        let waits_for_file = self.random.one_in(6);
        self.save_changes(index, changes, waits_for_file)?;
        Ok(true)
    }

    fn save_changes(&mut self, index: usize, changes: Vec<Change>, waits_for_file: bool) -> Step {
        let edit = self.next_id();
        let file = if waits_for_file { " with a file" } else { "" };
        let (name, changes_text) = (number(edit), describe_changes(&changes));
        self.note(index, &format!("saves {name}{file}: {changes_text}"));
        if waits_for_file {
            self.trace.count(Event::SaveWaitsForFile);
        }
        let computer = &mut self.computers[index];
        computer.save(edit, changes, waits_for_file)?;
        if computer.line.get(edit).state == Blocked {
            self.trace.count(Event::BlockedSave);
        }
        Ok(())
    }

    /// Lets somebody else create the record of a blocked edit, between edits of that
    /// record. Later ones do not need the refused edit any more. Single random steps
    /// hardly ever come in this order. Returns `false` if nothing can be blocked.
    fn release_blocked_edits(&mut self, index: usize) -> Result<bool, Violation> {
        let line = &self.computers[index].line;
        let refused = line.edits.iter().filter(|edit| edit.state == Refused);
        let created = refused.flat_map(|edit| created_records(&edit.changes));
        let hidden = line.hidden_records();
        let parents: Vec<_> = created
            .filter(|record| record.0 != REACTIONS && hidden.contains(record))
            .collect();
        let Some(parent) = self.random.pick(&parents) else {
            return Ok(false);
        };
        let (table, column) = if parent.0 == INDIVIDUALS {
            (COMMENTS, "individual_id")
        } else {
            (REACTIONS, "comment_id")
        };
        let key = self.next_id();
        let child = [(table.to_owned(), key.to_string())];
        let columns = || columns_of(table).iter().map(|(name, _)| *name);
        let mut data = self.choose_values(columns(), table, &[]);
        data.insert(column.to_owned(), json!(parent.1));
        let mut changes = vec![Change::insert(table, key, data)];
        if self.random.one_in(2) {
            changes.push(self.choose_create(&parent.0));
        }
        self.save_changes(index, changes, false)?;
        for is_pulled in [false, true] {
            if is_pulled {
                let data = self.choose_values(columns(), table, &[]);
                self.web_change(&Change::insert(table, key, data));
                self.pull_all(index)?;
            }
            for _ in 0..2 {
                let edit = self.choose_change(&child, &[]);
                self.save_changes(index, vec![edit], false)?;
            }
        }
        Ok(true)
    }

    fn choose_change(&mut self, known: &[RecordKey], hidden: &[RecordKey]) -> Change {
        // A person can still have a record on the screen whose create was refused.
        let candidates = if self.random.one_in(4) && !hidden.is_empty() {
            hidden
        } else {
            known
        };
        if !self.random.one_in(3)
            && let Some((table, key)) = self.random.pick(candidates)
        {
            let columns = columns_of(&table);
            let only = self.random.pick(columns).expect("a column").0;
            let data = if self.random.one_in(4) {
                self.choose_values(columns.iter().map(|(name, _)| *name), &table, known)
            } else {
                self.choose_values([only], &table, known)
            };
            return Change::update(table, parse_key(&key), data);
        }
        // A person can also try once more to create a record that was refused.
        let again = if self.random.one_in(6) {
            self.random.pick(hidden)
        } else {
            None
        };
        let (table, key) = again.map_or_else(
            || {
                let table = self.random.pick(&TABLES).expect("a table").0;
                (table.to_owned(), self.next_id())
            },
            |(table, key)| (table, parse_key(&key)),
        );
        let columns = columns_of(&table).iter().map(|(name, _)| *name);
        let data = self.choose_values(columns, &table, known);
        Change::insert(table, key, data)
    }

    fn choose_values<'a>(
        &mut self,
        columns: impl IntoIterator<Item = &'a str>,
        table: &str,
        known: &[RecordKey],
    ) -> Row {
        let values = columns.into_iter().map(|column| {
            let mut all = columns_of(table).iter();
            let target = all.find(|(name, _)| *name == column).expect("a column").1;
            let value = target.map_or_else(
                || {
                    self.last_number += 1;
                    json!(format!("text {}", self.last_number))
                },
                |target| {
                    let targets: Vec<_> =
                        known.iter().filter(|(table, _)| table == target).collect();
                    let is_empty = self.random.one_in(6);
                    let chosen = self.random.pick(&targets).filter(|_| !is_empty);
                    chosen.map_or(Value::Null, |(_, key)| json!(key))
                },
            );
            (column.to_owned(), value)
        });
        values.collect()
    }

    fn fix(&mut self, index: usize) -> Result<bool, Violation> {
        let refused = self.computers[index].line.ids_in(&[Refused]);
        let Some(refused) = self.random.pick(&refused) else {
            return Ok(false);
        };
        self.fix_edit(index, refused)?;
        Ok(true)
    }

    /// Corrects a refused edit with other values, or tries the same ones again.
    /// Returns `false` if the records do not allow it any more.
    fn fix_edit(&mut self, index: usize, refused: Uuid) -> Result<bool, Violation> {
        let line = &self.computers[index].line;
        let mut changes = line.get(refused).changes.clone();
        let has_released = line.first_released(&BTreeSet::from([refused])).is_some();
        let known = if self.rule == Rule::CorrectionUsesALaterRecord {
            line.records_behind_correction(refused)
        } else {
            line.records_before_correction(refused)
        };
        let known: Vec<_> = known.into_iter().collect();
        if !self.random.one_in(3) {
            for change in &mut changes {
                let columns: Vec<_> = change.data.keys().cloned().collect();
                let columns = columns.iter().map(String::as_str);
                change.data = self.choose_values(columns, &change.table, &known);
            }
        }
        let fix = self.next_id();
        let (old, new, text) = (number(refused), number(fix), describe_changes(&changes));
        self.note(index, &format!("corrects {old} with {new}: {text}"));
        let is_fixed = self.computers[index].fix(refused, fix, changes)?;
        self.trace.count(if is_fixed {
            Event::Correction
        } else {
            Event::ImpossibleCorrection
        });
        if is_fixed && has_released {
            self.trace.count(Event::CorrectionReleasesAnEdit);
        }
        Ok(is_fixed)
    }

    fn discard(&mut self, index: usize) -> Result<bool, Violation> {
        let line = &self.computers[index].line;
        let refused = line.ids_in(&[Refused, Blocked]);
        let Some(edit) = self.random.pick(&refused) else {
            return Ok(false);
        };
        let (seen, is_current) = self.ask_for_dependents(index, edit)?;
        self.discard_edit(index, edit, &seen, is_current)?;
        Ok(true)
    }

    fn discard_edit(&mut self, index: usize, edit: Uuid, seen: &[Uuid], is_current: bool) -> Step {
        self.note(index, &format!("discards {}", number(edit)));
        let computer = &mut self.computers[index];
        let removed = seen.iter().copied().chain([edit]).collect();
        let has_released = computer.line.first_released(&removed).is_some();
        if !computer.discard(edit, seen, is_current)? {
            self.trace.count(Event::OutdatedList);
            return Ok(());
        }
        self.trace.count(Event::Discard);
        if has_released {
            self.trace.count(Event::DiscardReleasesAnEdit);
        }
        Ok(())
    }

    fn undo(&mut self, index: usize) -> Result<bool, Violation> {
        let line = &self.computers[index].line;
        // Often an edit that can be undone, because others only test the refusal.
        let states: &[_] = if self.random.one_in(2) {
            &[Waiting, Sending, Accepted, Refused, Blocked]
        } else {
            &[Waiting]
        };
        let Some(edit) = self.random.pick(&line.ids_in(states)) else {
            return Ok(false);
        };
        let (seen, is_current) = self.ask_for_dependents(index, edit)?;
        self.note(index, &format!("undoes {}", number(edit)));
        let is_undone = self.computers[index].undo(edit, &seen, is_current)?;
        self.trace.count(match (is_undone, is_current) {
            (true, _) => Event::Undo,
            (false, true) => Event::ImpossibleUndo,
            (false, false) => Event::OutdatedList,
        });
        Ok(true)
    }

    /// Returns the list that the person sees, and whether it is still right when
    /// the person decides.
    fn ask_for_dependents(
        &mut self,
        index: usize,
        edit: Uuid,
    ) -> Result<(Vec<Uuid>, bool), Violation> {
        let mut seen = self.computers[index].dependents(edit)?;
        let is_current = !self.random.one_in(6);
        if !is_current && seen.pop().is_none() {
            seen.push(edit);
        }
        Ok((seen, is_current))
    }

    fn receive_file(&mut self, index: usize) -> Result<bool, Violation> {
        let edits = self.computers[index].line.edits.iter();
        let waiting = edits.filter(|edit| edit.waits_for_file);
        let waiting: Vec<_> = waiting.map(|edit| edit.id).collect();
        let Some(edit) = self.random.pick(&waiting) else {
            return Ok(false);
        };
        self.note(index, &format!("has the file of {}", number(edit)));
        self.computers[index].file_ready(edit)?;
        Ok(true)
    }

    fn restart(&mut self, index: usize) -> bool {
        self.note(index, "restarts");
        self.trace.count(Event::Restart);
        self.computers[index].restart();
        true
    }

    // Requests that carry edits.

    /// Claims an edit, or decides what happens to the one on its way.
    fn send(&mut self, index: usize) -> Result<bool, Violation> {
        let Some(in_flight) = self.computers[index].in_flight.take() else {
            return self.claim(index);
        };
        match self.random.below(10) {
            0..=1 if in_flight.reply.is_none() => {
                let in_flight = self.arrive(index, in_flight, Some(REFUSE_ONE_IN));
                let computer = &mut self.computers[index];
                computer.in_flight = Some(in_flight);
                // This must not start a second attempt beside the open one.
                computer.claim()?;
                self.trace.count(Event::LateReply);
            }
            0..=5 => {
                let in_flight = self.arrive(index, in_flight, Some(REFUSE_ONE_IN));
                self.receive_reply(index, in_flight)?;
            }
            6..=7 => {
                let in_flight = self.arrive(index, in_flight, Some(REFUSE_ONE_IN));
                self.note(index, "loses the reply");
                self.trace.count(Event::LostReply);
                let result = self.choose_unknown_result();
                self.settle(index, in_flight, Delivery::Unknown(result))?;
            }
            8 => {
                self.note(index, "gives up on the request");
                self.trace.count(Event::LostRequest);
                let request = in_flight.attempt.request_bytes().to_vec();
                self.late_requests.push(request);
                let result = self.choose_unknown_result();
                self.settle(index, in_flight, Delivery::Unknown(result))?;
            }
            _ if in_flight.reply.is_none() => {
                self.note(index, "stores nothing with this attempt");
                self.trace.count(Event::NothingStored);
                let id = in_flight.attempt.operation_id();
                let result = match self.random.below(3) {
                    0 => Err(DeliveryError::never_sent("offline")),
                    1 => Err(DeliveryError::from_database_code("40001", "try again")),
                    _ => Ok(json!({"operationId": id, "status": "update_required"})
                        .to_string()
                        .into_bytes()),
                };
                self.settle(index, in_flight, Delivery::NothingStored(result))?;
            }
            _ => self.receive_reply(index, in_flight)?,
        }
        Ok(true)
    }

    fn claim(&mut self, index: usize) -> Result<bool, Violation> {
        let computer = &mut self.computers[index];
        match (next_send_at(&computer.core), self.random.below(4)) {
            (None, _) | (_, 0) => {}
            (_, 1) => retry_now(&mut computer.core),
            (Some(time), _) => computer.now = computer.now.max(time),
        }
        let Some(edit) = computer.claim()? else {
            return Ok(false);
        };
        self.note(index, &format!("sends {}", number(edit)));
        Ok(true)
    }

    /// Lets a request arrive, if it has not yet, and keeps the server's answer. The
    /// server refuses one in so many without a reason in the records, if any.
    fn arrive(
        &mut self,
        index: usize,
        mut in_flight: InFlight,
        refuse_one_in: Option<usize>,
    ) -> InFlight {
        if in_flight.reply.is_none() {
            let is_refused = refuse_one_in.is_some_and(|count| self.random.one_in(count));
            let request = in_flight.attempt.request_bytes();
            let reply = self.server.apply(request, is_refused);
            let edit = number(in_flight.attempt.operation_id());
            let text = String::from_utf8_lossy(&reply).into_owned();
            self.note(index, &format!("reaches the server with {edit}: {text}"));
            in_flight.reply = Some(reply);
        }
        in_flight
    }

    fn receive_reply(&mut self, index: usize, mut in_flight: InFlight) -> Step {
        let reply = in_flight.reply.take().expect("a reply");
        let edit = in_flight.attempt.operation_id();
        self.note(index, &format!("gets the reply to {}", number(edit)));
        self.settle(index, in_flight, Delivery::Answered(reply))?;
        let state = self.computers[index].line.get(edit).state;
        self.trace.count(if state == Accepted {
            Event::Accepted
        } else {
            Event::Refused
        });
        Ok(())
    }

    fn settle(&mut self, index: usize, in_flight: InFlight, delivery: Delivery) -> Step {
        if in_flight.is_repeat {
            self.trace.count(Event::Repeat);
        }
        self.computers[index].settle(in_flight, delivery)
    }

    /// What a computer sees when it cannot tell whether the edit was stored.
    fn choose_unknown_result(&mut self) -> Result<Vec<u8>, DeliveryError> {
        match self.random.below(3) {
            0 => Err(DeliveryError::unknown("connection lost")),
            1 => Err(DeliveryError::from_database_code("57P01", "stopped")),
            _ => Ok(b"<html>".to_vec()),
        }
    }

    /// Something arrives that its sender no longer waits for.
    fn receive_something_old(&mut self, index: usize) -> Result<bool, Violation> {
        if let Some(in_flight) = self.computers[index].abandoned.pop() {
            self.receive_abandoned(index, in_flight)?;
            return Ok(true);
        }
        if let Some(mut pull) = self.computers[index].stale_pulls.pop() {
            self.note(index, "gets the answer to an old pull");
            self.trace.count(Event::OutdatedPull);
            if pull.answer.is_none() {
                pull.answer = Some(self.server.answer_pull(pull.request.request_bytes()));
            }
            self.computers[index].install_stale(pull)?;
            return Ok(true);
        }
        Ok(self.receive_late_request())
    }

    fn receive_abandoned(&mut self, index: usize, in_flight: InFlight) -> Step {
        let in_flight = if self.random.one_in(2) {
            self.arrive(index, in_flight, Some(REFUSE_ONE_IN))
        } else {
            in_flight
        };
        if in_flight.reply.is_none() {
            let request = in_flight.attempt.request_bytes().to_vec();
            self.late_requests.push(request);
        }
        self.note(
            index,
            "gets the result of a request from before its restart",
        );
        self.trace.count(Event::ReplyAfterRestart);
        self.computers[index].settle_abandoned(in_flight)
    }

    fn receive_late_request(&mut self) -> bool {
        let Some(request) = self.late_requests.pop() else {
            return false;
        };
        let is_refused = self.random.one_in(REFUSE_ONE_IN);
        let reply = self.server.apply(&request, is_refused);
        let reply = String::from_utf8_lossy(&reply).into_owned();
        self.trace.step(format!("a late request arrives: {reply}"));
        self.trace.count(Event::LateRequest);
        true
    }

    // Pulls.

    /// Pulls until the snapshot is installed, unless an unknown delivery prevents
    /// it.
    fn pull_all(&mut self, index: usize) -> Result<bool, Violation> {
        if !self.start_pull(index)? {
            return Ok(false);
        }
        while self.computers[index].pull.is_some() {
            self.answer_pull(index);
            self.install(index)?;
        }
        Ok(true)
    }

    /// Takes a pull one request further, so that other steps come between.
    fn pull_one_request(&mut self, index: usize) -> Result<bool, Violation> {
        match &self.computers[index].pull {
            None => self.start_pull(index),
            Some(pull) if pull.answer.is_none() => {
                self.answer_pull(index);
                Ok(true)
            }
            Some(_) => {
                self.install(index)?;
                Ok(true)
            }
        }
    }

    fn start_pull(&mut self, index: usize) -> Result<bool, Violation> {
        let has_started = self.computers[index].start_pull()?;
        if has_started {
            self.note(index, "starts a pull");
        }
        Ok(has_started)
    }

    fn answer_pull(&mut self, index: usize) {
        self.note(index, "gets an answer to its pull");
        let pull = self.computers[index].pull.as_mut().expect("an open pull");
        pull.answer = Some(self.server.answer_pull(pull.request.request_bytes()));
    }

    fn install(&mut self, index: usize) -> Step {
        self.note(index, "stores the answer to its pull");
        let computer = &mut self.computers[index];
        let pull = computer.pull.take().expect("an open pull");
        let is_complete = computer.install(pull)?;
        if is_complete {
            self.trace.count(Event::PullInstalled);
        } else if computer.pull.is_none() {
            self.trace.count(Event::PullMeetsUnknownDelivery);
        }
        Ok(())
    }

    // The web client.

    /// Changes something without an operation. Returns `false` if the chosen
    /// change is not possible.
    fn web_step(&mut self) -> bool {
        let lines = self.computers.iter().map(|computer| &computer.line);
        let (wanted, event): (Vec<RecordKey>, _) = match self.random.below(10) {
            0..=2 => {
                let accepted = lines.flat_map(|line| &line.edits);
                let accepted = accepted.filter(|edit| edit.state == Accepted);
                let records = accepted.flat_map(|edit| changed_records(&edit.changes));
                let on_server = records.filter(|record| self.server.rows().contains_key(record));
                (on_server.collect(), Event::WebEditOfAcceptedRecord)
            }
            3..=4 => {
                let refused = lines.flat_map(Line::hidden_records);
                let missing = refused.filter(|record| !self.server.rows().contains_key(record));
                (missing.collect(), Event::WebCreatesRefusedRecord)
            }
            5 => {
                let table = self.random.pick(&TABLES).expect("a table").0;
                let create = self.choose_create(table);
                self.web_change(&create);
                return true;
            }
            6 => (self.server_records(), Event::WebDelete),
            _ => (self.server_records(), Event::WebEdit),
        };
        let Some(record) = self.random.pick(&wanted) else {
            return false;
        };
        self.trace.count(event);
        if event == Event::WebDelete {
            let text = describe_record(&record);
            self.trace.step(format!("the web client deletes {text}"));
            self.server.delete(&record);
            return true;
        }
        let (table, key) = record;
        let known = self.server_records();
        let change = if event == Event::WebCreatesRefusedRecord {
            let columns = columns_of(&table).iter().map(|(name, _)| *name);
            let data = self.choose_values(columns, &table, &known);
            Change::insert(table, parse_key(&key), data)
        } else {
            let column = self.random.pick(columns_of(&table)).expect("a column").0;
            let data = self.choose_values([column], &table, &known);
            Change::update(table, parse_key(&key), data)
        };
        self.web_change(&change);
        true
    }

    fn choose_create(&mut self, table: &str) -> Change {
        let known = self.server_records();
        let columns = columns_of(table).iter().map(|(name, _)| *name);
        let data = self.choose_values(columns, table, &known);
        Change::insert(table, self.next_id(), data)
    }

    fn web_change(&mut self, change: &Change) {
        let text = describe_changes(std::slice::from_ref(change));
        self.trace.step(format!("the web client saves: {text}"));
        self.server.edit(change);
    }

    fn server_records(&self) -> Vec<RecordKey> {
        self.server.rows().keys().cloned().collect()
    }

    // The end.

    /// Brings every edit to its end and compares both computers with the server.
    fn deliver_everything(&mut self) -> Step {
        self.trace.step("everything is delivered".to_owned());
        for index in 0..self.computers.len() {
            self.empty_line(index)?;
            while let Some(in_flight) = self.computers[index].abandoned.pop() {
                self.receive_abandoned(index, in_flight)?;
            }
        }
        while self.receive_late_request() {}
        for index in 0..self.computers.len() {
            self.pull_all(index)?;
            self.check(index)?;
            let computer = &self.computers[index];
            computer.compare_rows(self.server.rows())?;
            if let Some(edit) = computer.line.edits.first() {
                let detail = format!("{} keeps edit {}", computer.name, number(edit.id));
                let check = Check::EverythingArrives;
                return Err(Violation { check, detail });
            }
        }
        Ok(())
    }

    /// Sends, corrects and discards until only accepted edits are left.
    fn empty_line(&mut self, index: usize) -> Step {
        let edits = self.computers[index].line.edits.iter();
        let waiting: BTreeSet<_> = edits
            .filter(|edit| edit.waits_for_file)
            .map(|edit| edit.id)
            .collect();
        for edit in waiting {
            self.note(index, &format!("has the file of {}", number(edit)));
            self.computers[index].file_ready(edit)?;
        }
        for _ in 0..MAX_FINAL_STEPS {
            let computer = &mut self.computers[index];
            if let Some(in_flight) = computer.in_flight.take() {
                let in_flight = self.arrive(index, in_flight, None);
                self.receive_reply(index, in_flight)?;
            } else if let Some(refused) = computer.line.ids_in(&[Refused]).first().copied() {
                let is_fixed = self.random.one_in(3) && self.fix_edit(index, refused)?;
                if !is_fixed {
                    let seen = self.computers[index].dependents(refused)?;
                    self.discard_edit(index, refused, &seen, true)?;
                }
            } else if computer.line.next_to_send().is_some() {
                if let Some(time) = next_send_at(&computer.core) {
                    computer.now = computer.now.max(time);
                }
                if let Some(edit) = computer.claim()? {
                    self.note(index, &format!("sends {}", number(edit)));
                }
            } else {
                return Ok(());
            }
            self.check(index)?;
        }
        let name = self.computers[index].name;
        let detail = format!("the line of {name} never ends");
        let check = Check::EverythingArrives;
        Err(Violation { check, detail })
    }
}

fn parse_key(key: &str) -> Uuid {
    Uuid::parse_str(key).expect("a record key")
}
