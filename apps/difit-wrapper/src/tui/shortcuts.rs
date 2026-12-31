//! The single source of truth for the terminal TUI's keybindings.
//!
//! Both the compact statusline (a curated subset, those flagged `in_footer`)
//! and the `Alt+S` help modal (everything, grouped) render from [`ALL`]. The key
//! *handling* lives in `event_loop` / `keymap`; this table is the human-facing
//! catalogue, so when a binding changes, update its row here and both surfaces
//! follow. Mirrors the sibling `brain`/`tasks` shortcuts model.
//!
//! Keep `keys` short — it's what shows in the statusline chip. `label` is the
//! one-word caption; `desc` is the fuller sentence the help modal uses.

/// Which surface a shortcut belongs to. Drives the grouping in the help modal.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Group {
    Focus,
    Commands,
    MainView,
    DiffGuide,
    Global,
}

impl Group {
    /// Section heading shown in the help modal, in display order.
    #[must_use]
    pub const fn title(self) -> &'static str {
        match self {
            Self::Focus => "Focus & scroll",
            Self::Commands => "Commands",
            Self::MainView => "Main (diff) view",
            Self::DiffGuide => "Diff guide (vim pager)",
            Self::Global => "Global",
        }
    }

    /// Groups in the order the help modal lists them.
    pub const ORDER: [Self; 5] = [
        Self::Focus,
        Self::Commands,
        Self::MainView,
        Self::DiffGuide,
        Self::Global,
    ];
}

/// One keybinding row.
#[derive(Debug, Clone, Copy)]
pub struct Shortcut {
    /// Display form of the key(s), e.g. `"Tab / ⇧Tab"`, `"^G"`, `"Alt+S"`.
    pub keys: &'static str,
    /// One-word caption for the compact statusline.
    pub label: &'static str,
    /// Fuller description shown in the help modal.
    pub desc: &'static str,
    /// Which surface this belongs to.
    pub group: Group,
    /// Whether the compact statusline shows this binding.
    pub in_footer: bool,
}

/// Every keybinding, in a stable order.
///
/// The help modal renders these grouped by [`Group::ORDER`]; the statusline
/// renders the `in_footer` subset. `Alt+S` (help) is intentionally last so it
/// renders at the end of the statusline.
pub const ALL: &[Shortcut] = &[
    // --- Focus & scroll ---
    Shortcut {
        keys: "Alt+H / Alt+L",
        label: "focus",
        desc: "Focus the left diff view / the right LLM pane",
        group: Group::Focus,
        in_footer: false,
    },
    Shortcut {
        keys: "Alt+U / Alt+D",
        label: "scroll",
        desc: "Scroll the focused view a half-page up / down (works even while the LLM is focused)",
        group: Group::Focus,
        in_footer: true,
    },
    Shortcut {
        keys: "Alt+K / Alt+J",
        label: "line",
        desc: "Scroll the focused view one line up / down (works even while the LLM is focused)",
        group: Group::Focus,
        in_footer: true,
    },
    Shortcut {
        keys: "Wheel",
        label: "scroll",
        desc: "Scroll the pane under the pointer or send wheel input to a full-screen agent",
        group: Group::Focus,
        in_footer: false,
    },
    Shortcut {
        keys: "Drag",
        label: "copy",
        desc: "Drag to copy. Shift/Alt overrides agent capture",
        group: Group::Focus,
        in_footer: false,
    },
    Shortcut {
        keys: "2× / 3× click",
        label: "word",
        desc: "Copy the word / the line under the pointer (a line never runs past its pane)",
        group: Group::Focus,
        in_footer: false,
    },
    Shortcut {
        keys: "^P Select text",
        label: "select text",
        desc: "Arrows move, v/W/V select, y copy, Esc cancel",
        group: Group::Focus,
        in_footer: false,
    },
    // --- Commands (from either pane) ---
    Shortcut {
        keys: "^P",
        label: "palette",
        desc: "Open the command palette",
        group: Group::Commands,
        in_footer: true,
    },
    Shortcut {
        keys: "^G",
        label: "guide",
        desc: "Regenerate the diff guide (ask the LLM)",
        group: Group::Commands,
        in_footer: true,
    },
    Shortcut {
        keys: "^O",
        label: "browser",
        desc: "Open the review in the browser web shell",
        group: Group::Commands,
        in_footer: true,
    },
    Shortcut {
        keys: "^R",
        label: "refresh",
        desc: "Refresh the diff",
        group: Group::Commands,
        in_footer: true,
    },
    Shortcut {
        keys: "^S",
        label: "resync",
        desc: "Resync with GitHub: pull new PR comments and commits now",
        group: Group::Commands,
        in_footer: false,
    },
    Shortcut {
        keys: "^N",
        label: "new session",
        desc: "Start a fresh LLM session (auto-submits the review prompt)",
        group: Group::Commands,
        in_footer: false,
    },
    Shortcut {
        keys: "^Q",
        label: "quit",
        desc: "Quit dif (tears down difit, LLM, and the poller)",
        group: Group::Commands,
        in_footer: true,
    },
    // --- Main (diff) view ---
    Shortcut {
        keys: "Tab / ⇧Tab",
        label: "view",
        desc: "Cycle the main view (Logs ↔ Diff guide)",
        group: Group::MainView,
        in_footer: true,
    },
    Shortcut {
        keys: "↑ / ↓",
        label: "scroll",
        desc: "Scroll the active view 3 rows",
        group: Group::MainView,
        in_footer: false,
    },
    Shortcut {
        keys: "PgUp / PgDn",
        label: "page",
        desc: "Scroll the active view a page",
        group: Group::MainView,
        in_footer: false,
    },
    // --- Diff guide (vim pager) ---
    Shortcut {
        keys: "j / k",
        label: "line",
        desc: "Move the cursor down / up a line (accepts a count, e.g. 3j)",
        group: Group::DiffGuide,
        in_footer: false,
    },
    Shortcut {
        keys: "h / l",
        label: "col",
        desc: "Move the cursor left / right a column",
        group: Group::DiffGuide,
        in_footer: false,
    },
    Shortcut {
        keys: "w / b",
        label: "word",
        desc: "Move the cursor forward / back a word",
        group: Group::DiffGuide,
        in_footer: false,
    },
    Shortcut {
        keys: "d / u",
        label: "½-page",
        desc: "Scroll the guide down / up a half-page",
        group: Group::DiffGuide,
        in_footer: false,
    },
    Shortcut {
        keys: "gg / G",
        label: "ends",
        desc: "Jump to the top / bottom of the guide",
        group: Group::DiffGuide,
        in_footer: false,
    },
    Shortcut {
        keys: "o",
        label: "open",
        desc: "Open the file path or URL under the cursor",
        group: Group::DiffGuide,
        in_footer: false,
    },
    // --- Global (rendered at the end of the statusline) ---
    Shortcut {
        keys: "Alt+S",
        label: "shortcuts",
        desc: "Show all keyboard shortcuts (this modal)",
        group: Group::Global,
        in_footer: true,
    },
];

/// The curated subset rendered in the compact statusline (those flagged
/// `in_footer`), in table order. `Alt+S` is last.
#[must_use]
pub fn footer_subset() -> Vec<&'static Shortcut> {
    ALL.iter().filter(|s| s.in_footer).collect()
}

/// Shortcuts belonging to `group`, in table order. Used by the help modal.
#[must_use]
pub fn in_group(group: Group) -> Vec<&'static Shortcut> {
    ALL.iter().filter(|s| s.group == group).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn footer_subset_is_nonempty_and_all_flagged() {
        let subset = footer_subset();
        assert!(!subset.is_empty());
        assert!(subset.iter().all(|s| s.in_footer));
    }

    #[test]
    fn every_shortcut_lands_in_exactly_one_ordered_group() {
        let total: usize = Group::ORDER.iter().map(|g| in_group(*g).len()).sum();
        assert_eq!(total, ALL.len());
    }

    #[test]
    fn help_is_advertised_as_alt_s_and_renders_last_in_the_statusline() {
        // Alt+S opens the modal and is the final statusline chip, per the ask.
        assert!(
            ALL.iter()
                .any(|s| s.keys == "Alt+S" && s.desc.contains("shortcuts"))
        );
        assert_eq!(footer_subset().last().map(|s| s.keys), Some("Alt+S"));
    }

    #[test]
    fn commands_group_lists_the_web_shell_open() {
        let cmds = in_group(Group::Commands);
        assert!(
            cmds.iter()
                .any(|s| s.keys == "^O" && s.desc.contains("web shell"))
        );
    }

    #[test]
    fn footer_advertises_global_half_page_scroll() {
        assert!(
            footer_subset()
                .iter()
                .any(|s| s.keys == "Alt+U / Alt+D" && s.label == "scroll")
        );
    }

    #[test]
    fn footer_advertises_refresh_shortcut() {
        assert!(
            footer_subset()
                .iter()
                .any(|s| s.keys == "^R" && s.label == "refresh")
        );
    }

    #[test]
    fn commands_group_lists_the_github_resync() {
        let cmds = in_group(Group::Commands);
        assert!(
            cmds.iter()
                .any(|s| s.keys == "^S" && s.desc.contains("GitHub"))
        );
    }

    #[test]
    fn focus_group_lists_mouse_scroll_and_drag_to_copy() {
        let focus = in_group(Group::Focus);
        assert!(
            focus
                .iter()
                .any(|s| s.keys == "Wheel" && s.desc.contains("under the pointer"))
        );
        assert!(
            focus
                .iter()
                .any(|s| s.keys == "Drag" && s.desc.contains("copy"))
        );
    }

    #[test]
    fn select_text_help_and_drag_instructions_fit_the_modal() {
        use ratatui::{Terminal, backend::TestBackend};

        let mut terminal = Terminal::new(TestBackend::new(80, 24)).unwrap();
        terminal
            .draw(|f| crate::tui::draw_help::draw_help(f, f.area()))
            .unwrap();
        let buffer = terminal.backend().buffer();
        for label in ["copy", "select text"] {
            let shortcut = in_group(Group::Focus)
                .into_iter()
                .find(|s| s.label == label)
                .unwrap();
            let expected = format!("{} {}", shortcut.keys, shortcut.desc);
            assert!(
                (0..24).any(|y| {
                    let row: String = (0..80).map(|x| buffer[(x, y)].symbol()).collect();
                    row.split_whitespace()
                        .collect::<Vec<_>>()
                        .join(" ")
                        .contains(&expected)
                }),
                "missing or clipped shortcut: {expected}"
            );
        }
    }

    #[test]
    fn focus_group_lists_double_and_triple_click_selection() {
        let focus = in_group(Group::Focus);
        assert!(focus.iter().any(|s| s.keys == "2× / 3× click"
            && s.desc.contains("word")
            && s.desc.contains("line")));
    }

    #[test]
    fn footer_advertises_global_single_line_scroll() {
        assert!(
            footer_subset()
                .iter()
                .any(|s| s.keys == "Alt+K / Alt+J" && s.label == "line")
        );
    }
}
