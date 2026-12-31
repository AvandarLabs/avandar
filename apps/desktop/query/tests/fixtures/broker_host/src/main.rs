//! An app that uses the broker beside its own copy of `SQLite`.

use std::{env, error::Error};

use avandar_query::{Broker, HelperProgram};
use rusqlite::Connection;

fn main() -> Result<(), Box<dyn Error>> {
    let helper = HelperProgram::new(env::current_exe()?)?;
    let scratch = env::temp_dir().join(format!("broker-host-{}", std::process::id()));
    let broker = Broker::new(helper, &scratch)?;
    std::fs::remove_dir(&scratch)?;

    let database = Connection::open_in_memory()?;
    let answer: i64 = database.query_row("SELECT 6 * 7", [], |row| row.get(0))?;
    println!("answer={answer}");
    drop(broker);
    Ok(())
}
