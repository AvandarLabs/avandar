//! Bundled `DuckDB` and Parquet capability probe.

use std::path::Path;

use duckdb::{Connection, types::Value};

/// A deterministic representation of values returned by `DuckDB`.
#[derive(Clone, Debug, PartialEq)]
pub enum NormalizedValue {
    Null,
    Boolean(bool),
    SignedInteger(i128),
    UnsignedInteger(u128),
    Float(f64),
    Text(String),
    DateDaysSinceEpoch(i32),
    TimestampMicrosSinceEpoch(i64),
    Decimal(String),
    List(Vec<Self>),
    Blob(Vec<u8>),
}

/// Errors produced by the bundled `DuckDB` and Parquet probe.
#[derive(Debug, thiserror::Error)]
pub enum DuckDbProbeError {
    #[error("duckdb probe failed")]
    DuckDb(#[from] duckdb::Error),
    #[error("parquet path is not valid UTF-8")]
    NonUtf8Path,
    #[error("timestamp cannot be represented as microseconds")]
    TimestampOutOfRange,
    #[error("unsupported DuckDB value type: {0}")]
    UnsupportedValue(&'static str),
}

/// Disables automatic extension installation and loading, then locks the settings.
///
/// # Errors
///
/// Returns an error when `DuckDB` rejects any extension policy setting.
pub fn apply_bundled_extension_policy(connection: &Connection) -> Result<(), DuckDbProbeError> {
    connection.execute_batch(
        "SET autoinstall_known_extensions = false;
         SET autoload_known_extensions = false;
         SET lock_configuration = true;",
    )?;
    Ok(())
}

/// Writes a bound-value row to Parquet, reads it back, and normalizes every value.
///
/// # Errors
///
/// Returns an error when `DuckDB`, the Parquet round trip, path encoding, or value
/// normalization fails.
pub fn run_parquet_probe(
    connection: &Connection,
    parquet_path: &Path,
) -> Result<Vec<NormalizedValue>, DuckDbProbeError> {
    let table_name = build_probe_table_name();
    create_probe_table(connection, &table_name)?;
    let probe_result = insert_probe_row(connection, &table_name)
        .and_then(|()| export_probe_table(connection, &table_name, parquet_path))
        .and_then(|()| read_normalized_probe_row(connection, parquet_path));
    let cleanup_result = drop_probe_table(connection, &table_name);

    match (probe_result, cleanup_result) {
        (Ok(normalized_row), Ok(())) => Ok(normalized_row),
        (Err(probe_error), _) => Err(probe_error),
        (Ok(_), Err(cleanup_error)) => Err(cleanup_error),
    }
}

fn build_probe_table_name() -> String {
    format!("avandar_parquet_probe_{}", uuid::Uuid::new_v4().simple())
}

fn create_probe_table(connection: &Connection, table_name: &str) -> Result<(), DuckDbProbeError> {
    connection.execute_batch(&format!(
        "CREATE TEMP TABLE {table_name} (
            null_value INTEGER,
            boolean_value BOOLEAN,
            signed_integer_value BIGINT,
            unsigned_integer_value UBIGINT,
            float_value DOUBLE,
            text_value VARCHAR,
            date_value DATE,
            timestamp_value TIMESTAMP,
            decimal_value DECIMAL(10, 2),
            list_value INTEGER[],
            blob_value BLOB
        )"
    ))?;
    Ok(())
}

fn insert_probe_row(connection: &Connection, table_name: &str) -> Result<(), DuckDbProbeError> {
    let null_value = Option::<i32>::None;
    let blob_value = vec![0_u8, 1, 254, 255];
    let insert_sql = format!(
        "INSERT INTO {table_name} VALUES (
            ?, ?, ?, ?, ?, ?,
            CAST(? AS DATE),
            CAST(? AS TIMESTAMP),
            CAST(? AS DECIMAL(10, 2)),
            [?, ?, ?],
            ?
        )"
    );
    connection.execute(
        &insert_sql,
        duckdb::params![
            null_value,
            true,
            -42_i64,
            4_000_000_000_u64,
            3.25_f64,
            "bundled parquet",
            "1970-01-02",
            "1970-01-01 00:00:01.234567",
            "12345.67",
            -1_i32,
            0_i32,
            2_i32,
            blob_value,
        ],
    )?;
    Ok(())
}

fn export_probe_table(
    connection: &Connection,
    table_name: &str,
    parquet_path: &Path,
) -> Result<(), DuckDbProbeError> {
    let parquet_literal = path_to_sql_literal(parquet_path)?;
    connection.execute_batch(&format!(
        "COPY {table_name} TO {parquet_literal} (FORMAT PARQUET)"
    ))?;
    Ok(())
}

fn drop_probe_table(connection: &Connection, table_name: &str) -> Result<(), DuckDbProbeError> {
    connection.execute_batch(&format!("DROP TABLE temp.{table_name}"))?;
    Ok(())
}

fn read_normalized_probe_row(
    connection: &Connection,
    parquet_path: &Path,
) -> Result<Vec<NormalizedValue>, DuckDbProbeError> {
    let parquet_literal = path_to_sql_literal(parquet_path)?;
    let query = format!("SELECT * FROM read_parquet({parquet_literal})");
    let mut statement = connection.prepare(&query)?;
    let normalized_row = statement.query_row([], |row| {
        (0..row.as_ref().column_count())
            .map(|column_index| row.get_ref(column_index).map(|value| value.to_owned()))
            .collect::<duckdb::Result<Vec<_>>>()
    })?;
    normalized_row.into_iter().map(normalize_value).collect()
}

fn path_to_sql_literal(path: &Path) -> Result<String, DuckDbProbeError> {
    let path_text = path.to_str().ok_or(DuckDbProbeError::NonUtf8Path)?;
    Ok(format!("'{}'", path_text.replace('\'', "''")))
}

fn normalize_value(value: Value) -> Result<NormalizedValue, DuckDbProbeError> {
    match value {
        Value::Null => Ok(NormalizedValue::Null),
        Value::Boolean(value) => Ok(NormalizedValue::Boolean(value)),
        Value::TinyInt(value) => Ok(NormalizedValue::SignedInteger(i128::from(value))),
        Value::SmallInt(value) => Ok(NormalizedValue::SignedInteger(i128::from(value))),
        Value::Int(value) => Ok(NormalizedValue::SignedInteger(i128::from(value))),
        Value::BigInt(value) => Ok(NormalizedValue::SignedInteger(i128::from(value))),
        Value::HugeInt(value) => Ok(NormalizedValue::SignedInteger(value)),
        Value::UTinyInt(value) => Ok(NormalizedValue::UnsignedInteger(u128::from(value))),
        Value::USmallInt(value) => Ok(NormalizedValue::UnsignedInteger(u128::from(value))),
        Value::UInt(value) => Ok(NormalizedValue::UnsignedInteger(u128::from(value))),
        Value::UBigInt(value) => Ok(NormalizedValue::UnsignedInteger(u128::from(value))),
        Value::Float(value) => Ok(NormalizedValue::Float(f64::from(value))),
        Value::Double(value) => Ok(NormalizedValue::Float(value)),
        Value::Decimal(value) => Ok(NormalizedValue::Decimal(value.to_string())),
        Value::Timestamp(unit, value) => Ok(NormalizedValue::TimestampMicrosSinceEpoch(
            timestamp_to_micros(unit, value)?,
        )),
        Value::Text(value) | Value::Enum(value) => Ok(NormalizedValue::Text(value)),
        Value::Blob(value) => Ok(NormalizedValue::Blob(value)),
        Value::Date32(value) => Ok(NormalizedValue::DateDaysSinceEpoch(value)),
        Value::List(values) | Value::Array(values) => Ok(NormalizedValue::List(
            values
                .into_iter()
                .map(normalize_value)
                .collect::<Result<Vec<_>, _>>()?,
        )),
        Value::Time64(..) => Err(DuckDbProbeError::UnsupportedValue("time")),
        Value::Interval { .. } => Err(DuckDbProbeError::UnsupportedValue("interval")),
        Value::Struct(..) => Err(DuckDbProbeError::UnsupportedValue("struct")),
        Value::Map(..) => Err(DuckDbProbeError::UnsupportedValue("map")),
        Value::Union(..) => Err(DuckDbProbeError::UnsupportedValue("union")),
    }
}

fn timestamp_to_micros(unit: duckdb::types::TimeUnit, value: i64) -> Result<i64, DuckDbProbeError> {
    match unit {
        duckdb::types::TimeUnit::Second => value
            .checked_mul(1_000_000)
            .ok_or(DuckDbProbeError::TimestampOutOfRange),
        duckdb::types::TimeUnit::Millisecond => value
            .checked_mul(1_000)
            .ok_or(DuckDbProbeError::TimestampOutOfRange),
        duckdb::types::TimeUnit::Microsecond => Ok(value),
        duckdb::types::TimeUnit::Nanosecond if value % 1_000 == 0 => Ok(value / 1_000),
        duckdb::types::TimeUnit::Nanosecond => Err(DuckDbProbeError::TimestampOutOfRange),
    }
}

#[cfg(test)]
mod tests {
    use duckdb::types::TimeUnit;

    use super::{DuckDbProbeError, timestamp_to_micros};

    #[test]
    fn timestamp_to_micros_accepts_exact_nanoseconds() {
        assert_eq!(
            timestamp_to_micros(TimeUnit::Nanosecond, 1_234_000)
                .expect("exact nanoseconds must normalize"),
            1_234
        );
    }

    #[test]
    fn timestamp_to_micros_rejects_positive_precision_loss() {
        assert!(matches!(
            timestamp_to_micros(TimeUnit::Nanosecond, 999),
            Err(DuckDbProbeError::TimestampOutOfRange)
        ));
    }

    #[test]
    fn timestamp_to_micros_rejects_negative_precision_loss() {
        assert!(matches!(
            timestamp_to_micros(TimeUnit::Nanosecond, -999),
            Err(DuckDbProbeError::TimestampOutOfRange)
        ));
    }

    #[test]
    fn timestamp_to_micros_rejects_multiplication_overflow() {
        assert!(matches!(
            timestamp_to_micros(TimeUnit::Second, i64::MAX),
            Err(DuckDbProbeError::TimestampOutOfRange)
        ));
    }
}
