//! Random schedules of saves and failures on two computers, a web client and a
//! server in memory.
//!
//! Every choice comes from one seed, so a failure can be repeated. The store of
//! each computer is the real one. Beside it stands a model of what the person
//! decided and what the server answered, and both are compared after each step.

use std::any::Any;
use std::collections::BTreeMap;
use std::fmt;
use std::panic::{AssertUnwindSafe, catch_unwind};

#[expect(dead_code, reason = "only other tests change rows before an answer")]
#[path = "comparison_server.rs"]
mod comparison_server;
#[path = "simulation/computer.rs"]
mod computer;
#[path = "simulation/faults.rs"]
mod faults;
#[path = "simulation/line.rs"]
mod line;
#[path = "simulation/random.rs"]
mod random;
#[path = "simulation/records.rs"]
mod records;
#[path = "simulation/server.rs"]
mod server;
#[path = "simulation/world.rs"]
mod world;

use world::World;

/// How the simulated world behaves. Each rule but the first is a mistake that the
/// checks must find.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Rule {
    Correct,
    /// A repeated request is carried out again.
    ServerForgetsReceipts,
    /// An edit without a reply is deleted from the queue.
    QueueDropsUnknownEdits,
    /// A lost connection is reported as if nothing had been sent.
    TransportHidesUnknownDelivery,
    /// Edits behind a blocked one are sent although they need its record.
    QueueSkipsABlockedEdit,
    /// A corrected edit takes the place of the refused one.
    CorrectionKeepsItsPlace,
    /// A correction uses a record that is created behind it.
    CorrectionUsesALaterRecord,
    /// A discard puts an edit behind newer ones that were not sent yet.
    DiscardMovesAnEdit,
    /// Pulls do not notice what another client changed.
    WebEditKeepsTheVersion,
    /// Pulls do not notice what an accepted edit changed.
    PullMissesAcceptedEdits,
    /// The queue never hears that a file has arrived.
    FileIsNeverReady,
    /// A repeated request does not have the same bytes, for which the server of the
    /// simulation panics.
    RepeatSendsOtherBytes,
}

/// What must hold after every step.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Check {
    /// The server applied no operation twice, and none that the person took back.
    AppliedOnce,
    /// A saved edit leaves the line only when a pull contains it, or after an undo,
    /// a discard or a correction.
    NoEditDisappears,
    /// No pull is installed while the server may have an edit without saying so.
    PullWaitsForAnUnknownDelivery,
    /// Edits are sent in the order of the line. Only edits that wait for a file are
    /// passed, and only the edits that `Line::take_out` returns move.
    OrderHolds,
    /// No edit is sent before the record that it needs.
    RecordComesFirst,
    /// A correction stands behind every edit that was saved before it, and only the
    /// edits that depend on it stand behind it.
    CorrectionCountsFromNow,
    /// Unsent edits keep their order when one is corrected, discarded or undone.
    /// Only a correction goes to the end, with its dependents behind it.
    RepairKeepsTheOrder,
    /// The screen shows the last pull with the line on top. In the end it shows
    /// the server's rows.
    RowsAgree,
    /// An edit that may be sent is sent, until no line holds any.
    EverythingArrives,
    /// The store accepts and refuses calls only where the design says so.
    CallsAnswerAsDesigned,
    /// Neither the store nor the simulation panics.
    NothingPanics,
}

/// Situations that the schedules have to reach.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Event {
    BlockedSave,
    SaveWaitsForFile,
    Repeat,
    Accepted,
    Refused,
    LateReply,
    LostReply,
    LostRequest,
    LateRequest,
    NothingStored,
    Restart,
    ReplyAfterRestart,
    Correction,
    ImpossibleCorrection,
    Undo,
    ImpossibleUndo,
    Discard,
    OutdatedList,
    /// A correction lets an edit wait again that does not depend on it, because a
    /// pull had brought its record.
    CorrectionReleasesAnEdit,
    /// A discard does the same.
    DiscardReleasesAnEdit,
    PullInstalled,
    PullMeetsUnknownDelivery,
    OutdatedPull,
    WebEdit,
    /// Another client changed a record between the acceptance of an edit and the
    /// next pull.
    WebEditOfAcceptedRecord,
    WebCreatesRefusedRecord,
    WebDelete,
}

impl Event {
    pub const ALL: [Self; 27] = [
        Self::BlockedSave,
        Self::SaveWaitsForFile,
        Self::Repeat,
        Self::Accepted,
        Self::Refused,
        Self::LateReply,
        Self::LostReply,
        Self::LostRequest,
        Self::LateRequest,
        Self::NothingStored,
        Self::Restart,
        Self::ReplyAfterRestart,
        Self::Correction,
        Self::ImpossibleCorrection,
        Self::Undo,
        Self::ImpossibleUndo,
        Self::Discard,
        Self::OutdatedList,
        Self::CorrectionReleasesAnEdit,
        Self::DiscardReleasesAnEdit,
        Self::PullInstalled,
        Self::PullMeetsUnknownDelivery,
        Self::OutdatedPull,
        Self::WebEdit,
        Self::WebEditOfAcceptedRecord,
        Self::WebCreatesRefusedRecord,
        Self::WebDelete,
    ];
}

/// Steps of one schedule, in order, and how often each situation came up.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Trace {
    pub steps: Vec<String>,
    pub events: BTreeMap<Event, u32>,
}

impl Trace {
    fn step(&mut self, description: String) {
        self.steps.push(description);
    }

    fn count(&mut self, event: Event) {
        *self.events.entry(event).or_default() += 1;
    }
}

/// A broken invariant.
#[derive(Debug)]
struct Violation {
    check: Check,
    detail: String,
}

type Step = Result<(), Violation>;

/// A broken invariant with everything that is needed to repeat it.
#[derive(Debug)]
pub struct InvariantError {
    pub seed: u64,
    steps: usize,
    pub rule: Rule,
    pub check: Check,
    detail: String,
    trace: Trace,
}

impl fmt::Display for InvariantError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        let Self {
            seed,
            steps,
            rule,
            check,
            detail,
            trace,
        } = self;
        writeln!(
            formatter,
            "seed {seed} breaks {check:?} under the rule {rule:?}: {detail}"
        )?;
        for (index, step) in trace.steps.iter().enumerate() {
            writeln!(formatter, "{:>4}. {step}", index + 1)?;
        }
        if *rule == Rule::Correct {
            write!(formatter, "Repeat it with SYNC_SIMULATION_SEED={seed}")
        } else {
            // The variable runs only the correct rule.
            write!(
                formatter,
                "Repeat it with simulate({seed}, {steps}, Rule::{rule:?})"
            )
        }
    }
}

/// Runs the schedule of a seed, then delivers everything and compares both
/// computers with the server.
///
/// A panic is a broken invariant too, so that it names its seed and steps.
pub fn simulate(seed: u64, steps: usize, rule: Rule) -> Result<Trace, InvariantError> {
    let mut world = None;
    let run = || world.insert(World::new(seed, rule)).run(steps);
    let result = catch_unwind(AssertUnwindSafe(run)).unwrap_or_else(|panic| {
        Err(Violation {
            check: Check::NothingPanics,
            detail: describe_panic(panic),
        })
    });
    let trace = world.map(|world| world.trace).unwrap_or_default();
    match result {
        Ok(()) => Ok(trace),
        Err(Violation { check, detail }) => Err(InvariantError {
            seed,
            steps,
            rule,
            check,
            detail,
            trace,
        }),
    }
}

fn describe_panic(panic: Box<dyn Any + Send>) -> String {
    let text = panic.downcast::<String>().map(|text| *text);
    let text = text.or_else(|panic| panic.downcast::<&str>().map(|text| (*text).to_owned()));
    text.unwrap_or_else(|_| "a panic without a text".to_owned())
}
