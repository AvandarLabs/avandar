import assert from "node:assert/strict";
import test from "node:test";
import {
  getCutPaint,
  getMeetingTexts,
  makeTrackedExtremes,
} from "../../../graphics-data/DataPipeline/__tests__/stockBounds";
import { THEME_ROWS } from "../../../graphics-data/DataPipeline/__tests__/stockDrawing";
import { COHORTS, readCohort } from "./cohortDrawing";

/** The picture without the loop fade around it, which a theme may slow down. */
function _getPicture(options: Parameters<typeof readCohort>[0]): string {
  const [picture] = readCohort(options).all("svg > g > g");
  return picture.outerHTML;
}

test("the final count, its legend and a still picture arrive together", () => {
  THEME_ROWS.forEach((extreme) => {
    COHORTS.forEach(([name, input]) => {
      const label = `${extreme.name}: ${name}`;
      const getLegendOpacity = (frame: number) => {
        const drawing = readCohort({ frame, input, extreme });
        return drawing.opacity(drawing.all("[data-cohort-legend]")[0]);
      };
      assert.equal(getLegendOpacity(93.75), 0, label);
      assert.equal(getLegendOpacity(94), 1, label);
      const final = readCohort({ frame: 94, input, extreme });
      assert.equal(final.all("[data-cohort-ring]").length, 0, label);
      const held = _getPicture({ frame: 94, input, extreme });
      [94.25, 100, 149].forEach((frame) => {
        assert.equal(_getPicture({ frame, input, extreme }), held, label);
      });
    });
  });
});

test("nothing is cut by the frame or runs into its neighbor", () => {
  THEME_ROWS.forEach((extreme) => {
    COHORTS.forEach(([name, input]) => {
      const drawing = readCohort({ frame: 150, input, extreme });
      const label = `${extreme.name}: ${name}`;
      assert.deepEqual(getCutPaint(drawing), [], label);
      assert.deepEqual(getMeetingTexts(drawing), [], label);
    });
  });
});

test("texts never meet, however loose their letters are", () => {
  makeTrackedExtremes(["3xs"]).forEach((extreme) => {
    COHORTS.forEach(([name, input]) => {
      const drawing = readCohort({ frame: 150, input, extreme });
      const label = `${extreme.name}: ${name}`;
      assert.deepEqual(getMeetingTexts(drawing), [], label);
      assert.deepEqual(getCutPaint(drawing), [], label);
    });
  });
});

test("the cohort and its first count are plainly seen on their cues", () => {
  THEME_ROWS.forEach((extreme) => {
    const getOpacities = (frame: number) => {
      const drawing = readCohort({ frame, extreme });
      const [heading] = drawing.all("text");
      const [dot] = drawing.all("[data-cohort-dot]");
      return [drawing.opacity(heading), drawing.opacity(dot)];
    };
    assert.deepEqual(getOpacities(11.75), [0, 0], extreme.name);
    getOpacities(12).forEach((opacity) => {
      assert.ok(opacity >= 0.3, `${extreme.name}: ${opacity}`);
    });
  });
});
