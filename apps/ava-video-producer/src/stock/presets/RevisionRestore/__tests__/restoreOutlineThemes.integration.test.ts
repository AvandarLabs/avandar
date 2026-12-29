/** The outline takes the same one-way trip, in time, under every theme. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  assertClearOfCopy,
  assertSameBox,
  DOCUMENT,
  getBounds,
  getOutline,
  getOutlineLengths,
  isHandDrawn,
  STRAY,
} from "./outlineInk";
import { getRevisionInk } from "./revisionStage";
import { getMarkedShapes } from "./SvgInk";
import { getFrames, THEME_NAMES } from "./themeStage";

function _assertWaitsForCards(themeName: string): void {
  ["default", "third of four cards"].forEach((inputName) => {
    const options = { themeName, inputName };
    assert.deepEqual(getOutline({ ...options, frame: 43 }), []);
    const cards = getMarkedShapes({
      ink: getRevisionInk({ ...options, frame: 44 }),
      marker: "history-id",
    });
    assert.ok(cards.length > 0);
    cards.forEach(({ opacity }) => {
      assert.equal(opacity, 1, inputName);
    });
  });
}

function _assertCompletes(themeName: string): void {
  const { document, card } = getOutlineLengths({ frame: 90, themeName });
  assert.equal(card, 0);
  // The rounded corners cut a little off the frame's 1,240 units.
  assert.ok(document > 1200, `${document}`);
  assertSameBox({
    actual: getBounds(getOutline({ frame: 90, themeName })),
    expected: DOCUMENT,
    context: themeName,
  });
  if (!isHandDrawn(themeName)) {
    assert.ok(
      getOutlineLengths({ frame: 89, themeName }).document < document,
      "complete too early",
    );
  }
}

function _assertOneWay(themeName: string): void {
  getFrames({ from: 43.75, to: 91, step: 0.25 }).reduce(
    (previous, frame) => {
      const lengths = getOutlineLengths({ frame, themeName });
      // Two pen passes, each ending up to 1.5 units off at both ends.
      const slack = isHandDrawn(themeName) ? 4 * STRAY : 1e-6;
      if (previous.card > 0) {
        assert.ok(lengths.card <= previous.card + slack, `f${frame}`);
      }
      assert.ok(lengths.document >= previous.document - slack, `f${frame}`);
      return lengths;
    },
    { document: 0, card: 0 },
  );
}

function _assertClearsCopy(themeName: string): void {
  ["default", "first card under the widest heading", "dense"].forEach(
    (inputName) => {
      assertClearOfCopy({
        inputName,
        themeName,
        // The picture holds from f91 on, so the sweep ends there.
        frames: [...getFrames({ from: 44, to: 90, step: 2 }), 91],
      });
    },
  );
}

THEME_NAMES.forEach((themeName) => {
  test(`the outline waits for every saved card until f44 under ${themeName}`, () => {
    _assertWaitsForCards(themeName);
  });

  test(`the outline is complete on the document before the commit under ${themeName}`, () => {
    _assertCompletes(themeName);
  });

  test(`the outline only ever moves from the card to the document under ${themeName}`, () => {
    _assertOneWay(themeName);
  });

  test(`the outline clears all copy under ${themeName}`, () => {
    _assertClearsCopy(themeName);
  });
});

/** The first quarter frame on which each saved card is visible. */
function _getCardCues(themeName: string): number[] {
  const frames = getFrames({ from: 12, to: 44, step: 0.25 });
  const visible = frames.map((frame) => {
    return getMarkedShapes({
      ink: getRevisionInk({ frame, themeName }),
      marker: "history-id",
    }).map(({ markers }) => {
      return markers["data-history-id"];
    });
  });
  return ["v1", "v2", "v3"].map((id) => {
    return frames[
      visible.findIndex((ids) => {
        return ids.includes(id);
      })
    ];
  });
}

test("the saved cards follow each other by the theme's list stagger", () => {
  const steps = {
    classic: 2,
    "together-stagger": 0,
    "loose-stagger": 4,
    "list-stagger-5": 5,
  };
  Object.entries(steps).forEach(([themeName, step]) => {
    const [first, second, third] = _getCardCues(themeName);
    assert.deepEqual([second - first, third - second], [step, step], themeName);
  });
});

test("a hand-drawn outline follows the document into its square corners", () => {
  // The slate has the roundest corners wherever lines are smooth.
  const options = { frame: 90, inputName: "one line from three" };
  const { left, top, right, bottom } = DOCUMENT;
  const getFarthestCorner = (themeName: string) => {
    const points = getOutline({ ...options, themeName }).flatMap(
      ({ lines }) => {
        return lines.flat();
      },
    );
    const distances = [left, right].flatMap((x) => {
      return [top, bottom].map((y) => {
        return Math.min(
          ...points.map((point) => {
            return Math.hypot(point.x - x, point.y - y);
          }),
        );
      });
    });
    return Math.max(...distances);
  };
  assert.ok(getFarthestCorner("rough-lines") <= 2 * STRAY);
  assert.ok(getFarthestCorner("wildest-lines") <= 2 * STRAY);
  assert.ok(getFarthestCorner("classic") > 2 * STRAY);
});
