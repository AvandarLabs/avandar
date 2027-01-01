use std::io::{Read as _, Write as _};
use std::net::{Ipv4Addr, TcpListener, TcpStream};
use std::thread;
use std::time::Duration;

use postgres::{Config, NoTls};
use sync_core::DeliveryError;
use uuid::Uuid;

use super::{
    LocalPostgresTransport, TransportError, make_delivery_error_from_postgres_error,
    validated_sqlstate,
};

const AUTHENTICATED: &[u8] = b"R\0\0\0\x08\0\0\0\0";
const READY: &[u8] = b"Z\0\0\0\x05I";

/// Reads the rest of a message after its type. Its length includes itself.
fn skip_message(stream: &mut TcpStream) {
    let mut length = [0; 4];
    stream.read_exact(&mut length).expect("message length");
    let mut body = vec![0; u32::from_be_bytes(length) as usize - 4];
    stream.read_exact(&mut body).expect("message body");
}

/// Returns the error of a query to a server that answers it with `code`, or that
/// hangs up if there is none.
fn query_error(code: Option<&'static str>) -> postgres::Error {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).expect("bind loopback port");
    let port = listener.local_addr().expect("get loopback address").port();
    let server = thread::spawn(move || {
        let (mut stream, _) = listener.accept().expect("accept the client");
        let limit = Some(Duration::from_secs(10));
        stream.set_read_timeout(limit).expect("limit the wait");
        skip_message(&mut stream);
        let welcome = [AUTHENTICATED, READY].concat();
        stream.write_all(&welcome).expect("welcome the client");
        stream.read_exact(&mut [0]).expect("query type");
        skip_message(&mut stream);
        if let Some(code) = code {
            let fields = format!("SERROR\0C{code}\0Mfailed\0\0");
            let length = u32::try_from(fields.len() + 4).expect("short message");
            let reply = [b"E", &length.to_be_bytes()[..], fields.as_bytes(), READY].concat();
            stream.write_all(&reply).expect("answer the query");
            // Keep the connection open until the client has read the answer.
            let _ = stream.read(&mut [0]);
        }
    });
    let mut client = Config::new()
        .host("127.0.0.1")
        .port(port)
        .user("postgres")
        .connect(NoTls)
        .expect("connect to the scripted server");
    let error = client.batch_execute("SELECT 1").expect_err("no result");
    drop(client);
    server.join().expect("scripted server");
    error
}

#[test]
fn only_an_answer_about_the_edit_itself_says_that_nothing_was_stored() {
    for (code, is_unknown) in [
        (None, true),
        (Some("57P01"), true),
        (Some("08006"), true),
        (Some("40001"), false),
        (Some("23505"), false),
    ] {
        let error = make_delivery_error_from_postgres_error(&query_error(code), "no answer");
        let expected = code.map_or_else(
            || "no answer".to_owned(),
            |code| format!("postgres sqlstate {code}"),
        );
        let detail = match error {
            DeliveryError::Unknown { detail, .. } if is_unknown => detail,
            DeliveryError::NeverSent {
                detail,
                is_answered: true,
                ..
            } if !is_unknown => detail,
            other => panic!("{code:?}: {other:?}"),
        };
        assert_eq!(detail, expected);
    }
}

#[test]
fn sqlstate_validation_accepts_only_five_ascii_uppercase_letters_or_digits() {
    for code in ["23505", "42P01", "ABCDE"] {
        assert_eq!(validated_sqlstate(code).as_deref(), Some(code));
    }
    for code in ["", "1234", "123456", "42p01", "42-01", "42É0"] {
        assert_eq!(validated_sqlstate(code), None, "invalid SQLSTATE {code:?}");
    }
}

#[test]
fn verify_caller_identity_reports_connection_failure_when_database_is_unreachable() {
    let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).expect("bind loopback port");
    let port = listener.local_addr().expect("get loopback address").port();
    drop(listener);

    let db_url = format!("postgres://postgres@127.0.0.1:{port}/postgres");
    let transport = LocalPostgresTransport::new(&db_url, Uuid::new_v4(), false, None, None)
        .expect("configure loopback transport");
    assert!(matches!(
        transport.verify_caller_identity(),
        Err(TransportError::ConnectionFailed { .. })
    ));
}
