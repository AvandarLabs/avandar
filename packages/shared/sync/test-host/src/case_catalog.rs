//! Catalog for the case-comment test host.

use serde_json::json;
use sync_core::{
    Catalog, ColumnDefault, ColumnSpec, ColumnType, ColumnWritePolicy, TableScope, TableSpec,
};
use uuid::Uuid;

fn col(name: &str, column_type: ColumnType, nullable: bool) -> ColumnSpec {
    ColumnSpec {
        enum_values: None,
        name: name.to_owned(),
        column_type,
        nullable,
        write_policy: ColumnWritePolicy::ReadOnly,
        default_value: None,
    }
}

fn writable_col(
    name: &str,
    column_type: ColumnType,
    nullable: bool,
    write_policy: ColumnWritePolicy,
    default_value: Option<ColumnDefault>,
) -> ColumnSpec {
    ColumnSpec {
        enum_values: None,
        name: name.to_owned(),
        column_type,
        nullable,
        write_policy,
        default_value,
    }
}

fn individuals_table_spec() -> TableSpec {
    TableSpec {
        name: "individuals".to_owned(),
        primary_key: "id".to_owned(),
        workspace_column: Some("workspace_id".to_owned()),
        scope: TableScope::Workspace {
            column: "workspace_id".to_owned(),
        },
        foreign_keys: Vec::new(),
        deletable: false,
        change_time_column: Some("updated_at".to_owned()),
        writable: false,
        columns: vec![
            col("id", ColumnType::Uuid, false),
            col("workspace_id", ColumnType::Uuid, false),
            col("concept_id", ColumnType::Uuid, false),
            col("name", ColumnType::Text, false),
            col("external_id", ColumnType::Text, false),
            col("status_id", ColumnType::Uuid, false),
            col("assigned_to", ColumnType::Uuid, true),
            col("missing_from_source_at", ColumnType::Timestamp, true),
            col("created_at", ColumnType::Timestamp, false),
            col("updated_at", ColumnType::Timestamp, false),
        ],
    }
}

fn comments_table_spec() -> TableSpec {
    TableSpec {
        name: "comments".to_owned(),
        primary_key: "id".to_owned(),
        workspace_column: Some("workspace_id".to_owned()),
        scope: TableScope::Workspace {
            column: "workspace_id".to_owned(),
        },
        foreign_keys: Vec::new(),
        deletable: false,
        change_time_column: Some("updated_at".to_owned()),
        writable: true,
        columns: vec![
            writable_col(
                "id",
                ColumnType::Uuid,
                false,
                ColumnWritePolicy::InsertOptional,
                None,
            ),
            writable_col(
                "workspace_id",
                ColumnType::Uuid,
                false,
                ColumnWritePolicy::InsertOptional,
                None,
            ),
            writable_col(
                "individual_id",
                ColumnType::Uuid,
                true,
                ColumnWritePolicy::InsertRequired,
                None,
            ),
            writable_col(
                "author_user_id",
                ColumnType::Uuid,
                true,
                ColumnWritePolicy::InsertOptional,
                Some(ColumnDefault::PersonId),
            ),
            writable_col(
                "body",
                ColumnType::JsonObject,
                true,
                ColumnWritePolicy::InsertRequiredUpdatable,
                None,
            ),
            writable_col(
                "body_schema_version",
                ColumnType::Integer,
                false,
                ColumnWritePolicy::InsertOptionalUpdatable,
                Some(ColumnDefault::Literal(json!(1))),
            ),
            writable_col(
                "body_text",
                ColumnType::Text,
                true,
                ColumnWritePolicy::InsertRequiredUpdatable,
                None,
            ),
            ColumnSpec {
                enum_values: None,
                name: "created_at".to_owned(),
                column_type: ColumnType::Timestamp,
                nullable: false,
                write_policy: ColumnWritePolicy::ReadOnly,
                default_value: Some(ColumnDefault::SubmittedAt),
            },
            ColumnSpec {
                enum_values: None,
                name: "updated_at".to_owned(),
                column_type: ColumnType::Timestamp,
                nullable: false,
                write_policy: ColumnWritePolicy::ReadOnly,
                default_value: Some(ColumnDefault::SubmittedAt),
            },
            col("edited_at", ColumnType::Timestamp, true),
            writable_col(
                "deleted_at",
                ColumnType::Timestamp,
                true,
                ColumnWritePolicy::InsertOptionalUpdatable,
                None,
            ),
        ],
    }
}

fn activity_events_table_spec() -> TableSpec {
    TableSpec {
        name: "activity_events".to_owned(),
        primary_key: "id".to_owned(),
        workspace_column: Some("workspace_id".to_owned()),
        scope: TableScope::Workspace {
            column: "workspace_id".to_owned(),
        },
        foreign_keys: Vec::new(),
        deletable: false,
        change_time_column: None,
        writable: false,
        columns: vec![
            col("id", ColumnType::Uuid, false),
            col("workspace_id", ColumnType::Uuid, false),
            col("individual_id", ColumnType::Uuid, true),
            col("kind", ColumnType::Text, false),
            col("source", ColumnType::Text, false),
            col("actor_user_id", ColumnType::Uuid, true),
            col("comment_id", ColumnType::Uuid, true),
            col("occurred_at", ColumnType::Timestamp, false),
            col("recorded_at", ColumnType::Timestamp, false),
            col("payload", ColumnType::Json, false),
            col("payload_version", ColumnType::Integer, false),
        ],
    }
}

/// Three tables that are enough for comments on one record.
pub fn build_case_comment_catalog(workspace_id: Uuid, person_id: Uuid) -> Catalog {
    Catalog::new(
        workspace_id,
        person_id,
        vec![
            individuals_table_spec(),
            comments_table_spec(),
            activity_events_table_spec(),
        ],
    )
}
