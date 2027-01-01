//! Random schedules of failures, each repeatable from its seed.
//!
//! Run them with `cargo test --release --locked --features simulation --test
//! schedules -- --nocapture`. With `SYNC_SIMULATION_SEED=41` in front, the largest
//! test runs only the schedule of that seed and prints its steps.

#[path = "support/simulation.rs"]
mod simulation;

use std::collections::BTreeMap;
use std::env;
use std::process::{Command, Stdio};
use std::thread;
use std::time::Instant;

use simulation::{Check, Event, InvariantError, Rule, Trace, simulate};

const STEPS: usize = 40;
const NUM_SCHEDULES: u64 = 10_000;

/// Names the one seed to run.
const SEED: &str = "SYNC_SIMULATION_SEED";

/// Makes this program run its share of the schedules. Set only by the program
/// itself.
const FIRST_SEED: &str = "SYNC_SIMULATION_FIRST_SEED";

/// Separates a situation from its count in the output of a share.
const EVENT_COUNT: &str = " came up: ";

/// Every mistake that the simulation can make, with the check that it breaks.
const MISTAKES: [(Rule, Check); 11] = [
    (Rule::ServerForgetsReceipts, Check::AppliedOnce),
    (Rule::QueueDropsUnknownEdits, Check::NoEditDisappears),
    (
        Rule::TransportHidesUnknownDelivery,
        Check::PullWaitsForAnUnknownDelivery,
    ),
    (
        Rule::TransportHidesUnknownDelivery,
        Check::CallsAnswerAsDesigned,
    ),
    (Rule::TransportHidesUnknownDelivery, Check::OrderHolds),
    (Rule::QueueSkipsABlockedEdit, Check::OrderHolds),
    (
        Rule::CorrectionKeepsItsPlace,
        Check::CorrectionCountsFromNow,
    ),
    (Rule::CorrectionUsesALaterRecord, Check::RecordComesFirst),
    (Rule::WebEditKeepsTheVersion, Check::RowsAgree),
    (Rule::PullMissesAcceptedEdits, Check::RowsAgree),
    (Rule::FileIsNeverReady, Check::EverythingArrives),
];

fn first_failure(rule: Rule, check: Check) -> Option<InvariantError> {
    let failures = (0..200).filter_map(|seed| simulate(seed, STEPS, rule).err());
    failures.into_iter().find(|failure| failure.check == check)
}

#[test]
fn intentional_duplicate_application_is_detected() {
    assert!((0..200).any(|seed| simulate(seed, STEPS, Rule::ServerForgetsReceipts).is_err()));
}

/// Somebody else can change the same record before the pull.
#[test]
fn an_accepted_edit_stays_visible_until_the_next_pull() {
    let mut traces = (41..200).map(|seed| {
        let trace = simulate(seed, STEPS, Rule::Correct);
        trace.unwrap_or_else(|failure| panic!("{failure}"))
    });
    let has_web_edit = |trace: &Trace| trace.events.contains_key(&Event::WebEditOfAcceptedRecord);
    assert!(traces.any(|trace| has_web_edit(&trace)));
}

#[test]
fn each_check_finds_a_mistake_within_200_schedules() {
    for (rule, check) in MISTAKES {
        let failure = first_failure(rule, check);
        let failure = failure.unwrap_or_else(|| panic!("{rule:?} never breaks {check:?}"));
        println!("{rule:?} breaks {check:?} with seed {}", failure.seed);
    }
}

#[test]
fn a_failure_names_its_steps_and_how_to_repeat_it() {
    let failure = first_failure(Rule::ServerForgetsReceipts, Check::AppliedOnce);
    let mut failure = failure.expect("a failure");
    let again = simulate(failure.seed, STEPS, Rule::ServerForgetsReceipts);
    let text = failure.to_string();
    assert_eq!(again.expect_err("the same failure").to_string(), text);
    assert!(text.contains("the web client saves"), "{text}");
    let seed = failure.seed;
    let hint = format!("simulate({seed}, {STEPS}, Rule::ServerForgetsReceipts)");
    assert!(text.ends_with(&hint), "{text}");

    // The variable of the largest test runs only the correct rule.
    failure.rule = Rule::Correct;
    let text = failure.to_string();
    assert!(text.ends_with(&format!("{SEED}={seed}")), "{text}");
}

#[test]
fn ten_thousand_schedules_break_no_invariant() {
    if let Ok(seed) = env::var(SEED) {
        let seed = seed.parse().expect("the seed is a number");
        let trace = simulate(seed, STEPS, Rule::Correct);
        let trace = trace.unwrap_or_else(|failure| panic!("{failure}"));
        println!("seed {seed} breaks nothing: {:#?}", trace.steps);
        return;
    }
    if let Ok(first_seed) = env::var(FIRST_SEED) {
        run_share(first_seed.parse().expect("the seed is a number"));
        return;
    }
    let start = Instant::now();
    let events = run_on_all_cores();
    println!("{NUM_SCHEDULES} schedules in {:.1?}", start.elapsed());
    println!("{events:#?}");
    for event in Event::ALL {
        let name = format!("{event:?}");
        assert!(events.contains_key(&name), "no schedule has {name}");
    }
}

/// Runs every schedule and counts what came up in them.
///
/// Each core has its own process, because `SQLite` counts the memory of a whole
/// process behind one lock, for which threads wait most of the time.
fn run_on_all_cores() -> BTreeMap<String, u32> {
    let program = env::current_exe().expect("this test program");
    let start_share = |first_seed: usize| {
        Command::new(&program)
            .args(["--exact", "ten_thousand_schedules_break_no_invariant"])
            .arg("--nocapture")
            .env(FIRST_SEED, first_seed.to_string())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .expect("start a share of the schedules")
    };
    let shares: Vec<_> = (0..num_shares()).map(start_share).collect();
    let mut events = BTreeMap::new();
    for share in shares {
        let output = share.wait_with_output().expect("the end of a share");
        let text = String::from_utf8_lossy(&output.stdout);
        let failure = String::from_utf8_lossy(&output.stderr);
        // A share that another process ends leaves no other trace.
        let status = output.status;
        assert!(status.success(), "a share ended with {status}: {failure}");
        for (name, count) in text.lines().filter_map(|line| line.split_once(EVENT_COUNT)) {
            let count: u32 = count.parse().expect("a count");
            *events.entry(name.to_owned()).or_default() += count;
        }
    }
    events
}

/// Runs the schedules of one process, and prints what came up in them.
fn run_share(first_seed: u64) {
    let mut events = BTreeMap::new();
    for seed in (first_seed..NUM_SCHEDULES).step_by(num_shares()) {
        let trace = simulate(seed, STEPS, Rule::Correct);
        let trace = trace.unwrap_or_else(|failure| panic!("{failure}"));
        for (event, count) in trace.events {
            *events.entry(event).or_insert(0) += count;
        }
    }
    println!();
    for (event, count) in events {
        println!("{event:?}{EVENT_COUNT}{count}");
    }
}

fn num_shares() -> usize {
    thread::available_parallelism().map_or(1, usize::from)
}
