import assert from "node:assert/strict";
import test from "node:test";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  drawStormwater,
  getMarkedInk,
  STORMWATER_INPUT_NAMES,
  STORMWATER_INPUTS,
  stormwaterStage,
} from "./stormwaterStage";

const { getTheme, paintThemes } = stormwaterStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** Themes whose lines end exactly where they are put. */
const SMOOTH_THEMES = paintThemes.filter((themeName) => {
  return getTheme(themeName).semantic.sketch.shape.roughness === 0;
});
/** Everything that stands where moving water must not go. */
const OBSTACLES = ["data-operator", "data-gate", "data-water-key", "data-lip"];

/** The painted stroke width of the straight lines under a mark. */
function _getLineWidth(ink: readonly Ink[]): number {
  return Math.min(
    ...ink.map(({ left, top, right, bottom }) => {
      return Math.min(right - left, bottom - top);
    }),
  );
}

/** Each obstacle that an ink overlaps, by its mark. */
function _listHits({
  markup,
  moving,
}: Readonly<{ markup: string; moving: readonly Ink[] }>): string[] {
  return OBSTACLES.flatMap((name) => {
    const isHit = getMarkedInk({ markup, name }).some((obstacle) => {
      return moving.some((ink) => {
        return isOverlapping(ink, obstacle);
      });
    });
    return isHit ? [name] : [];
  });
}

test("everything painted is on the stage", () => {
  STORMWATER_INPUT_NAMES.forEach((name) => {
    paintThemes.forEach((themeName) => {
      [45, 114].forEach((frame) => {
        const input = STORMWATER_INPUTS[name];
        const markup = drawStormwater({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} ${name} f${frame}`);
        });
      });
    });
  });
});

test("the spill strikes no word, key, person or gate on its way", () => {
  (
    ["default", "changed", "largest", "highCrestLeft", "leftHidden"] as const
  ).forEach((name) => {
    const input = STORMWATER_INPUTS[name];
    SMOOTH_THEMES.forEach((themeName) => {
      const frames =
        themeName === "classic"
          ? getQuarterFrames({ from: 85, to: 106 })
          : [85, 90.5, 94, 97.25, 100, 106, 114];
      frames.forEach((frame) => {
        const markup = drawStormwater({ frame, input, themeName });
        const where = `${themeName} ${name} f${frame}`;
        const spill = getMarkedInk({ markup, name: "data-crest" });
        assert.ok(spill.length > 0, where);
        const pool = getMarkedInk({ markup, name: "data-deposit" });
        const moving = [...spill, ...pool];
        const hits = _listHits({ markup, moving }).filter((hit) => {
          // It leaves the basin at the very end of the capacity rule.
          return hit !== "data-lip";
        });
        assert.deepEqual(hits, [], where);
        getWordsFromMarkup(markup).forEach((word) => {
          moving.forEach((ink) => {
            assert.ok(!isOverlapping(ink, word), `${where} ${word.label}`);
          });
        });
      });
    });
  });
});

test("the spill runs over the crest and never through the ground", () => {
  (["default", "changed", "largest", "highCrestLeft"] as const).forEach(
    (name) => {
      const input = STORMWATER_INPUTS[name];
      SMOOTH_THEMES.forEach((themeName) => {
        const markup = drawStormwater({ frame: 106, input, themeName });
        const terrain = getMarkedInk({ markup, name: "data-terrain" });
        assert.ok(terrain.length > 4, name);
        getMarkedInk({ markup, name: "data-crest" }).forEach((ink) => {
          terrain.forEach((edge) => {
            const isThrough =
              Math.min(ink.right, edge.right) - Math.max(ink.left, edge.left) >
                0.5 &&
              Math.min(ink.bottom, edge.bottom) - Math.max(ink.top, edge.top) >
                0.5;
            assert.ok(!isThrough, `${themeName} ${name}`);
          });
        });
      });
    },
  );
});

test("the inflow and both outlets pass clear of keys, people and words", () => {
  (["default", "changed", "allInfiltrated", "largest"] as const).forEach(
    (name) => {
      const input = STORMWATER_INPUTS[name];
      SMOOTH_THEMES.forEach((themeName) => {
        [41, 45.5, 50, 57.25, 64, 72, 80, 114].forEach((frame) => {
          const markup = drawStormwater({ frame, input, themeName });
          const where = `${themeName} ${name} f${frame}`;
          const moving = ["data-inflow", "data-outlet", "data-deposit"].flatMap(
            (mark) => {
              return getMarkedInk({ markup, name: mark });
            },
          );
          assert.ok(moving.length > 0, where);
          const hits = _listHits({ markup, moving }).filter((hit) => {
            // The inflow falls past the rule into the basin.
            return hit !== "data-lip";
          });
          assert.deepEqual(hits, [], where);
          getWordsFromMarkup(markup).forEach((word) => {
            moving.forEach((ink) => {
              assert.ok(!isOverlapping(ink, word), `${where} ${word.label}`);
            });
          });
        });
      });
    },
  );
});

test("the spill is no wider than an outlet", () => {
  SMOOTH_THEMES.forEach((themeName) => {
    const markup = drawStormwater({ frame: 114, themeName });
    const [spill, ...outlets] = [
      { name: "data-crest" },
      { name: "data-outlet", value: "infiltration" },
      { name: "data-outlet", value: "discharge" },
    ].map((mark) => {
      return _getLineWidth(getMarkedInk({ markup, ...mark }));
    });
    outlets.forEach((outlet) => {
      assert.ok(spill <= outlet + 1e-6, `${themeName} ${spill} ${outlet}`);
    });
  });
});

test("the operator stands on the bank with two arms, away from the spill", () => {
  (["default", "changed", "highCrestLeft"] as const).forEach((name) => {
    const input = STORMWATER_INPUTS[name];
    [12, ...getQuarterFrames({ from: 31, to: 51 }), 114].forEach((frame) => {
      const markup = drawStormwater({ frame, input });
      const [operator, ...others] = getPeopleFromMarkup(markup);
      assert.equal(others.length, 0);
      const { clear, apart } = getArmCounts(operator);
      const where = `${name} f${frame}`;
      assert.deepEqual({ clear, apart }, { clear: 2, apart: 2 }, where);
      const { place } = operator;
      const feet = place.y + 25 * place.scaleY;
      assert.ok(Math.abs(feet - 230) < 4, `${where} feet ${feet}`);
      const isOnLeft = place.x < 480;
      assert.equal(isOnLeft, input.overflowSide === "right", where);
      const [hand, handle] = ["data-hand", "data-handle"].map((mark) => {
        const [box] = getMarkedInk({ markup, name: mark });
        return {
          x: (box.left + box.right) / 2,
          y: (box.top + box.bottom) / 2,
        };
      });
      assert.ok(Math.hypot(hand.x - handle.x, hand.y - handle.y) < 1e-6);
    });
  });
});

test("the capacity stands at the end of its rule", () => {
  (
    ["default", "changed", "justFull", "belowRule", "highCrestLeft"] as const
  ).forEach((name) => {
    const input = STORMWATER_INPUTS[name];
    const markup = drawStormwater({ frame: 24, input });
    const [rule] = getMarkedInk({ markup, name: "data-lip" });
    const amount = `${input.detentionCapacityM3} ${input.copy.unit}`;
    ["Storage capacity", amount].forEach((label) => {
      const word = getWordsFromMarkup(markup).find((candidate) => {
        return candidate.label === label;
      })!;
      const isLeft = input.overflowSide === "right";
      const gap = isLeft ? rule.left - word.right : word.left - rule.right;
      assert.ok(gap > 2 && gap < 30, `${name} ${label} ${gap}`);
      const y = (word.top + word.bottom) / 2;
      assert.ok(Math.abs(y - rule.top) < 45, `${name} ${label} ${y}`);
    });
  });
});

test("equal volumes fill equal lengths, whatever became of them", () => {
  const input = {
    ...STORMWATER_INPUTS.default,
    event: { incomingM3: 120, infiltratedM3: 30, dischargedM3: 30 },
    detentionCapacityM3: 30,
  };
  const markup = drawStormwater({ frame: 114, input });
  const widths = [
    { name: "data-water-pool", value: "infiltration" },
    { name: "data-water-pool", value: "discharge" },
    { name: "data-overflow-pool" },
  ].map((mark) => {
    return Math.max(
      ...getMarkedInk({ markup, ...mark }).map(({ left, right }) => {
        return right - left;
      }),
    );
  });
  widths.forEach((width) => {
    assert.ok(Math.abs(width - 25) < 1e-6, String(width));
  });
});

test("the capacity rule and the empty places step back behind the water", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const markup = drawStormwater({ frame: 114, themeName });
    const read = (mark: { name: string; value?: string }) => {
      return Math.min(
        ...getMarkedInk({ markup, ...mark }).map(({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground });
        }),
      );
    };
    const flows = [
      { name: "data-crest" },
      { name: "data-outlet", value: "infiltration" },
      { name: "data-outlet", value: "discharge" },
    ].map(read);
    ["data-lip", "data-slot"].forEach((name) => {
      const quiet = read({ name });
      assert.ok(quiet >= 1.4, `${themeName} ${name} is seen ${quiet}`);
      flows.forEach((flow) => {
        assert.ok(quiet <= flow, `${themeName} ${name} ${quiet} ${flow}`);
      });
    });
  });
});
