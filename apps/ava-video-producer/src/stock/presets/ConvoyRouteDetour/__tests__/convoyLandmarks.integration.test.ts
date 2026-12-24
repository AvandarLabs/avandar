import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  CONVOY_INPUTS,
  convoyStage,
  getInputWithRoads,
  PAINT_THEMES,
} from "./convoyStage";
import type { Input } from "../ConvoyRouteDetour.schema";

const { draw, getTheme } = convoyStage;
const VEHICLES = ["truck", "cargo-bike"] as const;
/** Half of the widest road, which a road's ink reaches from its middle. */
const ROAD_REACH = 3.5;

type Point = Readonly<{ x: number; y: number }>;

/** The numbers beside the three places, first to last. */
function _getOrdinals(markup: string): Box[] {
  return getDrawnStockPaintFromMarkup(markup)
    .texts.filter(({ text, y }) => {
      // The legend above the map counts the same places.
      return /^[123]$/u.test(text ?? "") && y > 150;
    })
    .map(getLetterBoxFromDrawnText);
}

/** Points along both roads, no further apart than a stage unit. */
function _getRoadPoints(input: Input): Point[] {
  return input.routes.flatMap(({ points }) => {
    const places = points.map(({ x, y }) => {
      return { x: 80 + x * 800, y: 180 + y * 280 };
    });
    return places.slice(1).flatMap((end, index) => {
      const start = places[index];
      const length = Math.ceil(Math.hypot(end.x - start.x, end.y - start.y));
      return Array.from({ length: length + 1 }, (_, step) => {
        const t = length === 0 ? 0 : step / length;
        return {
          x: start.x + t * (end.x - start.x),
          y: start.y + t * (end.y - start.y),
        };
      });
    });
  });
}

function _getRoadGap({
  box,
  road,
}: Readonly<{ box: Box; road: readonly Point[] }>): number {
  return (
    Math.min(
      ...road.map(({ x, y }) => {
        return getDistance(box, { left: x, right: x, top: y, bottom: y });
      }),
    ) - ROAD_REACH
  );
}

function _getPart({
  ink,
  part,
}: Readonly<{ ink: readonly Ink[]; part: string }>): Ink[] {
  return ink.filter(({ data }) => {
    return data[part] !== undefined;
  });
}

/** The person at the gate, by the color that nothing else of it has. */
function _getKeeper({
  ink,
  themeName,
}: Readonly<{ ink: readonly Ink[]; themeName: string }>): Box {
  const { accentAlt } = getTheme(themeName).semantic.color;
  const keeper = getUnion(
    _getPart({ ink, part: "data-gate" }).filter(({ color }) => {
      return color === accentAlt;
    }),
  );
  assert.ok(keeper, `${themeName}: a keeper`);
  return keeper;
}

test("three numbers stand apart from each other, both roads and the marks", () => {
  PAINT_THEMES.forEach((themeName) => {
    Object.entries(CONVOY_INPUTS).forEach(([name, input]) => {
      const road = _getRoadPoints(input);
      const markup = draw({ frame: 28, input, themeName });
      const where = `${name} ${themeName}`;
      const ordinals = _getOrdinals(markup);
      assert.equal(ordinals.length, 3, where);
      const ink = getPaintedInkFromMarkup(markup);
      const marks = [
        ..._getPart({ ink, part: "data-gate" }),
        ..._getPart({ ink, part: "data-obstruction" }),
      ];
      ordinals.forEach((box, index) => {
        const number = `${where}: ${index + 1}`;
        ordinals.slice(index + 1).forEach((other) => {
          assert.ok(getDistance(box, other) >= 4, `${number} and another`);
        });
        const roadGap = _getRoadGap({ box, road });
        assert.ok(roadGap >= 2, `${number}: ${roadGap} to a road`);
        marks.forEach((mark) => {
          const gap = getDistance(box, mark);
          assert.ok(gap >= 2, `${number}: ${gap} to ${JSON.stringify(mark)}`);
        });
      });
    });
  });
});

/** How close two parts of the picture come to each other in one frame. */
function _getPartGap({
  parts,
  ...options
}: Parameters<typeof draw>[0] &
  Readonly<{ parts: readonly [string, string] }>): number {
  const ink = getPaintedInkFromMarkup(draw(options));
  const [first, second] = parts.map((part) => {
    return _getPart({ ink, part });
  });
  assert.ok(first.length > 0 && second.length > 0);
  return Math.min(
    ...first.flatMap((box) => {
      return second.map((other) => {
        return getDistance(box, other);
      });
    }),
  );
}

/** How close the vehicle comes to the gate or its keeper in one frame. */
function _getGateGap(options: Parameters<typeof draw>[0]): number {
  return _getPartGap({ ...options, parts: ["data-vehicle", "data-gate"] });
}

VEHICLES.forEach((vehicle) => {
  test(`the ${vehicle} never touches the gate or its keeper on any road`, () => {
    Object.entries(CONVOY_INPUTS).forEach(([name, input]) => {
      // The last leg by quarter frames, all others by whole ones.
      [
        ...Array.from({ length: 58 }, (_, index) => {
          return 28 + index;
        }),
        ...getQuarterFrames({ from: 86, to: 130 }),
      ].forEach((frame) => {
        const gap = _getGateGap({ frame, input: { ...input, vehicle } });
        assert.ok(gap >= 4, `${name} f${frame}: ${gap}`);
      });
    });
  });
});

test("the vehicle never touches the gate in any theme", () => {
  const { default: input, mirrored } = CONVOY_INPUTS;
  PAINT_THEMES.forEach((themeName) => {
    [input, { ...mirrored, vehicle: "cargo-bike" as const }].forEach(
      (drawn) => {
        [110, 114, 117, 118.5, 120, 121.5, 123, 125, 128, 150].forEach(
          (frame) => {
            const gap = _getGateGap({ frame, input: drawn, themeName });
            assert.ok(
              gap >= 4,
              `${drawn.vehicle} ${themeName} f${frame}: ${gap}`,
            );
          },
        );
      },
    );
  });
});

test("the gate moves further away where roads crowd the destination", () => {
  const input = getInputWithRoads({
    blocked: [
      [0.42, 0.29],
      [0.42, 0.81],
      [0.37, 0.68],
      [0.44, 0.26],
      [0.35, 0.89],
      [0.55, 0.38],
    ],
    detour: [
      [0.42, 0.29],
      [0.42, 0.81],
      [0.61, 0.8],
      [0.83, 0.26],
      [0.62, 0.21],
      [0.55, 0.38],
    ],
  });
  VEHICLES.forEach((vehicle) => {
    getQuarterFrames({ from: 28, to: 130 }).forEach((frame) => {
      const gap = _getGateGap({ frame, input: { ...input, vehicle } });
      assert.ok(gap >= 4, `${vehicle} f${frame}: ${gap}`);
    });
  });
});

/** Every input whose closure is on a road and not all at one point. */
const CLOSED_ROADS = Object.entries(CONVOY_INPUTS).filter(([name]) => {
  return name !== "stationary";
});

VEHICLES.forEach((vehicle) => {
  test(`the closure stays clear of the ${vehicle} that waits or parks`, () => {
    CLOSED_ROADS.forEach(([name, road]) => {
      const input = { ...road, vehicle };
      // It stands still while it waits.
      [54, 60, 67, ...getQuarterFrames({ from: 126, to: 130 }), 150].forEach(
        (frame) => {
          const parts = ["data-vehicle", "data-obstruction"] as const;
          const gap = _getPartGap({ frame, input, parts });
          assert.ok(gap >= 2, `${name} f${frame}: ${gap}`);
        },
      );
    });
  });
});

test("the closure stays clear of the vehicle and the gate in any theme", () => {
  PAINT_THEMES.forEach((themeName) => {
    VEHICLES.forEach((vehicle) => {
      const input = { ...CONVOY_INPUTS.lastSegment, vehicle };
      [60, 150].forEach((frame) => {
        ["data-vehicle", "data-gate"].forEach((part) => {
          const parts = [part, "data-obstruction"] as const;
          const gap = _getPartGap({ frame, input, themeName, parts });
          const where = `${vehicle} ${themeName} f${frame} ${part}`;
          assert.ok(gap >= 2, `${where}: ${gap}`);
        });
      });
    });
  });
});

test("the closure clears the parked vehicle where it cannot clear both", () => {
  // The vehicle waits right before a last stretch that is short and steep.
  const roads = getInputWithRoads({
    blocked: [
      [0.41, 0.73],
      [0.17, 0.47],
      [0.72, 0.37],
      [0.47, 0.86],
      [0.6, 0.69],
    ],
    detour: [
      [0.41, 0.73],
      [0.17, 0.47],
      [0.48, 0.49],
      [0.6, 0.69],
    ],
  });
  const input = {
    ...roads,
    obstruction: { ...roads.obstruction, segmentIndex: 3 },
  };
  VEHICLES.forEach((vehicle) => {
    [128, 150].forEach((frame) => {
      const parts = ["data-vehicle", "data-obstruction"] as const;
      const gap = _getPartGap({ frame, input: { ...input, vehicle }, parts });
      assert.ok(gap >= 2, `${vehicle} f${frame}: ${gap}`);
    });
  });
});

test("the closure is on its own stretch, in the middle if that is free", () => {
  CLOSED_ROADS.forEach(([name, input]) => {
    const markup = draw({ frame: 60, input });
    const [, x, y, size] =
      markup.match(
        /data-obstruction="[^"]*" transform="translate\(([^ ]+) ([^)]+)\)(?: scale\(([^)]+)\))?"/,
      ) ?? [];
    const closed = input.routes.find(propEq("role", "blocked"));
    assert.ok(closed, name);
    const { segmentIndex } = input.obstruction;
    const [start, end] = closed.points.slice(segmentIndex).map((point) => {
      return { x: 80 + point.x * 800, y: 180 + point.y * 280 };
    });
    const center = { x: Number(x), y: Number(y) };
    const getLength = (points: readonly Point[]) => {
      return points.slice(1).reduce((length, { x: toX, y: toY }, index) => {
        return (
          length + Math.hypot(toX - points[index].x, toY - points[index].y)
        );
      }, 0);
    };
    const detour = getLength([start, center, end]) - getLength([start, end]);
    assert.ok(Math.abs(detour) < 1e-6, `${name}: ${detour} off its stretch`);
    if (["lastSegment", "crossing"].includes(name)) {
      // The vehicle waits or parks in the middle of these.
      assert.ok(Number(size ?? 1) >= 0.5, `${name}: a mark of size ${size}`);
      return;
    }
    const middle = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
    assert.ok(getLength([center, middle]) < 1e-6, `${name}: off the middle`);
    assert.equal(size, undefined, `${name}: its usual size`);
  });
});

test("neither road runs through the keeper in any theme", () => {
  Object.entries(CONVOY_INPUTS).forEach(([name, input]) => {
    const road = _getRoadPoints(input);
    PAINT_THEMES.forEach((themeName) => {
      const ink = getPaintedInkFromMarkup(
        draw({ frame: 150, input, themeName }),
      );
      const gap = _getRoadGap({ box: _getKeeper({ ink, themeName }), road });
      assert.ok(gap >= 2, `${name} ${themeName}: ${gap}`);
    });
  });
});

test("the vehicle drives over no number on the shipped roads", () => {
  ["default", "cargoBike", "mirrored", "falling"].forEach((name) => {
    const input = CONVOY_INPUTS[name as keyof typeof CONVOY_INPUTS];
    Array.from({ length: 101 }, (_, index) => {
      return 28 + index;
    }).forEach((frame) => {
      const markup = draw({ frame, input });
      const parts = _getPart({
        ink: getPaintedInkFromMarkup(markup),
        part: "data-vehicle",
      });
      _getOrdinals(markup).forEach((box, index) => {
        parts.forEach((part) => {
          const gap = getDistance(part, box);
          assert.ok(gap >= 2, `${name} f${frame} ${index + 1}: ${gap}`);
        });
      });
    });
  });
});

test("every label follows the theme's type scale as far as it has room", () => {
  const getSizes = (themeName: string): number[] => {
    const input = CONVOY_INPUTS.default;
    const markup = draw({ frame: 60, input, themeName });
    const sizes = [...markup.matchAll(/<text[^>]*aria-label[^>]*>/g)].map(
      ([tag]) => {
        return Number(tag.match(/font-size="([^"]*)"/)?.[1]);
      },
    );
    return [...new Set(sizes)].sort((one, other) => {
      return one - other;
    });
  };
  assert.deepEqual(getSizes("classic"), [14, 16]);
  assert.deepEqual(getSizes("every-step-at-12"), [12]);
  assert.deepEqual(getSizes("every-step-at-20"), [20]);
});
