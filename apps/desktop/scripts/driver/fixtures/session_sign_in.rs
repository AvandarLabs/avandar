// This module is embedded only in a staged WebDriver build. It approves the
// app's sign-in request as the seed user, in place of the browser page.
mod session_sign_in {
    use crate::session::{NativeSettings, Session, SessionState};
    use base64::Engine;
    use base64::engine::general_purpose::URL_SAFE_NO_PAD;
    use reqwest::redirect::Policy;
    use reqwest::{Client, Method, RequestBuilder};
    use serde_json::{Value, json};
    use sha2::{Digest, Sha256};
    use url::Url;
    use uuid::Uuid;

    // The release guard refuses a binary that contains this text.
    const FAILED: &str = "avandar-driver: sign-in stopped at ";

    /// The seed user, from the environment of one run. A build never has them.
    pub struct Credentials {
        pub email: String,
        pub password: String,
    }

    struct Browser<'a> {
        http: Client,
        settings: &'a NativeSettings,
    }

    /// Runs the whole sign-in against the build's own loopback server and
    /// gives the one-time code to the app's session. An error names the step
    /// and never a credential, a code or a token.
    pub async fn sign_in(
        session: &Session,
        settings: &NativeSettings,
        return_address: &str,
        credentials: &Credentials,
    ) -> Result<SessionState, String> {
        let browser = Browser::new(settings)?;
        let verifier = format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple());
        let bearer = browser.open_browser_session(credentials).await?;
        let request = browser.request_code(return_address, &verifier).await?;
        let code = browser.approve(&request, &bearer).await?;
        session
            .sign_in(&code, &verifier)
            .await
            .map_err(|error| format!("{FAILED}the exchange: {error}"))
    }

    fn stopped_at(step: &str) -> String {
        format!("{FAILED}{step}")
    }

    fn query_value(address: &str, name: &str) -> Option<String> {
        Url::parse(address)
            .ok()?
            .query_pairs()
            .find_map(|(key, value)| (key == name).then(|| value.into_owned()))
    }

    impl<'a> Browser<'a> {
        /// Reaches this computer only, never through a proxy or a redirect.
        fn new(settings: &'a NativeSettings) -> Result<Self, String> {
            let is_local = matches!(
                settings.supabase_api_url().host_str(),
                Some("127.0.0.1" | "localhost" | "[::1]")
            );
            if !is_local {
                return Err(stopped_at("a server outside this computer"));
            }
            let http = Client::builder()
                .no_proxy()
                .redirect(Policy::none())
                .build()
                .map_err(|_| stopped_at("the HTTP client"))?;
            Ok(Self { http, settings })
        }

        fn request(&self, method: Method, path: &str) -> Result<RequestBuilder, String> {
            let address = self
                .settings
                .supabase_api_url()
                .join(path)
                .map_err(|_| stopped_at("an address"))?;
            Ok(self
                .http
                .request(method, address)
                .header("apikey", self.settings.supabase_anon_key()))
        }

        async fn json(request: RequestBuilder, step: &str) -> Result<Value, String> {
            let reply = request.send().await.map_err(|_| stopped_at(step))?;
            if !reply.status().is_success() {
                return Err(stopped_at(step));
            }
            reply.json().await.map_err(|_| stopped_at(step))
        }

        async fn open_browser_session(&self, credentials: &Credentials) -> Result<String, String> {
            let step = "the browser session";
            let request = self
                .request(Method::POST, "/auth/v1/token?grant_type=password")?
                .json(&json!({
                    "email": credentials.email,
                    "password": credentials.password,
                }));
            Self::json(request, step).await?["access_token"]
                .as_str()
                .map(str::to_owned)
                .ok_or_else(|| stopped_at(step))
        }

        /// Returns the ID of the app's request for approval.
        async fn request_code(
            &self,
            return_address: &str,
            verifier: &str,
        ) -> Result<String, String> {
            let step = "the sign-in request";
            let mut address = self.settings.supabase_api_url().clone();
            address.set_path("/auth/v1/oauth/authorize");
            address
                .query_pairs_mut()
                .append_pair("response_type", "code")
                .append_pair("client_id", &self.settings.oauth_client_id().to_string())
                .append_pair("redirect_uri", return_address)
                .append_pair("code_challenge_method", "S256")
                .append_pair(
                    "code_challenge",
                    &URL_SAFE_NO_PAD.encode(Sha256::digest(verifier)),
                )
                .append_pair("scope", "email profile")
                .append_pair("state", &Uuid::new_v4().to_string());
            let reply = self
                .http
                .get(address)
                .header("apikey", self.settings.supabase_anon_key())
                .send()
                .await
                .map_err(|_| stopped_at(step))?;
            reply
                .headers()
                .get("location")
                .and_then(|page| page.to_str().ok())
                .and_then(|page| query_value(page, "authorization_id"))
                .ok_or_else(|| stopped_at(step))
        }

        /// Returns the one-time code. A server that remembers the person's
        /// consent sends it at once, without the approval step.
        async fn approve(&self, request: &str, bearer: &str) -> Result<String, String> {
            let step = "the approval";
            let path = format!("/auth/v1/oauth/authorizations/{request}");
            let details = self.request(Method::GET, &path)?.bearer_auth(bearer);
            let mut answer = Self::json(details, step).await?;
            if answer["redirect_url"].as_str().is_none() {
                let consent = self
                    .request(Method::POST, &format!("{path}/consent"))?
                    .bearer_auth(bearer)
                    .json(&json!({ "action": "approve" }));
                answer = Self::json(consent, step).await?;
            }
            answer["redirect_url"]
                .as_str()
                .and_then(|link| query_value(link, "code"))
                .ok_or_else(|| stopped_at(step))
        }
    }
}
