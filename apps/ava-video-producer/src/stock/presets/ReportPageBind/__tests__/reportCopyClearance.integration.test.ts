/** Every word stays inside its own paper and clear of whatever paints later. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertClearCopy } from "./assertClearCopy";
import { getInkBox, hasOverlap, type PaintedText } from "./ReportPaint";
import {
  canDraw,
  drawReport,
  getFrames,
  getReportFrame,
  INPUTS,
  WIDE_BODIES,
  type ThemeName,
} from "./reportStage";

const BUILT_IN_THEMES: ThemeName[] = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

function _isPageNumber({ markers }: PaintedText): boolean {
  return "data-page-number" in markers;
}

BUILT_IN_THEMES.forEach((themeName) => {
  test(`every word is inside its own paper from first paint under ${themeName}`, () => {
    Object.entries(INPUTS).forEach(([name, input]) => {
      if (!canDraw({ themeName, inputName: name })) {
        return;
      }
      getFrames({ from: 12, to: 166, step: 2 }).forEach((frame) => {
        const report = getReportFrame({ input, frame, themeName });
        assertClearCopy({ report, context: `${name} f${frame}` });
      });
    });
  });
});

test("the drop crosses neither the tray label nor its slot", () => {
  Object.entries(INPUTS).forEach(([name, input]) => {
    getFrames({ from: 81, to: 167 }).forEach((frame) => {
      const { papers, texts } = getReportFrame({ input, frame });
      const label = texts.find(({ markers }) => {
        return "data-destination" in markers;
      });
      assert.ok(label, `${name} f${frame}: the tray label must be painted`);
      const lowest = Math.max(
        ...papers.map((paper) => {
          return getInkBox(paper).bottom;
        }),
      );
      assert.ok(
        lowest <= label.top,
        `${name} f${frame}: pages reach ${lowest}, label starts ${label.top}`,
      );
    });
  });
});

test("the lip covers only the last page's empty bottom strip", () => {
  Object.entries(INPUTS).forEach(([name, input]) => {
    getFrames({ from: 91, to: 132, step: 0.25 }).forEach((frame) => {
      const { lip, texts } = getReportFrame({ input, frame });
      assert.ok(lip, `${name} f${frame}: the lip must be painted`);
      texts
        .filter(({ markers }) => {
          return !("data-destination" in markers);
        })
        .forEach((text) => {
          assert.ok(
            text.bottom <= getInkBox(lip).top,
            `${name} f${frame}: the lip covers "${text.label}"`,
          );
        });
    });
  });
});

test("each page number stands clear of the accent line and the copy", () => {
  Object.entries(INPUTS).forEach(([name, input]) => {
    getFrames({ from: 43, to: 150 }).forEach((frame) => {
      const { shapes, texts } = getReportFrame({ input, frame });
      const lines = shapes.filter(({ markers }) => {
        return "data-page" in markers && !("data-page-paper" in markers);
      });
      texts.filter(_isPageNumber).forEach((number) => {
        lines.forEach((line) => {
          assert.equal(
            hasOverlap(number, getInkBox(line)),
            false,
            `${name} f${frame}: number ${number.label} touches a line`,
          );
        });
      });
    });
    const numbers = getReportFrame({ input, frame: 150 }).texts.filter(
      _isPageNumber,
    );
    assert.deepEqual(
      numbers.map(({ text }) => {
        return text;
      }),
      input.showPageNumbers
        ? input.sections.map((_, index) => {
            return String(index + 1);
          })
        : [],
      name,
    );
  });
});

test("Classic keeps its authored type sizes and leading", () => {
  const dense = INPUTS[WIDE_BODIES];
  const markup = drawReport({ input: dense, frame: 150 });
  const sizes = [...markup.matchAll(/<text[^>]* font-size="([^"]+)"/g)].map(
    ([, size]) => {
      return Number(size);
    },
  );
  assert.deepEqual(
    [...new Set(sizes)].sort((first, second) => {
      return first - second;
    }),
    [12, 14, 18, 24],
  );
  const steps = [...markup.matchAll(/<tspan[^>]* dy="([^"]+)"/g)]
    .map(([, step]) => {
      return Number(Number(step).toFixed(3));
    })
    .filter(Boolean);
  assert.deepEqual([...new Set(steps)].sort(), [18.2, 31.2]);
});
