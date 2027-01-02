//! What a saved edit tells the server about the state that the person saw, and what
//! stays of its text if the server refuses it.
//!
//! The server compares it with its own rows. So it must name what the server will
//! have when the edit arrives, apart from changes that the person has not seen.

mod corrections;
mod digest;
mod drafts;

pub(crate) use corrections::{
    Corrections, NamedValue, Readers, correct_later_edits, hand_on_values, store_request,
    withdraw_values,
};
pub(crate) use digest::{ChildDigest, digest_children};
pub use drafts::{MissingReason, MissingRecord, RefusedDraft};
pub(crate) use drafts::{keep_deleted_records, load_accepted_records};
