/** The document changes from the current draft to the saved one at once. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  drawRevision,
  getContents,
  getRevisionInk,
  INPUTS,
} from "./revisionStage";
import { getMarkedShapes } from "./SvgInk";
import {
  FINISHING_THEME_NAMES,
  getFrames,
  getLoopFadeFrame,
  getThemeTokens,
  THEME_NAMES,
} from "./themeStage";

/** The lines the document shows, read from the marker on its group. */
function _getContent(markup: string): string | undefined {
  return markup.match(/data-current-content="([^"]*)"/)?.[1];
}

/** Which gutters carry a mark, and how the marks look. */
function _getMarks(options: Parameters<typeof getRevisionInk>[0]) {
  const shapes = getMarkedShapes({
    ink: getRevisionInk(options),
    marker: "change-notch",
  });
  return {
    lines: [
      ...new Set(
        shapes.map(({ markers }) => {
          return Number(markers["data-change-notch"]);
        }),
      ),
    ],
    colors: [
      ...new Set(
        shapes.map(({ stroke }) => {
          return stroke;
        }),
      ),
    ],
    opacities: [
      ...new Set(
        shapes.map(({ opacity }) => {
          return opacity;
        }),
      ),
    ],
  };
}

Object.keys(INPUTS).forEach((inputName) => {
  const { statusLabels } = INPUTS[inputName];
  const { previous, restored } = getContents(inputName);

  test(`${inputName}: every line and the status change between f90 and f91`, () => {
    getFrames({ from: 12, to: 167 }).forEach((frame) => {
      const isRestored = frame >= 91;
      const markup = drawRevision({ frame, inputName });
      assert.equal(
        _getContent(markup),
        isRestored ? restored : previous,
        `f${frame}`,
      );
      if (statusLabels.current !== statusLabels.restored) {
        assert.equal(
          markup.includes(`aria-label="${statusLabels.restored}"`),
          isRestored,
          `f${frame}`,
        );
        assert.equal(
          markup.includes(`aria-label="${statusLabels.current}"`),
          !isRestored,
          `f${frame}`,
        );
      }
    });
    assert.equal(
      _getContent(drawRevision({ frame: 90.99, inputName })),
      previous,
    );
  });
});

test("the commit stays on f91 at every tempo", () => {
  const { previous, restored } = getContents("default");
  THEME_NAMES.forEach((themeName) => {
    [90, 90.75, 91].forEach((frame) => {
      assert.equal(
        _getContent(drawRevision({ frame, themeName })),
        frame < 91 ? previous : restored,
        `f${frame} under ${themeName}`,
      );
    });
  });
});

test("only lines that differ from the saved version are marked at the commit", () => {
  assert.deepEqual(_getMarks({ frame: 91 }).lines, [0, 1]);
  assert.deepEqual(
    _getMarks({ frame: 91, inputName: "restore Draft B" }).lines,
    [0],
  );
  assert.deepEqual(
    _getMarks({ frame: 91, inputName: "three lines from one" }).lines,
    [0, 1, 2],
  );
});

THEME_NAMES.forEach((themeName) => {
  test(`no mark is painted before the commit, and all of them light up on it, under ${themeName}`, () => {
    [12, 36, 44, 60, 90, 90.75].forEach((frame) => {
      Object.keys(INPUTS).forEach((inputName) => {
        assert.deepEqual(
          _getMarks({ frame, inputName, themeName }).lines,
          [],
          `${inputName} f${frame}`,
        );
      });
    });
    const { color } = getThemeTokens({
      themeName,
      presetId: "revision-restore",
    });
    assert.deepEqual(_getMarks({ frame: 91, themeName }), {
      lines: [0, 1],
      colors: [color.highlight],
      opacities: [1],
    });
  });
});

test("two removed lines leave together, with no labels, marks or drawer", () => {
  const options = { inputName: "one line from three" };
  const count = ({ frame, label }: { frame: number; label: string }) => {
    return drawRevision({ ...options, frame }).split(`aria-label="${label}"`)
      .length;
  };
  // Each removed line is painted in the document and in its saved card.
  ["Two", "Three"].forEach((label) => {
    assert.equal(
      count({ frame: 90, label }) - count({ frame: 91, label }),
      1,
      label,
    );
  });
  const committed = drawRevision({ ...options, frame: 91 });
  assert.match(committed, /data-storage-recess="true"/);
  assert.doesNotMatch(
    committed,
    /data-storage-drawer|data-change-notch|aria-label="(?:Old|Later)"/,
  );
});

test("everything the commit paints holds from f91 to the loop fade", () => {
  Object.keys(INPUTS).forEach((inputName) => {
    const committed = drawRevision({ frame: 91, inputName });
    getFrames({ from: 91, to: 168 }).forEach((frame) => {
      assert.equal(
        drawRevision({ frame, inputName }),
        committed,
        `${inputName} f${frame}`,
      );
    });
  });
  // The outline has landed on the document for good.
  assert.ok(
    getMarkedShapes({
      ink: getRevisionInk({ frame: 168 }),
      marker: "restoring-id",
    }).length > 0,
  );
});

FINISHING_THEME_NAMES.forEach((themeName) => {
  test(`the commit holds from f91 to the loop fade under ${themeName}`, () => {
    const fadeAt = getLoopFadeFrame({
      themeName,
      presetId: "revision-restore",
    });
    const committed = drawRevision({ frame: 91, themeName });
    getFrames({ from: 91, to: fadeAt }).forEach((frame) => {
      assert.equal(drawRevision({ frame, themeName }), committed, `f${frame}`);
    });
  });
});
