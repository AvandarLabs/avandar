//! What a statement cannot reach, write or hold on to.

use super::*;

#[test]
fn text_that_does_not_fit_leaves_the_session_open() {
    let fixture = Fixture::new();
    let session = fixture.open("a", &[]);
    let long = "\u{1}".repeat(MAX_TEXT_BYTES);

    assert_eq!(
        session.run(&format!("SELECT '{long}'")),
        Err(QueryError::StatementTooLong)
    );
    let repeat = |length: usize| session.run(&format!("SELECT repeat(chr(1), {length})"));
    assert_eq!(repeat(MAX_PAGE_BYTES), Err(QueryError::RowTooLarge));
    assert_eq!(repeat(MAX_TEXT_BYTES), Ok(Some(long)));
}

#[test]
fn a_session_holds_no_credentials() {
    let fixture = Fixture::new();
    let session = fixture.open("a", &[]);

    assert_eq!(
        session.text("SELECT count(*)::VARCHAR FROM duckdb_secrets()"),
        "0"
    );
    assert_eq!(
        session.run("CREATE PERSISTENT SECRET stored (TYPE http, BEARER_TOKEN 'x')"),
        Err(QueryError::StatementFailed)
    );
}

#[test]
fn a_statement_cannot_write_outside_the_scratch_folder() {
    let fixture = Fixture::new();
    let file = &fixture.publish_dataset("a", "first");
    let session = fixture.open("a", &[file]);
    let outside = sql_literal_from_path(&file.path.with_file_name("outside"));
    let inside = sql_literal_from_path(&session.scratch().join("inside"));

    assert!(session.run(&format!("COPY (SELECT 1) TO {inside}")).is_ok());
    for sql in [
        format!("COPY (SELECT 1) TO {outside}"),
        format!("COPY (SELECT 1) TO {outside} (FORMAT PARQUET)"),
        format!("EXPORT DATABASE {outside}"),
        format!("ATTACH {outside} AS outside"),
        format!(
            "COPY (SELECT 'changed' AS name) TO {} (FORMAT PARQUET, USE_TMP_FILE false)",
            sql_literal_from_path(&file.path)
        ),
    ] {
        assert_eq!(session.run(&sql), Err(QueryError::StatementFailed), "{sql}");
    }

    let folder = file.path.parent().unwrap();
    assert_eq!(fs::read_dir(folder).unwrap().count(), 1);
    assert_eq!(&approve(&file.path), file);
}

#[test]
fn a_statement_cannot_write_into_the_message_pipe() {
    let fixture = Fixture::new();
    let session = fixture.open("a", &[]);

    let forged = session.run(
        "COPY (SELECT 'forged' AS name, ST_Point(1, 2) AS geom) TO '/vsistdout/' \
         (FORMAT GDAL, DRIVER 'GeoJSON')",
    );

    assert_eq!(forged, Err(QueryError::StatementFailed));
    assert_eq!(session.run("SELECT 'next'"), Ok(Some("next".into())));
}

#[test]
fn a_statement_cannot_reach_a_local_server() {
    let fixture = Fixture::new();
    let server = TcpListener::bind("127.0.0.1:0").unwrap();
    server.set_nonblocking(true).unwrap();
    let address = server.local_addr().unwrap();
    let container = fixture.publish(
        "a",
        "remote.vrt",
        container_of(&format!("/vsicurl/http://{address}/a.geojson")).as_bytes(),
    );
    let session = fixture.open("a", &[&container]);

    for sql in [
        format!("SELECT * FROM read_csv('http://{address}/a.csv')"),
        format!("SELECT * FROM read_parquet('s3://{address}/a.parquet')"),
        format!("ATTACH 'http://{address}/a.duckdb' AS remote"),
        format!("SELECT * FROM ST_Read('http://{address}/a.geojson')"),
        format!("SELECT * FROM ST_Read('/vsicurl/http://{address}/a.geojson')"),
        format!("SELECT * FROM ST_Read('WFS:http://{address}/')"),
        format!("COPY (SELECT 1) TO 'http://{address}/a.csv'"),
    ] {
        assert_eq!(session.run(&sql), Err(QueryError::StatementFailed), "{sql}");
    }
    let layer = session.run(&format!(
        "SELECT * FROM ST_Read({})",
        sql_literal_from_path(&container.path)
    ));
    assert!(matches!(layer, Ok(None) | Err(_)), "{layer:?}");

    let received = server.accept().map(drop).map_err(|error| error.kind());
    assert_eq!(received, Err(io::ErrorKind::WouldBlock));
}
