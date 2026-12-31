//! The way to the browser and back: opening the sign-in page, and the links with
//! which the system brings the person back to the app.

use std::collections::VecDeque;
use std::ffi::OsStr;
use std::io;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use tokio::sync::Notify;
use url::Url;

use super::login::LoginAttempt;
use super::{SessionError, Token, return_address};

/// Opens one address in the person's browser. The call can block, and an error
/// means that no browser opened.
pub type OpenBrowser = Arc<dyn Fn(&Url) -> io::Result<()> + Send + Sync>;

/// How many links wait at most until somebody can look at them.
const MOST_WAITING_LINKS: usize = 8;

/// The browser that the person has chosen in the system. Windows and macOS both
/// say whether they could hand the address to it.
pub(super) fn system_browser() -> OpenBrowser {
    Arc::new(|address| open::that_detached(address.as_str()))
}

/// Keeps the links that the system hands to the app until the session looks at
/// them. Every clone holds the same links.
///
/// A link that starts the app can arrive before anything else exists, so this
/// is made first. A link holds a one-time code. It stays in memory, and it goes
/// neither to a log nor to the window.
#[derive(Clone)]
pub struct ReturnLinks {
    shared: Arc<Shared>,
}

struct Shared {
    /// Missing in an app that has no single return address.
    return_address: Option<Url>,
    waiting: Mutex<VecDeque<ReturnLink>>,
    arrived: Notify,
}

impl ReturnLinks {
    /// Takes links to the return address of this build only.
    #[must_use]
    pub fn from_config(config: &tauri::Config) -> Self {
        Self::new(return_address(config).ok().as_deref())
    }

    /// Takes links to `return_address` only, and none without one.
    #[must_use]
    pub fn new(return_address: Option<&str>) -> Self {
        Self {
            shared: Arc::new(Shared {
                return_address: return_address.and_then(|address| Url::parse(address).ok()),
                waiting: Mutex::default(),
                arrived: Notify::new(),
            }),
        }
    }

    /// Keeps a link until the session looks at it. This never waits.
    ///
    /// # Errors
    /// Returns [`SessionError::LinkRefused`] for a link that has not exactly the
    /// form of a return to this app, and while too many others wait. A new link
    /// never pushes out an earlier one, because that may be the right one.
    pub fn accept_return(&self, url: &Url) -> Result<(), SessionError> {
        let link = self
            .shared
            .return_address
            .as_ref()
            .and_then(|address| ReturnLink::parse(address, url))
            .ok_or(SessionError::LinkRefused)?;
        {
            let mut waiting = self.waiting();
            if waiting.len() >= MOST_WAITING_LINKS {
                return Err(SessionError::LinkRefused);
            }
            waiting.push_back(link);
        }
        self.shared.arrived.notify_one();
        Ok(())
    }

    /// Takes the link with which Windows starts the app. It is the only argument
    /// after the name of the program.
    ///
    /// # Errors
    /// Returns [`SessionError::LinkRefused`] for any other arguments, and as
    /// [`Self::accept_return`] does.
    pub fn accept_arguments<T: AsRef<OsStr>>(
        &self,
        arguments: impl IntoIterator<Item = T>,
    ) -> Result<(), SessionError> {
        let mut arguments = arguments.into_iter().skip(1);
        let (Some(link), None) = (arguments.next(), arguments.next()) else {
            return Err(SessionError::LinkRefused);
        };
        let url = link
            .as_ref()
            .to_str()
            .and_then(|text| Url::parse(text).ok());
        self.accept_return(&url.ok_or(SessionError::LinkRefused)?)
    }

    /// Whether a link still waits for the session to look at it. Integration
    /// tests use this to wait for links.
    #[doc(hidden)]
    #[must_use]
    pub fn has_waiting_link(&self) -> bool {
        !self.waiting().is_empty()
    }

    /// Takes out the link that has waited longest.
    pub(super) fn take_first(&self) -> Option<ReturnLink> {
        self.waiting().pop_front()
    }

    pub(super) fn clear(&self) {
        self.waiting().clear();
    }

    /// Returns after a link has arrived, also when that was before this call.
    pub(super) async fn arrival(&self) {
        self.shared.arrived.notified().await;
    }

    fn waiting(&self) -> MutexGuard<'_, VecDeque<ReturnLink>> {
        self.shared
            .waiting
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}

/// A link in the exact form of a return to this app. Nobody knows yet whether an
/// attempt waits for it. It cannot be printed.
pub(super) struct ReturnLink {
    state: Token,
    /// Missing when the browser says that the sign-in was refused.
    code: Option<Token>,
}

impl ReturnLink {
    /// Reads a link that goes to `return_address` and carries either one code
    /// and one state, or a refusal and one state, and nothing else.
    fn parse(return_address: &Url, link: &Url) -> Option<Self> {
        let is_return = link.scheme() == return_address.scheme()
            && link.host_str() == return_address.host_str()
            && link.port().is_none()
            && link.username().is_empty()
            && link.password().is_none()
            && link.path() == return_address.path()
            && link.fragment().is_none();
        if !is_return {
            return None;
        }
        let (mut code, mut state, mut error, mut description) = (None, None, None, None);
        for (name, value) in link.query_pairs() {
            let field = match name.as_ref() {
                "code" => &mut code,
                "state" => &mut state,
                "error" => &mut error,
                "error_description" => &mut description,
                _ => return None,
            };
            if field.replace(value).is_some() {
                return None;
            }
        }
        let state = Token::new(state.filter(|state| !state.is_empty())?);
        match (code, error, description) {
            (Some(code), None, None) if !code.is_empty() => Some(Self {
                state,
                code: Some(Token::new(code)),
            }),
            (None, Some(_), _) => Some(Self { state, code: None }),
            _ => None,
        }
    }

    pub(super) fn answers(&self, attempt: &LoginAttempt) -> bool {
        attempt.has_state(&self.state)
    }

    /// The one-time code, or nothing after a refusal.
    pub(super) fn into_code(self) -> Option<Token> {
        self.code
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const RETURN: &str = "avandar-test://auth";

    fn links() -> ReturnLinks {
        ReturnLinks::new(Some(RETURN))
    }

    fn accepts(link: &str) -> bool {
        links()
            .accept_return(&Url::parse(link).expect("an address"))
            .is_ok()
    }

    #[test]
    fn only_the_exact_form_of_a_return_is_a_link() {
        for link in [
            "avandar-test://auth?code=c&state=s",
            "avandar-test://auth?state=s&code=c",
            "avandar-test://auth?error=access_denied&error_description=No&state=s",
            "avandar-test://auth?error=access_denied&state=s",
        ] {
            assert!(accepts(link), "{link}");
        }
        for link in [
            "avandar://auth?code=c&state=s",
            "https://auth/?code=c&state=s",
            "avandar-test:auth?code=c&state=s",
            "avandar-test://other?code=c&state=s",
            "avandar-test://auth.other?code=c&state=s",
            "avandar-test://auth:80?code=c&state=s",
            "avandar-test://user@auth?code=c&state=s",
            "avandar-test://:secret@auth?code=c&state=s",
            "avandar-test://auth/?code=c&state=s",
            "avandar-test://auth/more?code=c&state=s",
            "avandar-test://auth?code=c&state=s#",
            "avandar-test://auth?code=c&state=s#part",
            "avandar-test://auth",
            "avandar-test://auth?code=c",
            "avandar-test://auth?state=s",
            "avandar-test://auth?code=&state=s",
            "avandar-test://auth?code=c&state=",
            "avandar-test://auth?code=c&code=d&state=s",
            "avandar-test://auth?code=c&state=s&state=s",
            "avandar-test://auth?code=c&state=s&next=x",
            "avandar-test://auth?code=c&state=s&error=e",
            "avandar-test://auth?code=c&state=s&error_description=e",
            "avandar-test://auth?error=e",
            "avandar-test://auth?error_description=e&state=s",
        ] {
            assert!(!accepts(link), "{link}");
        }
    }

    #[test]
    fn an_app_without_one_return_address_takes_no_link() {
        let link = Url::parse("avandar-test://auth?code=c&state=s").expect("a link");
        assert_eq!(
            ReturnLinks::new(None).accept_return(&link),
            Err(SessionError::LinkRefused)
        );
    }

    #[test]
    fn a_new_link_never_pushes_out_an_earlier_one() {
        let links = links();
        let link =
            |code: usize| Url::parse(&format!("{RETURN}?code={code}&state=s")).expect("a link");
        for code in 1..=MOST_WAITING_LINKS {
            assert_eq!(links.accept_return(&link(code)), Ok(()));
        }
        assert_eq!(
            links.accept_return(&link(9)),
            Err(SessionError::LinkRefused)
        );
        let codes: Vec<_> = std::iter::from_fn(|| links.take_first())
            .filter_map(ReturnLink::into_code)
            .map(|code| code.expose().to_owned())
            .collect();
        assert_eq!(codes, ["1", "2", "3", "4", "5", "6", "7", "8"]);
    }

    #[test]
    fn only_a_single_argument_after_the_program_can_be_a_link() {
        let link = "avandar-test://auth?code=c&state=s";
        assert_eq!(links().accept_arguments(["avandar", link]), Ok(()));
        for arguments in [
            [].as_slice(),
            &["avandar"],
            &[link],
            &["avandar", "file.csv"],
            &["avandar", link, "--more"],
            &["avandar", "--more", link],
        ] {
            assert_eq!(
                links().accept_arguments(arguments),
                Err(SessionError::LinkRefused),
                "{arguments:?}"
            );
        }
    }
}
