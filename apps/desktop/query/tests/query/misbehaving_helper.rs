//! Proves how the broker treats a helper that does not follow the rules.

use avandar_query::{
    Details, MAX_TEXT_BYTES,
    wire::{Imported, MAX_MESSAGE_BYTES, send_reply},
};

use super::*;

/// What a program that is not the real helper does, in order. It then ends.
pub enum Step {
    /// Reads one request and ends early if the broker has gone.
    Receive,
    Send(Vec<u8>),
    /// Runs statements in C, in the scratch folder.
    Run(&'static str),
    /// Waits a moment and ends early if a request arrives.
    ExpectNoRequest,
    /// Does nothing until the broker ends it or the test program is gone, even
    /// one that was killed.
    Hang,
}

impl Fixture {
    /// A broker whose helper takes `steps`, from the first one in each session.
    pub fn with_steps(steps: &[Step]) -> Self {
        let root = tempfile::tempdir().unwrap();
        let helper = build_helper(root.path(), steps);
        Self::with_helper(root, &helper)
    }

    /// Like `with_steps`, but the helper first opens a session and receives one
    /// query.
    fn after_start(steps: impl IntoIterator<Item = Step>) -> Self {
        let opened = [Step::Receive, sent(&Reply::Ready), Step::Receive];
        let steps: Vec<_> = opened.into_iter().chain(steps).collect();
        Self::with_steps(&steps)
    }

    /// Gives new sessions the real helper. Open ones keep theirs.
    fn install_real_helper(&self) {
        let helper = self.root.path().join("helper");
        fs::remove_file(&helper).unwrap();
        fs::copy(HELPER, helper).unwrap();
    }

    /// Opens a session with the helper that takes the steps, and asserts that
    /// it ends as in `assert_only_this_session_ends`.
    fn assert_only_its_session_ends(
        &self,
        limits: Limits,
        sql: &str,
        error: QueryError,
        end: impl FnOnce(Session<'_>, QueryId),
    ) {
        let file = self.store_text();
        let session = self.open_with(std::slice::from_ref(&file), limits);
        self.install_real_helper();
        assert_only_this_session_ends(self, session, &file, sql, error, |running| {
            end(session, running);
        });
    }
}

/// The program that [`build_helper`] completes with its steps.
const HELPER_SOURCE: &str = r"#include <fcntl.h>
#include <poll.h>
#include <stdlib.h>
#include <sys/acl.h>
#include <sys/attr.h>
#include <sys/stat.h>
#include <unistd.h>
static void take(unsigned char *b, unsigned n) {
  while (n) { long c = read(0, b, n); if (c <= 0) exit(1); b += c; n -= c; }
}
static void receive(void) {
  unsigned char l[4]; take(l, 4);
  unsigned n = l[0] | l[1] << 8 | l[2] << 16; unsigned char *b = malloc(n);
  take(b, n); free(b);
}
static void expect_no_request(void) {
  struct pollfd p = {0, POLLIN, 0}; if (poll(&p, 1, 1000)) exit(1);
}
int main(void) { /* steps */ return 0; }
";

/// Builds a program in `folder` that takes `steps`.
fn build_helper(folder: &Path, steps: &[Step]) -> PathBuf {
    let steps: String = steps
        .iter()
        .map(|step| match step {
            Step::Receive => "receive();".to_owned(),
            Step::Send(bytes) => {
                let list: Vec<_> = bytes.iter().map(u8::to_string).collect();
                let list = list.join(",");
                let length = bytes.len();
                format!("{{ unsigned char b[] = {{{list}}}; write(1, b, {length}); }}")
            }
            Step::Run(statements) => format!("{{ {statements} }}"),
            Step::ExpectNoRequest => "expect_no_request();".to_owned(),
            // It does not end when its input closes, so a test can tell that the
            // broker ended it. An orphan's parent is process 1.
            Step::Hang => "while (getppid() != 1) sleep(1);".to_owned(),
        })
        .collect();
    let source = folder.join("helper.c");
    fs::write(&source, HELPER_SOURCE.replace("/* steps */", &steps)).unwrap();
    let helper = folder.join("helper");
    let built = Command::new("cc")
        .args(["-w", "-arch", common::apple_architecture(), "-o"])
        .args([&helper, &source])
        .status()
        .unwrap();
    assert!(built.success());
    helper
}

fn bytes_of(reply: &Reply) -> Vec<u8> {
    let mut bytes = Vec::new();
    send_reply(&mut bytes, reply).unwrap();
    bytes
}

pub fn sent(reply: &Reply) -> Step {
    Step::Send(bytes_of(reply))
}

fn page_of(run: u64, text: &str) -> Reply {
    Reply::Page {
        run,
        page: text.into(),
    }
}

fn text_of(page: Result<Option<ArrowPage>, QueryError>) -> Vec<u8> {
    page.unwrap().unwrap().into_bytes()
}

/// The start of a frame that announces `length` bytes.
fn frame_of(length: usize) -> [u8; 4] {
    u32::try_from(length).unwrap().to_le_bytes()
}

#[test]
fn the_next_query_starts_only_after_the_helper_has_cleaned_up() {
    let fixture = Fixture::after_start([
        Step::Receive,
        Step::ExpectNoRequest,
        sent(&Reply::Done {
            run: 1,
            result: Err(QueryError::Cancelled),
        }),
        Step::Receive,
        sent(&page_of(2, "second")),
        Step::Hang,
    ]);
    let session = fixture.open(Limits::default());

    let first = session.start("first");
    session.cancel(first);
    let second = session.start("second");

    assert_eq!(session.next(first), Err(QueryError::Cancelled));
    assert_eq!(text_of(session.next(second)), b"second");
}

#[test]
fn a_message_longer_than_its_limit_closes_the_session() {
    let page_message = {
        let mut bytes = bytes_of(&page_of(1, ""));
        // Without the empty page's own frame.
        bytes.truncate(bytes.len() - 4);
        bytes
    };
    let message = frame_of(MAX_MESSAGE_BYTES + 1).to_vec();
    let page = [page_message.as_slice(), &frame_of(MAX_PAGE_BYTES + 1)].concat();
    for announced in [message, page] {
        // The second query gets time to wait behind the first.
        let fixture =
            Fixture::after_start([Step::ExpectNoRequest, Step::Send(announced), Step::Hang]);
        fixture.assert_only_its_session_ends(
            Limits::default(),
            "query",
            QueryError::HelperStopped,
            |_, _| {},
        );
    }
}

#[test]
fn a_reply_that_is_out_of_order_closes_the_session() {
    let done = |run| Reply::Done {
        run,
        result: Ok(()),
    };
    for reply in [
        Reply::Ready,
        Reply::Refused(QueryError::EngineUnavailable),
        page_of(2, "of another run"),
        // Nobody asked for an import.
        Reply::Imported {
            run: 1,
            outcome: Ok(Imported {
                columns: Vec::new(),
                rows: 1,
                details: Details::Parquet,
            }),
        },
        done(0),
        Reply::Ended {
            run: 2,
            error: QueryError::SettingsChanged,
        },
    ] {
        let fixture = Fixture::after_start([sent(&reply), Step::Hang]);
        let session = fixture.open(Limits::default());

        let outcome = session.outcome(session.start("query"));

        assert_eq!(outcome, Err(QueryError::HelperStopped));
        session.assert_closed();
    }
}

#[test]
fn a_reply_that_nobody_asked_for_closes_the_session() {
    // Between two queries.
    let fixture = Fixture::with_steps(&[
        Step::Receive,
        sent(&Reply::Ready),
        Step::ExpectNoRequest,
        sent(&Reply::Ready),
        Step::Hang,
    ]);
    let session = fixture.open(Limits::default());
    session.wait_until_closed();
    session.assert_closed();

    // A second page before anyone asks for it.
    let fixture = Fixture::after_start([
        sent(&page_of(1, "first")),
        sent(&page_of(1, "second")),
        Step::Hang,
    ]);
    let session = fixture.open(Limits::default());
    let query = session.start("query");
    session.wait_until_closed();
    assert_eq!(session.next(query), Err(QueryError::HelperStopped));
}

#[test]
fn a_reply_that_arrives_in_pieces_is_put_together() {
    let page = "a page".repeat(1000);
    let bytes = bytes_of(&page_of(1, &page));
    let (start, rest) = bytes.split_at(2);
    let (middle, end) = rest.split_at(500);
    let pieces = [start, middle, end].map(|piece| Step::Send(piece.to_vec()));
    let [start, middle, end] = pieces;
    let fixture = Fixture::after_start([
        start,
        Step::ExpectNoRequest,
        middle,
        Step::ExpectNoRequest,
        end,
        Step::Hang,
    ]);
    let session = fixture.open(Limits::default());

    let received = text_of(session.next(session.start("query")));

    assert_eq!(received, page.as_bytes());
}

#[test]
fn a_helper_that_ends_in_the_middle_of_a_reply_closes_the_session() {
    let bytes = bytes_of(&page_of(1, "a page"));
    let fixture = Fixture::after_start([Step::Send(bytes[..bytes.len() - 1].to_vec())]);
    let session = fixture.open(Limits::default());

    let outcome = session.outcome(session.start("query"));

    assert_eq!(outcome, Err(QueryError::HelperStopped));
    session.assert_closed();
}

#[test]
fn a_helper_that_ends_between_two_queries_closes_the_session() {
    let fixture = Fixture::with_steps(&[Step::Receive, sent(&Reply::Ready), Step::ExpectNoRequest]);
    let session = fixture.open(Limits::default());

    session.wait_until_closed();

    session.assert_closed();
}

#[test]
fn a_helper_that_refuses_to_start_opens_no_session() {
    let refused = sent(&Reply::Refused(QueryError::EngineUnavailable));
    let fixture = Fixture::with_steps(&[Step::Receive, refused, Step::Hang]);

    let opened = fixture.broker.open(scope("a"), &[], Limits::default());

    assert_eq!(opened, Err(QueryError::EngineUnavailable));
    assert!(helpers_in(fixture.root.path()).is_empty());
}

#[test]
fn a_helper_that_sends_more_than_the_result_limit_is_ended() {
    let fixture = Fixture::after_start([sent(&page_of(1, "a page")), Step::Hang]);
    let session = fixture.open(Limits {
        result_bytes: 5,
        ..Limits::default()
    });

    let outcome = session.outcome(session.start("query"));

    assert_eq!(outcome, Err(QueryError::ResultLimit));
    session.assert_closed();
    assert!(helpers_in(fixture.root.path()).is_empty());
}

/// This helper reads nothing either, so a long statement never fits its pipe.
#[test]
fn a_helper_that_stops_responding_is_gone_when_its_session_ends() {
    let fixture = Fixture::with_steps(&[Step::Receive, sent(&Reply::Ready), Step::Hang]);

    fixture.assert_only_its_session_ends(
        run_time(Duration::from_millis(500)),
        &" ".repeat(MAX_TEXT_BYTES),
        QueryError::TimeLimit,
        |_, _| {},
    );
}

#[test]
fn a_helper_that_ignores_a_cancel_ends_its_session() {
    let fixture = Fixture::after_start([Step::Receive, Step::ExpectNoRequest, Step::Hang]);

    fixture.assert_only_its_session_ends(
        Limits::default(),
        "query",
        QueryError::SessionClosed,
        |session, running| {
            session.cancel(running);
            // The caller does not wait for the helper.
            assert_eq!(session.next(running), Err(QueryError::Cancelled));
            assert_eq!(session.broker.scope(session.id), Ok(scope("a")));
            session.wait_until_closed();
        },
    );
}
