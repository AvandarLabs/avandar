/** The saved history never changes, and all copy stays readable. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountReportInDom } from "../../ReportPageBind/__tests__/mountReportInDom";
import {
  drawRevision,
  getRevisionInk,
  INPUTS,
  makeRevisionElement,
} from "./revisionStage";
import { getMarkedShapes, hasOverlap, hasStrokeInBox } from "./SvgInk";
import { getFrames, THEME_NAMES } from "./themeStage";

type Options = Parameters<typeof getRevisionInk>[0];

const DOCUMENT_BOTTOM = 340;

/** Every text and shape of the saved history, without the moving outline. */
function _getHistory(options: Options) {
  const { shapes, texts } = getRevisionInk(options);
  return {
    texts: texts.filter(({ top }) => {
      return top > DOCUMENT_BOTTOM;
    }),
    shapes: shapes.filter(({ top, markers }) => {
      return top > DOCUMENT_BOTTOM && !("data-restoring-id" in markers);
    }),
  };
}

Object.keys(INPUTS).forEach((inputName) => {
  test(`${inputName}: the saved cards are the same from the reveal to the loop fade`, () => {
    const getPicture = (frame: number) => {
      const { texts, shapes } = _getHistory({ frame, inputName });
      return {
        texts: texts.map(({ label, left, top, right, bottom }) => {
          return { label, left, top, right, bottom };
        }),
        shapes,
      };
    };
    const revealed = getPicture(43);
    assert.equal(
      revealed.shapes.filter(({ markers }) => {
        return "data-history-id" in markers;
      }).length,
      INPUTS[inputName].revisions.length,
    );
    getFrames({ from: 44, to: 179 }).forEach((frame) => {
      assert.deepEqual(getPicture(frame), revealed, `f${frame}`);
    });
  });
});

/** Asserts that every text of a frame is clear of every other text and line. */
function _assertReadable(options: Options): void {
  const ink = getRevisionInk(options);
  const context = JSON.stringify(options);
  const [document] = ink.shapes.filter(({ markers, tag }) => {
    return "data-surface" in markers && tag === "rect";
  });
  const { texts } = ink;
  texts.forEach((text, index) => {
    texts.slice(index + 1).forEach((other) => {
      assert.equal(
        hasOverlap(text, other),
        false,
        `${context}: "${text.label}" runs into "${other.label}"`,
      );
    });
    ink.shapes
      .filter(({ markers }) => {
        // Cards are painted over the drawer's rail behind them.
        return !("data-storage-drawer" in markers);
      })
      .forEach((shape) => {
        assert.equal(
          hasStrokeInBox({ shape, box: text }),
          false,
          `${context}: ${shape.tag} ${JSON.stringify(shape.markers)} crosses "${text.label}"`,
        );
      });
  });
  if (document) {
    texts
      .filter(({ top }) => {
        return top > document.top && top < document.bottom;
      })
      .forEach(({ bottom, right, label }) => {
        assert.ok(bottom <= document.bottom, `${context}: "${label}" leaves`);
        assert.ok(right <= document.right, `${context}: "${label}" leaves`);
      });
  }
}

THEME_NAMES.forEach((themeName) => {
  test(`no text meets another text or a line under ${themeName}`, () => {
    Object.keys(INPUTS).forEach((inputName) => {
      [36, 90, 91, 150].forEach((frame) => {
        _assertReadable({ frame, inputName, themeName });
      });
    });
  });
});

test("wrapped copy keeps the theme's leading wherever its slot has room", () => {
  /** The steps between two lines among the texts with this wording. */
  const getLeading = ({
    label,
    size,
    ...options
  }: Options & { label: string; size: number }) => {
    const steps = drawRevision(options)
      .split("</text>")
      .filter((markup) => {
        return (
          markup.includes(`aria-label="${label}"`) &&
          markup.includes(`font-size="${size}"`)
        );
      })
      .flatMap((markup) => {
        return Array.from(markup.matchAll(/ dy="([\d.]+)"/g), ([, step]) => {
          return Number(step);
        });
      });
    return [...new Set(steps.filter(Boolean))].sort((first, second) => {
      return first - second;
    });
  };
  // The dense card's lines: 12 units of type on several lines, 43 units apart.
  const line = "W".repeat(24);
  const options = { frame: 150, inputName: "dense" };
  assert.deepEqual(getLeading({ ...options, label: line, size: 12 }), [
    12 * 1.3,
  ]);
  assert.deepEqual(
    getLeading({
      ...options,
      inputName: "third of four cards",
      label: "@".repeat(24),
      size: 16,
    }),
    [16 * 1.3],
  );
  const loose = getLeading({
    ...options,
    themeName: "data-line-height-3.5",
    label: line,
    size: 12,
  });
  // Every line gets the same room, so a card's last line is no looser.
  assert.equal(loose.length, 1);
  assert.ok(loose[0] > 12 * 1.3 && loose[0] < 12 * 3.5, `${loose}`);
});

test("the outline and the document share one edge while the marks settle", () => {
  const ink = getRevisionInk({ frame: 91 });
  assert.ok(getMarkedShapes({ ink, marker: "restoring-id" }).length > 0);
  assert.deepEqual(
    getMarkedShapes({
      ink: getRevisionInk({ frame: 110 }),
      marker: "restoring-id",
    }),
    [],
  );
  // Nothing invisible stays behind either.
  assert.doesNotMatch(
    drawRevision({ frame: 110 }),
    /data-restoring-id|data-change-notch/,
  );
});

/** Forward, backward and scattered seeks across every cue. */
const SEEKS = [
  12, 36, 44, 61, 83.5, 90, 91, 110, 150, 179, 91, 90, 60, 43, 0, 120, 70.25,
  167, 45, 90.75,
];

test("one mounted clip seeks to the same picture as a fresh drawing", async (context) => {
  const clip = mountReportInDom(context);
  const visits = ["classic", "slow-tempo", "wildest-lines"].flatMap(
    (themeName) => {
      return ["default", "one line from three", "dense"].flatMap(
        (inputName) => {
          return SEEKS.map((frame) => {
            return { themeName, inputName, frame };
          });
        },
      );
    },
  );
  await visits.reduce(async (previous, visit) => {
    await previous;
    const element = makeRevisionElement(visit);
    assert.equal(
      await clip.draw(element),
      await clip.drawFresh(element),
      JSON.stringify(visit),
    );
  }, Promise.resolve());
});
