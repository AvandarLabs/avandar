use std::error::Error;

use avandar_desktop::spike::duckdb::{
    NormalizedValue, apply_bundled_extension_policy, run_parquet_probe,
};
#[cfg(any(target_os = "macos", target_os = "windows"))]
use avandar_desktop::spike::keychain::{CredentialLookup, CredentialStore, NativeCredentialStore};
use duckdb::Connection;

fn expected_normalized_row() -> Vec<NormalizedValue> {
    vec![
        NormalizedValue::Null,
        NormalizedValue::Boolean(true),
        NormalizedValue::SignedInteger(-42),
        NormalizedValue::UnsignedInteger(4_000_000_000),
        NormalizedValue::Float(3.25),
        NormalizedValue::Text("bundled parquet".to_owned()),
        NormalizedValue::DateDaysSinceEpoch(1),
        NormalizedValue::TimestampMicrosSinceEpoch(1_234_567),
        NormalizedValue::Decimal("12345.67".to_owned()),
        NormalizedValue::List(vec![
            NormalizedValue::SignedInteger(-1),
            NormalizedValue::SignedInteger(0),
            NormalizedValue::SignedInteger(2),
        ]),
        NormalizedValue::Blob(vec![0, 1, 254, 255]),
    ]
}

#[test]
fn duckdb_parquet_round_trip_normalizes_values() -> Result<(), Box<dyn Error>> {
    let temporary_directory = tempfile::tempdir()?;
    let database_path = temporary_directory.path().join("probe.duckdb");
    let parquet_path = temporary_directory.path().join("probe's-values.parquet");
    let connection = Connection::open(database_path)?;

    let normalized_row = run_parquet_probe(&connection, &parquet_path)?;

    assert_eq!(normalized_row, expected_normalized_row());
    assert!(parquet_path.is_file());
    Ok(())
}

#[test]
fn duckdb_bundled_parquet_works_with_locked_extension_policy() -> Result<(), Box<dyn Error>> {
    let temporary_directory = tempfile::tempdir()?;
    let database_path = temporary_directory.path().join("locked-probe.duckdb");
    let parquet_path = temporary_directory.path().join("locked-probe.parquet");
    let connection = Connection::open(database_path)?;

    apply_bundled_extension_policy(&connection)?;

    let extension_policy = connection.query_row(
        "SELECT
            current_setting('autoinstall_known_extensions'),
            current_setting('autoload_known_extensions'),
            current_setting('lock_configuration')",
        [],
        |row| {
            Ok((
                row.get::<_, bool>(0)?,
                row.get::<_, bool>(1)?,
                row.get::<_, bool>(2)?,
            ))
        },
    )?;
    assert_eq!(extension_policy, (false, false, true));
    assert!(
        connection
            .execute_batch("SET autoload_known_extensions = true")
            .is_err()
    );

    let normalized_row = run_parquet_probe(&connection, &parquet_path)?;

    assert_eq!(normalized_row, expected_normalized_row());
    Ok(())
}

#[test]
fn duckdb_parquet_probe_preserves_existing_table() -> Result<(), Box<dyn Error>> {
    let temporary_directory = tempfile::tempdir()?;
    let database_path = temporary_directory
        .path()
        .join("existing-table-probe.duckdb");
    let parquet_path = temporary_directory
        .path()
        .join("existing-table-probe.parquet");
    let connection = Connection::open(database_path)?;
    connection.execute_batch("CREATE TABLE parquet_probe (sentinel VARCHAR)")?;
    connection.execute(
        "INSERT INTO parquet_probe VALUES (?)",
        ["preserve this row"],
    )?;

    let normalized_row = run_parquet_probe(&connection, &parquet_path)?;
    let sentinel = connection.query_row("SELECT sentinel FROM main.parquet_probe", [], |row| {
        row.get::<_, String>(0)
    })?;

    assert_eq!(normalized_row, expected_normalized_row());
    assert_eq!(sentinel, "preserve this row");
    Ok(())
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
#[test]
fn keychain_native_adapter_constructs_through_credential_store() -> Result<(), Box<dyn Error>> {
    let native_store = NativeCredentialStore::new(
        "com.avandarlabs.desktop.keychain-compile-test",
        "native-adapter",
    )?;

    accept_credential_store(&native_store);
    Ok(())
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
#[test]
#[ignore = "requires an explicitly enabled native keychain test environment"]
fn native_keychain_round_trip() -> Result<(), Box<dyn Error>> {
    if std::env::var("AVA_RUN_NATIVE_KEYCHAIN_TESTS")
        .ok()
        .as_deref()
        != Some("1")
    {
        return Ok(());
    }

    let unique_identity = uuid::Uuid::new_v4();
    let service = format!("com.avandarlabs.desktop.native-keychain-test.{unique_identity}");
    let account = format!("round-trip-{unique_identity}");
    let first_secret = uuid::Uuid::new_v4().to_string();
    let replacement_secret = uuid::Uuid::new_v4().to_string();
    let native_store = NativeCredentialStore::new(&service, &account)?;
    let _cleanup = CredentialCleanup {
        credential_store: &native_store,
    };

    native_store.set_password(&first_secret)?;
    assert!(matches!(
        native_store.get_password()?,
        CredentialLookup::Found(value) if value == first_secret
    ));

    native_store.set_password(&replacement_secret)?;
    assert!(matches!(
        native_store.get_password()?,
        CredentialLookup::Found(value) if value == replacement_secret
    ));

    native_store.delete_password()?;
    native_store.delete_password()?;
    assert!(matches!(
        native_store.get_password()?,
        CredentialLookup::Missing
    ));
    Ok(())
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
const fn accept_credential_store(_credential_store: &impl CredentialStore) {}

#[cfg(any(target_os = "macos", target_os = "windows"))]
struct CredentialCleanup<'credential_store, Store>
where
    Store: CredentialStore,
{
    credential_store: &'credential_store Store,
}

#[cfg(any(target_os = "macos", target_os = "windows"))]
impl<Store> Drop for CredentialCleanup<'_, Store>
where
    Store: CredentialStore,
{
    fn drop(&mut self) {
        let _ = self.credential_store.delete_password();
    }
}
