import assert from "node:assert/strict";
import test from "node:test";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getUnion } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawLunch,
  getMarkedInk,
  getSlotInk,
  listSlots,
  listTexts,
  listTrayYs,
  LUNCH_INPUT_NAMES,
  LUNCH_INPUTS,
  lunchStage,
} from "./lunchStage";
import type { Ink } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import type { Input } from "../SchoolLunchTrayComposition.schema";

const { timingThemes } = lunchStage;
const { default: usual, changed, longNames, sameSymbols } = LUNCH_INPUTS;

/** The slots of a frame that have the accent, as "learner component". */
function _listAccented(markup: string): string[] {
  const slots = getMarkedInk({ markup, name: "data-missing-slot" }).map(
    ({ data }) => {
      return `${data["data-tray-for"]} ${data["data-compartment"]}`;
    },
  );
  return Array.from(new Set(slots));
}

/** The components whose row of the plan is marked on a frame. */
function _listMarkedRows(markup: string): string[] {
  const rows = getMarkedInk({ markup, name: "data-serving-now" }).map(
    ({ data }) => {
      return data["data-serving-now"];
    },
  );
  return Array.from(new Set(rows));
}

test("every tray opens with the same empty slots", () => {
  timingThemes.forEach((themeName) => {
    [12, 20, 35.75].forEach((frame) => {
      const markup = drawLunch({ frame, themeName });
      listSlots(usual).forEach(({ learnerId, componentId }) => {
        const slot = { markup, learnerId, componentId };
        const where = `${themeName} f${frame} ${learnerId} ${componentId}`;
        const well = getSlotInk({ ...slot, name: "data-empty-slot" });
        assert.ok(well.length > 0, where);
        assert.equal(
          getSlotInk({ ...slot, name: "data-served-component" }).length,
          0,
          where,
        );
      });
    });
  });
});

type Serving = { componentId: string; input: Input; themeName?: string };

/** What a frame paints of one component on one tray. */
function _readSlot({
  frame,
  learnerId,
  serving: { componentId, input, themeName },
}: Readonly<{ frame: number; learnerId: string; serving: Serving }>): Record<
  "food" | "spoon" | "slot",
  Ink[]
> {
  const markup = drawLunch({ frame, input, themeName });
  const slot = { markup, learnerId, componentId };
  return {
    food: getSlotInk({ ...slot, name: "data-served-component" }),
    spoon: getSlotInk({ ...slot, name: "data-serving-utensil" }),
    slot: getSlotInk({ ...slot, name: "data-empty-slot" }),
  };
}

function _assertContact({
  contact,
  learnerId,
  serving,
}: Readonly<{ contact: number; learnerId: string; serving: Serving }>): void {
  const where = `${serving.themeName} ${learnerId} ${serving.componentId}`;
  const [early, before, after, late, end] = [-12.25, -0.25, 0, 3, 12].map(
    (offset) => {
      return _readSlot({ frame: contact + offset, learnerId, serving });
    },
  );
  assert.equal(early.food.length + early.spoon.length, 0, where);
  assert.ok(before.slot.length > 0, `${where} still waits`);
  assert.ok(before.spoon.length > 0, `${where} on the spoon`);
  assert.ok(
    getUnion(before.food)!.bottom < getUnion(after.food)!.bottom,
    `${where} still on its way`,
  );
  assert.equal(after.slot.length, 0, `${where} is filled`);
  assert.deepEqual(getUnion(after.food), getUnion(late.food), where);
  after.food.forEach(({ opacity }) => {
    assert.ok(opacity >= 0.9, `${where} ${opacity}`);
  });
  assert.ok(
    late.spoon.length === 0 ||
      getUnion(late.spoon)!.bottom < getUnion(after.spoon)!.bottom,
    `${where} lets go at contact`,
  );
  assert.equal(end.spoon.length, 0, `${where} is gone before the next lands`);
}

test("food, spoon and slot share one contact, at f48, f60, f72 and f84", () => {
  timingThemes.forEach((themeName) => {
    [usual, longNames].forEach((input) => {
      input.plannedComponents.forEach(({ id: componentId }, index) => {
        listSlots(input)
          .filter((slot) => {
            return slot.isServed && slot.componentId === componentId;
          })
          .slice(0, 2)
          .forEach(({ learnerId }) => {
            _assertContact({
              contact: 48 + 12 * index,
              learnerId,
              serving: { componentId, input, themeName },
            });
          });
      });
    });
  });
});

test("at f69 fruit is over three trays and nothing comes to the fourth", () => {
  timingThemes.forEach((themeName) => {
    [69, 72, 87].forEach((frame) => {
      const markup = drawLunch({ frame, themeName });
      ["a", "b", "c", "d"].forEach((learnerId) => {
        const slot = { markup, learnerId, componentId: "fruit" };
        const food = getSlotInk({ ...slot, name: "data-served-component" });
        const where = `${themeName} f${frame} ${learnerId}`;
        assert.equal(food.length > 0, learnerId !== "d", where);
        const isEmpty =
          getSlotInk({ ...slot, name: "data-empty-slot" }).length > 0;
        assert.equal(isEmpty, frame < 72 || learnerId === "d", where);
      });
    });
  });
});

test("only the missing slot takes the accent, at f88, and it keeps it", () => {
  timingThemes.forEach((themeName) => {
    [0, 35, 69, 84, 87, 87.75].forEach((frame) => {
      const markup = drawLunch({ frame, themeName });
      assert.deepEqual(_listAccented(markup), [], `${themeName} f${frame}`);
    });
    [88, 92, 100, 104, 108, 130, 165].forEach((frame) => {
      const markup = drawLunch({ frame, themeName });
      const where = `${themeName} f${frame}`;
      assert.deepEqual(_listAccented(markup), ["d fruit"], where);
    });
    getMarkedInk({
      markup: drawLunch({ frame: 88, themeName }),
      name: "data-missing-slot",
    }).forEach(({ opacity }) => {
      assert.ok(opacity >= 0.9, themeName);
    });
  });
  const off = drawLunch({ frame: 150, input: changed });
  assert.deepEqual(_listAccented(off), []);
  assert.doesNotMatch(off, /data-missing-sample/);
});

test("the tally and its key come together at f108, not a frame sooner", () => {
  timingThemes.forEach((themeName) => {
    LUNCH_INPUT_NAMES.forEach((name) => {
      const input = LUNCH_INPUTS[name];
      const { matchesPlan, missing, plannedTrays } = input.labels;
      const complete = {
        default: 3,
        changed: 0,
        dense: 6,
        minimum: 0,
        sameSymbols: 1,
        longNames: 0,
      }[name];
      const tally = `${complete} / ${input.trays.length}`;
      const where = `${themeName} ${name}`;
      [84, 88, 107, 107.75].forEach((frame) => {
        const shot = { frame, input, themeName };
        assert.ok(!listTexts(shot).includes(tally), `${where} f${frame}`);
        assert.doesNotMatch(drawLunch(shot), /data-complete-trays/, where);
      });
      const shot = { frame: 108, input, themeName };
      const texts = listTexts(shot).map((text) => {
        return text.replaceAll(" ", "");
      });
      [
        tally,
        matchesPlan,
        plannedTrays,
        ...(input.emphasizeMissingComponents ? [missing] : []),
      ].forEach((text) => {
        assert.ok(texts.includes(text.replaceAll(" ", "")), `${where} ${text}`);
      });
      const markup = drawLunch(shot);
      assert.equal(
        markup.includes("data-missing-sample"),
        input.emphasizeMissingComponents,
        where,
      );
      listWordOpacities(markup).forEach(({ label, opacity }) => {
        assert.ok(opacity >= 0.9, `${where} ${label} ${opacity}`);
      });
    });
  });
});

test("a row of the plan is marked while its component is served", () => {
  timingThemes.forEach((themeName) => {
    [usual, changed, longNames].forEach((input) => {
      getQuarterFrames({ from: 30, to: 90 }).forEach((frame) => {
        const markup = drawLunch({ frame, input, themeName });
        const turn = Math.floor((frame - 36) / 12);
        const component = input.plannedComponents[turn];
        assert.deepEqual(
          _listMarkedRows(markup),
          component ? [component.id] : [],
          `${themeName} f${frame}`,
        );
      });
    });
  });
  // Nobody gets grain here, so the row of the plan is all that changes.
  const [before, during] = [35, 40].map((frame) => {
    return drawLunch({ frame, input: changed });
  });
  assert.deepEqual(_listMarkedRows(during), ["grain"]);
  assert.doesNotMatch(during, /data-served-component|data-serving-utensil/);
  assert.equal(
    during.slice(during.indexOf("data-lunch-learner")),
    before.slice(before.indexOf("data-lunch-learner")),
  );
});

test("trays only rise, together, and are at the table by f108", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      return listTrayYs(drawLunch({ frame, themeName }));
    };
    assert.deepEqual(read(88), read(12), themeName);
    const [target] = read(150);
    assert.ok(target < read(88)[0], themeName);
    getQuarterFrames({ from: 88, to: 108 }).reduce((previous, frame) => {
      const ys = read(frame);
      assert.equal(new Set(ys).size, 1, `${themeName} f${frame}`);
      assert.ok(ys[0] <= previous + 1e-9, `${themeName} f${frame}`);
      assert.ok(ys[0] >= target - 1e-9, `${themeName} f${frame}`);
      return ys[0];
    }, read(88)[0]);
    assert.deepEqual(read(108), read(150), themeName);
  });
});

test("a component that looks like another one is counted by its own ID", () => {
  const markup = drawLunch({ frame: 150, input: sameSymbols });
  assert.deepEqual(_listAccented(markup), ["a plum", "b apple", "d plum"]);
});

test("a slower tempo gives the trays more time and moves no contact", () => {
  const [usualFrame, slowFrame] = [undefined, "slow-tempo"].map((themeName) => {
    return (frame: number) => {
      return drawLunch({ frame, themeName });
    };
  });
  assert.notEqual(slowFrame(96), usualFrame(96));
  [36, 47, 59, 71, 87, 108, 150].forEach((frame) => {
    assert.equal(slowFrame(frame), usualFrame(frame), `f${frame}`);
  });
});

test("the picture is settled from f108 to the loop fade", () => {
  timingThemes.forEach((themeName) => {
    LUNCH_INPUT_NAMES.forEach((name) => {
      const input = LUNCH_INPUTS[name];
      const read = (frame: number) => {
        return drawLunch({ frame, input, themeName });
      };
      [108, 109.25, 130].forEach((frame) => {
        assert.equal(read(frame), read(150), `${themeName} ${name} f${frame}`);
      });
    });
  });
});
