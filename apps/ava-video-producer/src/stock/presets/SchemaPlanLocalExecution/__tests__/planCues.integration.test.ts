import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getUnion,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawPlan,
  getPlanInk,
  PLAN_INPUTS,
  planStage,
  type PlanShot,
} from "./planStage";

const { timingThemes, themeNames, makeElement } = planStage;

/** The gap between the two panels, and the height a card may cross it at. */
const GAP = { left: 570, right: 618 };
const LANE = { top: 95, bottom: 294 };
/** The widest line on the edge of a card, on one side of it. */
const EDGE = 3;

type Card = "data-outbound" | "data-inbound" | "data-inbound-label";

function _getBox({
  card,
  input = PLAN_INPUTS.default,
  ...shot
}: Readonly<PlanShot & { card: Card }>): Box | undefined {
  return getUnion(
    card === "data-inbound-label"
      ? getWordsFromMarkup(drawPlan({ input, ...shot })).filter(({ label }) => {
          return label === input.boundaryLabels.inbound;
        })
      : getPlanInk({ input, ...shot, name: card }),
  );
}

/** Where a card is, without its opacity. */
function _getPlacedBox(shot: Readonly<PlanShot & { card: Card }>): Box {
  const box = _getBox(shot);
  assert.ok(box, `${shot.themeName} ${shot.card} f${shot.frame}`);
  return box;
}

function _listLabels(shot: Readonly<PlanShot>): string[] {
  return getDrawnStockPaintFromMarkup(drawPlan(shot))
    .texts.filter(({ lines }) => {
      return lines.every(({ opacity = 1, fillOpacity = 1 }) => {
        return opacity * fillOpacity >= 0.9;
      });
    })
    .map(prop("label"));
}

test("the question leaves on f28 and stands with the planner from f47", () => {
  timingThemes.forEach((themeName) => {
    const getQuestion = (frame: number): Box => {
      return _getPlacedBox({ frame, themeName, card: "data-outbound" });
    };
    const home = getQuestion(12);
    assert.ok(home.right < GAP.left, themeName);
    assert.deepEqual(getQuestion(27.75), home, themeName);
    assert.notDeepEqual(getQuestion(28), home, themeName);
    const received = getQuestion(47);
    assert.ok(received.left > GAP.right, themeName);
    [48, 67, 90, 129, 167].forEach((frame) => {
      assert.deepEqual(getQuestion(frame), received, `${themeName} f${frame}`);
    });
  });
});

test("a card is over the border only in its own window and in its lane", () => {
  const windows = [
    { card: "data-outbound", from: 28, to: 47 },
    { card: "data-inbound", from: 82, to: 104 },
    { card: "data-inbound-label", from: 82, to: 104 },
  ] as const;
  timingThemes.forEach((themeName) => {
    windows.forEach(({ card, from, to }) => {
      const crossings = getQuarterFrames({ from: 12, to: 140 }).filter(
        (frame) => {
          const box = _getBox({ frame, themeName, card });
          const isCrossing =
            box && box.right > GAP.left && box.left < GAP.right;
          if (isCrossing) {
            const where = `${themeName} ${card} f${frame}`;
            assert.ok(box.top >= LANE.top - EDGE, where);
            assert.ok(box.bottom <= LANE.bottom + EDGE, where);
          }
          return isCrossing;
        },
      );
      const where = `${themeName} ${card}`;
      assert.ok(crossings.length > 0, where);
      assert.ok(crossings[0] >= from, where);
      assert.ok(crossings[crossings.length - 1] <= to, where);
    });
  });
});

test("the plan and its description come together on f68 and are whole by f81", () => {
  const { request, boundaryLabels } = PLAN_INPUTS.default;
  const words = [request.planLabel, boundaryLabels.inbound];
  timingThemes.forEach((themeName) => {
    [12, 47, 67.75].forEach((frame) => {
      (["data-inbound", "data-inbound-label"] as const).forEach((card) => {
        assert.equal(
          _getBox({ frame, themeName, card }),
          undefined,
          `${themeName} ${card} f${frame}`,
        );
      });
    });
    assert.ok(getPlanInk({ frame: 68, themeName, name: "data-inbound" })[0]);
    const labels = _listLabels({ frame: 81, themeName });
    words.forEach((word) => {
      assert.ok(labels.includes(word), `${themeName} ${word}`);
    });
  });
});

test("the plan and its description travel as one from f82 and stand from f104", () => {
  timingThemes.forEach((themeName) => {
    const getPlaces = (frame: number) => {
      return {
        plan: _getPlacedBox({ frame, themeName, card: "data-inbound" }),
        label: _getPlacedBox({ frame, themeName, card: "data-inbound-label" }),
      };
    };
    const { plan, label } = getPlaces(81.75);
    assert.deepEqual(getPlaces(70).plan, plan, themeName);
    assert.ok(plan.left > GAP.right, themeName);
    assert.notDeepEqual(getPlaces(82).plan, plan, themeName);
    getQuarterFrames({ from: 68, to: 110 }).forEach((frame) => {
      const now = getPlaces(frame);
      const moved = now.plan.left - plan.left;
      const where = `${themeName} f${frame}`;
      assert.ok(Math.abs(now.label.left - label.left - moved) < 0.01, where);
      assert.equal(now.plan.top, plan.top, where);
    });
    const docked = getPlaces(104);
    assert.ok(docked.plan.right < GAP.left, themeName);
    assert.ok(docked.label.right < GAP.left, themeName);
    [105, 129, 167].forEach((frame) => {
      assert.deepEqual(getPlaces(frame), docked, `${themeName} f${frame}`);
    });
  });
});

test("the rows that were asked for are marked from top to bottom, f111 to f129", () => {
  const count = (shot: Readonly<PlanShot>): number => {
    return drawPlan(shot).split("data-row-selected=").length - 1;
  };
  const wanted = { default: 2, south: 1, rowsHidden: 1, changed: 3 };
  timingThemes.forEach((themeName) => {
    Object.entries(wanted).forEach(([name, numRows]) => {
      const input = PLAN_INPUTS[name as keyof typeof wanted];
      const shot = { input, themeName };
      const where = `${themeName} ${name}`;
      assert.equal(count({ ...shot, frame: 110.75 }), 0, where);
      assert.equal(count({ ...shot, frame: 129 }), numRows, where);
      const getRows = (frame: number) => {
        return getPlanInk({ ...shot, frame, name: "data-local-row" });
      };
      assert.deepEqual(getRows(110.75), getRows(12), where);
      assert.deepEqual(getRows(167), getRows(129), where);
    });
    const counts = getQuarterFrames({ from: 110, to: 129 }).map((frame) => {
      return count({ input: PLAN_INPUTS.changed, frame, themeName });
    });
    assert.deepEqual([...new Set(counts)], [0, 1, 2, 3], themeName);
    assert.ok(count({ input: PLAN_INPUTS.changed, frame: 111, themeName }));
  });
});

test("the sum and the closing words are whole on f130 and not before", () => {
  const { boundaryLabels, copy } = PLAN_INPUTS.default;
  const words = [boundaryLabels.result, copy.after, "5"];
  timingThemes.forEach((themeName) => {
    [110, 129, 129.75].forEach((frame) => {
      const markup = drawPlan({ frame, themeName });
      assert.doesNotMatch(markup, /data-local-result/, themeName);
      const labels = _listLabels({ frame, themeName });
      assert.ok(labels.includes(copy.before));
      assert.ok(!labels.includes(copy.after));
      assert.ok(!labels.includes(boundaryLabels.result));
    });
    const labels = _listLabels({ frame: 130, themeName });
    words.forEach((word) => {
      assert.ok(labels.includes(word), `${themeName} ${word}`);
    });
    assert.ok(!labels.includes(copy.before));
  });
});

test("nothing changes from f146 on, so a film may stop there", () => {
  themeNames.forEach((themeName) => {
    const settled = drawPlan({ frame: 146, themeName });
    assert.equal(drawPlan({ frame: 150, themeName }), settled, themeName);
    assert.equal(drawPlan({ frame: 167, themeName }), settled, themeName);
    assert.doesNotMatch(settled, / opacity="0?\.\d+"/, themeName);
  });
});

test("seeking one mounted tree draws what a new tree draws", async (context) => {
  const tree = mountInDom(context);
  const order = [150, 44, 118, 70, 93, 12, 130, 85, 35, 179, 0, 111];
  await order.reduce<Promise<void>>(async (previous, frame) => {
    await previous;
    const element = makeElement({ frame, input: PLAN_INPUTS.default });
    assert.equal(await tree.draw(element), await tree.drawFresh(element));
  }, Promise.resolve());
});
