//! A sign-in server on this computer.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use avandar_desktop::session::config::BuildValues;
use avandar_desktop::session::{Identity, NativeSettings, StoredSession, Token};
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use serde_json::json;
use url::form_urlencoded;
use uuid::Uuid;
use wiremock::matchers::any;
use wiremock::{Mock, MockServer, Request, Respond, ResponseTemplate};

use super::{CODE, Gate, PERSON, PERSON_NAME, Paused, lock, pass, pause, until};

/// Number of the newest refresh token, who it belongs to, and what was asked.
struct Issued {
    newest: u32,
    person: Uuid,
    reply: Option<ResponseTemplate>,
    /// Refresh tokens of all renewal requests, oldest first.
    renewals: Vec<String>,
    /// Query and bearer of all sign-out requests.
    logouts: Vec<(String, String)>,
    /// Answers sign-out requests without ending the session.
    logout_reply: Option<ResponseTemplate>,
    /// Number of the first token of the newest session.
    first: u32,
    /// A sign-out ends the newest session with all its refresh tokens.
    has_ended: bool,
    /// Seconds for which a new access token works.
    token_lifetime: u64,
}

struct Rules {
    issued: Mutex<Issued>,
    gate: Mutex<Option<Gate>>,
}

fn refresh_token(number: u32) -> String {
    format!("MARKER-refresh-{number}")
}

fn access_token(person: Uuid, number: u32) -> String {
    let claims = json!({ "sub": person, "user_metadata": { "full_name": PERSON_NAME } });
    format!(
        "MARKER.{}.access-{number}",
        URL_SAFE_NO_PAD.encode(claims.to_string())
    )
}

impl Rules {
    fn issue(issued: &mut Issued) -> ResponseTemplate {
        issued.newest += 1;
        Self::send_newest(issued)
    }

    fn start_session(issued: &mut Issued) -> ResponseTemplate {
        issued.first = issued.newest + 1;
        issued.has_ended = false;
        Self::issue(issued)
    }

    fn end_session(issued: &mut Issued, query: String, bearer: String) -> ResponseTemplate {
        if let Some(reply) = issued.logout_reply.clone() {
            return reply;
        }
        issued.has_ended |= (issued.first..=issued.newest)
            .any(|number| bearer == format!("Bearer {}", access_token(issued.person, number)));
        issued.logouts.push((query, bearer));
        ResponseTemplate::new(204)
    }

    fn send_newest(issued: &Issued) -> ResponseTemplate {
        ResponseTemplate::new(200).set_body_json(json!({
            "access_token": access_token(issued.person, issued.newest),
            "expires_in": issued.token_lifetime,
            "refresh_token": refresh_token(issued.newest),
        }))
    }

    /// Replaces the newest refresh token. For its direct predecessor it sends
    /// the newest one again, as the real server does.
    fn renew(issued: &mut Issued, token: &str) -> ResponseTemplate {
        issued.renewals.push(token.to_owned());
        if let Some(reply) = issued.reply.clone() {
            return reply;
        }
        if issued.has_ended {
            refused()
        } else if token == refresh_token(issued.newest) {
            Self::issue(issued)
        } else if token == refresh_token(issued.newest.saturating_sub(1)) {
            Self::send_newest(issued)
        } else {
            refused()
        }
    }
}

/// The server's answer to a session that it ended.
pub fn refused() -> ResponseTemplate {
    ResponseTemplate::new(400).set_body_json(json!({ "error": "invalid_grant" }))
}

struct Endpoint(Arc<Rules>);

impl Respond for Endpoint {
    fn respond(&self, request: &Request) -> ResponseTemplate {
        pass(&self.0.gate);
        let mut issued = lock(&self.0.issued);
        let bearer = request
            .headers
            .get("authorization")
            .map(|value| value.to_str().expect("bearer").to_owned());
        match request.url.path() {
            "/auth/v1/logout" => {
                let query = request.url.query().unwrap_or_default().to_owned();
                return Rules::end_session(&mut issued, query, bearer.expect("bearer"));
            }
            "/auth/v1/oauth/token" => {}
            _ => return ResponseTemplate::new(404),
        }
        let form: HashMap<_, _> = form_urlencoded::parse(&request.body).into_owned().collect();
        match form.get("grant_type").map(String::as_str) {
            Some("refresh_token") => Rules::renew(&mut issued, &form["refresh_token"]),
            Some("authorization_code") if form["code"] == CODE => Rules::start_session(&mut issued),
            _ => refused(),
        }
    }
}

pub struct SignInServer {
    mock: Option<MockServer>,
    address: String,
    rules: Arc<Rules>,
}

impl SignInServer {
    pub async fn start() -> Self {
        let rules = Arc::new(Rules {
            issued: Mutex::new(Issued {
                newest: 1,
                person: PERSON,
                reply: None,
                renewals: Vec::new(),
                logouts: Vec::new(),
                logout_reply: None,
                first: 1,
                has_ended: false,
                token_lifetime: 3600,
            }),
            gate: Mutex::new(None),
        });
        // A plain `start` would hand out a pooled server that never closes.
        let mock = MockServer::builder().start().await;
        Mock::given(any())
            .respond_with(Endpoint(Arc::clone(&rules)))
            .mount(&mock)
            .await;
        Self {
            address: mock.uri(),
            mock: Some(mock),
            rules,
        }
    }

    /// Closes the server, as when the connection is lost.
    pub async fn disconnect(&mut self) {
        let address = self.address.replace("http://", "");
        self.mock = None;
        until("the server closes", || {
            std::net::TcpStream::connect(&address).is_err()
        })
        .await;
    }

    /// Answers every later renewal with `reply`, or by the rules again.
    pub fn answer_renewals(&self, reply: Option<ResponseTemplate>) {
        lock(&self.rules.issued).reply = reply;
    }

    /// Answers every later sign-out with `reply`, or ends the session again.
    pub fn answer_logouts(&self, reply: Option<ResponseTemplate>) {
        lock(&self.rules.issued).logout_reply = reply;
    }

    pub fn issue_to(&self, person: Uuid) {
        lock(&self.rules.issued).person = person;
    }

    pub fn pause_next_request(&self) -> Paused {
        pause(&self.rules.gate)
    }

    pub fn renewals(&self) -> Vec<String> {
        lock(&self.rules.issued).renewals.clone()
    }

    pub fn logouts(&self) -> Vec<(String, String)> {
        lock(&self.rules.issued).logouts.clone()
    }

    pub fn newest_refresh_token(&self) -> String {
        refresh_token(lock(&self.rules.issued).newest)
    }

    pub fn newest_access_token(&self) -> String {
        let issued = lock(&self.rules.issued);
        access_token(issued.person, issued.newest)
    }

    pub fn set_token_lifetime(&self, seconds: u64) {
        lock(&self.rules.issued).token_lifetime = seconds;
    }

    pub fn settings(&self) -> NativeSettings {
        NativeSettings::from_values(&BuildValues {
            supabase_api_url: Some(&self.address),
            supabase_anon_key: Some("public-key"),
            app_url: Some("http://127.0.0.1:1"),
            oauth_client_id: Some("11111111-1111-4111-8111-111111111111"),
        })
        .expect("local settings")
    }

    pub fn project(&self) -> Uuid {
        self.settings().project()
    }

    /// The session that an earlier sign-in left in the credential store.
    pub fn earlier_session(&self) -> StoredSession {
        StoredSession {
            refresh_token: Token::new(refresh_token(1)),
            identity: Identity {
                project: self.project(),
                person: PERSON,
                name: PERSON_NAME.to_owned(),
                last_check: 1_800_000_000_000,
            },
        }
    }
}
