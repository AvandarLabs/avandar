//! Proves against a running local Supabase that the OAuth server gives this app
//! a session of its own.
//!
//! Every test needs the seeded local stack with its OAuth server turned on, so
//! all of them are ignored by default. Run them by name with these variables
//! from `supabase status`:
//!
//! - `AVANDAR_PROOF_API_URL`: address of the local API. Any other computer is refused.
//! - `AVANDAR_PROOF_ANON_KEY`: public key.
//! - `AVANDAR_PROOF_SERVICE_ROLE_KEY`: key that registers the test client.
//!
//! ```sh
//! cargo test --test oauth_proof -- --include-ignored --test-threads=1
//! ```

#[path = "oauth_proof/local_stack.rs"]
mod local_stack;

use avandar_desktop::session::{NativeSession, SessionError};
use local_stack::{LocalStack, Reply, SignIn};
use serde_json::{Value, json};
use uuid::Uuid;

/// Workspace of the seed user who signs in.
const OWN_WORKSPACE: &str = "avandar-labs";
/// Workspace of another seed user.
const FOREIGN_WORKSPACE: &str = "my-nonprofit";

struct Proof {
    is_independent: bool,
    allowed_row: bool,
    foreign_row: bool,
}

fn session_id(access_token: &str) -> Value {
    local_stack::claims(access_token)["session_id"].clone()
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
    let proof = Proof {
        is_independent: session_id(app) != session_id(&sign_in.browser.access_token),
        allowed_row: can_read_workspace(&stack, app, OWN_WORKSPACE).await,
        foreign_row: can_read_workspace(&stack, app, FOREIGN_WORKSPACE).await,
    };
    sign_in.finish().await;
    proof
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

    let file = format!("desktop-session-proof/{}.txt", Uuid::new_v4());
    let shared = format!("/storage/v1/object/opendata/{file}");
    assert_ne!(stack.upload(&shared, stack.anon_key()).await.status, 200);
    assert_eq!(stack.upload(&shared, app).await.status, 200);
    let foreign = format!("/storage/v1/object/workspaces/{}/{file}", Uuid::new_v4());
    assert_ne!(stack.upload(&foreign, app).await.status, 200);

    let removed = stack.delete(&shared, stack.service_role_key()).await;
    assert_eq!(removed.status, 200);
    sign_in.finish().await;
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
    sign_in.finish().await;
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
    sign_in.finish().await;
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
    sign_in.finish().await;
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
    sign_in.finish().await;
}

#[tokio::test]
#[ignore = "needs the seeded local Supabase stack with its OAuth server"]
async fn a_reused_code_is_refused() {
    let stack = LocalStack::from_env();
    let sign_in = SignIn::start(&stack).await;
    sign_in.exchange().await.expect("first use");
    assert_eq!(sign_in.exchange().await.err(), Some(SessionError::Rejected));
    sign_in.finish().await;
}
