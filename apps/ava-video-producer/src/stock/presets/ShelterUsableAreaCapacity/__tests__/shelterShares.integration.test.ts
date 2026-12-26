import assert from "node:assert/strict";
import test from "node:test";
import {
  getUnion,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getBoxes,
  getBoxesFromMarkup,
  getInkOf,
  getTexts,
  getTiles,
  SHELTER_INPUT_NAMES,
  SHELTER_INPUTS,
  shelterStage,
} from "./shelterStage";

const { draw, timingThemes } = shelterStage;

type Look = Readonly<{ name: keyof typeof SHELTER_INPUTS; themeName: string }>;

/** Checks the shares of one frame, and returns how many there are. */
function _assertSharesAreFree({
  frame,
  name,
  themeName,
}: Look & Readonly<{ frame: number }>): number {
  const input = SHELTER_INPUTS[name];
  const markup = draw({ frame, input, themeName });
  const where = `${name} ${themeName} f${frame}`;
  const shares = [
    ...getBoxesFromMarkup({ markup, attribute: "data-area-share" }).values(),
  ];
  const others = [
    ...getTiles(markup).values(),
    ...getTexts(markup),
    ...getInkOf({ markup, attribute: "data-gross-outline" }),
  ];
  shares.forEach((share, index) => {
    assert.ok(share.left >= 57 && share.right <= 423, where);
    const struck = others.filter((other) => {
      return isOverlapping(share, other);
    });
    assert.deepEqual(struck, [], where);
    // Two shares may touch along the line they have in common.
    shares.slice(index + 1).forEach((other) => {
      const inX =
        Math.min(share.right, other.right) - Math.max(share.left, other.left);
      const inY =
        Math.min(share.bottom, other.bottom) - Math.max(share.top, other.top);
      assert.ok(Math.min(inX, inY) <= 1.01, `${where} ${inX} ${inY}`);
    });
  });
  return shares.length;
}

test("shares go from under the plan to the ruler over nothing", () => {
  SHELTER_INPUT_NAMES.forEach((name) => {
    const { floorTiles } = SHELTER_INPUTS[name];
    const hasShares = floorTiles.some(({ role }) => {
      return role === "sleeping";
    });
    const isTimed = (["maxPlaces", "stepped", "default"] as const).some(
      (timed) => {
        return timed === name;
      },
    );
    (isTimed ? timingThemes : ["classic"]).forEach((themeName) => {
      const frames =
        themeName === "classic"
          ? getQuarterFrames({ from: 40, to: 69 })
          : [40, 42.5, 45, 48.5, 52, 55.5, 59, 62.5, 65.75];
      const numShares = frames.map((frame) => {
        return _assertSharesAreFree({ frame, name, themeName });
      });
      assert.equal(
        numShares.some((count) => {
          return count > 0;
        }),
        hasShares,
        `${name} ${themeName}`,
      );
    });
  });
});

test("a share sets out right under its own tile", () => {
  const input = SHELTER_INPUTS.stepped;
  const starts = new Map<string, Box>();
  getQuarterFrames({ from: 40, to: 66 }).forEach((frame) => {
    getBoxes({ frame, input, attribute: "data-area-share" }).forEach(
      (box, id) => {
        if (!starts.has(id)) {
          starts.set(id, box);
        }
      },
    );
  });
  const tiles = getTiles(draw({ frame: 12, input }));
  const lowest = Math.max(
    ...[...tiles.values()].map(({ bottom }) => {
      return bottom;
    }),
  );
  assert.deepEqual([...starts.keys()].sort(), ["", "n", "s", "x"]);
  starts.forEach((share, id) => {
    const tile = tiles.get(id)!;
    const drift = share.left + share.right - tile.left - tile.right;
    assert.ok(Math.abs(drift) < 2, `${id} ${drift}`);
    assert.ok(share.top > lowest && share.top < lowest + 14, id);
  });
});

test("a share only ever goes down and left, and does not jump into place", () => {
  (["default", "maxPlaces", "stepped", "narrowRuler"] as const).forEach(
    (name) => {
      const input = SHELTER_INPUTS[name];
      timingThemes.forEach((themeName) => {
        const paths = new Map<string, Box[]>();
        Array.from({ length: 30 }, (_, index) => {
          return 40 + index;
        }).forEach((frame) => {
          getBoxes({
            frame,
            input,
            themeName,
            attribute: "data-area-share",
          }).forEach((box, id) => {
            paths.set(id, [...(paths.get(id) ?? []), box]);
          });
        });
        assert.ok(paths.size > 0, `${name} ${themeName}`);
        const [ruler] = getBoxes({
          frame: 69,
          input,
          themeName,
          attribute: "data-area-ruler",
        }).values();
        paths.forEach((boxes, id) => {
          const where = `${name} ${themeName} ${id}`;
          const steps = boxes.slice(1).map((box, index) => {
            assert.ok(box.left <= boxes[index].left + 2.01, where);
            // It does not wait anywhere on its way, or in front of the ruler.
            assert.ok(box.top > boxes[index].top, where);
            return box.top - boxes[index].top;
          });
          const last = ruler.top - boxes[boxes.length - 1].top;
          const most = Math.max(...steps, 0);
          if (steps.length > 3) {
            assert.ok(last <= 1.5 * most + 1, `${where} ${last} ${most}`);
          }
        });
      });
    },
  );
});

test("the ruler is filled tile by tile before f69 and stays from then on", () => {
  const getRuler = ({
    frame,
    themeName,
  }: Readonly<{ frame: number; themeName: string }>) => {
    const markup = draw({ frame, themeName });
    return getUnion(getInkOf({ markup, attribute: "data-area-ruler" }));
  };
  timingThemes.forEach((themeName) => {
    assert.equal(getRuler({ frame: 39.75, themeName }), undefined, themeName);
    const whole = getRuler({ frame: 69, themeName })!;
    const widths = getQuarterFrames({ from: 40, to: 69 }).map((frame) => {
      const box = getRuler({ frame, themeName });
      return box ? Math.round(box.right - box.left) : 0;
    });
    widths.forEach((width, index) => {
      assert.ok(width >= (widths[index - 1] ?? 0), `${themeName} ${index}`);
    });
    // One tile of the six is a sixth of 360 long, plus the line around it.
    [60, 120, 180].forEach((width) => {
      if (
        themeName !== "together-stagger" &&
        themeName !== "zero-tempo-and-stagger"
      ) {
        assert.ok(
          widths.some((other) => {
            return Math.abs(other - width) <= 2;
          }),
          `${themeName} ${width}`,
        );
      }
    });
    [80, 103, 150].forEach((frame) => {
      const box = getRuler({ frame, themeName })!;
      assert.ok(Math.abs(box.right - whole.right) < 1, `${themeName} ${frame}`);
      assert.ok(Math.abs(box.left - whole.left) < 1, `${themeName} ${frame}`);
    });
  });
});

test("no share is on its way before f40 or from f69 on", () => {
  timingThemes.forEach((themeName) => {
    [0, 24, 39.75, 69, 70, 150].forEach((frame) => {
      const markup = draw({ frame, themeName });
      const shares = getInkOf({ markup, attribute: "data-area-share" });
      assert.deepEqual(shares, [], `${themeName} f${frame}`);
    });
  });
  const seen = getQuarterFrames({ from: 40, to: 69 }).flatMap((frame) => {
    const markup = draw({ frame });
    return getInkOf({ markup, attribute: "data-area-share" }).map(
      ({ data }) => {
        return data["data-area-share"];
      },
    );
  });
  assert.deepEqual([...new Set(seen)].sort(), ["a", "b", "d"]);
});
