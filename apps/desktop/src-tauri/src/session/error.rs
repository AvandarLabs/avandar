//! Why a session could not be opened, renewed or stored.

use crate::host::{HostError, HostErrorCode};

/// A session failure that is safe to log. It never carries a platform message,
/// an address or anything about the person.
///
/// Only [`Self::Rejected`] ends a session. Every other failure leaves the
/// stored identity valid.
#[derive(Clone, Copy, Debug, Eq, PartialEq, thiserror::Error)]
pub enum SessionError {
    /// No session service is running. The state of the session part says why.
    #[error("the session service is not running")]
    NotRunning,
    /// The build has no complete set of sign-in values.
    #[error("this build has no sign-in settings")]
    SessionNotConfigured,
    /// The credential store must be unlocked first.
    #[error("the credential store is locked")]
    StoreLocked,
    /// The credential store refused this app.
    #[error("the credential store refused access")]
    StoreDenied {
        /// Whether the system asks the person again on another attempt.
        can_ask_again: bool,
    },
    /// The credential store is missing, damaged or failing.
    #[error("the credential store is not available")]
    StoreUnavailable,
    /// The sign-in server refused the code or ended the session.
    #[error("the sign-in server refused the session")]
    Rejected,
    /// No connection to the sign-in server.
    #[error("the sign-in server cannot be reached")]
    Network,
    /// The sign-in server did not answer in time.
    #[error("the sign-in server did not answer in time")]
    Timeout,
    /// Something in between answered, such as a proxy or a network's own
    /// sign-in page.
    #[error("something other than the sign-in server answered")]
    Proxy,
    /// The sign-in server answered but could not complete the request now.
    #[error("the sign-in server could not complete the request")]
    Server,
    /// A person is signed in, so nobody can start a browser sign-in.
    #[error("a person is signed in already")]
    AlreadySignedIn,
    /// The system handed over something that is no return from the browser to
    /// this app.
    #[error("the link does not return to a sign-in of this app")]
    LinkRefused,
}

impl SessionError {
    /// Whether nobody knows who is signed in, because the credential store
    /// cannot be used.
    pub(super) const fn hides_the_person(self) -> bool {
        matches!(
            self,
            Self::StoreLocked | Self::StoreDenied { .. } | Self::StoreUnavailable
        )
    }

    /// What the window hears when this failure ends the session service, or when
    /// a sign-out or the start or cancel of a browser sign-in fails with it. A
    /// retry is offered only when it can work.
    pub(crate) const fn as_part_error(self) -> HostError {
        match self {
            Self::StoreLocked => HostError::simple(HostErrorCode::CredentialStoreLocked, true),
            Self::StoreDenied { can_ask_again } => {
                HostError::simple(HostErrorCode::CredentialAccessDenied, can_ask_again)
            }
            Self::StoreUnavailable => HostError::simple(HostErrorCode::StorageUnavailable, true),
            Self::SessionNotConfigured => {
                HostError::simple(HostErrorCode::SessionNotConfigured, false)
            }
            Self::NotRunning
            | Self::Rejected
            | Self::Network
            | Self::Timeout
            | Self::Proxy
            | Self::Server
            | Self::AlreadySignedIn
            | Self::LinkRefused => HostError::internal(),
        }
    }
}
