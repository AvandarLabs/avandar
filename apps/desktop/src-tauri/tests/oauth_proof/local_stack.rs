//! A running local Supabase and one approved sign-in on it.

use std::path::Path;
use std::sync::Mutex;
use std::time::Duration;

use avandar_desktop::session::config::BuildValues;
use avandar_desktop::session::{AuthServer, NativeSession, NativeSettings, SessionError};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use reqwest::redirect::Policy;
use reqwest::{Client, Method, RequestBuilder};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use url::{Host, Url};
use uuid::Uuid;

const RETURN_ADDRESS: &str = "avandar-test://auth";

/// Status, redirect target and JSON body of one reply.
pub struct Reply {
    pub status: u16,
    pub location: Option<String>,
    pub body: Value,
}

pub struct LocalStack {
    http: Client,
    api: Url,
    anon_key: String,
    service_role_key: String,
    /// Paths that delete what this test created, oldest first.
    created: Mutex<Vec<String>>,
}

/// A dataset that exists only for one test, owned by its workspace's owner.
pub struct Dataset {
    pub owner: Uuid,
    workspace: Uuid,
    id: Uuid,
}

impl Dataset {
    /// Where the app keeps this dataset's data.
    pub fn file_path(&self) -> String {
        format!(
            "/storage/v1/object/workspaces/{}/datasets/{}.parquet",
            self.workspace, self.id
        )
    }
}

/// The browser's session, which the app must never need.
pub struct BrowserSession {
    pub person: Uuid,
    pub access_token: String,
    pub refresh_token: String,
}

/// One approved request of a freshly registered client, ready to exchange.
pub struct SignIn<'a> {
    stack: &'a LocalStack,
    client_id: String,
    pub browser: BrowserSession,
    pub server: AuthServer,
    pub code: String,
    pub verifier: String,
}

/// Reads a token's claims without checking its signature.
pub fn claims(access_token: &str) -> Value {
    let payload = access_token.split('.').nth(1).expect("token payload");
    let bytes = URL_SAFE_NO_PAD.decode(payload).expect("encoded payload");
    serde_json::from_slice(&bytes).expect("claims")
}

/// Sends the local keys to the local stack only, never to a proxy or along a
/// redirect.
fn http_client() -> Client {
    Client::builder()
        .no_proxy()
        .redirect(Policy::none())
        .timeout(Duration::from_secs(30))
        .build()
        .expect("HTTP client")
}

pub fn text(value: &Value) -> String {
    value.as_str().expect("text value").to_owned()
}

fn variable(name: &str) -> String {
    std::env::var(name).unwrap_or_else(|_| panic!("set {name} from `supabase status`"))
}

/// Reads one public constant of the seed file, so the two never differ.
fn seed_value(name: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../seed/SeedData.ts");
    let source = std::fs::read_to_string(path).expect("seed data");
    let start = format!("export const {name} = \"");
    source
        .lines()
        .find_map(|line| line.strip_prefix(&start)?.strip_suffix("\";"))
        .expect("seed constant")
        .to_owned()
}

fn random_text() -> String {
    format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple())
}

fn query_value(address: &str, name: &str) -> String {
    let url = Url::parse(address).expect("redirect address");
    url.query_pairs()
        .find_map(|(key, value)| (key == name).then(|| value.into_owned()))
        .expect("redirect parameter")
}

impl LocalStack {
    /// Connects to the stack that the environment names.
    pub fn from_env() -> Self {
        Self::new(
            &variable("AVANDAR_PROOF_API_URL"),
            variable("AVANDAR_PROOF_ANON_KEY"),
            variable("AVANDAR_PROOF_SERVICE_ROLE_KEY"),
        )
    }

    pub fn new(api: &str, anon_key: String, service_role_key: String) -> Self {
        let api = Url::parse(api).expect("local API address");
        let is_local = match api.host() {
            Some(Host::Ipv4(ip)) => ip.is_loopback(),
            Some(Host::Ipv6(ip)) => ip.is_loopback(),
            Some(Host::Domain(name)) => name == "localhost",
            None => false,
        };
        assert!(is_local, "this proof only runs against this computer");
        Self {
            http: http_client(),
            api,
            anon_key,
            service_role_key,
            created: Mutex::new(Vec::new()),
        }
    }

    fn remove_later(&self, path: String) {
        self.created.lock().expect("created paths").push(path);
    }

    pub fn anon_key(&self) -> &str {
        &self.anon_key
    }

    pub fn service_role_key(&self) -> &str {
        &self.service_role_key
    }

    fn request(&self, method: Method, path: &str, bearer: &str) -> RequestBuilder {
        // The gateway wants the caller's own project key beside the bearer.
        let api_key = if bearer == self.service_role_key {
            &self.service_role_key
        } else {
            &self.anon_key
        };
        self.http
            .request(method, self.api.join(path).expect("local path"))
            .header("apikey", api_key)
            .bearer_auth(bearer)
    }

    async fn send(request: RequestBuilder) -> Reply {
        let response = request.send().await.expect("running local stack");
        let location = response
            .headers()
            .get("location")
            .map(|value| value.to_str().expect("text address").to_owned());
        Reply {
            status: response.status().as_u16(),
            location,
            body: response.json().await.unwrap_or(Value::Null),
        }
    }

    pub async fn get(&self, path: &str, bearer: &str) -> Reply {
        Self::send(self.request(Method::GET, path, bearer)).await
    }

    pub async fn post(&self, path: &str, bearer: &str, body: &Value) -> Reply {
        Self::send(self.request(Method::POST, path, bearer).json(body)).await
    }

    pub async fn upload(&self, path: &str, bearer: &str) -> Reply {
        let request = self
            .request(Method::POST, path, bearer)
            .header("content-type", "text/plain")
            .body("synthetic proof");
        let reply = Self::send(request).await;
        if reply.status == 200 {
            self.remove_later(path.to_owned());
        }
        reply
    }

    /// The one value of one column that a query must return.
    async fn single_id(&self, path: &str, column: &str) -> Uuid {
        let rows = self.get(path, &self.service_role_key).await;
        assert_eq!(rows.status, 200);
        text(&rows.body[0][column]).parse().expect("row ID")
    }

    /// Adds a dataset to a seed workspace, in the name of its owner.
    pub async fn create_dataset(&self, workspace_slug: &str) -> Dataset {
        let workspaces = format!("/rest/v1/workspaces?select=id,owner_id&slug=eq.{workspace_slug}");
        let workspace = self.single_id(&workspaces, "id").await;
        let owner = self.single_id(&workspaces, "owner_id").await;
        let profiles = format!(
            "/rest/v1/user_profiles?select=id&workspace_id=eq.{workspace}&user_id=eq.{owner}"
        );
        let profile = self.single_id(&profiles, "id").await;
        let id = Uuid::new_v4();
        self.remove_later(format!("/rest/v1/datasets?id=eq.{id}"));
        let created = self
            .post(
                "/rest/v1/datasets",
                &self.service_role_key,
                &json!({
                    "id": id,
                    "owner_id": owner,
                    "owner_profile_id": profile,
                    "workspace_id": workspace,
                    "name": "Desktop session proof",
                    "source_type": "csv_file",
                }),
            )
            .await;
        assert_eq!(created.status, 201);
        Dataset {
            owner,
            workspace,
            id,
        }
    }

    /// Registers this app as a public client with one exact return address.
    pub async fn register_client(&self) -> String {
        let registered = self
            .post(
                "/auth/v1/admin/oauth/clients",
                &self.service_role_key,
                &json!({
                    "client_name": "Desktop session proof",
                    "client_type": "public",
                    "token_endpoint_auth_method": "none",
                    "redirect_uris": [RETURN_ADDRESS],
                    "grant_types": ["authorization_code", "refresh_token"],
                }),
            )
            .await;
        assert!(
            matches!(registered.status, 200 | 201),
            "client registration answered {}. Is the OAuth server turned on?",
            registered.status
        );
        let client_id = text(&registered.body["client_id"]);
        self.remove_later(format!("/auth/v1/admin/oauth/clients/{client_id}"));
        assert_eq!(registered.body["client_type"], "public");
        assert!(registered.body.get("client_secret").is_none());
        client_id
    }

    async fn sign_in_browser(&self) -> BrowserSession {
        let session = self
            .post(
                "/auth/v1/token?grant_type=password",
                &self.anon_key,
                &json!({
                    "email": seed_value("TEST_USER_EMAIL"),
                    "password": seed_value("TEST_USER_PASSWORD"),
                }),
            )
            .await;
        assert_eq!(session.status, 200, "is the local stack seeded?");
        BrowserSession {
            person: text(&session.body["user"]["id"]).parse().expect("user ID"),
            access_token: text(&session.body["access_token"]),
            refresh_token: text(&session.body["refresh_token"]),
        }
    }

    async fn request_authorization(
        &self,
        client_id: &str,
        return_address: &str,
        verifier: &str,
        state: &str,
    ) -> Reply {
        let mut address = self.api.join("/auth/v1/oauth/authorize").expect("path");
        address
            .query_pairs_mut()
            .append_pair("response_type", "code")
            .append_pair("client_id", client_id)
            .append_pair("redirect_uri", return_address)
            .append_pair("code_challenge_method", "S256")
            .append_pair(
                "code_challenge",
                &URL_SAFE_NO_PAD.encode(Sha256::digest(verifier)),
            )
            .append_pair("scope", "email profile")
            .append_pair("state", state);
        Self::send(self.http.get(address).header("apikey", &self.anon_key)).await
    }

    /// Approves one request as the signed-in browser and returns its code.
    async fn approve(&self, requested: &Reply, browser: &BrowserSession, state: &str) -> String {
        let page = requested.location.as_deref().expect("approval page");
        let id = query_value(page, "authorization_id");
        let request = format!("/auth/v1/oauth/authorizations/{id}");
        // Opening the request ties it to this person.
        let details = self.get(&request, &browser.access_token).await;
        assert_eq!(details.status, 200);
        let approved = self
            .post(
                &format!("{request}/consent"),
                &browser.access_token,
                &json!({ "action": "approve" }),
            )
            .await;
        assert_eq!(approved.status, 200);
        let link = text(&approved.body["redirect_url"]);
        assert!(link.starts_with(&format!("{RETURN_ADDRESS}?")));
        assert_eq!(query_value(&link, "state"), state);
        query_value(&link, "code")
    }
}

/// Removes what the test created, the newest first, also after a failed
/// assertion. The server itself keeps a deleted client, which nobody can use
/// any more, and past sign-ins. A database reset removes those.
impl Drop for LocalStack {
    fn drop(&mut self) {
        let created = std::mem::take(
            self.created
                .get_mut()
                .unwrap_or_else(std::sync::PoisonError::into_inner),
        );
        if created.is_empty() {
            return;
        }
        let (api, key) = (self.api.clone(), self.service_role_key.clone());
        // The test's own runtime cannot run anything while it drops this.
        let left = std::thread::spawn(move || remove_all(&api, &key, created))
            .join()
            .unwrap_or_else(|_| vec!["everything".to_owned()]);
        if std::thread::panicking() {
            // A second panic would hide the first one.
            if !left.is_empty() {
                eprintln!("not removed from the local stack: {left:?}");
            }
        } else {
            assert!(left.is_empty(), "not removed: {left:?}");
        }
    }
}

/// Returns the paths that could not be removed.
#[tokio::main(flavor = "current_thread")]
async fn remove_all(api: &Url, service_role_key: &str, created: Vec<String>) -> Vec<String> {
    let http = http_client();
    let mut left = Vec::new();
    for path in created.into_iter().rev() {
        let removed = http
            .delete(api.join(&path).expect("local path"))
            .header("apikey", service_role_key)
            .bearer_auth(service_role_key)
            .send()
            .await;
        if !removed.is_ok_and(|reply| reply.status().is_success()) {
            left.push(path);
        }
    }
    left
}

impl<'a> SignIn<'a> {
    pub async fn start(stack: &'a LocalStack) -> Self {
        let client_id = stack.register_client().await;
        let browser = stack.sign_in_browser().await;
        let (verifier, state) = (random_text(), random_text());
        let requested = stack
            .request_authorization(&client_id, RETURN_ADDRESS, &verifier, &state)
            .await;
        assert_eq!(requested.status, 302);
        let code = stack.approve(&requested, &browser, &state).await;
        Self {
            server: auth_server(stack, &client_id, RETURN_ADDRESS),
            stack,
            client_id,
            browser,
            code,
            verifier,
        }
    }

    pub async fn exchange(&self) -> Result<NativeSession, SessionError> {
        self.server.exchange(&self.code, &self.verifier).await
    }

    /// The same app, claiming another return address.
    pub fn server_returning_to(&self, return_address: &str) -> AuthServer {
        auth_server(self.stack, &self.client_id, return_address)
    }

    pub async fn request_authorization(&self, return_address: &str) -> Reply {
        self.stack
            .request_authorization(&self.client_id, return_address, &self.verifier, "state")
            .await
    }
}

fn auth_server(stack: &LocalStack, client_id: &str, return_address: &str) -> AuthServer {
    let settings = NativeSettings::from_values(&BuildValues {
        supabase_api_url: Some(stack.api.as_str()),
        supabase_anon_key: Some(&stack.anon_key),
        app_url: Some("http://127.0.0.1:1"),
        oauth_client_id: Some(client_id),
    })
    .expect("complete local settings");
    AuthServer::new(&settings, return_address).expect("local client")
}
