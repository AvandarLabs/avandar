import assert from "node:assert/strict";
import test from "node:test";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getLetterBoxFromDrawnText } from "../../PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  getDistance,
  getPaintedInkFromMarkup,
  getUnion,
  type Box,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  CONVOY_INPUTS,
  convoyStage,
  NUMBER_THEMES,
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
      // The legend counts the same places on a line of its own.
      return /^[123]$/u.test(text ?? "") && y !== 95;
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
  NUMBER_THEMES.forEach((themeName) => {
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

test("the vehicle never drives into the keeper on its way", () => {
  VEHICLES.forEach((vehicle) => {
    Object.entries(CONVOY_INPUTS).forEach(([name, input]) => {
      Array.from({ length: 101 }, (_, index) => {
        return 28 + index;
      }).forEach((frame) => {
        const markup = draw({ frame, input: { ...input, vehicle } });
        const ink = getPaintedInkFromMarkup(markup);
        const keeper = _getKeeper({ ink, themeName: "classic" });
        _getPart({ ink, part: "data-vehicle" }).forEach((part) => {
          const gap = getDistance(part, keeper);
          assert.ok(gap >= 4, `${name} ${vehicle} f${frame}: ${gap}`);
        });
      });
    });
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
