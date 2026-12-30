/** The report lands and holds still under the extremes a theme may ask for. */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getInkBox, type Box, type ReportFrame } from "./ReportPaint";
import {
  canDraw,
  drawReport,
  getContactFrame,
  getReportFrame,
  getThemeParts,
  INPUTS,
  THEME_NAMES,
} from "./reportStage";

/** Everything inked by the parts of one frame that carry a marker. */
function _getReach({
  report,
  marker,
}: Readonly<{ report: ReportFrame; marker: string }>): Box[] {
  return report.shapes
    .filter(({ markers }) => {
      return marker in markers;
    })
    .map(getInkBox);
}

/** Every input whose copy the theme's fonts can draw. */
function _getDrawableInputs(themeName: string) {
  return Object.entries(INPUTS).filter(([inputName]) => {
    return canDraw({ themeName, inputName });
  });
}

THEME_NAMES.forEach((themeName) => {
  test(`the drawn hold is one still picture under ${themeName}`, () => {
    const lastFrame = 179 - getThemeParts(themeName).motion.loopFade.graphic;
    _getDrawableInputs(themeName).forEach(([inputName, input]) => {
      const settled = drawReport({ input, frame: lastFrame, themeName });
      [12, 11.5, 6, 1].forEach((early) => {
        const frame = lastFrame - early;
        assert.equal(
          drawReport({ input, frame, themeName }),
          settled,
          `${inputName} f${frame}`,
        );
      });
    });
  });
});

THEME_NAMES.forEach((themeName) => {
  test(`nothing touches the tray before the report lands under ${themeName}`, () => {
    _getDrawableInputs(themeName).forEach(([inputName, input]) => {
      const contact = getContactFrame({ themeName, input });
      [14, 8, 4, 1, 0.25].forEach((early) => {
        const frame = contact - early;
        const report = getReportFrame({ input, frame, themeName });
        const context = `${inputName} f${frame}`;
        const pages = _getReach({ report, marker: "data-page" });
        const tray = _getReach({ report, marker: "data-destination" });
        const lowest = Math.max(...pages.map(prop("bottom")));
        const edge = Math.min(...tray.map(prop("top")));
        assert.ok(lowest < edge, `${context}: pages ${lowest}, tray ${edge}`);
        assert.equal(report.lip, undefined, `${context}: the lip is closed`);
        assert.equal(
          _getReach({ report, marker: "data-contact-edge" }).length,
          0,
          context,
        );
        assert.equal(report.papers.length, input.sections.length, context);
      });
    });
  });

  test(`the lip closes over the last page as it lands under ${themeName}`, () => {
    _getDrawableInputs(themeName).forEach(([inputName, input]) => {
      const frame = getContactFrame({ themeName, input });
      const { lip, papers } = getReportFrame({ input, frame, themeName });
      const last = papers[papers.length - 1];
      assert.ok(lip, `${inputName} f${frame}: the lip must close`);
      assert.ok(
        lip.top < last.bottom && last.bottom < lip.bottom,
        `${inputName} f${frame}: page ${last.bottom}, lip ${lip.top}`,
      );
    });
  });
});
