import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  getUnion,
  isInside,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { BACKFILL_INPUT_NAMES, BACKFILL_INPUTS } from "./backfillInputs";
import {
  backfillStage,
  getChips,
  getColumns,
  getCountsAfter,
  getDayCounts,
  getInkOf,
  getLandingFrames,
  getLateIds,
  getWords,
  readWords,
} from "./backfillStage";
import type { Input } from "../SurveillanceReportingBackfill.schema";

const { draw, timingThemes } = backfillStage;

/** The heights of all bars, in reports of 18 each. */
function _getHeights({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): number[] {
  return getColumns({ markup, input }).map(({ height }) => {
    return height / 18;
  });
}

test("each day counts its own reports, one more on each landing frame", () => {
  const input = BACKFILL_INPUTS.default;
  const steps: Array<[from: number, to: number, counts: number[]]> = [
    [0, 77.75, [1, 1, 0]],
    [78, 90.75, [2, 1, 0]],
    [91, 103.75, [2, 2, 0]],
    [104, 179, [2, 2, 1]],
  ];
  steps.forEach(([from, to, counts]) => {
    [from, from + 1, 14, 39, (from + to) / 2, to - 1, to]
      .filter((frame) => {
        return frame >= from && frame <= to;
      })
      .forEach((frame) => {
        const markup = draw({ frame, input });
        assert.deepEqual(getDayCounts({ markup, input }), counts, `f${frame}`);
        assert.deepEqual(_getHeights({ markup, input }), counts, `f${frame}`);
      });
  });
});

test("three late reports for one day turn 1, 1, 0 into 1, 1, 3", () => {
  const input = BACKFILL_INPUTS.lateToOneDay;
  const counts = [14, 39, 78, 91, 104, 165].map((frame) => {
    return getDayCounts({ markup: draw({ frame, input }), input });
  });
  assert.deepEqual(counts, [
    [1, 1, 0],
    [1, 1, 0],
    [1, 1, 1],
    [1, 1, 2],
    [1, 1, 3],
    [1, 1, 3],
  ]);
});

BACKFILL_INPUT_NAMES.forEach((name) => {
  test(`a column is a whole count on every quarter frame: ${name}`, () => {
    const input = BACKFILL_INPUTS[name];
    getQuarterFrames({ from: 60, to: 110 }).forEach((frame) => {
      const markup = draw({ frame, input });
      const counts = getDayCounts({ markup, input });
      assert.deepEqual(_getHeights({ markup, input }), counts, `f${frame}`);
      const numLate = counts.reduce((sum, count) => {
        return sum + count;
      }, 0);
      const numEarlier = input.records.length - getLateIds(input).length;
      const numArrived = numLate - numEarlier;
      assert.deepEqual(
        counts,
        getCountsAfter({ input, numArrived }),
        `f${frame}`,
      );
    });
  });
});

test("four to eleven late reports land four frames apart from f66 on", () => {
  (["dense", "oneColumn", "takingTurns"] as const).forEach((name) => {
    const input = BACKFILL_INPUTS[name];
    const expected = getLateIds(input).map((_, index) => {
      return 66 + 4 * index;
    });
    assert.deepEqual(getLandingFrames({ input }), expected, name);
  });
});

test("every theme lands all reports one after another before f109", () => {
  timingThemes.forEach((themeName) => {
    (["default", "oneColumn"] as const).forEach((name) => {
      const input = BACKFILL_INPUTS[name];
      const frames = getLandingFrames({ input, themeName });
      const where = `${themeName} ${name} ${frames.join(" ")}`;
      assert.equal(frames.length, getLateIds(input).length, where);
      assert.equal(new Set(frames).size, frames.length, where);
      assert.ok(frames[0] > 62 && frames[frames.length - 1] < 109, where);
    });
  });
});

test("the landings follow the tempo and the stagger of the theme", () => {
  const [usual, together, wide, slow, fast] = [
    "classic",
    "together-stagger",
    "wide-stagger",
    "slow-tempo",
    "fast-tempo",
  ].map((themeName) => {
    const [first, second] = getLandingFrames({
      input: BACKFILL_INPUTS.default,
      themeName,
    });
    return { first, step: second - first };
  });
  assert.ok(together.step < usual.step && usual.step < wide.step);
  assert.equal(together.first, usual.first);
  assert.ok(fast.first < usual.first && usual.first < slow.first);
  assert.ok(fast.step < usual.step);
});

test("the revised total is absent up to f108.75 and whole from f109 on", () => {
  timingThemes.forEach((themeName) => {
    const input = BACKFILL_INPUTS.default;
    [0, 12, 14, 39, 60, 78, 104, 108, 108.75].forEach((frame) => {
      const markup = draw({ frame, input, themeName });
      const totals = _getTotals(markup);
      assert.deepEqual(totals, [["2"], []], `${themeName} f${frame}`);
    });
    [109, 110, 150, 165].forEach((frame) => {
      const markup = draw({ frame, input, themeName });
      const totals = _getTotals(markup);
      assert.deepEqual(totals, [["2"], ["5"]], `${themeName} f${frame}`);
    });
  });
});

/** The figures that stand on the earlier card, then those on the revised. */
function _getTotals(markup: string): string[][] {
  return ["earlier", "revised"].map((value) => {
    const card = getUnion(
      getInkOf({ markup, attribute: "data-snapshot-card", value }),
    );
    assert.ok(card, `no ${value} card`);
    return readWords(markup).flatMap((word) => {
      return /^\d+$/.test(word.label) && isInside(word, card)
        ? [word.label]
        : [];
    });
  });
}

test("each total stands beside the words of its own snapshot", () => {
  const { copy, snapshots } = BACKFILL_INPUTS.default;
  const markup = draw({ frame: 109 });
  [
    { value: "earlier", labels: [copy.earlier, snapshots[0].label, "2"] },
    { value: "revised", labels: [copy.revised, snapshots[1].label, "5"] },
  ].forEach(({ value, labels }) => {
    const card = getUnion(
      getInkOf({ markup, attribute: "data-snapshot-card", value }),
    )!;
    labels.forEach((label) => {
      const inCard = getWords({ markup, label }).filter((word) => {
        return isInside(word, card);
      });
      assert.equal(inCard.length, 1, `${value} ${label}`);
    });
  });
});

test("the heading of the tray leaves right after the last report does", () => {
  const { newReports } = BACKFILL_INPUTS.default.copy;
  const isShown = ({
    frame,
    input,
  }: Readonly<{ frame: number; input: Input }>): boolean => {
    return (
      getWords({ markup: draw({ frame, input }), label: newReports }).length > 0
    );
  };
  BACKFILL_INPUT_NAMES.filter((name) => {
    return BACKFILL_INPUTS[name].copy.newReports === newReports;
  }).forEach((name) => {
    const input = BACKFILL_INPUTS[name];
    const start = getChips({ markup: draw({ frame: 0, input }), input });
    getQuarterFrames({ from: 0, to: 110 }).forEach((frame) => {
      const chips = getChips({ markup: draw({ frame, input }), input });
      const numWaiting = chips.filter(({ left, top, id }, index) => {
        const isLate = getLateIds(input).includes(id);
        return isLate && left === start[index].left && top === start[index].top;
      }).length;
      assert.equal(
        isShown({ frame, input }),
        numWaiting > 0,
        `${name} f${frame}`,
      );
    });
    assert.ok(!isShown({ frame: 150, input }), name);
  });
  assert.ok(isShown({ frame: 88, input: BACKFILL_INPUTS.default }));
  assert.ok(!isShown({ frame: 88.25, input: BACKFILL_INPUTS.default }));
});

test("the accent leaves the earlier card at f40 and is on the revised by f61", () => {
  timingThemes.forEach((themeName) => {
    const getSides = (frame: number) => {
      const markup = draw({ frame, themeName });
      const tab = getInkOf({ markup, attribute: "data-reporting-tab" });
      return ["earlier", "revised"].map((value) => {
        const card = getUnion(
          getInkOf({ markup, attribute: "data-snapshot-card", value }),
        )!;
        return tab
          .filter((ink) => {
            return isInside(ink, card);
          })
          .reduce((sum, { left, right }) => {
            return sum + right - left;
          }, 0);
      });
    };
    const [whole] = getSides(0);
    [0, 14, 39, 39.75].forEach((frame) => {
      assert.deepEqual(getSides(frame), [whole, 0], `${themeName} f${frame}`);
    });
    const moved = getQuarterFrames({ from: 40, to: 61 }).map((frame) => {
      const [earlier, revised] = getSides(frame);
      const where = `${themeName} f${frame} ${earlier} ${revised}`;
      assert.ok(Math.abs(earlier + revised - whole) < 1e-6, where);
      return revised;
    });
    assert.ok(moved[0] > 0, themeName);
    moved.slice(1).forEach((revised, index) => {
      assert.ok(revised >= moved[index] - 1e-6, `${themeName} ${index}`);
    });
    [61, 109, 150].forEach((frame) => {
      const [earlier, revised] = getSides(frame);
      assert.equal(earlier, 0, `${themeName} f${frame}`);
      assert.ok(Math.abs(revised - whole) < 1e-6, `${themeName} f${frame}`);
    });
  });
});

test("every word and every mark is whole on its acceptance frame", () => {
  BACKFILL_INPUT_NAMES.forEach((name) => {
    const input = BACKFILL_INPUTS[name];
    [14, 39, 61, 78, 91, 104, 109, 165].forEach((frame) => {
      const markup = draw({ frame, input });
      getDrawnStockPaintFromMarkup(markup).texts.forEach(({ label, lines }) => {
        lines.forEach(({ opacity, fillOpacity }) => {
          const where = `${name} f${frame} ${label}`;
          assert.equal(opacity * fillOpacity, 1, where);
        });
      });
      getChips({ markup, input }).forEach(({ id, opacity }) => {
        assert.equal(opacity, 1, `${name} f${frame} ${id}`);
      });
    });
  });
});

test("nothing moves between f109 and the loop fade", () => {
  timingThemes.forEach((themeName) => {
    (["default", "oneColumn", "dense"] as const).forEach((name) => {
      const input = BACKFILL_INPUTS[name];
      const rest = draw({ frame: 109, input, themeName });
      [109.25, 130, 150, 168, 179].forEach((frame) => {
        assert.equal(
          draw({ frame, input, themeName }),
          rest,
          `${themeName} ${name} f${frame}`,
        );
      });
    });
  });
});

test("the outline of the earlier state keeps its height on every frame", () => {
  const input = BACKFILL_INPUTS.default;
  const outlines = [0, 14, 39, 78, 104, 165].map((frame) => {
    const markup = draw({ frame, input });
    // A day without earlier reports has no mark at all, not an empty one.
    assert.equal([...markup.matchAll(/data-prior-outline=/g)].length, 2);
    return input.eventBins.map(({ id }) => {
      const value = { attribute: "data-prior-outline", value: id };
      const box = getUnion(getInkOf({ markup, ...value }));
      return box ? Math.round(box.bottom - box.top) : 0;
    });
  });
  outlines.forEach((heights) => {
    assert.deepEqual(heights, [18, 18, 0]);
  });
  const hidden = { ...input, showPriorOutline: false };
  assert.deepEqual(
    getInkOf({
      markup: draw({ frame: 165, input: hidden }),
      attribute: "data-prior-outline",
    }),
    [],
  );
});

test("the order of the input changes no place, no landing and no count", () => {
  const input = BACKFILL_INPUTS.default;
  const reordered = { ...input, records: [...input.records].reverse() };
  [0, 40, 66, 78, 84, 91, 100, 104, 109, 150].forEach((frame) => {
    const [first, second] = [input, reordered].map((candidate) => {
      const markup = draw({ frame, input: candidate });
      const chips = getChips({ markup, input: candidate });
      return {
        counts: getDayCounts({ markup, input: candidate }),
        places: Object.fromEntries(
          chips.map(({ id, left, top }) => {
            return [id, [left, top]];
          }),
        ),
      };
    });
    assert.deepEqual(second, first, `f${frame}`);
  });
});
