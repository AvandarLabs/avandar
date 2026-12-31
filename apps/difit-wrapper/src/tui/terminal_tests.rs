//! Exercise dif's terminal lifecycle on an actual PTY in a separate process.

use std::io::{Read, Write, stdout};
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::sync::mpsc;
use std::time::Duration;

use anyhow::bail;
use crossterm::terminal::is_raw_mode_enabled;
use portable_pty::{CommandBuilder, PtySize, native_pty_system};

const SCENARIO: &str = "DIF_TEST_TERMINAL_SCENARIO";

#[test]
fn terminal_child() {
    let Ok(scenario) = std::env::var(SCENARIO) else {
        return;
    };
    let result = catch_unwind(AssertUnwindSafe(|| {
        super::terminal::with_terminal(|_| {
            assert!(is_raw_mode_enabled()?);
            match scenario.as_str() {
                "error" => bail!("input failed"),
                "panic" => panic!("intentional terminal panic"),
                _ => Ok(()),
            }
        })
    }));
    assert!(!is_raw_mode_enabled().unwrap());
    stdout().write_all(b"raw mode restored\n").unwrap();
    match scenario.as_str() {
        "error" => assert_eq!(result.unwrap().unwrap_err().to_string(), "input failed"),
        "panic" => assert!(result.is_err()),
        _ => result.unwrap().unwrap(),
    }
}

fn run_terminal_child(scenario: &str) -> String {
    let pair = native_pty_system().openpty(PtySize::default()).unwrap();
    let mut command = CommandBuilder::new(std::env::current_exe().unwrap());
    command.args([
        "--exact",
        "tui::terminal_tests::terminal_child",
        "--nocapture",
    ]);
    command.env(SCENARIO, scenario);
    let mut child = pair.slave.spawn_command(command).unwrap();
    drop(pair.slave);
    let mut reader = pair.master.try_clone_reader().unwrap();
    let (send, recv) = mpsc::channel();
    std::thread::spawn(move || {
        let mut bytes = Vec::new();
        let _ = reader.read_to_end(&mut bytes);
        let _ = send.send(String::from_utf8_lossy(&bytes).into_owned());
    });
    let output = recv
        .recv_timeout(Duration::from_secs(10))
        .unwrap_or_else(|error| {
            let _ = child.kill();
            panic!("terminal child did not finish: {error}");
        });
    assert!(child.wait().unwrap().success(), "{output}");
    output
}

#[test]
fn restores_raw_mode_and_all_mouse_modes_on_normal_exit_error_and_panic() {
    for scenario in ["success", "error", "panic"] {
        let output = run_terminal_child(scenario);
        for modes in [
            "\x1b[?1000h\x1b[?1002h\x1b[?1006h",
            "\x1b[?9l\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1005l\x1b[?1006l\x1b[?1015l\x1b[?1016l",
            "\x1b[?1049l",
            "\x1b[?25h",
            "raw mode restored",
        ] {
            assert!(output.contains(modes), "{scenario}: {output:?}");
        }
        if scenario == "panic" {
            assert!(
                output.find("\x1b[?1049l").unwrap()
                    < output.find("intentional terminal panic").unwrap()
            );
        }
    }
}
