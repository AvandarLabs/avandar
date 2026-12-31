//! Why a session could not be opened, renewed or stored.

/// A session failure that is safe to log. It never carries a platform message,
/// an address or anything about the person.
///
/// Only [`Self::Rejected`] ends a session. Every other failure leaves the
/// stored identity valid.
#[derive(Clone, Copy, Debug, Eq, PartialEq, thiserror::Error)]
pub enum SessionError {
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
}
