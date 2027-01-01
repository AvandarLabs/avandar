//! Says what an error of the engine is about.

fn message_of(error: &duckdb::Error) -> &str {
    match error {
        duckdb::Error::DuckDBFailure(_, Some(message)) => message,
        _ => "",
    }
}

/// Reports whether the engine refuses an option, or finds nothing in the file
/// that fits the options. Anything else that it says is about the file.
pub(super) fn is_about_options(error: &duckdb::Error) -> bool {
    let is_nothing_found = [
        "Invalid Input Error: Error when sniffing file",
        "Invalid Input Error: CSV Sniffer",
    ]
    .iter()
    .any(|start| message_of(error).starts_with(start));
    is_nothing_found || is_refused_option(error)
}

/// Reports whether the engine refuses an option whatever the file has.
pub(super) fn is_refused_option(error: &duckdb::Error) -> bool {
    let is_refused = [
        "Binder Error",
        "Catalog Error",
        "Parser Error",
        // A mark that is too long.
        "Invalid Input Error: The ",
        // A type.
        "Invalid Input Error: Value ",
        // A format of dates or moments.
        "Invalid Input Error: Could not parse ",
        "Invalid Input Error: Failed to parse format specifier",
    ]
    .iter()
    .any(|start| message_of(error).starts_with(start));
    // What the engine says about a text that it cannot divide starts with "The
    // " too.
    is_refused
        && !message_of(error).starts_with("Invalid Input Error: The CSV Parser state machine")
}
