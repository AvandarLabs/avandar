//! Signal observation over standard input and output.

use std::io::{self, Read as _, Write as _};
use std::process::ExitCode;

use sync_core::{SignalControl, SignalKind, observe_signals};

pub(crate) fn run_signals_stdio() -> ExitCode {
    let mut input = Vec::new();
    if let Err(err) = io::stdin().read_to_end(&mut input) {
        eprintln!("failed reading signals from stdin ({:?})", err.kind());
        return ExitCode::FAILURE;
    }

    let signals: Vec<SignalKind> = match serde_json::from_slice(&input) {
        Ok(parsed) => parsed,
        Err(err) => {
            eprintln!("invalid signals JSON array on stdin ({:?})", err.classify());
            return ExitCode::FAILURE;
        }
    };

    let mut control = SignalControl::from_events(signals);
    let observed = observe_signals(&mut control);

    let mut stdout = io::stdout().lock();
    if let Err(err) = serde_json::to_writer(&mut stdout, &observed) {
        eprintln!("failed serializing observed signals: {err}");
        return ExitCode::FAILURE;
    }
    if let Err(err) = writeln!(stdout) {
        eprintln!("failed writing trailing newline: {err}");
        return ExitCode::FAILURE;
    }
    let _ = stdout.flush();
    ExitCode::SUCCESS
}
