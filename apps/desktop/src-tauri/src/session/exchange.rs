//! The sign-in server: the address of its sign-in page, and the requests to its
//! token and sign-out endpoints.

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use reqwest::header::{ACCEPT, CONTENT_TYPE};
use reqwest::redirect::Policy;
use reqwest::{Client, Response, StatusCode};
use serde::Deserialize;
use serde_json::Value;
use url::{Url, form_urlencoded};
use uuid::Uuid;

use super::{Identity, NativeSession, NativeSettings, SessionError, StoredSession, Token};

const REQUEST_TIMEOUT: Duration = Duration::from_secs(20);
const MAX_REPLY_BYTES: usize = 64 * 1024;
const MAX_NAME_CHARS: usize = 200;

/// Codes by which the token endpoint says that this code or this session is
/// over. Any other code says nothing about the person's session. One example is
/// `invalid_credentials`, its answer to a client ID that is not registered.
const FINAL_REFUSALS: [&str; 8] = [
    // The session belongs to another registered client, such as the one of an
    // earlier build. This client can never renew it.
    "invalid_client",
    // The code, its verifier or the return address is wrong, used or too old.
    "invalid_grant",
    "refresh_token_already_used",
    "refresh_token_not_found",
    "session_expired",
    "session_not_found",
    "user_banned",
    // The refresh token was not issued by this server.
    "validation_failed",
];

/// Ends a code, because the person was banned before the code was used. On a
/// renewal it does not say that the session is over.
const CODE_REFUSAL: &str = "access_denied";

/// The project's sign-in server, as this app's registered public client.
pub struct AuthServer {
    http: Client,
    token_url: Url,
    anon_key: String,
    client_id: String,
    return_address: String,
    project: Uuid,
}

#[derive(Deserialize)]
struct TokenReply {
    access_token: String,
    refresh_token: String,
    expires_in: u64,
}

#[derive(Deserialize)]
struct Refusal {
    error: Option<String>,
    error_code: Option<String>,
}

#[derive(Deserialize)]
struct Claims {
    sub: Uuid,
    #[serde(default)]
    email: String,
    #[serde(default)]
    user_metadata: Value,
}

impl AuthServer {
    /// Prepares requests for this build's project. Nothing is sent yet.
    ///
    /// # Errors
    /// Returns [`SessionError::Network`] when the system offers no usable
    /// secure connection.
    pub fn new(settings: &NativeSettings, return_address: &str) -> Result<Self, SessionError> {
        Self::with_timeout(settings, return_address, REQUEST_TIMEOUT)
    }

    /// Like [`Self::new`], with another limit for one whole request.
    ///
    /// # Errors
    /// Returns [`SessionError::Network`] when the system offers no usable
    /// secure connection.
    pub fn with_timeout(
        settings: &NativeSettings,
        return_address: &str,
        timeout: Duration,
    ) -> Result<Self, SessionError> {
        let mut http = Client::builder()
            .timeout(timeout)
            // A redirect would carry the code or token to another address.
            .redirect(Policy::none())
            // A connection kept across sleep is dead when the computer wakes.
            .pool_max_idle_per_host(0);
        if settings.supabase_api_url().scheme() == "http" {
            // A proxy could read the code and tokens of an unencrypted request.
            http = http.no_proxy();
        }
        let http = http.build().map_err(|_| SessionError::Network)?;
        let mut token_url = settings.supabase_api_url().clone();
        token_url.set_path("/auth/v1/oauth/token");
        Ok(Self {
            http,
            token_url,
            anon_key: settings.supabase_anon_key().to_owned(),
            client_id: settings.oauth_client_id().to_string(),
            return_address: return_address.to_owned(),
            project: settings.project(),
        })
    }

    /// The address at which the person signs in, for the browser. The browser
    /// then returns to this app with a one-time code and `state`. Only the
    /// verifier behind `challenge` makes the code worth anything.
    #[must_use]
    pub fn authorize_address(&self, challenge: &str, state: &str) -> Url {
        let mut address = self.token_url.clone();
        address.set_path("/auth/v1/oauth/authorize");
        address
            .query_pairs_mut()
            .append_pair("response_type", "code")
            .append_pair("client_id", &self.client_id)
            .append_pair("redirect_uri", &self.return_address)
            .append_pair("code_challenge_method", "S256")
            .append_pair("code_challenge", challenge)
            .append_pair("scope", "email profile")
            .append_pair("state", state);
        address
    }

    /// Trades a one-time code and its PKCE verifier for the app's own session.
    ///
    /// # Errors
    /// Returns [`SessionError::Rejected`] when the server refuses the code, the
    /// verifier or the return address, and a connection failure otherwise.
    pub async fn exchange(
        &self,
        code: &str,
        verifier: &str,
    ) -> Result<NativeSession, SessionError> {
        let grant = [
            ("grant_type", "authorization_code"),
            ("code", code),
            ("code_verifier", verifier),
            ("redirect_uri", &self.return_address),
        ];
        self.request(&grant, |code| {
            code == CODE_REFUSAL || is_final_refusal(code)
        })
        .await
    }

    /// Trades a refresh token for a renewed session with a new refresh token.
    ///
    /// # Errors
    /// Returns [`SessionError::Rejected`] when the server has ended the
    /// session, and a connection failure otherwise.
    pub async fn renew(&self, refresh_token: &Token) -> Result<NativeSession, SessionError> {
        let grant = [
            ("grant_type", "refresh_token"),
            ("refresh_token", refresh_token.expose()),
        ];
        self.request(&grant, is_final_refusal).await
    }

    /// Ends this app's session on the server. The person's other sessions, such
    /// as the browser's, stay signed in.
    ///
    /// # Errors
    /// Returns why the server did not confirm the end of the session.
    pub async fn sign_out(&self, access_token: &Token) -> Result<(), SessionError> {
        let mut address = self.token_url.clone();
        address.set_path("/auth/v1/logout");
        address.set_query(Some("scope=local"));
        let response = self
            .http
            .post(address)
            .header("apikey", &self.anon_key)
            .bearer_auth(access_token.expose())
            .send()
            .await
            .map_err(|error| session_error_from_reqwest(&error))?;
        let status = response.status();
        if status.is_success() {
            return Ok(());
        }
        Err(session_error_from_refusal(
            status,
            &read_reply(response).await?,
            is_final_refusal,
        ))
    }

    /// Identifies the project whose sessions this server issues.
    pub(super) const fn project(&self) -> Uuid {
        self.project
    }

    /// Sends a grant to the token endpoint. `is_final` tells which refusals end
    /// what the grant stands for.
    async fn request(
        &self,
        grant: &[(&str, &str)],
        is_final: fn(&str) -> bool,
    ) -> Result<NativeSession, SessionError> {
        let body = form_urlencoded::Serializer::new(String::new())
            .append_pair("client_id", &self.client_id)
            .extend_pairs(grant)
            .finish();
        let response = self
            .http
            .post(self.token_url.clone())
            .header("apikey", &self.anon_key)
            .header(ACCEPT, "application/json")
            .header(CONTENT_TYPE, "application/x-www-form-urlencoded")
            .body(body)
            .send()
            .await
            .map_err(|error| session_error_from_reqwest(&error))?;
        let status = response.status();
        let reply = read_reply(response).await?;
        if status.is_success() {
            session_from_reply(self.project, &reply).ok_or(SessionError::Proxy)
        } else {
            Err(session_error_from_refusal(status, &reply, is_final))
        }
    }
}

fn session_error_from_reqwest(error: &reqwest::Error) -> SessionError {
    if error.is_timeout() {
        SessionError::Timeout
    } else {
        SessionError::Network
    }
}

/// The server's replies are small. A longer one comes from something else.
async fn read_reply(mut response: Response) -> Result<Vec<u8>, SessionError> {
    let mut reply = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|error| session_error_from_reqwest(&error))?
    {
        if reply.len() + chunk.len() > MAX_REPLY_BYTES {
            return Err(SessionError::Proxy);
        }
        reply.extend_from_slice(&chunk);
    }
    Ok(reply)
}

fn is_final_refusal(code: &str) -> bool {
    FINAL_REFUSALS.contains(&code)
}

fn session_error_from_refusal(
    status: StatusCode,
    reply: &[u8],
    is_final: fn(&str) -> bool,
) -> SessionError {
    let code = serde_json::from_slice::<Refusal>(reply)
        .ok()
        .and_then(|refusal| refusal.error.or(refusal.error_code));
    match (status, code.as_deref()) {
        (StatusCode::BAD_REQUEST | StatusCode::UNAUTHORIZED, Some(code)) if is_final(code) => {
            SessionError::Rejected
        }
        (_, Some(_)) => SessionError::Server,
        (status, None) if status.is_server_error() => SessionError::Server,
        (_, None) => SessionError::Proxy,
    }
}

/// Returns nothing when a success reply does not hold a session, as with a
/// network's own sign-in page.
fn session_from_reply(project: Uuid, reply: &[u8]) -> Option<NativeSession> {
    let reply: TokenReply = serde_json::from_slice(reply).ok()?;
    if reply.refresh_token.is_empty() {
        return None;
    }
    let claims = claims_from_token(&reply.access_token)?;
    let now = SystemTime::now();
    let last_check = now.duration_since(UNIX_EPOCH).ok()?.as_millis();
    Some(NativeSession {
        access_token: Token::new(reply.access_token),
        expires_at: now.checked_add(Duration::from_secs(reply.expires_in))?,
        stored: StoredSession {
            refresh_token: Token::new(reply.refresh_token),
            identity: Identity {
                project,
                person: claims.sub,
                name: name_from_claims(&claims),
                last_check: u64::try_from(last_check).ok()?,
            },
        },
    })
}

/// Reads who the token belongs to. The token came straight from the server
/// over a checked connection, so its signature needs no second check here.
fn claims_from_token(access_token: &str) -> Option<Claims> {
    let payload = access_token.split('.').nth(1)?;
    serde_json::from_slice(&URL_SAFE_NO_PAD.decode(payload).ok()?).ok()
}

/// People can edit their own metadata, so its type and length are not trusted.
fn name_from_claims(claims: &Claims) -> String {
    ["full_name", "name"]
        .into_iter()
        .filter_map(|key| claims.user_metadata.get(key)?.as_str())
        .chain([claims.email.as_str()])
        .map(str::trim)
        .find(|name| !name.is_empty())
        .unwrap_or_default()
        .chars()
        .take(MAX_NAME_CHARS)
        .collect()
}
