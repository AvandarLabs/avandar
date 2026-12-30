import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import {
  getWordContrastsFromMarkup,
  listFaintWords,
} from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawHabitat,
  getMarkedInk,
  getPaintThemesForInput,
  getRoute,
  getWord,
  HABITAT_INPUT_NAMES,
  HABITAT_INPUTS,
  habitatStage,
} from "./habitatStage";
import type { Input } from "../HabitatCorridorReconnection.schema";

const { getTheme, paintThemes } = habitatStage;
const { default: usual, implementedRoute, changed } = HABITAT_INPUTS;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
const BAND = { left: 32, width: 896 };

/** Where the parts of a band end, as shares of the whole band. */
function _getShares({
  input,
  band,
  themeName,
}: Readonly<{ input: Input; band: string; themeName?: string }>): number[] {
  const markup = drawHabitat({ frame: 130, input, themeName });
  const [group] = markup.match(
    new RegExp(`<g[^>]*data-land-band="${band}".*?</g></g>`, "s"),
  )!;
  const [track, ...parts] = Array.from(
    group.matchAll(/<rect[^>]* x="([^"]*)"[^>]* width="([^"]*)"/g),
    ([, x, width]) => {
      return { x: Number(x), width: Number(width) };
    },
  );
  assert.deepEqual(track, { x: BAND.left, width: BAND.width });
  return parts.map(({ x, width }) => {
    return (x + width - BAND.left) / BAND.width;
  });
}

/** Both lists of shares end within one unit of the band. */
function _assertNear({
  actual,
  expected,
  where,
}: Readonly<{ actual: number[]; expected: number[]; where: string }>): void {
  assert.equal(actual.length, expected.length, where);
  actual.forEach((share, index) => {
    const distance = Math.abs(share - expected[index]) * BAND.width;
    assert.ok(distance <= 1, `${where} ${share} ${expected[index]}`);
  });
}

test("everything painted is on the stage", () => {
  HABITAT_INPUT_NAMES.forEach((name) => {
    getPaintThemesForInput(name).forEach((themeName) => {
      [40, 130].forEach((frame) => {
        const input = HABITAT_INPUTS[name];
        const markup = drawHabitat({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} ${name} f${frame}`);
        });
      });
    });
  });
});

test("the planner has two arms while the hand sets the plan", () => {
  getQuarterFrames({ from: 16, to: 30 }).forEach((frame) => {
    const [planner, ...others] = getPeopleFromMarkup(drawHabitat({ frame }));
    assert.equal(others.length, 0);
    const { clear, apart } = getArmCounts(planner);
    assert.deepEqual({ clear, apart }, { clear: 2, apart: 2 }, `f${frame}`);
  });
});

test("both bands divide the same land at the same scale", () => {
  _assertNear({
    actual: _getShares({ input: usual, band: "before" }),
    expected: [0.35, 1],
    where: "before",
  });
  _assertNear({
    actual: _getShares({ input: usual, band: "after" }),
    expected: [0.37, 1],
    where: "after",
  });
  _assertNear({
    actual: _getShares({ input: changed, band: "after" }),
    expected: [0.4, 1],
    where: "changed",
  });
  _assertNear({
    actual: _getShares({ input: HABITAT_INPUTS.zeroOther, band: "after" }),
    expected: [1, 1],
    where: "nothing is left of the other land",
  });
  _assertNear({
    actual: _getShares({ input: HABITAT_INPUTS.tinyPatches, band: "after" }),
    expected: [0, 1],
    where: "next to nothing",
  });
});

test("a tick points at the land that moves, and the areas add up", () => {
  paintThemes.forEach((themeName) => {
    const markup = drawHabitat({ frame: 130, themeName });
    const [tick, moved] = ["data-moved-tick", "data-moved-land"].map((name) => {
      return getUnion(getMarkedInk({ markup, name }))!;
    });
    const center = (tick.left + tick.right) / 2;
    assert.ok(center > moved.left && center < moved.right, themeName);
    assert.ok(getDistance(tick, moved) < 4, themeName);
    const [from, to] = [0.35, 0.37].map((share) => {
      return BAND.left + share * BAND.width;
    });
    assert.ok(Math.abs(moved.left - from) < 0.01, themeName);
    assert.ok(Math.abs(moved.right - to) < 0.01, themeName);
    ["3 + 4 = 7 ha", "13 ha", "3 + 4 + 0.4 = 7.4 ha", "12.6 ha"].forEach(
      (label) => {
        assert.ok(getWord(markup, label), `${themeName} ${label}`);
      },
    );
  });
});

test("each patch has its area beside its name", () => {
  paintThemes.forEach((themeName) => {
    const markup = drawHabitat({ frame: 20, themeName });
    [
      ["Habitat patch A", "3"],
      ["Habitat patch B", "4"],
    ].forEach(([name, area]) => {
      const value = getWord(markup, area)!;
      const label = getWord(markup, name);
      const patch = getUnion(
        getMarkedInk({
          markup,
          name: "data-habitat-patch",
          value: area === "3" ? "west" : "east",
        }),
      )!;
      assert.ok(getDistance(value, patch) < 30, `${themeName} ${area}`);
      // A large type breaks the name into lines.
      if (label) {
        assert.ok(
          getDistance(value, label) < 24,
          `${themeName} ${area} is away from ${name}`,
        );
      }
    });
  });
});

test("the strip ends inside both patches, before and after the deck rises", () => {
  [usual, changed].forEach((input) => {
    paintThemes.forEach((themeName) => {
      [57, 68, 79, 130].forEach((frame) => {
        const markup = drawHabitat({ frame, input, themeName });
        const ends = getRoute(markup)
          .filter((_point, index, { length }) => {
            return index === 0 || index === length - 1;
          })
          .sort((first, second) => {
            return first.x - second.x;
          });
        ["west", "east"].forEach((value, index) => {
          const name = "data-habitat-patch";
          const patch = getUnion(getMarkedInk({ markup, name, value }))!;
          const { x, y } = ends[index];
          assert.ok(
            x > patch.left && x < patch.right && Math.abs(y - 300) < 1e-6,
            `${themeName} f${frame} ${value}`,
          );
        });
      });
    });
  });
});

test("the traveler keeps to the strip and off the road", () => {
  [implementedRoute, changed].forEach((input) => {
    ["classic", ...paintThemes.slice(1)].forEach((themeName) => {
      [84, 90, 94, 96.5, 98, 99.25, 101, 105, 112].forEach((frame) => {
        const markup = drawHabitat({ frame, input, themeName });
        const name = "data-illustrative-traversal";
        const traveler = getUnion(getMarkedInk({ markup, name }))!;
        const radius = (traveler.right - traveler.left) / 2;
        const [x, y] = [traveler.left + radius, traveler.top + radius];
        const route = getRoute(markup);
        const offset = Math.min(
          ...route.slice(1).map((to, index) => {
            const from = route[index];
            const [dx, dy] = [to.x - from.x, to.y - from.y];
            const along = Math.min(
              1,
              Math.max(
                0,
                ((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy),
              ),
            );
            return Math.hypot(x - from.x - along * dx, y - from.y - along * dy);
          }),
        );
        const where = `${themeName} f${frame} ${offset} ${radius}`;
        assert.ok(offset + radius < 12.5, where);
      });
    });
  });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "largest", "zeroOther"] as const).forEach((name) => {
      [20, 40, 90, 130].forEach((frame) => {
        const input = HABITAT_INPUTS[name];
        const markup = drawHabitat({ frame, themeName, input });
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});

test("the other land steps back behind the habitat", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = drawHabitat({ frame: 130, themeName });
    const contrasts = getWordContrastsFromMarkup({ markup, ground });
    const read = (label: string) => {
      return contrasts.find(propEq("label", label))!.contrast;
    };
    assert.ok(read("Other land") <= read("Habitat area"), themeName);
    assert.ok(read("12.6 ha") <= read("3 + 4 + 0.4 = 7.4 ha"), themeName);
    if (themeName === "classic") {
      assert.ok(read("Other land") < read("Habitat area") / 2);
      assert.ok(read("12.6 ha") < read("3 + 4 + 0.4 = 7.4 ha") / 2);
    }
  });
});

test("a proposal is an outline and a built strip is filled", () => {
  [
    { input: usual, isProposal: true },
    { input: implementedRoute, isProposal: false },
  ].forEach(({ input, isProposal }) => {
    [40, 57, 70, 150].forEach((frame) => {
      const markup = drawHabitat({ frame, input });
      assert.equal(markup.includes("data-proposal-interior"), isProposal);
      const strip = markup.match(
        /<g data-corridor-strip[^>]*><path[^>]* stroke="([^"]*)"[^>]*>/,
      )!;
      const fill = strip[0].match(/ fill="([^"]*)"/)![1];
      assert.equal(fill === strip[1], !isProposal, `f${frame} ${fill}`);
    });
  });
});
