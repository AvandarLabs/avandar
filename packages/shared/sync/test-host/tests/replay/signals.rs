use super::*;

const SIGNALS_SEQUENCE: &[&str] = &[
    "start",
    "foreground",
    "wake",
    "network",
    "beforeClose",
    "beforeUpdate",
];

#[test]
fn signals_stdio_observes_lifecycle_sequence_without_database() {
    let bin = env!("CARGO_BIN_EXE_sync-test-host");
    let mut child = Command::new(bin)
        .arg("--signals-stdio")
        .env_remove("SYNC_TEST_HOST_DB_URL")
        .env_remove("SUPABASE_POSTGRES_URL")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("spawn sync-test-host --signals-stdio");

    let input = serde_json::to_vec(SIGNALS_SEQUENCE).expect("serialize signals input");
    {
        let mut stdin = child.stdin.take().expect("signals stdin");
        stdin.write_all(&input).expect("write signals JSON");
    }

    let output = child.wait_with_output().expect("wait signals-stdio");
    assert!(
        output.status.success(),
        "--signals-stdio must succeed without a database connection: {}",
        String::from_utf8_lossy(&output.stderr)
    );

    let observed: Vec<String> = serde_json::from_slice(&output.stdout).unwrap_or_else(|err| {
        panic!(
            "stdout must be valid JSON signal array: {err}; raw={}",
            String::from_utf8_lossy(&output.stdout)
        )
    });
    assert_eq!(observed, SIGNALS_SEQUENCE);
}

#[test]
fn signals_stdio_redacts_invalid_stdin_from_stderr() {
    [
        r#"["TEST_SIGNAL_MARKER_ALPHA"]"#,
        r#"{"value":"TEST_SIGNAL_MARKER_ALPHA""#,
    ]
    .into_iter()
    .map(str::as_bytes)
    .for_each(|input| {
        let mut child = Command::new(env!("CARGO_BIN_EXE_sync-test-host"))
            .arg("--signals-stdio")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .expect("spawn sync-test-host --signals-stdio");
        child
            .stdin
            .take()
            .expect("signals stdin")
            .write_all(input)
            .expect("write invalid signals JSON");

        let output = child.wait_with_output().expect("wait signals-stdio");
        assert!(!output.status.success());
        assert!(output.stdout.is_empty());
        let stderr = String::from_utf8(output.stderr).expect("UTF-8 stderr");
        assert!(!stderr.is_empty());
        assert!(!stderr.contains("TEST_SIGNAL_MARKER_ALPHA"));
        assert_eq!(
            stderr.trim_end(),
            "invalid signals JSON array on stdin (Data)"
        );
    });
}
