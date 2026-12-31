//! Puts the rows of the server and of the computer in one comparable form.

use super::*;

pub fn generated_tables() -> Vec<Value> {
    let path = repo_root().join("shared/sync/catalog.gen.json");
    let text = fs::read_to_string(path).expect("generated catalog");
    let catalog: Value = serde_json::from_str(&text).expect("catalog JSON");
    catalog["tables"].as_array().expect("tables").clone()
}

pub fn name_of(table: &Value) -> String {
    table["name"].as_str().expect("table name").to_owned()
}

/// Reads every table from the computer's own copy.
pub fn read_computer(host: &SpawnedHost) -> TableRows {
    read_tables(host, &generated_tables())
}

pub fn read_tables(host: &SpawnedHost, tables: &[Value]) -> TableRows {
    tables
        .iter()
        .map(|table| {
            let name = name_of(table);
            let rows = read_table(host, &name);
            let rows = rows.iter().map(|row| comparable_row(table, row)).collect();
            (name, rows)
        })
        .collect()
}

/// Names each table that differs, with its first missing or different row.
pub fn differing_tables(expected: &TableRows, on_computer: &TableRows) -> Vec<String> {
    expected
        .iter()
        .filter(|(name, rows)| on_computer.get(*name) != Some(rows))
        .map(|(name, rows)| {
            let held = &on_computer[name];
            let first = rows.iter().find(|(key, row)| held.get(*key) != Some(row));
            format!("{name}: {first:?}")
        })
        .collect()
}

pub fn columns_of(table: &Value) -> impl Iterator<Item = (&str, &str)> {
    let columns = table["columns"].as_array().expect("columns");
    columns.iter().map(|column| {
        (
            column["name"].as_str().expect("column name"),
            column["columnType"].as_str().expect("column type"),
        )
    })
}

/// Returns the row by its ID, without differences that only concern how the
/// two sides print a time or a number.
pub fn comparable_row(table: &Value, row: &Value) -> (String, Value) {
    let key = row["id"]
        .as_str()
        .or_else(|| row[table["primaryKey"].as_str().expect("primary key")].as_str())
        .expect("row ID")
        .to_owned();
    let values = columns_of(table)
        .map(|(name, column_type)| (name.to_owned(), comparable_value(column_type, &row[name])))
        .collect();
    (key, Value::Object(values))
}

pub fn comparable_value(column_type: &str, value: &Value) -> Value {
    match (column_type, value) {
        ("timestamp", Value::String(text)) => {
            let text = text.trim_end_matches("+00:00").trim_end_matches('Z');
            let (seconds, fraction) = text.split_once('.').unwrap_or((text, ""));
            json!(format!("{seconds}.{fraction:0<6}"))
        }
        ("integer" | "numeric" | "real", Value::String(text)) => {
            json!(text.parse::<f64>().expect("number"))
        }
        ("integer" | "numeric" | "real", Value::Number(number)) => json!(number.as_f64()),
        _ => value.clone(),
    }
}
