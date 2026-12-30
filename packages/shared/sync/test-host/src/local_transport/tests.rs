use std::net::{Ipv4Addr, TcpListener};

use serde_json::{Value, json};
use sync_core::{DeliveryError, PullRequest};
use uuid::Uuid;

use super::{LocalPostgresTransport, TransportError, validated_sqlstate};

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

fn examples() -> Value {
    let wire: Value =
        serde_json::from_str(include_str!("../../../fixtures/wire.json")).expect("wire fixture");
    wire["examples"].clone()
}

fn request() -> PullRequest {
    serde_json::from_value(examples()["pullRequest"].clone()).expect("case pull request")
}

fn page(value: &Value) -> super::PullPage {
    serde_json::from_value(value.clone()).expect("valid comparison page")
}

#[test]
fn grouped_pull_installs_only_complete_pages_and_keeps_empty_tables() {
    let examples = examples();
    let mut calls = 0;
    let snapshot = super::collect_grouped_pull(&request(), Uuid::new_v4(), |payload| {
        calls += 1;
        match calls {
            1 => {
                assert!(payload["serverId"].is_null());
                assert_eq!(
                    payload["groups"]["comments"]["scope"],
                    json!({"column":"workspace_id"})
                );
                Ok(page(&examples["pullIdentityResponse"]))
            }
            2 => Ok(page(&examples["pullResponse"])),
            3 => {
                let continuation = &examples["pullContinuationRequest"];
                assert_eq!(payload["serverId"], continuation["serverId"]);
                assert_eq!(
                    payload["keys"]["comments"],
                    continuation["keys"]["comments"]
                );
                Ok(page(&examples["pullCompleteResponse"]))
            }
            _ => panic!("unexpected pull after completion"),
        }
    })
    .expect("complete staged reply");
    assert_eq!(calls, 3);
    assert_eq!(
        json!(snapshot.rows["comments"]),
        json!([examples["pullResponse"]["changes"]["comments"][0]["row"]])
    );
    assert!(snapshot.rows["activity_events"].is_empty());
    assert!(snapshot.rows["individuals"].is_empty());
}

#[test]
fn grouped_pull_discards_pages_after_a_server_identity_change() {
    let examples = examples();
    let new_server = Uuid::new_v4();
    let mut calls = 0;
    let snapshot = super::collect_grouped_pull(&request(), Uuid::new_v4(), |payload| {
        calls += 1;
        match calls {
            1 => Ok(page(&examples["pullIdentityResponse"])),
            2 => Ok(page(&examples["pullResponse"])),
            3 => {
                let mut reset = page(&examples["pullIdentityResponse"]);
                reset.server_id = new_server;
                Ok(reset)
            }
            4 => {
                assert_eq!(payload["serverId"], json!(new_server));
                assert_eq!(payload["keys"]["comments"], json!({}));
                let mut complete = page(&examples["pullCompleteResponse"]);
                complete.server_id = new_server;
                Ok(complete)
            }
            _ => panic!("unexpected pull after completion"),
        }
    })
    .expect("full comparison after restore");
    assert_eq!(calls, 4);
    assert!(snapshot.rows["comments"].is_empty());
}

#[test]
fn grouped_pull_does_not_return_partial_rows_after_failure() {
    let examples = examples();
    let mut calls = 0;
    let result = super::collect_grouped_pull(&request(), Uuid::new_v4(), |_| {
        calls += 1;
        match calls {
            1 => Ok(page(&examples["pullIdentityResponse"])),
            2 => Ok(page(&examples["pullResponse"])),
            _ => Err(DeliveryError::never_sent("local connection failed")),
        }
    });
    assert!(result.is_err());
    assert_eq!(calls, 3);
}

#[test]
fn grouped_pull_rejects_contradictory_complete_flag() {
    let examples = examples();
    let result = super::collect_grouped_pull(&request(), Uuid::new_v4(), |payload| {
        if payload["serverId"].is_null() {
            return Ok(page(&examples["pullIdentityResponse"]));
        }
        let mut incomplete = page(&examples["pullResponse"]);
        incomplete.complete = true;
        Ok(incomplete)
    });
    assert!(result.is_err(), "unfinished groups cannot be installed");
}
