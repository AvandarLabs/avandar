//! Requests and replies of pull contract 1, and how a request is encoded.

use std::collections::{BTreeMap, BTreeSet};
use std::io;

use serde::{Deserialize, Serialize};
use serde_json::ser::Formatter;
use uuid::Uuid;

use crate::catalog::TableScope;
use crate::store::{Row, SyncError};

/// Wire request comparing local rows with those the person may read now.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PullRequest {
    /// Wire contract version.
    pub contract: u32,
    /// Server that supplied the held rows, or `None` when nothing is held.
    pub server_id: Option<Uuid>,
    /// Compared workspace, or `None` for account data.
    pub workspace_id: Option<Uuid>,
    /// Compared relations by name.
    pub groups: BTreeMap<String, PullRelation>,
    /// Versions of individually listed rows by relation and key.
    pub keys: BTreeMap<String, BTreeMap<String, String>>,
}

/// Projection, scope and group digests of one compared relation.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PullRelation {
    /// Requested columns, including the key.
    pub columns: Vec<String>,
    /// Key of a view, which has no primary key for the server to look up.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key_columns: Option<Vec<String>>,
    /// Rule that ties each row to the workspace or the account.
    pub scope: PullScope,
    /// Lowercase hexadecimal digest of each held group.
    pub digests: BTreeMap<String, String>,
}

/// Wire form of a table's scope.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum PullScope {
    /// Every row the person may read.
    Account,
    /// Rows whose own column names the workspace.
    #[serde(untagged)]
    Column {
        /// Workspace column on the row or its parent.
        column: String,
        /// Foreign-key columns leading to the parent that has the column.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        through: Option<Vec<String>>,
    },
}

impl From<&TableScope> for PullScope {
    fn from(scope: &TableScope) -> Self {
        match scope {
            TableScope::Account { .. } => Self::Account,
            TableScope::Workspace { column } => Self::Column {
                column: column.clone(),
                through: None,
            },
            TableScope::Through { through, column } => Self::Column {
                column: column.clone(),
                through: Some(through.clone()),
            },
        }
    }
}

/// Reply of the remote pull route.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum PullResponse {
    /// The server compared the request.
    Page(PullPage),
    /// The server did not compare the request.
    Rejected(PullRejection),
}

/// Reason why the server did not compare a request.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "snake_case")]
pub enum PullRejection {
    /// The server no longer accepts this contract version.
    UpdateRequired,
    /// A size limit was passed.
    Error {
        /// Limit that was passed.
        reason: PullLimit,
    },
}

/// Size limit of the remote pull route.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PullLimit {
    /// The request is larger than the server accepts.
    RequestTooLarge,
    /// One row alone is larger than a reply may be.
    ResponseTooLarge,
}

/// One page of differences between the server and the computer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PullPage {
    /// Server that answered.
    pub server_id: Uuid,
    /// New and changed rows by relation.
    pub changes: BTreeMap<String, Vec<PullChange>>,
    /// Listed keys that the person can no longer read, by relation.
    pub gone: BTreeMap<String, Vec<String>>,
    /// Groups that still differ, by relation.
    pub more: BTreeMap<String, BTreeSet<u8>>,
    /// Whether the computer now holds everything the person may read.
    pub complete: bool,
}

/// New or changed row with its opaque server version.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PullChange {
    /// Key text built by the server.
    pub key: String,
    /// Version to repeat in later comparisons.
    pub version: String,
    /// Requested columns.
    pub row: Row,
}

impl PullResponse {
    /// Decodes a reply without echoing its content into an error.
    ///
    /// # Errors
    ///
    /// Returns [`SyncError::InvalidResponse`] if the bytes are not a contract 1 reply.
    pub fn parse(bytes: &[u8]) -> Result<Self, SyncError> {
        serde_json::from_slice(bytes).map_err(|err| SyncError::InvalidResponse {
            detail: format!(
                "malformed pull response ({:?} at line {}, column {})",
                err.classify(),
                err.line(),
                err.column(),
            ),
        })
    }
}

/// Encodes a request exactly as Postgres prints a `jsonb` value, which is the
/// text that the server's size limit counts.
pub(super) fn encode_as_jsonb(request: &PullRequest) -> Result<Vec<u8>, SyncError> {
    let mut bytes = Vec::new();
    request.serialize(&mut serde_json::Serializer::with_formatter(
        &mut bytes,
        JsonbSpacing,
    ))?;
    Ok(bytes)
}

/// Writes a space after each colon and after each comma between values.
struct JsonbSpacing;

impl Formatter for JsonbSpacing {
    fn begin_array_value<W: ?Sized + io::Write>(
        &mut self,
        writer: &mut W,
        first: bool,
    ) -> io::Result<()> {
        if first {
            return Ok(());
        }
        writer.write_all(b", ")
    }

    fn begin_object_key<W: ?Sized + io::Write>(
        &mut self,
        writer: &mut W,
        first: bool,
    ) -> io::Result<()> {
        self.begin_array_value(writer, first)
    }

    fn begin_object_value<W: ?Sized + io::Write>(&mut self, writer: &mut W) -> io::Result<()> {
        writer.write_all(b": ")
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn request_spacing_matches_jsonb_text() {
        let request = PullRequest {
            contract: 1,
            server_id: None,
            workspace_id: None,
            groups: BTreeMap::from([(
                "labels".to_owned(),
                PullRelation {
                    columns: vec!["id".to_owned(), "text".to_owned()],
                    key_columns: None,
                    scope: PullScope::Account,
                    digests: BTreeMap::new(),
                },
            )]),
            keys: BTreeMap::from([(
                "labels".to_owned(),
                BTreeMap::from([("a:b,c \"é".to_owned(), "1".to_owned())]),
            )]),
        };
        let bytes = encode_as_jsonb(&request).expect("encode");
        assert_eq!(
            String::from_utf8(bytes).expect("UTF-8"),
            r#"{"contract": 1, "serverId": null, "workspaceId": null, "groups": {"labels": {"columns": ["id", "text"], "scope": "account", "digests": {}}}, "keys": {"labels": {"a:b,c \"é": "1"}}}"#
        );
    }

    #[test]
    fn rejections_and_pages_decode_to_separate_variants() {
        let rejection = json!({"status": "error", "reason": "response_too_large"});
        assert_eq!(
            PullResponse::parse(rejection.to_string().as_bytes()).expect("rejection"),
            PullResponse::Rejected(PullRejection::Error {
                reason: PullLimit::ResponseTooLarge
            })
        );
        PullResponse::parse(br#"{"status":"error","reason":"unheard_of"}"#)
            .expect_err("unknown rejections are not guessed");
    }
}
