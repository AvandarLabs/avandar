//! Borrowed surfaces over dif's terminal and cursor-driven markdown panes.

use std::ops::RangeInclusive;

use ratatui::layout::Rect;
use ratatui_mouse::{
    ContentPoint, ContentRange, LineSurface, ScrollPosition, SelectableSurface, SurfaceSet,
    Vt100Surface, WordCharacters,
};

use crate::tui::{guide::Guide, main_diff_view::MainDiffView, mouse::Target};

pub(super) struct PaneSurfaces<'a> {
    pub(super) view: MainDiffView,
    pub(super) agent: Option<Vt100Surface<'a>>,
    pub(super) log: Option<Vt100Surface<'a>>,
    pub(super) markdown: Option<MarkdownSurface<'a>>,
}

impl SurfaceSet<Target> for PaneSurfaces<'_> {
    fn surface_mut(&mut self, target: &Target) -> Option<&mut dyn SelectableSurface> {
        match *target {
            Target::Agent => self
                .agent
                .as_mut()
                .map(|surface| surface as &mut dyn SelectableSurface),
            Target::Main(MainDiffView::Log) if self.view == MainDiffView::Log => self
                .log
                .as_mut()
                .map(|surface| surface as &mut dyn SelectableSurface),
            Target::Main(view) if self.view == view => self
                .markdown
                .as_mut()
                .map(|surface| surface as &mut dyn SelectableSurface),
            _ => None,
        }
    }
}

pub(super) struct MarkdownSurface<'a> {
    pub(super) guide: &'a mut Guide,
    pub(super) area: Rect,
}

impl MarkdownSurface<'_> {
    fn with_lines<R>(&self, f: impl FnOnce(&mut LineSurface<'_, String>) -> R) -> R {
        let mut scroll = ScrollPosition::default();
        f(&mut LineSurface::new(
            self.guide.lines(),
            &mut scroll,
            self.area.height,
        ))
    }
}

impl SelectableSurface for MarkdownSurface<'_> {
    fn origin(&self) -> ContentPoint {
        let (line, column) = self.guide.scroll();
        ContentPoint {
            line: i64::from(line),
            column: u32::from(column),
        }
    }

    fn line_bounds(&self) -> RangeInclusive<i64> {
        self.with_lines(|lines| lines.line_bounds())
    }

    fn character_at(&mut self, point: ContentPoint) -> ContentRange {
        self.with_lines(|lines| lines.character_at(point))
    }

    fn word_at(
        &mut self,
        point: ContentPoint,
        word_characters: &WordCharacters,
    ) -> Option<ContentRange> {
        self.with_lines(|lines| lines.word_at(point, word_characters))
    }

    fn line_at(&mut self, line: i64) -> ContentRange {
        self.with_lines(|lines| lines.line_at(line))
    }

    fn text(&mut self, range: ContentRange) -> String {
        self.with_lines(|lines| lines.text(range))
    }

    fn scroll_by(&mut self, rows: i32) -> i32 {
        self.guide.scroll_selection_by(rows)
    }
}
