use std::net::{Ipv4Addr, TcpListener};

use serde_json::{Value, json};
use sha2::{Digest, Sha256};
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
    PullRequest {
        contract: 1,
        workspace_id: Uuid::new_v4().to_string(),
    }
}

fn page(value: &Value) -> super::grouped_pull::PullPage {
    serde_json::from_value(value.clone()).expect("valid comparison page")
}

#[test]
fn grouped_wire_replies_cover_every_requested_relation() {
    let examples = examples();
    for (input, output) in [
        ("pullRequest", "pullResponse"),
        ("pullContinuationRequest", "pullCompleteResponse"),
    ] {
        let request = &examples[input];
        let reply = page(&examples[output]);
        let groups = request["groups"].as_object().expect("requested groups");
        assert!(reply.changes.keys().eq(groups.keys()), "{output} changes");
        assert!(reply.gone.keys().eq(groups.keys()), "{output} gone");
        assert_eq!(json!(reply.server_id), request["serverId"]);
        assert_eq!(reply.complete, reply.more.is_empty());
    }
}

fn case_page(server: &Value, records: &[Value], more: Option<u8>) -> Value {
    let remaining = more.map_or_else(|| json!({}), |group| json!({"individuals": [group]}));
    json!({
        "serverId": server,
        "changes": {"activity_events": [], "comments": [], "individuals": records},
        "gone": {"activity_events": [], "comments": [], "individuals": []},
        "more": remaining,
        "complete": more.is_none(),
    })
}

// The case host starts with no held rows. Order 1,001 records by group and
// key so that the row limit forces one record onto a second page.
fn case_pages(request: &PullRequest, server: &Value) -> [Value; 2] {
    let mut keys: Vec<_> = (1..=1001)
        .map(|n| {
            let key = Uuid::from_u128(n).to_string();
            (Sha256::digest(key.as_bytes())[0], key)
        })
        .collect();
    keys.sort_unstable();
    let last_group = keys[1000].0;
    let records: Vec<_> = keys
        .into_iter()
        .map(|(_, key)| {
            json!({
                "key": key, "version": "1002",
                "row": {
                    "id": key, "workspace_id": request.workspace_id,
                    "concept_id": "44444444-4444-4444-8444-444444444444",
                    "name": "Case", "external_id": key,
                    "status_id": "55555555-5555-4555-8555-555555555555",
                    "assigned_to": null, "missing_from_source_at": null,
                    "created_at": "2026-12-29T12:00:00+00:00",
                    "updated_at": "2026-12-29T12:00:00+00:00",
                }
            })
        })
        .collect();
    [
        case_page(server, &records[..1000], Some(last_group)),
        case_page(server, &records[1000..], None),
    ]
}

#[test]
fn grouped_pull_installs_only_complete_pages_and_keeps_empty_tables() {
    let examples = examples();
    let request = request();
    let [first, last] = case_pages(&request, &examples["pullIdentityResponse"]["serverId"]);
    let mut expected = Value::Null;
    let mut calls = 0;
    let snapshot = super::grouped_pull::collect_grouped_pull(&request, Uuid::new_v4(), |payload| {
        calls += 1;
        match calls {
            1 => {
                assert!(payload["serverId"].is_null());
                assert_eq!(
                    payload["keys"],
                    json!({"activity_events": {}, "comments": {}, "individuals": {}})
                );
                assert_eq!(
                    payload["groups"]["comments"]["scope"],
                    json!({"column":"workspace_id"})
                );
                expected.clone_from(payload);
                expected["serverId"] = first["serverId"].clone();
                Ok(page(&examples["pullIdentityResponse"]))
            }
            2 => {
                assert_eq!(payload, &expected);
                for entry in first["changes"]["individuals"]
                    .as_array()
                    .expect("first page")
                {
                    let id = entry["key"].as_str().expect("record key");
                    expected["keys"]["individuals"][id] = entry["version"].clone();
                }
                Ok(page(&first))
            }
            3 => {
                assert_eq!(payload, &expected);
                Ok(page(&last))
            }
            _ => panic!("unexpected pull after completion"),
        }
    })
    .expect("complete staged reply");
    assert_eq!(calls, 3);
    assert_eq!(snapshot.rows["individuals"].len(), 1001);
    for reply in [&first, &last] {
        let row = &reply["changes"]["individuals"][0]["row"];
        let installed = snapshot.rows["individuals"]
            .iter()
            .find(|record| record["id"] == row["id"]);
        assert_eq!(json!(installed), *row);
    }
    assert!(snapshot.rows["comments"].is_empty());
    assert!(snapshot.rows["activity_events"].is_empty());
}

#[test]
fn grouped_pull_discards_pages_after_a_server_identity_change() {
    let examples = examples();
    let request = request();
    let [first, _] = case_pages(&request, &examples["pullIdentityResponse"]["serverId"]);
    let new_server = Uuid::new_v4();
    let mut calls = 0;
    let snapshot = super::grouped_pull::collect_grouped_pull(&request, Uuid::new_v4(), |payload| {
        calls += 1;
        match calls {
            1 => Ok(page(&examples["pullIdentityResponse"])),
            2 => Ok(page(&first)),
            3 => {
                let held = payload["keys"]["individuals"]
                    .as_object()
                    .expect("held records");
                assert_eq!(held.len(), 1000);
                let mut reset = page(&examples["pullIdentityResponse"]);
                reset.server_id = new_server;
                Ok(reset)
            }
            4 => {
                assert_eq!(payload["serverId"], json!(new_server));
                assert_eq!(payload["keys"]["individuals"], json!({}));
                Ok(page(&case_page(&json!(new_server), &[], None)))
            }
            _ => panic!("unexpected pull after completion"),
        }
    })
    .expect("full comparison after restore");
    assert_eq!(calls, 4);
    assert!(snapshot.rows["individuals"].is_empty());
}

#[test]
fn grouped_pull_does_not_return_partial_rows_after_failure() {
    let examples = examples();
    let request = request();
    let [first, _] = case_pages(&request, &examples["pullIdentityResponse"]["serverId"]);
    let mut calls = 0;
    let result = super::grouped_pull::collect_grouped_pull(&request, Uuid::new_v4(), |_| {
        calls += 1;
        match calls {
            1 => Ok(page(&examples["pullIdentityResponse"])),
            2 => Ok(page(&first)),
            _ => Err(DeliveryError::never_sent("local connection failed")),
        }
    });
    assert!(result.is_err());
    assert_eq!(calls, 3);
}

#[test]
fn grouped_pull_rejects_contradictory_complete_flag() {
    let examples = examples();
    let request = request();
    let [first, _] = case_pages(&request, &examples["pullIdentityResponse"]["serverId"]);
    let result = super::grouped_pull::collect_grouped_pull(&request, Uuid::new_v4(), |payload| {
        if payload["serverId"].is_null() {
            return Ok(page(&examples["pullIdentityResponse"]));
        }
        let mut incomplete = page(&first);
        incomplete.complete = true;
        Ok(incomplete)
    });
    assert!(result.is_err(), "unfinished groups cannot be installed");
}
