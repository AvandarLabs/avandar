import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getUnion,
  isInside,
  isOverlapping,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { BACKFILL_INPUT_NAMES, BACKFILL_INPUTS } from "./backfillInputs";
import {
  backfillStage,
  getInkOf,
  getLateIds,
  getWords,
  readInk,
  readWords,
} from "./backfillStage";
import type { Input } from "../SurveillanceReportingBackfill.schema";

const { draw, getTheme, paintThemes } = backfillStage;

/** Bars and the fills of cards and chips are what words may stand on. */
function _isLine({ left, right, top, bottom }: Ink): boolean {
  return right - left <= 13 || bottom - top <= 13;
}

/**
 * What a line surely covers. A hand-drawn one is slanted and bent, so it
 * fills less than the box around it.
 */
function _getLineBox(ink: Ink): Ink {
  const isHandDrawn = ink.data["data-rough-shape"] !== undefined;
  const margin = isHandDrawn ? 1 : 0;
  return {
    ...ink,
    left: ink.left + margin,
    top: ink.top + margin,
    right: ink.right - margin,
    bottom: ink.bottom - margin,
  };
}

BACKFILL_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or edges: ${name}`, () => {
    const input = BACKFILL_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [39, 72, 98, 150].forEach((frame) => {
        const where = `${themeName} f${frame}`;
        const markup = draw({ frame, input, themeName });
        const words = readWords(markup);
        const marks = readInk(markup).filter(_isLine).map(_getLineBox);
        words.forEach((word, index) => {
          const { left, top, right, bottom, label } = word;
          assert.ok(
            left >= 0 && top >= 0 && right <= 960 && bottom <= 600,
            `${where} ${label} is off the stage`,
          );
          const struck = [...words.slice(index + 1), ...marks].filter(
            (other) => {
              return isOverlapping(word, other);
            },
          );
          assert.deepEqual(struck, [], `${where} ${label}`);
        });
      });
    });
  });
});

test("an ordinary label is set at the size it had before", () => {
  const sizes = Object.fromEntries(
    getDrawnStockPaintFromMarkup(draw({ frame: 109 })).texts.map(
      ({ label, fontSize }) => {
        return [label, fontSize];
      },
    ),
  );
  const { copy, snapshots, records, eventBins } = BACKFILL_INPUTS.default;
  assert.equal(sizes[copy.context], 16);
  [copy.earlier, copy.revised, snapshots[0].label, snapshots[1].label].forEach(
    (label) => {
      assert.equal(sizes[label], 14, label);
    },
  );
  [copy.axis, copy.unit, records[0].label, eventBins[0].label].forEach(
    (label) => {
      assert.equal(sizes[label], 12, label);
    },
  );
  const { newReports } = copy;
  const tray = getDrawnStockPaintFromMarkup(draw({ frame: 39 })).texts;
  const heading = tray.find(({ label }) => {
    return label === newReports;
  });
  assert.equal(heading?.fontSize, 12);
});

/** The color that is left where one paint after another covers a place. */
function _getGround({
  markup,
  themeName,
  word,
}: Readonly<{
  markup: string;
  themeName: string;
  word: ReturnType<typeof readWords>[number];
}>): string {
  const { ground } = getTheme(themeName).semantic.color;
  return readInk(markup)
    .filter((ink) => {
      return !_isLine(ink) && isOverlapping(word, ink);
    })
    .reduce((behind, { color, opacity }) => {
      return _mix({ color, opacity, behind });
    }, ground);
}

function _mix({
  color,
  opacity,
  behind,
}: Readonly<{ color: string; opacity: number; behind: string }>): string {
  const [ink, back] = [color, behind].map((hex) => {
    return (hex.slice(1).match(/../g) ?? []).map((pair) => {
      return Number.parseInt(pair, 16);
    });
  });
  const alpha = ((ink[3] ?? 255) / 255) * opacity;
  return `#${[0, 1, 2]
    .map((channel) => {
      return Math.round(alpha * ink[channel] + (1 - alpha) * back[channel])
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

test("every word can be read on what is painted under it", () => {
  INK_THEMES.forEach((themeName) => {
    (["default", "dense", "oneColumn"] as const).forEach((name) => {
      const input = BACKFILL_INPUTS[name];
      [39, 70, 84, 109].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const paint = getDrawnStockPaintFromMarkup(markup).texts;
        readWords(markup).forEach((word, index) => {
          const { label, lines } = paint[index];
          const [{ fill, opacity }] = lines;
          assert.equal(label, word.label);
          const ground = _getGround({ markup, themeName, word });
          const contrast = getPaintedContrast({ fill, opacity, ground });
          const where = `${themeName} ${name} f${frame} ${label} ${ground}`;
          assert.ok(contrast >= 4.5, `${where} ${contrast}`);
        });
      });
    });
  });
});

/** The strongest contrast of some lines with the stage. */
function _getLineContrast({
  ink,
  themeName,
}: Readonly<{ ink: readonly Ink[]; themeName: string }>): number {
  const { ground } = getTheme(
    themeName === "white-quiet-marks" ? "classic" : themeName,
  ).semantic.color;
  return Math.max(
    ...ink.map(({ color, opacity }) => {
      return getPaintedContrast({ fill: color, opacity, ground });
    }),
  );
}

test("what waits or is past never stands out more than a landed report", () => {
  [...INK_THEMES, "white-quiet-marks"].forEach((themeName) => {
    const input = BACKFILL_INPUTS.default;
    const [late] = getLateIds(input);
    const getEdge = (frame: number): number => {
      return _getLineContrast({
        themeName,
        ink: getInkOf({
          markup: draw({ frame, input, themeName }),
          attribute: "data-record-token",
          value: late,
        }).filter(({ bottom, top, right, left }) => {
          return right - left < 6 || bottom - top < 6;
        }),
      });
    };
    const outline = _getLineContrast({
      themeName,
      ink: getInkOf({
        markup: draw({ frame: 109, input, themeName }),
        attribute: "data-prior-outline",
      }),
    });
    const [waiting, moving, landed] = [39, 70, 109].map(getEdge);
    const where = `${themeName} ${waiting} ${moving} ${landed} ${outline}`;
    assert.ok(waiting <= landed + 1e-6 && waiting > 1.2, where);
    assert.equal(moving, landed, where);
    assert.ok(outline <= landed + 1e-6 && outline > 1.2, where);
  });
});

test("the row of a report lights up when the report is picked up", () => {
  const input = BACKFILL_INPUTS.default;
  const getColors = ({
    frame,
    attribute,
  }: Readonly<{ frame: number; attribute: string }>): string[] => {
    const markup = draw({ frame, input });
    return input.records.map(({ id }) => {
      const colors = getInkOf({ markup, attribute, value: id })
        .filter(({ left, right }) => {
          return right - left < 6;
        })
        .map(({ color }) => {
          return color;
        });
      return colors[0];
    });
  };
  [14, 39, 61, 63, 74, 77, 89, 109, 150].forEach((frame) => {
    assert.deepEqual(
      getColors({ frame, attribute: "data-record-row" }),
      getColors({ frame, attribute: "data-record-token" }),
      `f${frame}`,
    );
  });
  const waiting = getColors({ frame: 39, attribute: "data-record-row" });
  const flying = getColors({ frame: 70, attribute: "data-record-row" });
  assert.notEqual(flying[2], waiting[2]);
  assert.equal(flying[3], waiting[3]);
});

test("a total and the words beside it stay whole on their card", () => {
  paintThemes.forEach((themeName) => {
    (["default", "widest", "dense"] as const).forEach((name) => {
      const input = BACKFILL_INPUTS[name];
      const markup = draw({ frame: 109, input, themeName });
      ["earlier", "revised"].forEach((value) => {
        const card = getUnion(
          getInkOf({ markup, attribute: "data-snapshot-card", value }),
        )!;
        const onCard = readWords(markup).filter((word) => {
          return isOverlapping(word, card);
        });
        assert.ok(onCard.length >= 3, `${themeName} ${name} ${value}`);
        onCard.forEach((word) => {
          const where = `${themeName} ${name} ${value} ${word.label}`;
          assert.ok(isInside(word, card), where);
        });
      });
    });
  });
});

test("no late report is told twice, and no text is painted twice", () => {
  const input = BACKFILL_INPUTS.default;
  [14, 70, 109].forEach((frame) => {
    const markup = draw({ frame, input });
    input.records.forEach(({ label }) => {
      assert.equal(getWords({ markup, label }).length, 1, `f${frame} ${label}`);
    });
  });
});

/** Three words whose second one fills a line at some length, as it is worst. */
function _getUnbrokenInput(wordLength: number): Input {
  const { dense } = BACKFILL_INPUTS;
  const longest = `界 ${"界".repeat(wordLength)} ${"界".repeat(40)}`.slice(
    0,
    40,
  );
  return {
    ...dense,
    snapshots: [
      { label: longest.slice(0, 32) },
      { label: longest.slice(0, 32) },
    ],
    copy: {
      context: longest,
      axis: longest,
      unit: longest,
      earlier: longest,
      revised: longest,
      newReports: longest,
    },
  };
}

test("the longest words of a script without spaces keep to their rooms", () => {
  Array.from({ length: 38 }, (_, index) => {
    return index + 1;
  }).forEach((wordLength) => {
    const input = _getUnbrokenInput(wordLength);
    [39, 150].forEach((frame) => {
      const markup = draw({ frame, input });
      const words = readWords(markup);
      const cards = ["earlier", "revised"].map((value) => {
        return getUnion(
          getInkOf({ markup, attribute: "data-snapshot-card", value }),
        )!;
      });
      words.forEach((word, index) => {
        const where = `${wordLength} f${frame} ${word.label}`;
        words.slice(index + 1).forEach((other) => {
          assert.ok(!isOverlapping(word, other), `${where} ${other.label}`);
        });
        cards.forEach((card) => {
          const isClear = !isOverlapping(word, card) || isInside(word, card);
          assert.ok(isClear, `${where} ${JSON.stringify([word, card])}`);
        });
      });
      // The heading of the tray is gone at the end. All others stay.
      const numWhole = words.filter(({ label }) => {
        return label.trim() === input.copy.context.trim();
      }).length;
      assert.equal(numWhole, frame === 39 ? 6 : 5, `${wordLength} f${frame}`);
    });
  });
});
