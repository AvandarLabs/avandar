import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getExpectedOutcome,
  getKeys,
  getLanding,
  getMarked,
  getTallies,
  getTrays,
  TRIAGE_INPUTS,
  TRIAGE_NAMES,
  triageStage,
  type Outcome,
} from "./triageStage";
import type { Input } from "../CoordinateQualityTriage.schema";

type Shot = { input?: Input; frame: number; themeName?: string };

const { draw, timingThemes } = triageStage;
const READABLE = 0.9;
const TRAVEL = 27;

function _draw({
  input = TRIAGE_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

/** The ink that carries a `data-*` name. */
function _getInk({ name, ...shot }: Readonly<Shot & { name: string }>): Ink[] {
  return getPaintedInkFromMarkup(_draw(shot)).filter(({ data }) => {
    return data[name] !== undefined;
  });
}

/** How many rows should have come to an outcome by a frame. */
function _getExpectedTally({
  input,
  frame,
  outcome,
}: Readonly<{ input: Input; frame: number; outcome: Outcome }>): number {
  return input.rows.filter((row, index) => {
    return getExpectedOutcome(row) === outcome && frame >= getLanding(index);
  }).length;
}

/** The least opacity of the lines that belong to one row's mark. */
function _getLeastOpacity(ink: readonly Ink[]): number {
  assert.ok(ink.length > 0, "is painted");
  return Math.min(
    ...ink.map(({ opacity }) => {
      return opacity;
    }),
  );
}

test("the columns are named, and nothing is counted or plotted, before any key leaves", () => {
  timingThemes.forEach((themeName) => {
    const markup = _draw({ frame: 45, themeName });
    const labels = getWordsFromMarkup(markup).map(({ label }) => {
      return label;
    });
    assert.ok(labels.includes("latitude ±90"), themeName);
    assert.ok(labels.includes("longitude ±180"), themeName);
    assert.deepEqual(Object.values(getTallies(markup)), [0, 0, 0, 0]);
    ["data-plotted-point", "data-row-association", "data-lit-value"].forEach(
      (name) => {
        assert.equal(getMarked({ markup, name }).length, 0, name);
      },
    );
    assert.ok(!labels.includes("→1"), themeName);
  });
});

test("each column name stands over the values it names", () => {
  const words = getWordsFromMarkup(_draw({ frame: 45 }));
  const getWord = (label: string) => {
    return words.find(propEq("label", label))!;
  };
  [
    ["latitude ±90", "20"],
    ["longitude ±180", "30"],
  ].forEach(([name, value]) => {
    assert.ok(Math.abs(getWord(name).left - getWord(value).left) < 2, name);
    assert.ok(getWord(name).bottom < getWord(value).top, name);
  });
});

test("a tally changes on the very frame its key lands, in every theme", () => {
  TRIAGE_NAMES.forEach((name) => {
    const input = TRIAGE_INPUTS[name];
    const themes = name === "default" ? timingThemes : ["classic"];
    themes.forEach((themeName) => {
      input.rows.forEach((_row, index) => {
        const landing = getLanding(index);
        [landing - 1, landing - 0.25, landing, landing + 1].forEach((frame) => {
          const tallies = getTallies(_draw({ input, frame, themeName }));
          Object.entries(tallies).forEach(([outcome, count]) => {
            assert.equal(
              count,
              _getExpectedTally({
                input,
                frame,
                outcome: outcome as Outcome,
              }),
              `${name} ${themeName} f${frame} ${outcome}`,
            );
          });
        });
      });
    });
  });
});

test("a key reaches its seat on its landing frame, not before and not after", () => {
  timingThemes.forEach((themeName) => {
    const input = TRIAGE_INPUTS.default;
    const settled = getKeys(_draw({ input, frame: 150, themeName }));
    input.rows.forEach(({ id }, index) => {
      const landing = getLanding(index);
      const [early, late, landed] = [landing - 1, landing - 0.25, landing].map(
        (frame) => {
          return getKeys(_draw({ input, frame, themeName }))[id];
        },
      );
      const where = `${themeName} ${id}`;
      assert.deepEqual(landed, settled[id], where);
      [early, late].forEach((key) => {
        assert.notDeepEqual(key, settled[id], where);
      });
    });
  });
});

test("a value lights up before its key leaves, and only the ones that decide", () => {
  const getLit = (shot: Readonly<Shot>): string[] => {
    return getMarked({ markup: _draw(shot), name: "data-lit-value" }).map(
      (cell) => {
        return cell["data-lit-value"];
      },
    );
  };
  const order = ["a-latitude", "a-longitude", "b-latitude", "c-latitude"];
  [
    [45.75, 0],
    [46, 2],
    [53.75, 2],
    [54, 3],
    [62, 4],
    [69.75, 4],
  ].forEach(([frame, numLit]) => {
    assert.deepEqual(getLit({ frame }), order.slice(0, numLit), `f${frame}`);
  });
  const all = [...order, "d-latitude"];
  [70, 120, 165].forEach((frame) => {
    assert.deepEqual(getLit({ frame }), all, `f${frame}`);
  });
  assert.deepEqual(
    getLit({ input: TRIAGE_INPUTS.sixInOneTray, frame: 150 }),
    [
      "a-latitude",
      "b-longitude",
      "c-latitude",
      "c-longitude",
      "d-latitude",
      "e-longitude",
      "f-latitude",
    ],
    "a missing value outranks a wrong one beside it",
  );
  assert.deepEqual(getLit({ input: TRIAGE_INPUTS.mixed, frame: 150 }), [
    "a-latitude",
    "b-latitude",
    "b-longitude",
    "c-latitude",
    "d-latitude",
    "d-longitude",
    "e-latitude",
    "f-latitude",
  ]);
});

test("a key leaves its row only once its value is lit in full", () => {
  timingThemes.forEach((themeName) => {
    TRIAGE_INPUTS.default.rows.forEach(({ id }, index) => {
      const leaves = getLanding(index) - TRAVEL;
      const where = `${themeName} ${id}`;
      const sharesOfWay = [leaves, getLanding(index) - 8].map((frame) => {
        return getKeys(_draw({ frame, themeName }))[id]?.x ?? 450;
      });
      assert.equal(sharesOfWay[0], 450, `${where} waits for its light`);
      assert.ok(sharesOfWay[1] < 450, `${where} sets out`);
      const lit = _getInk({
        frame: leaves,
        themeName,
        name: "data-lit-row",
      }).filter(({ data, color }) => {
        return data["data-lit-row"] === id && color !== "none";
      });
      const lines = lit.filter(({ data }) => {
        return data["data-lit-part"] === "outline";
      });
      assert.ok(_getLeastOpacity(lines) >= READABLE, where);
    });
  });
});

test("point, key, tally and tray are whole on the frame a row is counted", () => {
  timingThemes.forEach((themeName) => {
    TRIAGE_INPUTS.default.rows.forEach(({ id }, index) => {
      const frame = getLanding(index);
      const markup = _draw({ frame, themeName });
      const ink = getPaintedInkFromMarkup(markup);
      const key = ink.filter(({ data }) => {
        return data["data-moving-row-key"] === id;
      });
      assert.ok(_getLeastOpacity(key) >= READABLE, `${themeName} ${id}`);
      getMarked({ markup, name: "data-outcome-count" }).forEach((tally) => {
        assert.ok(Number(tally.opacity ?? 1) >= READABLE);
      });
    });
    const [early, point] = [77.75, 78].map((frame) => {
      return _getInk({ frame, themeName, name: "data-plotted-point" });
    });
    assert.deepEqual(early, [], themeName);
    assert.ok(_getLeastOpacity(point) >= READABLE, themeName);
  });
});

test("the leader comes with the point, stands before the next landing and ends at row a", () => {
  timingThemes.forEach((themeName) => {
    const name = "data-leader";
    assert.deepEqual(_getInk({ frame: 77.75, themeName, name }), [], themeName);
    assert.ok(_getInk({ frame: 78, themeName, name }).length > 0, themeName);
    [86, 120, 165].forEach((frame) => {
      const leader = _getInk({ frame, themeName, name });
      assert.ok(_getLeastOpacity(leader) >= READABLE, `${themeName} f${frame}`);
    });
  });
  const [leader] = getMarked({
    markup: _draw({ frame: 120 }),
    name: "data-row-association",
  });
  assert.equal(leader["data-row-association"], "a");
  assert.match(leader.d, /L441 132$/);
});

test("a key never turns back, jumps or stops on its way", () => {
  timingThemes.forEach((themeName) => {
    const input = TRIAGE_INPUTS.default;
    const frames = getQuarterFrames({ from: 50, to: 104 });
    const shots = frames.map((frame) => {
      return getKeys(_draw({ input, frame, themeName }));
    });
    input.rows.forEach(({ id }, index) => {
      const landing = getLanding(index);
      const path = shots.flatMap((keys, shot) => {
        const isOnWay =
          frames[shot] >= landing - TRAVEL && frames[shot] <= landing;
        return isOnWay && keys[id] ? [keys[id]] : [];
      });
      const steps = path.slice(1).map(({ x, y }, step) => {
        return Math.hypot(x - path[step].x, y - path[step].y);
      });
      const where = `${themeName} ${id}`;
      // From its row to the left, through the trays' corridor, never right.
      path.slice(1).forEach(({ x }, step) => {
        assert.ok(x <= path[step].x + 1e-6, `${where} turns back`);
      });
      assert.ok(steps[steps.length - 1] < 40, `${where} jumps to its seat`);
      const firstStep = steps.findIndex((step) => {
        return step > 0;
      });
      steps.slice(firstStep).forEach((step, position) => {
        assert.ok(step > 0, `${where} stands still at ${position}`);
      });
    });
  });
});

test("the picture is settled by the last landing and holds to the end", () => {
  TRIAGE_NAMES.forEach((name) => {
    const input = TRIAGE_INPUTS[name];
    ["classic", "slow-tempo", "loop-fade-30"].forEach((themeName) => {
      const settled = _draw({ input, frame: 128, themeName });
      [135, 150, 165, 179].forEach((frame) => {
        assert.equal(
          _draw({ input, frame, themeName }),
          settled,
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
});
