//! Mistakes of a queue, made by changing its file behind its back.

use std::path::Path;

use rusqlite::Connection;
use uuid::Uuid;

fn open(path: &Path) -> Connection {
    let connection = Connection::open(path).expect("open the store file");
    let settings = "PRAGMA synchronous = OFF; PRAGMA busy_timeout = 5000;";
    connection.execute_batch(settings).expect("settings");
    connection
}

/// Forgets every edit whose reply was lost.
pub fn drop_edits_with_unknown_delivery(path: &Path) {
    let sql = "PRAGMA foreign_keys = ON; DELETE FROM operations WHERE state = 'sending';";
    open(path).execute_batch(sql).expect("drop the edits");
}

/// Passes the first blocked edit and sends those behind it.
pub fn release_all_but_the_first_blocked_edit(path: &Path) {
    let sql = "UPDATE operations SET state = 'waiting', blocked_by_seq = NULL
        WHERE state = 'blocked'
          AND seq > (SELECT min(seq) FROM operations WHERE state = 'blocked')";
    open(path).execute(sql, []).expect("release the edits");
}

/// Gives an edit a place that is free.
pub fn move_edit(path: &Path, id: Uuid, seq: i64) {
    let connection = open(path);
    let find = "SELECT seq FROM operations WHERE operation_id = ?1";
    let old_seq: i64 = connection
        .query_row(find, [id.to_string()], |row| row.get(0))
        .expect("find the edit");
    connection
        .execute_batch("PRAGMA foreign_keys = OFF")
        .expect("allow the move");
    for (table, column) in [
        ("operations", "seq"),
        ("operation_keys", "operation_seq"),
        ("operation_references", "operation_seq"),
    ] {
        let sql = format!("UPDATE {table} SET {column} = ?1 WHERE {column} = ?2");
        connection.execute(&sql, [seq, old_seq]).expect("move");
    }
}
