//! Runs one session's statements in a process that can use only what that
//! session needs and read the operating system's own files.

mod engine;

use std::{
    io::{self, BufReader},
    process::ExitCode,
};

use avandar_query::{QueryError, Reply, Request, receive, sandbox, send};
use engine::Engine;

fn main() -> ExitCode {
    match serve() {
        Ok(()) => ExitCode::SUCCESS,
        Err(_) => ExitCode::FAILURE,
    }
}

fn serve() -> io::Result<()> {
    let (input, mut output) = sandbox::take_pipes()?;
    let mut input = BufReader::new(input);
    let engine = match open(receive(&mut input)?) {
        Ok(engine) => engine,
        Err(error) => {
            send(&mut output, &Reply::Failed(error))?;
            return Err(io::Error::other(error));
        }
    };
    send(&mut output, &Reply::Ready)?;
    // Reading fails once the broker closes its end, which ends the session.
    while let Ok(Request::Run { sql }) = receive(&mut input) {
        let result = engine.run(&sql);
        if let Err(error) = engine.check_settings() {
            // A run that failed keeps its own error.
            return send(&mut output, &Reply::Ended(result.err().unwrap_or(error)));
        }
        send(
            &mut output,
            &result.map_or_else(Reply::Failed, Reply::Finished),
        )?;
    }
    Ok(())
}

fn open(request: Request) -> Result<Engine, QueryError> {
    sandbox::confirm()?;
    let Request::Open {
        files,
        scratch,
        limits,
    } = request
    else {
        return Err(QueryError::EngineUnavailable);
    };
    Engine::open(&files, &scratch, limits)
}
