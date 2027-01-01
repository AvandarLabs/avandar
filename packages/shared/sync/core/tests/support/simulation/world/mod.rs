//! Chooses each step from the seed and carries it out.

mod choices;
mod edits;
mod web_client;

use std::collections::BTreeSet;

use serde_json::json;
use sync_core::DeliveryError;
use sync_core::OperationState::{Accepted, Blocked, Refused};
use sync_core::send::{next_send_at, retry_now};
use uuid::Uuid;

use super::computer::{Computer, Delivery, InFlight};
use super::random::Random;
use super::records::{COMMENTS, INDIVIDUALS, REACTIONS, id, number};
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
            _ if in_flight.reply.is_none() => self.store_nothing(index, in_flight)?,
            _ => self.receive_reply(index, in_flight)?,
        }
        Ok(true)
    }

    /// Ends an attempt that the computer can tell stored nothing.
    fn store_nothing(&mut self, index: usize, in_flight: InFlight) -> Result<(), Violation> {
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
        self.settle(index, in_flight, Delivery::NothingStored(result))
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
            let mut request = in_flight.attempt.request_bytes().to_vec();
            if in_flight.is_repeat && self.rule == Rule::RepeatSendsOtherBytes {
                request.push(b' ');
            }
            let reply = self.server.apply(&request, is_refused);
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
        let num_blocked = computer.line.ids_in(&[Blocked]).len();
        let is_complete = computer.install(pull)?;
        if is_complete {
            self.trace.count(Event::PullInstalled);
            if computer.line.ids_in(&[Blocked]).len() < num_blocked {
                self.trace.count(Event::PullReleasesAnEdit);
            }
        } else if computer.pull.is_none() {
            self.trace.count(Event::PullMeetsUnknownDelivery);
        }
        Ok(())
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
