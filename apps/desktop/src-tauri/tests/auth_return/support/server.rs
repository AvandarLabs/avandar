//! The sign-in server, which hands out one session for each code.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use avandar_desktop::session::NativeSettings;
use avandar_desktop::session::config::BuildValues;
use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use serde_json::json;
use url::form_urlencoded;
use wiremock::matchers::any;
use wiremock::{Mock, MockServer, Request, Respond, ResponseTemplate};

use super::{Gate, PERSON, Paused, lock, pass, pause, until};

#[derive(Default)]
struct Requests {
    /// The forms of all codes that the app traded in, oldest first.
    exchanges: Mutex<Vec<HashMap<String, String>>>,
    sign_outs: Mutex<usize>,
    /// Answers an exchange in the place of a new session.
    refusal: Mutex<Option<ResponseTemplate>>,
    gate: Mutex<Option<Gate>>,
}

struct Endpoint(Arc<Requests>);

impl Respond for Endpoint {
    fn respond(&self, request: &Request) -> ResponseTemplate {
        if request.url.path() == "/auth/v1/logout" {
            *lock(&self.0.sign_outs) += 1;
            return ResponseTemplate::new(204);
        }
        let form: HashMap<_, _> = form_urlencoded::parse(&request.body).into_owned().collect();
        if form["grant_type"] != "authorization_code" {
            // The app then stays offline with the session that it has.
            return ResponseTemplate::new(503);
        }
        lock(&self.0.exchanges).push(form);
        pass(&self.0.gate);
        lock(&self.0.refusal).clone().unwrap_or_else(|| {
            let claims = URL_SAFE_NO_PAD.encode(json!({ "sub": PERSON }).to_string());
            ResponseTemplate::new(200).set_body_json(json!({
                "access_token": format!("header.{claims}.signature"),
                "expires_in": 3600,
                "refresh_token": "refresh-of-the-browser-sign-in",
            }))
        })
    }
}

pub struct SignInServer {
    mock: Option<MockServer>,
    address: String,
    requests: Arc<Requests>,
}

impl SignInServer {
    pub async fn start() -> Self {
        let requests = Arc::new(Requests::default());
        // A plain `start` would hand out a pooled server that never closes.
        let mock = MockServer::builder().start().await;
        Mock::given(any())
            .respond_with(Endpoint(Arc::clone(&requests)))
            .mount(&mock)
            .await;
        Self {
            address: mock.uri(),
            mock: Some(mock),
            requests,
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

    pub fn exchanges(&self) -> Vec<HashMap<String, String>> {
        lock(&self.requests.exchanges).clone()
    }

    pub fn sign_outs(&self) -> usize {
        *lock(&self.requests.sign_outs)
    }

    /// Brings no session for any later code. With the status 400 the server
    /// refuses the code, and with a later one it fails itself.
    pub fn refuse_codes(&self, http_status: u16) {
        let refusal = json!({ "error": "invalid_grant" });
        let refusal = ResponseTemplate::new(http_status).set_body_json(refusal);
        *lock(&self.requests.refusal) = Some(refusal);
    }

    /// Stops the answer to the next code. The server has issued a session then.
    pub fn pause_next_exchange(&self) -> Paused {
        pause(&self.requests.gate)
    }

    pub(super) fn settings(&self) -> NativeSettings {
        NativeSettings::from_values(&BuildValues {
            supabase_api_url: Some(&self.address),
            supabase_anon_key: Some("public-key"),
            app_url: Some("http://127.0.0.1:1"),
            oauth_client_id: Some("11111111-1111-4111-8111-111111111111"),
        })
        .expect("local settings")
    }
}
