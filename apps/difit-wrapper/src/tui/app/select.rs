//! Route controller outcomes into dif's panes, views, and clipboard.

use std::time::Instant;

use crossterm::event::{Event, MouseButton};
use ratatui::layout::Position;
use ratatui_mouse::{
    HighlightRects, HitAreas, MouseController, MouseOutcome, MouseReport, SurfaceSet, Vt100Surface,
};

use crate::tui::{main_diff_view::MainDiffView, mouse::Target};

use super::{App, Panel};

mod surfaces;
use surfaces::{LogSurface, MarkdownSurface, PaneSurfaces};

impl App {
    /// Whether a keyboard-driven modal (start-review, help, palette) is open.
    #[must_use]
    pub const fn modal_open(&self) -> bool {
        self.start_review.is_some() || self.help_open || self.palette.is_some()
    }

    /// Advance the mouse controller while input is idle as well as after events.
    pub(in crate::tui) fn tick_mouse(&mut self, now: Instant) {
        if self.modal_open() {
            self.mouse.cancel_gesture();
        }
        self.with_surfaces(|mouse, areas, surfaces| {
            let _ = mouse.tick(now, areas, surfaces);
        });
    }

    /// Route input using the last drawn hit areas, with modal input owned by dif.
    pub(in crate::tui) fn route_mouse(
        &mut self,
        event: &Event,
        now: Instant,
        copy: &mut impl FnMut(&str) -> anyhow::Result<()>,
    ) -> bool {
        if self.modal_open() {
            self.mouse.cancel_gesture();
            return false;
        }
        let report = self.with_surfaces(|mouse, areas, surfaces| {
            mouse.handle_event(event, now, areas, surfaces)
        });
        let consumed = !matches!(report.outcome, MouseOutcome::Ignored);
        self.apply_mouse_report(report, now, copy);
        consumed
    }

    /// Start keyboard selection in the focused pane.
    pub(super) fn select_text(&mut self) {
        let target = match self.focus {
            Panel::Difit => Target::Main(self.active_diff_view),
            Panel::Llm => Target::Agent,
        };
        self.with_surfaces(|mouse, areas, surfaces| {
            let _ = mouse.enter_select_mode(target, None, areas, surfaces);
        });
    }

    /// Where to draw the keyboard selection cursor in the current frame.
    pub(in crate::tui) fn select_mode_position(&mut self) -> Option<Position> {
        if self.modal_open() || self.mouse.select_mode_target().is_none() {
            return None;
        }
        self.with_surfaces(|mouse, areas, surfaces| {
            let target = mouse.select_mode_target()?;
            let area = areas.area_of(target)?;
            let origin = surfaces.surface_mut(target)?.origin();
            mouse.select_mode_cursor()?.to_screen_position(area, origin)
        })
    }

    fn apply_mouse_report(
        &mut self,
        report: MouseReport<Target>,
        now: Instant,
        copy: &mut impl FnMut(&str) -> anyhow::Result<()>,
    ) {
        match report.pressed_target {
            Some(Target::Main(_)) => self.focus_difit(),
            Some(Target::Agent) => self.focus_llm(),
            _ => {}
        }
        match report.outcome {
            MouseOutcome::Clicked {
                target: Target::Tab(view),
                press,
            } if press.button == MouseButton::Left => {
                self.set_main_view(view);
            }
            MouseOutcome::Wheel { target, rows, .. } => {
                let panel = match target {
                    Target::Main(view) if view == self.active_diff_view => Panel::Difit,
                    Target::Agent => Panel::Llm,
                    _ => return,
                };
                let count = rows.unsigned_abs() as usize;
                if rows < 0 {
                    self.scroll_panel_up(panel, count);
                } else if rows > 0 {
                    self.scroll_panel_down(panel, count);
                }
            }
            MouseOutcome::Forward {
                target: Target::Agent,
                bytes,
            } => {
                if let Some(pane) = &self.llm {
                    pane.send(bytes);
                }
            }
            MouseOutcome::Copy { text, .. } => {
                let notice = match copy(&text) {
                    Ok(()) => format!("Copied {} characters", text.chars().count()),
                    Err(e) => format!("Copy failed: {e:#}"),
                };
                self.notice = Some((notice, now));
            }
            _ => {}
        }
    }

    /// Project only the selection belonging to a currently drawn surface.
    pub(in crate::tui) fn selection_highlight(&mut self) -> Option<HighlightRects> {
        if self.modal_open() {
            return None;
        }
        self.with_surfaces(|mouse, areas, surfaces| {
            let selection = mouse.selection()?;
            let target = selection.target();
            let area = areas.area_of(target)?;
            let origin = surfaces.surface_mut(target)?.origin();
            Some(HighlightRects::from_range(selection.range(), origin, area))
        })
    }

    fn with_surfaces<R>(
        &mut self,
        f: impl FnOnce(&mut MouseController<Target>, &HitAreas<Target>, &mut PaneSurfaces<'_>) -> R,
    ) -> R {
        let mut agent = self.llm.as_ref().and_then(|pane| pane.parser.write().ok());
        let mut log = (self.active_diff_view == MainDiffView::Log)
            .then(|| self.difit.parser.write().ok())
            .flatten();
        let guide = match self.active_diff_view {
            MainDiffView::TestPlan => Some(&mut self.test_plan),
            MainDiffView::Guide => Some(&mut self.guide),
            MainDiffView::Log => None,
        };
        let main_area = self.hit_areas.area_of(&Target::Main(self.active_diff_view));
        let mut surfaces = PaneSurfaces {
            view: self.active_diff_view,
            agent: agent
                .as_mut()
                .map(|parser| Vt100Surface::new(parser.screen_mut())),
            log: log
                .as_mut()
                .map(|parser| LogSurface(Vt100Surface::new(parser.screen_mut()))),
            markdown: guide
                .filter(|guide| !guide.lines().is_empty())
                .zip(main_area)
                .map(|(guide, area)| MarkdownSurface { guide, area }),
        };
        let result = f(&mut self.mouse, &self.hit_areas, &mut surfaces);
        drop(agent);
        drop(log);
        result
    }
}

#[cfg(test)]
#[path = "select_tests.rs"]
mod tests;
