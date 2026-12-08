use super::*;
use crate::github::anchor::Side;

#[test]
fn thread_variables_anchor_a_range() {
    let variables = thread_variables(
        "R1",
        &NewComment {
            path: "src/a.rs".to_owned(),
            body: "why?".to_owned(),
            side: Side::Right,
            line: 12,
            start_line: Some(10),
        },
    );
    assert_eq!(variables["review"], "R1");
    assert_eq!(variables["line"], 12);
    assert_eq!(variables["side"], "RIGHT");
    assert_eq!(variables["startLine"], 10);
    assert_eq!(variables["startSide"], "RIGHT");
}

#[test]
fn thread_variables_single_line_has_no_start() {
    let variables = thread_variables(
        "R1",
        &NewComment {
            path: "a.rs".to_owned(),
            body: "x".to_owned(),
            side: Side::Left,
            line: 3,
            start_line: None,
        },
    );
    assert_eq!(variables["side"], "LEFT");
    assert!(variables.get("startLine").is_none());
}

#[test]
fn parses_an_open_pr() {
    let pr = parse_pr(
        r#"{"number":7,"url":"https://github.com/o/r/pull/7","id":"PR_1","headRefOid":"abc",
            "state":"OPEN","baseRefName":"develop","author":{"login":"alice"}}"#,
    )
    .unwrap();
    assert_eq!(
        (
            pr.number,
            pr.node_id.as_str(),
            pr.base_ref.as_str(),
            pr.author.as_str()
        ),
        (7, "PR_1", "develop", "alice")
    );
}

#[test]
fn rejects_a_closed_pr() {
    let err = parse_pr(r#"{"number":7,"state":"MERGED"}"#).unwrap_err();
    assert!(err.to_string().contains("not open"));
}

#[test]
fn a_hung_command_is_killed_and_reported_as_timed_out() {
    let child = Command::new("sleep")
        .arg("5")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let started = Instant::now();
    let err = wait_with_timeout(child, Duration::from_millis(100)).unwrap_err();
    assert!(started.elapsed() < Duration::from_secs(2));
    assert!(crate::github::connection::is_network_error(&err), "{err}");
}

#[test]
fn a_command_that_finishes_in_time_returns_its_output() {
    let child = Command::new("sh")
        .args(["-c", "echo out; echo err >&2"])
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let output = wait_with_timeout(child, Duration::from_secs(5)).unwrap();
    assert!(output.status.success());
    assert_eq!(String::from_utf8_lossy(&output.stdout), "out\n");
    assert_eq!(String::from_utf8_lossy(&output.stderr), "err\n");
}

#[test]
fn a_missing_node_counts_as_gone() {
    assert!(is_gone(&anyhow!(
        "Could not resolve to a node with the global id of 'X'"
    )));
    assert!(!is_gone(&anyhow!("Validation Failed")));
}

#[test]
fn empty_failed_gh_stdout_preserves_definitive_no_pr_stderr() {
    let error = command_error("", "no pull requests found for branch \"test\"");
    assert!(no_open_pr(&error));
}
