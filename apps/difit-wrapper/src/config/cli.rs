//! `dif config`: list, get, and set the current repository's configuration.
//! `set` with a bare name prompts once on `/dev/tty`.

use std::io::IsTerminal;
use std::path::Path;

use anyhow::{Result, bail};

use super::location::{ConfigEnv, ConfigLocation};
use super::{CLAUDE_CMD, CODEX_CMD, normalize_name, resolve_one, set};
use crate::cli::{ConfigAction, ConfigArgs};
use crate::git;

/// Handle `dif config {list|get|set}` for the repository in the current
/// directory. `list` prints the config file path above the values.
pub fn run_command(args: &ConfigArgs) -> Result<()> {
    let repo_root = git::repo_root()?;
    let location = ConfigLocation::for_repo(&repo_root, &ConfigEnv::from_process())?;
    match args.action.as_ref().unwrap_or(&ConfigAction::List) {
        ConfigAction::List => print!("{}", render_list(&location, Theme::active())),
        ConfigAction::Get { name } => print_one(&location.file, &normalize_name(name)),
        ConfigAction::Set { assignment } => set_assignment(&location, assignment)?,
    }
    Ok(())
}

fn print_one(path: &Path, name: &str) {
    match resolve_one(path, name) {
        Some(value) => println!("{value}"),
        None => eprintln!("{name} is unset"),
    }
}

fn set_assignment(location: &ConfigLocation, assignment: &str) -> Result<()> {
    let Some((raw_name, value)) = assignment.split_once('=') else {
        return config_set_interactive(location, &normalize_name(assignment));
    };
    let name = normalize_name(raw_name);
    set(location, &name, value)?;
    println!("{}", set_confirmation(&name, value.trim(), Theme::active()));
    Ok(())
}

fn render_list(location: &ConfigLocation, theme: Theme) -> String {
    let rows = [
        (
            CLAUDE_CMD,
            resolve_one(&location.file, CLAUDE_CMD).unwrap_or_default(),
            "Command used for Claude; dif appends --resume/--session-id.",
        ),
        (
            CODEX_CMD,
            resolve_one(&location.file, CODEX_CMD).unwrap_or_default(),
            "Command used for Codex; dif appends Codex-compatible args.",
        ),
    ];
    let path = location.file.display().to_string();
    format!(
        "{} {}\n{}",
        theme.muted("config file:"),
        theme.value(&path),
        render_table(&rows, theme)
    )
}

fn render_table(rows: &[(&str, String, &str)], theme: Theme) -> String {
    let name_width = rows
        .iter()
        .map(|(name, _, _)| name.len())
        .chain(["var name".len()])
        .max()
        .unwrap_or(0);
    let value_width = rows
        .iter()
        .map(|(_, value, _)| value.len())
        .chain(["value".len()])
        .max()
        .unwrap_or(0);
    let heading = format!(
        "{}  {}  {}",
        theme.heading(&format!("{:<name_width$}", "var name")),
        theme.heading(&format!("{:<value_width$}", "value")),
        theme.heading("description")
    );
    let lines = std::iter::once(heading)
        .chain(rows.iter().map(|(name, value, description)| {
            format!(
                "{}  {}  {}",
                theme.accent(&format!("{name:<name_width$}")),
                theme.value(&format!("{value:<value_width$}")),
                theme.muted(description)
            )
        }))
        .collect::<Vec<_>>();
    let mut output = lines.join("\n");
    output.push('\n');
    output
}

fn set_confirmation(name: &str, value: &str, theme: Theme) -> String {
    format!("{} {name} = {value}", theme.success("set"))
}

fn config_set_interactive(location: &ConfigLocation, name: &str) -> Result<()> {
    let Some(value) = prompt_tty_line(&format!("Set {name} = "))? else {
        bail!("no terminal for interactive set; use `dif config set {name}=<value>`");
    };
    set(location, name, value.trim())?;
    println!("{}", set_confirmation(name, value.trim(), Theme::active()));
    Ok(())
}

fn prompt_tty_line(prompt: &str) -> Result<Option<String>> {
    use std::io::{BufRead, BufReader, Write};
    let Ok(tty) = std::fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open("/dev/tty")
    else {
        return Ok(None);
    };
    let mut output = tty.try_clone()?;
    let mut reader = BufReader::new(tty);
    write!(output, "{prompt}")?;
    output.flush()?;
    let mut line = String::new();
    if reader.read_line(&mut line)? == 0 {
        return Ok(None);
    }
    Ok(Some(line))
}

#[derive(Debug, Clone, Copy)]
struct Theme {
    color: bool,
}

impl Theme {
    const fn dark(color: bool) -> Self {
        Self { color }
    }

    fn active() -> Self {
        Self::dark(color_enabled())
    }

    fn paint(self, code: &str, text: &str) -> String {
        if self.color {
            format!("\x1b[{code}m{text}\x1b[0m")
        } else {
            text.to_owned()
        }
    }

    fn heading(self, text: &str) -> String {
        self.paint("1;95", text)
    }

    fn accent(self, text: &str) -> String {
        self.paint("96", text)
    }

    fn value(self, text: &str) -> String {
        self.paint("97", text)
    }

    fn muted(self, text: &str) -> String {
        self.paint("90", text)
    }

    fn success(self, text: &str) -> String {
        self.paint("92", text)
    }
}

fn color_enabled() -> bool {
    should_color(
        std::io::stdout().is_terminal(),
        std::io::stderr().is_terminal(),
        std::env::var_os("NO_COLOR").is_some(),
    )
}

const fn should_color(stdout_terminal: bool, stderr_terminal: bool, no_color: bool) -> bool {
    stdout_terminal && stderr_terminal && !no_color
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn redirected_stdout_disables_color_even_with_a_terminal_stderr() {
        assert!(!should_color(false, true, false));
    }

    #[test]
    fn terminal_stdout_and_stderr_enable_color() {
        assert!(should_color(true, true, false));
    }

    #[test]
    fn no_color_disables_color_for_terminal_streams() {
        assert!(!should_color(true, true, true));
    }

    #[test]
    fn the_list_shows_the_config_path_before_the_file_exists() {
        let temporary_directory = tempfile::tempdir().unwrap();
        let config_environment = ConfigEnv {
            xdg_config_home: Some(temporary_directory.path().display().to_string()),
            home: temporary_directory.path().join("home"),
        };
        let location = ConfigLocation::for_repo_key(&config_environment, "owner/repo").unwrap();
        let list_output = render_list(&location, Theme::dark(false));
        let path_line = format!("config file: {}", location.file.display());
        let mut lines = list_output.lines();
        assert_eq!(lines.next(), Some(path_line.as_str()));
        assert!(
            lines
                .next()
                .is_some_and(|header| header.starts_with("var name"))
        );
        assert!(
            list_output.contains("claude_cmd  claude  Command used for Claude"),
            "{list_output}"
        );
        assert!(
            list_output.contains("codex_cmd   codex   Command used for Codex"),
            "{list_output}"
        );
        assert!(!location.file.exists());
    }
}
