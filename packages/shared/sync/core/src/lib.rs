#![forbid(unsafe_code)]

//! Catalog-driven local-first sync core.

pub mod catalog;
mod conflicts;
pub mod local_records;
pub mod ports;
pub mod pull;
pub mod send;
pub mod store;

pub use local_records::{LocalProfile, LocalRecord, LocalRecordError, LocalRecords, LocalScope};
pub use ports::{
    CompleteFileRef, DeliveryError, Files, Host, HostStatus, ImportHandle, LocalDataEngine,
    PortError, Profile, ProfileLocation, QueryHandle, Route, Session, SessionError, SessionState,
    SessionTransport, SignalControl, SignalKind, Signals, StubFiles, StubLocalDataEngine,
    StubProfile, StubSession, Transport, observe_signals,
};
pub use pull::{PullRequest, PullResponse, pull};
pub use send::{ApplyResponse, ApplyStatus, send_next};
pub use store::{
    Catalog, Change, ChangeEvent, ChangeKind, ColumnDefault, ColumnSpec, ColumnType,
    ColumnWritePolicy, Core, Filter, FilterOp, MissingReason, MissingRecord, Operation,
    OperationRecord, OperationState, OrderBy, Read, Receipt, RefusedDraft, Row, SortDirection,
    SyncError, TableScope, TableSpec,
};
