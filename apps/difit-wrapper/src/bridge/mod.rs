//! The two-way bridge between canonical `threads.json` and difit's live
//! comments.
//!
//! The bridge covers projection, adoption, the three-way reconcile, and the per-tick
//! driver that seeds new difit sessions and writes under the protocol lock.

pub mod adopt;
pub mod anchors;
pub mod apply;
pub mod base;
pub mod canonical;
pub mod difit_api;
pub mod difit_shape;
pub mod live;
pub mod placement;
pub mod projection;
pub mod reconcile;
mod reconcile_messages;
pub mod seed;
pub mod sync;
pub mod view;
pub mod write;
