/** Both values are equal until their field's decision, row by row. */
import assert from "node:assert/strict";
import test from "node:test";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import {
  createGraphicTextPatch,
  getSourceWithThemePatch,
} from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  ACCENT,
  getChosenSides,
  getRow,
  getTheme,
  INPUT_NAMES,
  INPUTS,
  makeElement,
  readFrame,
  themeNames,
  type InputName,
} from "./conflictStage";

const MIXED: InputName = "open rows between";

/** The first quarter frame something is painted on. */
function _getCue({
  name,
  isPainted,
  themeName,
}: Readonly<{
  name: InputName;
  themeName?: string;
  isPainted: (frame: ReturnType<typeof readFrame>) => boolean;
}>): number | undefined {
  return getQuarterFrames({ from: 0, to: 120 }).find((frame) => {
    return isPainted(readFrame({ name, frame, themeName }));
  });
}

/** The rows with accented paint at their height. */
function _getAccentedRows({ ink }: ReturnType<typeof readFrame>): number[] {
  return ink
    .filter(({ color }) => {
      return color === ACCENT;
    })
    .map(({ top }) => {
      return Math.floor((top - 106) / 122);
    });
}

test("the two values of a row are equal until its decision", () => {
  INPUT_NAMES.forEach((name) => {
    const { labels } = INPUTS[name];
    [12, 20, 28, 41, 41.75].forEach((frame) => {
      const { cards, texts, ink } = readFrame({ name, frame });
      INPUTS[name].fields.forEach((_, row) => {
        const [left, right] = getRow({ cards, row });
        assert.equal(left.opacity, right.opacity);
        assert.equal(left.texts.length, right.texts.length);
        assert.deepEqual([left.box.left, right.box.left], [44, 500]);
      });
      assert.deepEqual(
        ink.filter(({ color }) => {
          return color === ACCENT;
        }),
        [],
        `${name} f${frame}: early accent`,
      );
      const isDecided = texts.some(({ label, y }) => {
        const isOutside = [labels.selected, labels.unresolved].includes(label);
        return isOutside && (y - 106) % 122 === 111;
      });
      assert.ok(!isDecided, `${name} f${frame}: early decision`);
    });
    assert.deepEqual(readFrame({ name, frame: 11.75 }).ink, [], name);
  });
});

test("resolved rows are decided 6 frames apart and open rows by f62", () => {
  const four: InputName = "right winners on a rail";
  const getAccentCue = ({
    name,
    row,
  }: Readonly<{ name: InputName; row: number }>) => {
    return _getCue({
      name,
      isPainted: (frame) => {
        return _getAccentedRows(frame).includes(row);
      },
    });
  };
  assert.deepEqual(
    [0, 1, 2, 3].map((row) => {
      return getAccentCue({ name: four, row });
    }),
    [42, 48, 54, 60],
  );
  assert.deepEqual(
    [0, 1, 2, 3].map((row) => {
      return getAccentCue({ name: MIXED, row });
    }),
    [undefined, 42, undefined, 48],
  );
  const settled = readFrame({ name: MIXED, frame: 150 });
  const early = readFrame({ name: MIXED, frame: 62 });
  [settled, early].forEach(({ texts, ink }) => {
    const { unresolved } = INPUTS[MIXED].labels;
    const statuses = texts.filter(({ label }) => {
      return label === unresolved;
    });
    assert.equal(statuses.length, 2);
    const braces = ink.filter(({ data }) => {
      return "data-review-field" in data;
    });
    assert.ok(braces.length > 0);
    braces.forEach(({ color, opacity }) => {
      assert.notEqual(color, ACCENT);
      assert.equal(opacity, 1);
    });
  });
});

test("a theme's stagger sets the decisions apart, and none ever merges them", () => {
  const name: InputName = "right winners on a rail";
  const read = (themeName: string): number[] => {
    return [0, 1, 2, 3].map((row) => {
      return _getCue({
        name,
        themeName,
        isPainted: (frame) => {
          return _getAccentedRows(frame).includes(row);
        },
      })!;
    });
  };
  const [together, tempoless, wide] = [
    "together-stagger",
    "tempo-0-together",
    "wide-stagger",
  ].map(read);
  [together, tempoless, wide].forEach((cues) => {
    cues.slice(1).forEach((cue, index) => {
      assert.ok(cue - cues[index] >= 2, JSON.stringify(cues));
    });
  });
  assert.ok(wide[3] > together[3]);
});

test("open rows keep both sides where they are", () => {
  themeNames.forEach((themeName) => {
    const before = readFrame({ name: MIXED, frame: 41, themeName });
    [64, 80.25, 104, 150].forEach((frame) => {
      const after = readFrame({ name: MIXED, frame, themeName });
      [0, 2].forEach((row) => {
        const getSides = ({ cards }: typeof before) => {
          return getRow({ cards, row }).map(({ box, opacity, isClipped }) => {
            return { box, opacity: Math.round(opacity * 1e6), isClipped };
          });
        };
        assert.deepEqual(
          getSides(after),
          getSides(before),
          `${themeName} f${frame}`,
        );
      });
    });
  });
});

test("results are the authored values and hold from f104", () => {
  INPUT_NAMES.forEach((name) => {
    const { fields, sources, labels } = INPUTS[name];
    const { cards, markup } = readFrame({ name, frame: 104 });
    assert.equal(markup, readFrame({ name, frame: 150 }).markup, name);
    getChosenSides(name).forEach((side, row) => {
      if (side < 0) {
        return;
      }
      const chosen = cards.find((card) => {
        return card.row === row && card.source === side;
      });
      const { value } = fields[row].candidates.find(({ sourceId }) => {
        return sourceId === sources[side].id;
      })!;
      const words = chosen?.texts.map(({ label }) => {
        return label;
      });
      assert.ok(words?.includes(labels.result), `${name} row ${row}`);
      assert.ok(value === "" || words?.includes(value), `${name} row ${row}`);
      assert.ok(markup.includes(`data-result-value="${value}"`));
    });
  });
});

test("a bracket leaves every card in its column and a hidden loser an empty slot", () => {
  (["changed", "right winners in brackets"] as const).forEach((name) => {
    const isKept = INPUTS[name].showRetainedAlternatives;
    getQuarterFrames({ from: 42, to: 112 }).forEach((frame) => {
      readFrame({ name, frame }).cards.forEach(({ box, source, isClipped }) => {
        assert.equal(box.left, source === 0 ? 44 : 500, `${name} f${frame}`);
        assert.ok(!isClipped);
      });
    });
    const { cards, texts } = readFrame({ name, frame: 104 });
    getChosenSides(name).forEach((side, row) => {
      const kept = getRow({ cards, row });
      assert.equal(kept.length, isKept ? 2 : 1, name);
      const status = texts.filter(({ label, y }) => {
        return (
          label === INPUTS[name].labels.selected && y === 106 + row * 122 + 111
        );
      });
      assert.equal(status.length, 1);
      assert.equal(status[0].x, (side === 0 ? 44 : 500) + 12);
    });
  });
});

test("the selected text keeps 6 units from the next field's name", () => {
  const { texts } = readFrame({ name: "right winners on a rail", frame: 150 });
  const statuses = texts.filter(({ label }) => {
    return label === INPUTS.default.labels.selected;
  });
  [1, 2, 3].forEach((row) => {
    const heading = texts.find(({ label }) => {
      return label === `Field ${row}`;
    })!;
    const { top } = getLetterBoxFromDrawnText(heading);
    const { bottom } = getLetterBoxFromDrawnText(statuses[row - 1]);
    assert.ok(top - bottom >= 6, `row ${row}`);
  });
});

themeNames.forEach((themeName) => {
  test(`everything is settled before the loop fade under ${themeName}`, () => {
    const { graphic } = getTheme(themeName).semantic.motion.loopFade;
    (["default", "right winners on a rail"] as const).forEach((name) => {
      const rest = 180 - graphic - 12;
      const { markup } = readFrame({ name, frame: rest, themeName });
      [rest + 0.25, 150, 180 - graphic, 179].forEach((frame) => {
        assert.equal(readFrame({ name, frame, themeName }).markup, markup);
      });
      const title = readFrame({ name, frame: 150, themeName });
      assert.ok(title.texts.length > 0);
    });
  });
});

test("the words of a decision are measured before it", () => {
  const measure = (frame: number) => {
    return Object.keys(
      getRenderedTextFitReport({
        request: {
          preset: "field-conflict-choice",
          schemaVersion: 1,
          input: INPUTS.default,
        },
        outerSource: getSourceWithThemePatch(
          "figtree-studio",
          createGraphicTextPatch({ data: { size: "14px" } }),
        ),
        frames: [frame],
      }).layouts,
    ).sort();
  };
  assert.deepEqual(measure(20), measure(150));
});

test("seeking in one mounted tree draws what a fresh tree draws", async (context) => {
  const tree = mountInDom(context);
  const frames = [0, 23, 60, 72, 86, 99, 150, 110, 80, 64, 39, 12, 165, 30];
  const input = INPUTS["losers hidden on a rail"];
  await frames.reduce(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
