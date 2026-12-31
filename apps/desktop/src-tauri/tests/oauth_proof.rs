//! Proves against a running local Supabase that the OAuth server gives this app
//! a session of its own.
//!
//! The proofs need the seeded local stack with its OAuth server turned on, so
//! all of them are ignored by default. Each removes what it created, also when
//! it fails. They read these variables:
//!
//! - `AVANDAR_PROOF_API_URL`: address of the local API. Any other computer is refused.
//! - `AVANDAR_PROOF_ANON_KEY`: public key.
//! - `AVANDAR_PROOF_SERVICE_ROLE_KEY`: key that registers the test client.
//!
//! From the repository root, with this branch's own stack running:
//!
//! ```sh
//! set -a
//! eval "$(pnpm exec supabase status -o env \
//!   --override-name api.url=AVANDAR_PROOF_API_URL \
//!   --override-name auth.anon_key=AVANDAR_PROOF_ANON_KEY \
//!   --override-name auth.service_role_key=AVANDAR_PROOF_SERVICE_ROLE_KEY |
//!   grep '^AVANDAR_PROOF_')"
//! set +a
//! cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml \
//!   --test oauth_proof -- --include-ignored --test-threads=1
//! ```

#[path = "oauth_proof/local_stack.rs"]
mod local_stack;

use avandar_desktop::session::{NativeSession, SessionError};
use local_stack::{LocalStack, Reply, SignIn};
use serde_json::json;
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

/// Workspace of the seed user who signs in.
const OWN_WORKSPACE: &str = "avandar-labs";
/// Workspace of another seed user.
const FOREIGN_WORKSPACE: &str = "my-nonprofit";

struct Proof {
    is_independent: bool,
    allowed_row: bool,
    foreign_row: bool,
}

/// Fails when the token names no session. Two missing IDs would look alike.
fn session_id(access_token: &str) -> String {
    local_stack::text(&local_stack::claims(access_token)["session_id"])
}

async fn can_read_workspace(stack: &LocalStack, bearer: &str, slug: &str) -> bool {
    let rows = stack
        .get(
            &format!("/rest/v1/workspaces?select=slug&slug=eq.{slug}"),
            bearer,
        )
        .await;
    assert_eq!(rows.status, 200);
    rows.body == json!([{ "slug": slug }])
}

/// Signs in, renews once and reads with the renewed session only.
async fn proof() -> Proof {
    let stack = LocalStack::from_env();
    let sign_in = SignIn::start(&stack).await;
    let first = sign_in.exchange().await.expect("accepted code");
    let renewed = sign_in
        .server
        .renew(&first.stored.refresh_token)
        .await
        .expect("renewed session");
    assert_eq!(renewed.stored.identity.person, sign_in.browser.person);
    assert_ne!(renewed.stored.refresh_token, first.stored.refresh_token);

    // The refused row must exist, or its absence would prove nothing.
    assert!(can_read_workspace(&stack, stack.service_role_key(), FOREIGN_WORKSPACE).await);

    let app = renewed.access_token.expose();
    Proof {
        is_independent: session_id(app) != session_id(&sign_in.browser.access_token),
        allowed_row: can_read_workspace(&stack, app, OWN_WORKSPACE).await,
        foreign_row: can_read_workspace(&stack, app, FOREIGN_WORKSPACE).await,
    }
}

#[tokio::test]
#[ignore = "needs the seeded local Supabase stack with its OAuth server"]
async fn independent_app_session_refreshes_and_passes_rls() {
    let proof = proof().await;
    assert!(proof.allowed_row);
    assert!(!proof.foreign_row);
    assert!(proof.is_independent);
}

#[tokio::test]
#[ignore = "needs the seeded local Supabase stack with its OAuth server"]
async fn storage_applies_its_rules_to_the_app_session() {
    let stack = LocalStack::from_env();
    let sign_in = SignIn::start(&stack).await;
    let session = sign_in.exchange().await.expect("accepted code");
    let app = session.access_token.expose();

    // Both files have the form that the storage rules expect, so only the
    // person's access to the dataset can decide.
    let own = stack.create_dataset(OWN_WORKSPACE).await;
    let foreign = stack.create_dataset(FOREIGN_WORKSPACE).await;
    assert_eq!(own.owner, sign_in.browser.person);
    assert_ne!(foreign.owner, sign_in.browser.person);

    assert_eq!(stack.upload(&own.file_path(), app).await.status, 200);
    let refused = stack.upload(&foreign.file_path(), app).await;
    assert_ne!(refused.status, 200);
    // Storage reports a refusal by its rules here. The HTTP status is 400.
    assert_eq!(refused.body["statusCode"], "403");
}

#[tokio::test]
#[ignore = "needs the seeded local Supabase stack with its OAuth server"]
async fn a_local_function_accepts_the_app_session() {
    let stack = LocalStack::from_env();
    let sign_in = SignIn::start(&stack).await;
    let session = sign_in.exchange().await.expect("accepted code");

    // The function checks who is calling before it refuses this address
    // itself, so it opens no connection.
    let request = json!({ "url": "http://127.0.0.1/private.csv" });
    let path = "/functions/v1/file-url/acquire";
    let accepted = stack
        .post(path, session.access_token.expose(), &request)
        .await;
    assert_ne!(accepted.status, 401);
    assert_eq!(accepted.body["outcome"], "error");
    assert_ne!(accepted.body["reason"], "not-public");
    let unknown_caller = stack.post(path, stack.anon_key(), &request).await;
    assert_eq!(unknown_caller.status, 401);
}

#[tokio::test]
#[ignore = "needs the seeded local Supabase stack with its OAuth server"]
async fn signing_out_in_the_app_keeps_the_browser_signed_in() {
    let stack = LocalStack::from_env();
    let sign_in = SignIn::start(&stack).await;
    let session = sign_in.exchange().await.expect("accepted code");

    sign_in
        .server
        .sign_out(&session.access_token)
        .await
        .expect("the server ends the app's session");
    assert_eq!(
        sign_in
            .server
            .renew(&session.stored.refresh_token)
            .await
            .err(),
        Some(SessionError::Rejected)
    );
    let browser_renewal = stack
        .post(
            "/auth/v1/token?grant_type=refresh_token",
            stack.anon_key(),
            &json!({ "refresh_token": sign_in.browser.refresh_token }),
        )
        .await;
    assert_eq!(browser_renewal.status, 200);
}

#[tokio::test]
#[ignore = "needs the seeded local Supabase stack with its OAuth server"]
async fn signing_out_in_the_browser_keeps_the_app_signed_in() {
    let stack = LocalStack::from_env();
    let sign_in = SignIn::start(&stack).await;
    let session = sign_in.exchange().await.expect("accepted code");

    let Reply { status, .. } = stack
        .post(
            "/auth/v1/logout?scope=local",
            &sign_in.browser.access_token,
            &json!({}),
        )
        .await;
    assert_eq!(status, 204);
    let browser_renewal = stack
        .post(
            "/auth/v1/token?grant_type=refresh_token",
            stack.anon_key(),
            &json!({ "refresh_token": sign_in.browser.refresh_token }),
        )
        .await;
    assert_eq!(browser_renewal.status, 400);

    let renewed: NativeSession = sign_in
        .server
        .renew(&session.stored.refresh_token)
        .await
        .expect("the app's own session");
    let app = renewed.access_token.expose();
    assert!(can_read_workspace(&stack, app, OWN_WORKSPACE).await);
}

#[tokio::test]
#[ignore = "needs the seeded local Supabase stack with its OAuth server"]
async fn a_changed_return_address_is_refused() {
    let stack = LocalStack::from_env();
    let sign_in = SignIn::start(&stack).await;
    assert_eq!(
        sign_in
            .server_returning_to("avandar-test://other")
            .exchange(&sign_in.code, &sign_in.verifier)
            .await
            .err(),
        Some(SessionError::Rejected)
    );
    // The server also refuses to start a sign-in that returns elsewhere.
    let unregistered = sign_in.request_authorization("avandar-test://other").await;
    assert_eq!(unregistered.status, 400);
}

#[tokio::test]
#[ignore = "needs the seeded local Supabase stack with its OAuth server"]
async fn a_missing_verifier_is_refused() {
    let stack = LocalStack::from_env();
    let sign_in = SignIn::start(&stack).await;
    assert_eq!(
        sign_in.server.exchange(&sign_in.code, "").await.err(),
        Some(SessionError::Rejected)
    );
}

#[tokio::test]
#[ignore = "needs the seeded local Supabase stack with its OAuth server"]
async fn a_reused_code_is_refused() {
    let stack = LocalStack::from_env();
    let sign_in = SignIn::start(&stack).await;
    sign_in.exchange().await.expect("first use");
    assert_eq!(sign_in.exchange().await.err(), Some(SessionError::Rejected));
}

/// Runs without the local stack: a fake server records what is removed.
#[tokio::test]
async fn a_failed_proof_removes_what_it_created() {
    const ROW: &str = "11111111-1111-4111-8111-111111111111";
    let server = MockServer::start().await;
    let row = json!([{ "id": ROW, "owner_id": ROW }]);
    let client = json!({ "client_id": "proof-client", "client_type": "public" });
    for (verb, route, reply) in [
        (
            "POST",
            "/auth/v1/admin/oauth/clients",
            ResponseTemplate::new(201).set_body_json(client),
        ),
        (
            "GET",
            "/rest/v1/workspaces",
            ResponseTemplate::new(200).set_body_json(&row),
        ),
        (
            "GET",
            "/rest/v1/user_profiles",
            ResponseTemplate::new(200).set_body_json(&row),
        ),
        ("POST", "/rest/v1/datasets", ResponseTemplate::new(201)),
    ] {
        Mock::given(method(verb))
            .and(path(route))
            .respond_with(reply)
            .mount(&server)
            .await;
    }
    Mock::given(wiremock::matchers::any())
        .respond_with(ResponseTemplate::new(200))
        .with_priority(10)
        .mount(&server)
        .await;

    let address = server.uri();
    let proof = tokio::spawn(async move {
        let stack = LocalStack::new(&address, "public".to_owned(), "service".to_owned());
        stack.register_client().await;
        let dataset = stack.create_dataset(OWN_WORKSPACE).await;
        assert_eq!(stack.upload(&dataset.file_path(), "app").await.status, 200);
        panic!("a failed assertion");
    });
    assert!(proof.await.expect_err("failed proof").is_panic());

    let requests = server.received_requests().await.expect("recorded requests");
    let removed: Vec<_> = requests
        .iter()
        .filter(|request| request.method.as_str() == "DELETE")
        .map(|request| {
            assert_eq!(request.headers["authorization"], "Bearer service");
            request.url.path().split('/').nth(3).unwrap_or_default()
        })
        .collect();
    // The newest goes first: the file, its dataset, then the client.
    assert_eq!(removed, ["object", "datasets", "admin"]);
}

#[test]
#[should_panic(expected = "text value")]
fn a_token_without_a_session_proves_nothing() {
    use base64::Engine;
    let claims = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode("{}");
    session_id(&format!("header.{claims}.signature"));
}
