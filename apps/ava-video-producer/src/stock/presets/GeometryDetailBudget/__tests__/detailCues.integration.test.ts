import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { SvgFrames } from "../../../../../tests/helpers/SvgPaintAssertions/SvgFrames";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { DETAIL_INPUT_NAMES, DETAIL_INPUTS, detailStage } from "./detailStage";
import type { Input } from "../GeometryDetailBudget.schema";

const { draw, makeElement, timingThemes } = detailStage;
type Shot = { input?: Input; frame: number; themeName?: string };

function _draw({
  input = DETAIL_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

/** The attributes of every element that carries a `data-*` name. */
function _listTags({
  markup,
  name,
}: Readonly<{ markup: string; name: string }>): Array<Record<string, string>> {
  return [...markup.matchAll(/<\w[^>]*>/g)].flatMap(([tag]) => {
    const attributes = SvgFrames.getSvgAttributes(tag);
    return attributes[name] === undefined ? [] : [attributes];
  });
}

/** The texts of a frame as a viewer reads them. */
function _listLabels(shot: Readonly<Shot>): string[] {
  return listWordOpacities(_draw(shot)).map(({ label }) => {
    return label.replace("&gt;", ">");
  });
}

/** What one frame says about every point and about every test so far. */
function _getState(shot: Readonly<Shot>) {
  const markup = _draw(shot);
  const vertices = _listTags({ markup, name: "data-source-vertex" });
  const listIndices = (state: string): number[] => {
    return vertices.flatMap((vertex) => {
      return vertex["data-vertex-state"] === state
        ? [Number(vertex["data-source-vertex"])]
        : [];
    });
  };
  const [kept] = _listTags({ markup, name: "data-kept-count" });
  const [removed] = _listTags({ markup, name: "data-removed-count" });
  return {
    kept: listIndices("kept"),
    removed: listIndices("removed"),
    open: listIndices("open"),
    keptCount: Number(kept["data-kept-count"]),
    removedCount: Number(removed["data-removed-count"]),
    trace: _listTags({ markup, name: "data-recursive-trace" })[0]?.d,
    chords: _listTags({ markup, name: "data-recursion-chord" }).map((chord) => {
      return chord["data-active-segment"];
    }),
    verdicts: _listTags({ markup, name: "data-verdict" }).map((verdict) => {
      return verdict["data-verdict"];
    }),
    rows: _listTags({ markup, name: "data-detail-row" }).length,
    distances: _listTags({ markup, name: "data-row-distance" }).length,
    guides: _listTags({ markup, name: "data-deviation-guide" }).length,
    removedGuides: _listTags({ markup, name: "data-removed-index" }).length,
  };
}

function _getTrace({
  indices,
  input = DETAIL_INPUTS.default,
}: Readonly<{ indices: readonly number[]; input?: Input }>): string {
  return indices
    .map((index, position) => {
      const [x, y] = input.vertices[index];
      return `${position ? "L" : "M"}${60 + x * 3.6} ${160 + y * 3.6}`;
    })
    .join(" ");
}

const VERDICTS = [
  { frame: 61, kept: [0, 3, 5], removed: [], verdict: "kept" },
  { frame: 83, kept: [0, 2, 3, 5], removed: [], verdict: "kept" },
  { frame: 105, kept: [0, 2, 3, 5], removed: [1], verdict: "removed" },
  { frame: 129, kept: [0, 2, 3, 4, 5], removed: [1], verdict: "kept" },
];

test("each verdict changes the points, line, list and counts on one frame", () => {
  timingThemes.forEach((themeName) => {
    VERDICTS.forEach(({ frame, kept, removed }, index) => {
      const before = _getState({ frame: frame - 0.25, themeName });
      const after = _getState({ frame, themeName });
      const past = VERDICTS[index - 1] ?? { kept: [0, 5], removed: [] };
      const where = `${themeName} f${frame}`;
      assert.deepEqual(before.kept, past.kept, `${where} before`);
      assert.deepEqual(before.removed, past.removed, `${where} before`);
      assert.equal(before.keptCount, past.kept.length, `${where} before`);
      assert.equal(before.removedCount, past.removed.length, where);
      assert.equal(before.verdicts.length, index, `${where} before`);
      assert.equal(
        before.trace,
        index === 0 ? undefined : _getTrace({ indices: past.kept }),
        `${where} before`,
      );
      assert.deepEqual(after.kept, kept, where);
      assert.deepEqual(after.removed, removed, where);
      assert.equal(after.keptCount, kept.length, where);
      assert.equal(after.removedCount, removed.length, where);
      assert.deepEqual(
        after.verdicts,
        VERDICTS.slice(0, index + 1).map(prop("verdict")),
        where,
      );
      assert.equal(after.trace, _getTrace({ indices: kept }), where);
      listWordOpacities(_draw({ frame, themeName })).forEach((word) => {
        assert.ok(word.opacity >= 0.9, `${where} ${word.label}`);
      });
    });
  });
});

test("kept, removed and open points always add up to all points", () => {
  ["classic", "zero-tempo-and-stagger", "slowest-everything"].forEach(
    (themeName) => {
      DETAIL_INPUT_NAMES.forEach((name) => {
        const input: Input = DETAIL_INPUTS[name];
        const numVertices = input.vertices.length;
        const opening = _getState({ input, frame: 20, themeName });
        assert.deepEqual([opening.keptCount, opening.removedCount], [2, 0]);
        Array.from({ length: 44 }, (_, step) => {
          return 39 + 3 * step;
        }).forEach((frame) => {
          const state = _getState({ input, frame, themeName });
          const where = `${name} ${themeName} f${frame}`;
          const { kept, removed, open } = state;
          assert.equal(
            kept.length + removed.length + open.length,
            numVertices,
            where,
          );
          assert.equal(state.keptCount, kept.length, where);
          assert.equal(state.removedCount, removed.length, where);
          assert.ok(kept.includes(0) && kept.includes(numVertices - 1), where);
        });
        const settled = _getState({ input, frame: 129, themeName });
        assert.deepEqual(settled.open, [], `${name} ${themeName}`);
      });
    },
  );
});

test("one test runs at a time: chord, farthest point, distance, verdict", () => {
  timingThemes.forEach((themeName) => {
    [
      { from: 40, to: 61, chord: "0:5" },
      { from: 62, to: 83, chord: "0:3" },
      { from: 84, to: 105, chord: "0:2" },
      { from: 106, to: 129, chord: "3:5" },
    ].forEach(({ from, to, chord }, index) => {
      const states = getQuarterFrames({ from: 0, to: (to - from - 1) / 4 }).map(
        (step) => {
          return _getState({ frame: from + 4 * step, themeName });
        },
      );
      const where = `${themeName} ${chord}`;
      states.forEach((state) => {
        assert.deepEqual(state.chords, [chord], where);
        assert.equal(state.rows, index + 1, where);
      });
      assert.equal(states[0].distances, index, where);
      assert.equal(states[0].guides, 0, where);
      const [guideAt, distanceAt] = (["guides", "distances"] as const).map(
        (field) => {
          const numBefore = states[0][field];
          return states.findIndex((state) => {
            return state[field] > numBefore;
          });
        },
      );
      assert.ok(guideAt > 0, where);
      assert.ok(distanceAt > guideAt, where);
      // The distance can be read for a while before the verdict falls.
      assert.ok(to - from - distanceAt >= 6, where);
    });
    const early = _getState({ frame: 39.75, themeName });
    assert.deepEqual([early.chords, early.rows], [[], 0], themeName);
    assert.deepEqual(
      _getState({ frame: 129, themeName }).chords,
      [],
      themeName,
    );
  });
});

test("the original line and its points come from f12 and are whole at f39", () => {
  timingThemes.forEach((themeName) => {
    const getOriginal = (frame: number) => {
      return getPaintedInkFromMarkup(_draw({ frame, themeName })).filter(
        ({ data }) => {
          return (
            data["data-original-trace"] !== undefined ||
            data["data-source-vertex"] !== undefined ||
            data["data-vertex-number"] !== undefined
          );
        },
      );
    };
    assert.deepEqual(getOriginal(11.75), [], themeName);
    assert.ok(getOriginal(13).length > 0, themeName);
    assert.deepEqual(getOriginal(39), getOriginal(39.75), themeName);
  });
});

test("the last verdict of any number of tests falls on f129", () => {
  timingThemes.forEach((themeName) => {
    DETAIL_INPUT_NAMES.forEach((name) => {
      const input: Input = DETAIL_INPUTS[name];
      const where = `${name} ${themeName}`;
      const last = _getState({ input, frame: 129, themeName });
      const before = _getState({ input, frame: 128.75, themeName });
      assert.equal(before.verdicts.length, last.verdicts.length - 1, where);
      assert.equal(last.rows, last.verdicts.length, where);
      assert.ok(last.rows <= 6, where);
    });
  });
  [54, 69, 84, 99, 114, 129].forEach((frame, index) => {
    const input = DETAIL_INPUTS.dense;
    const getNumVerdicts = (at: number): number => {
      return _getState({ input, frame: at }).verdicts.length;
    };
    assert.equal(getNumVerdicts(frame - 0.25), index, `f${frame}`);
    assert.equal(getNumVerdicts(frame), index + 1, `f${frame}`);
  });
});

test("a line with a point at the tolerance loses it, and says so", () => {
  const input: Input = DETAIL_INPUTS.exact;
  const state = _getState({ input, frame: 129 });
  assert.deepEqual([state.kept, state.removed], [[0, 2], [1]]);
  const labels = _listLabels({ input, frame: 129 });
  assert.ok(labels.includes("= 6"), labels.join(" | "));
});

test("a point that is visited twice stays two points", () => {
  const input: Input = DETAIL_INPUTS.revisited;
  const states = _getState({ input, frame: 150 });
  assert.equal(states.kept.length + states.removed.length, 5);
  const changed = _getState({ input: DETAIL_INPUTS.changed, frame: 150 });
  assert.deepEqual(
    [changed.kept, changed.removed],
    [
      [0, 4],
      [1, 2, 3],
    ],
  );
});

test("without guides nothing measures the distance on the plot", () => {
  const input: Input = { ...DETAIL_INPUTS.default, showDeviationGuides: false };
  Array.from({ length: 128 }, (_, step) => {
    return 40 + step;
  }).forEach((frame) => {
    const state = _getState({ input, frame });
    assert.equal(state.guides + state.removedGuides, 0, `f${frame}`);
  });
  const { chords, distances } = _getState({ input, frame: 60 });
  assert.deepEqual([chords, distances], [["0:5"], 1]);
  assert.ok(_getState({ frame: 60 }).guides > 0);
  assert.equal(_getState({ frame: 105 }).removedGuides, 1);
});

test("figures have two decimals at most and never deny the verdict", () => {
  const defaults = _listLabels({ frame: 150 });
  ["20.87", "14.07", "3.5", "11.66", "> 6", "≤ 6"].forEach((label) => {
    assert.ok(defaults.includes(label), `${label} in ${defaults.join(" | ")}`);
  });
  DETAIL_INPUT_NAMES.forEach((name) => {
    _listLabels({ frame: 150, input: DETAIL_INPUTS[name] }).forEach((label) => {
      assert.doesNotMatch(label, /\.\d{3}/, name);
    });
  });
  [
    { y: 16.004, distance: "≈ 6", verdict: "> 6" },
    { y: 15.996, distance: "≈ 6", verdict: "≤ 6" },
    { y: 16, distance: "6", verdict: "= 6" },
    { y: 12.5, distance: "2.5", verdict: "≤ 6" },
  ].forEach(({ y, distance, verdict }) => {
    const input: Input = {
      ...DETAIL_INPUTS.exact,
      vertices: [
        [10, 10],
        [50, y],
        [90, 10],
      ],
    };
    const labels = _listLabels({ frame: 150, input });
    assert.ok(labels.includes(distance), `${y}: ${labels.join(" | ")}`);
    assert.ok(labels.includes(verdict), `${y}: ${labels.join(" | ")}`);
  });
});

test("one line is left at the end, over the pale original", () => {
  timingThemes.forEach((themeName) => {
    const markup = _draw({ frame: 150, themeName });
    assert.equal(_listTags({ markup, name: "data-recursive-trace" }).length, 1);
    const ink = getPaintedInkFromMarkup(markup);
    const getOpacity = (name: string): number => {
      return Math.max(
        ...ink.flatMap(({ data, opacity }) => {
          return data[name] === undefined ? [] : [opacity];
        }),
      );
    };
    assert.ok(getOpacity("data-original-trace") < 0.5, themeName);
    assert.equal(getOpacity("data-recursive-trace"), 1, themeName);
  });
});

test("everything rests from f150 until the loop fade", () => {
  timingThemes.forEach((themeName) => {
    DETAIL_INPUT_NAMES.forEach((name) => {
      const input = DETAIL_INPUTS[name];
      const settled = _draw({ input, frame: 150, themeName });
      [139.5, 158, 167].forEach((frame) => {
        const where = `${name} ${themeName} f${frame}`;
        if (frame > 150) {
          assert.equal(_draw({ input, frame, themeName }), settled, where);
        } else {
          assert.deepEqual(
            _getState({ input, frame, themeName }).open,
            [],
            where,
          );
        }
      });
    });
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 45, 61, 60, 12, 105, 83, 39, 179, 0, 129, 98];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: DETAIL_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
