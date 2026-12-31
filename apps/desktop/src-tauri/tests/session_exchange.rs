//! Code exchange and renewal against a sign-in server on this computer.

use std::collections::HashMap;
use std::io::{ErrorKind, Read};
use std::net::TcpListener;
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::Duration;

use avandar_desktop::session::config::BuildValues;
use avandar_desktop::session::{AuthServer, NativeSettings, SessionError, Token};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use url::form_urlencoded;
use uuid::Uuid;
use wiremock::matchers::{header, method, path};
use wiremock::{Mock, MockServer, Request, Respond, ResponseTemplate};

const CLIENT_ID: &str = "11111111-1111-4111-8111-111111111111";
const PERSON: Uuid = Uuid::from_u128(7);
const RETURN_ADDRESS: &str = "avandar-test://auth";
const CODE: &str = "one-time-code";
const VERIFIER: &str = "a-verifier-that-is-long-enough-for-the-pkce-rules";
const TOKEN_PATH: &str = "/auth/v1/oauth/token";

fn access_token(metadata: &Value) -> String {
    let claims = json!({
        "sub": PERSON,
        "email": "person@example.test",
        "user_metadata": metadata,
    });
    format!(
        "header.{}.signature",
        URL_SAFE_NO_PAD.encode(claims.to_string())
    )
}

fn token_reply(refresh_token: &str) -> Value {
    json!({
        "access_token": access_token(&json!({ "full_name": "Test Person" })),
        "token_type": "bearer",
        "expires_in": 3600,
        "refresh_token": refresh_token,
    })
}

/// Holds one unused code and refresh token, and applies the server's rules.
struct TokenEndpoint {
    challenge: String,
    code: Mutex<Option<String>>,
    refresh_token: Mutex<String>,
}

impl TokenEndpoint {
    fn new() -> Self {
        Self {
            challenge: URL_SAFE_NO_PAD.encode(Sha256::digest(VERIFIER)),
            code: Mutex::new(Some(CODE.to_owned())),
            refresh_token: Mutex::new(String::new()),
        }
    }

    fn refuse(code: &str) -> ResponseTemplate {
        ResponseTemplate::new(400)
            .set_body_json(json!({ "error": code, "error_description": "refused" }))
    }

    fn exchange(&self, form: &HashMap<String, String>) -> ResponseTemplate {
        let verifier = form.get("code_verifier").map_or("", String::as_str);
        let mut code = self.code.lock().unwrap();
        if code.is_none()
            || code.as_ref() != form.get("code")
            || form.get("redirect_uri").map(String::as_str) != Some(RETURN_ADDRESS)
            || URL_SAFE_NO_PAD.encode(Sha256::digest(verifier)) != self.challenge
        {
            return Self::refuse("invalid_grant");
        }
        *code = None;
        drop(code);
        "refresh-1".clone_into(&mut self.refresh_token.lock().unwrap());
        ResponseTemplate::new(200).set_body_json(token_reply("refresh-1"))
    }

    fn renew(&self, form: &HashMap<String, String>) -> ResponseTemplate {
        let mut current = self.refresh_token.lock().unwrap();
        if form.get("refresh_token") != Some(&*current) {
            return ResponseTemplate::new(400).set_body_json(json!({
                "code": 400,
                "error_code": "refresh_token_not_found",
                "msg": "refused",
            }));
        }
        "refresh-2".clone_into(&mut current);
        drop(current);
        ResponseTemplate::new(200).set_body_json(token_reply("refresh-2"))
    }
}

impl Respond for TokenEndpoint {
    fn respond(&self, request: &Request) -> ResponseTemplate {
        let form: HashMap<_, _> = form_urlencoded::parse(&request.body).into_owned().collect();
        if form.get("client_id").map(String::as_str) != Some(CLIENT_ID) {
            return Self::refuse("invalid_client");
        }
        match form.get("grant_type").map(String::as_str) {
            Some("authorization_code") => self.exchange(&form),
            Some("refresh_token") => self.renew(&form),
            _ => Self::refuse("unsupported_grant_type"),
        }
    }
}

fn settings(address: &str) -> NativeSettings {
    NativeSettings::from_values(&BuildValues {
        supabase_api_url: Some(address),
        supabase_anon_key: Some("public-key"),
        app_url: Some("http://127.0.0.1:1"),
        oauth_client_id: Some(CLIENT_ID),
    })
    .expect("complete local settings")
}

fn client(address: &str, return_address: &str) -> AuthServer {
    AuthServer::with_timeout(
        &settings(address),
        return_address,
        Duration::from_millis(400),
    )
    .expect("local client")
}

async fn token_server() -> MockServer {
    let server = MockServer::start().await;
    Mock::given(method("POST"))
        .and(path(TOKEN_PATH))
        .and(header("apikey", "public-key"))
        .respond_with(TokenEndpoint::new())
        .mount(&server)
        .await;
    server
}

async fn server_replying(reply: ResponseTemplate) -> MockServer {
    let server = MockServer::start().await;
    Mock::given(path(TOKEN_PATH))
        .respond_with(reply)
        .mount(&server)
        .await;
    server
}

async fn renewal_failure(reply: ResponseTemplate) -> Option<SessionError> {
    let server = server_replying(reply).await;
    client(&server.uri(), RETURN_ADDRESS)
        .renew(&Token::new("refresh-1"))
        .await
        .err()
}

#[tokio::test]
async fn a_code_and_its_verifier_give_the_app_its_own_session() {
    let server = token_server().await;
    let session = client(&server.uri(), RETURN_ADDRESS)
        .exchange(CODE, VERIFIER)
        .await
        .expect("accepted code");

    let identity = &session.stored.identity;
    assert_eq!(identity.person, PERSON);
    assert_eq!(identity.name, "Test Person");
    assert_eq!(identity.project, settings(&server.uri()).project());
    assert!(identity.last_check > 1_700_000_000_000);
    assert_eq!(session.stored.refresh_token.expose(), "refresh-1");
    assert!(session.expires_at > std::time::SystemTime::now());

    let requests = server.received_requests().await.expect("recorded requests");
    assert!(requests.iter().all(|request| request.url.query().is_none()));
}

#[tokio::test]
async fn a_renewal_replaces_the_refresh_token() {
    let server = token_server().await;
    let client = client(&server.uri(), RETURN_ADDRESS);
    let first = client.exchange(CODE, VERIFIER).await.expect("session");
    let second = client
        .renew(&first.stored.refresh_token)
        .await
        .expect("renewed session");
    assert_eq!(second.stored.refresh_token.expose(), "refresh-2");
    assert_eq!(second.stored.identity.person, PERSON);
    assert_eq!(
        client.renew(&first.stored.refresh_token).await.err(),
        Some(SessionError::Rejected)
    );
}

#[tokio::test]
async fn a_changed_return_address_is_refused() {
    let server = token_server().await;
    let failure = client(&server.uri(), "avandar-test://other")
        .exchange(CODE, VERIFIER)
        .await
        .err();
    assert_eq!(failure, Some(SessionError::Rejected));
}

#[tokio::test]
async fn a_missing_verifier_is_refused() {
    let server = token_server().await;
    let failure = client(&server.uri(), RETURN_ADDRESS)
        .exchange(CODE, "")
        .await
        .err();
    assert_eq!(failure, Some(SessionError::Rejected));
}

#[tokio::test]
async fn a_reused_code_is_refused() {
    let server = token_server().await;
    let client = client(&server.uri(), RETURN_ADDRESS);
    client.exchange(CODE, VERIFIER).await.expect("first use");
    assert_eq!(
        client.exchange(CODE, VERIFIER).await.err(),
        Some(SessionError::Rejected)
    );
}

#[tokio::test]
async fn only_the_servers_own_refusal_ends_a_session() {
    for (field, code) in [
        ("error", "invalid_client"),
        ("error", "invalid_grant"),
        ("error_code", "refresh_token_already_used"),
        ("error_code", "refresh_token_not_found"),
        ("error_code", "session_expired"),
        ("error_code", "session_not_found"),
        ("error_code", "user_banned"),
        ("error_code", "validation_failed"),
    ] {
        let reply = ResponseTemplate::new(400).set_body_json(json!({ field: code }));
        assert_eq!(
            renewal_failure(reply).await,
            Some(SessionError::Rejected),
            "{code}"
        );
    }

    let page = "<html>Sign in to this network</html>";
    let cases = [
        (
            500,
            json!({ "error_code": "unexpected_failure" }).to_string(),
            SessionError::Server,
        ),
        (503, String::new(), SessionError::Server),
        (
            409,
            json!({ "error_code": "conflict" }).to_string(),
            SessionError::Server,
        ),
        (
            429,
            json!({ "error_code": "over_request_rate_limit" }).to_string(),
            SessionError::Server,
        ),
        // The server no longer knows this app. That says nothing about the person.
        (
            400,
            json!({ "error_code": "invalid_credentials" }).to_string(),
            SessionError::Server,
        ),
        // The token endpoint never sends this one.
        (
            400,
            json!({ "error_code": "user_not_found" }).to_string(),
            SessionError::Server,
        ),
        // A refusal inside a server error is not final.
        (
            502,
            json!({ "error": "invalid_grant" }).to_string(),
            SessionError::Server,
        ),
        (400, page.to_owned(), SessionError::Proxy),
        (403, page.to_owned(), SessionError::Proxy),
        (407, String::new(), SessionError::Proxy),
        (200, page.to_owned(), SessionError::Proxy),
        (200, "x".repeat(100_000), SessionError::Proxy),
    ];
    for (status, body, expected) in cases {
        let reply = ResponseTemplate::new(status).set_body_string(body);
        assert_eq!(renewal_failure(reply).await, Some(expected), "{status}");
    }
}

#[tokio::test]
async fn access_denied_is_final_only_for_a_code() {
    let refusal = || ResponseTemplate::new(400).set_body_json(json!({ "error": "access_denied" }));
    assert_eq!(renewal_failure(refusal()).await, Some(SessionError::Server));
    let server = server_replying(refusal()).await;
    assert_eq!(
        client(&server.uri(), RETURN_ADDRESS)
            .exchange(CODE, VERIFIER)
            .await
            .err(),
        Some(SessionError::Rejected)
    );
}

#[tokio::test]
async fn a_silent_server_differs_from_a_lost_connection() {
    let slow = ResponseTemplate::new(200)
        .set_body_json(token_reply("refresh-2"))
        .set_delay(Duration::from_secs(5));
    assert_eq!(renewal_failure(slow).await, Some(SessionError::Timeout));

    let closed_port = {
        let listener = TcpListener::bind("127.0.0.1:0").expect("free port");
        listener.local_addr().expect("address")
    };
    let failure = client(&format!("http://{closed_port}"), RETURN_ADDRESS)
        .renew(&Token::new("refresh-1"))
        .await
        .err();
    assert_eq!(failure, Some(SessionError::Network));
}

#[tokio::test]
#[ignore = "subprocess fixture"]
async fn proxy_child() {
    if let Ok(address) = std::env::var("AVANDAR_TEST_SIGN_IN_SERVER") {
        let _ = client(&address, RETURN_ADDRESS)
            .exchange(CODE, VERIFIER)
            .await;
    }
}

/// Exchanges a code in a process of its own that has a proxy configured.
/// Returns the first line that the proxy received.
fn line_sent_to_proxy(address: &str) -> Option<String> {
    let proxy = TcpListener::bind("127.0.0.1:0").expect("free port");
    let proxy_address = format!("http://{}", proxy.local_addr().expect("address"));
    let mut child = Command::new(std::env::current_exe().expect("test program"));
    child
        .args(["--ignored", "--exact", "proxy_child"])
        .env("AVANDAR_TEST_SIGN_IN_SERVER", address)
        .stdout(Stdio::null());
    for name in ["HTTP_PROXY", "http_proxy", "HTTPS_PROXY", "https_proxy"] {
        child.env(name, &proxy_address);
    }
    // Each of these would turn the proxy off.
    for name in ["NO_PROXY", "no_proxy", "REQUEST_METHOD"] {
        child.env_remove(name);
    }
    assert!(child.status().expect("finished process").success());

    // The system holds a connection until it is accepted, also a closed one.
    proxy.set_nonblocking(true).expect("listener option");
    let mut connection = match proxy.accept() {
        Ok((connection, _)) => connection,
        Err(error) if error.kind() == ErrorKind::WouldBlock => return None,
        Err(error) => panic!("proxy listener failed: {error}"),
    };
    connection.set_nonblocking(false).expect("socket option");
    let mut received = Vec::new();
    connection
        .read_to_end(&mut received)
        .expect("proxied request");
    let received = String::from_utf8_lossy(&received).into_owned();
    received.lines().next().map(str::to_owned)
}

#[tokio::test]
async fn a_proxy_never_receives_an_unencrypted_code() {
    let server = token_server().await;
    assert_eq!(line_sent_to_proxy(&server.uri()), None);
    let requests = server.received_requests().await.expect("recorded requests");
    assert_eq!(requests.len(), 1);
}

#[test]
fn an_encrypted_exchange_still_uses_the_proxy() {
    // The proxy learns the server's name and forwards what it cannot read.
    assert_eq!(
        line_sent_to_proxy("https://project.example.test").as_deref(),
        Some("CONNECT project.example.test:443 HTTP/1.1")
    );
}

#[tokio::test]
async fn a_redirect_never_carries_the_code_elsewhere() {
    let elsewhere = token_server().await;
    let target = format!("{}{TOKEN_PATH}", elsewhere.uri());
    let server =
        server_replying(ResponseTemplate::new(307).insert_header("location", target)).await;
    let failure = client(&server.uri(), RETURN_ADDRESS)
        .exchange(CODE, VERIFIER)
        .await
        .err();
    assert_eq!(failure, Some(SessionError::Proxy));
    assert!(elsewhere.received_requests().await.unwrap().is_empty());
}

#[tokio::test]
async fn an_unusual_account_name_does_not_stop_sign_in() {
    let long_name = "n".repeat(5_000);
    for (metadata, expected) in [
        (json!(null), "person@example.test"),
        (
            json!({ "full_name": 5, "name": "  " }),
            "person@example.test",
        ),
        (json!({ "name": long_name }), &long_name[..200]),
    ] {
        let reply = ResponseTemplate::new(200).set_body_json(json!({
            "access_token": access_token(&metadata),
            "expires_in": 3600,
            "refresh_token": "refresh-1",
        }));
        let server = server_replying(reply).await;
        let session = client(&server.uri(), RETURN_ADDRESS)
            .exchange(CODE, VERIFIER)
            .await
            .expect("session");
        assert_eq!(session.stored.identity.name, expected);
    }
}

#[tokio::test]
async fn neither_diagnostics_nor_the_stored_entry_expose_a_live_session() {
    let server = token_server().await;
    let session = client(&server.uri(), RETURN_ADDRESS)
        .exchange(CODE, VERIFIER)
        .await
        .expect("session");

    let diagnostics = format!("{session:?}");
    let entry = String::from_utf8(session.stored.to_entry()).expect("text entry");
    for private in [session.access_token.expose(), "refresh-1", "Test Person"] {
        assert!(!diagnostics.contains(private));
    }
    assert!(!entry.contains(session.access_token.expose()));
    assert!(entry.contains("refresh-1") && entry.contains("Test Person"));
}
