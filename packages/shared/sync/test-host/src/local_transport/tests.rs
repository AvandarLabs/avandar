use std::net::{Ipv4Addr, TcpListener};

use uuid::Uuid;

use super::{LocalPostgresTransport, TransportError, validated_sqlstate};

#[test]
fn sqlstate_validation_accepts_only_five_ascii_uppercase_letters_or_digits() {
    ["23505", "42P01", "ABCDE"]
        .into_iter()
        .for_each(|code| assert_eq!(validated_sqlstate(code).as_deref(), Some(code)));
    ["", "1234", "123456", "42p01", "42-01", "42É0"]
        .into_iter()
        .for_each(|code| {
            assert_eq!(validated_sqlstate(code), None, "invalid SQLSTATE {code:?}");
        });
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
