import assert from "node:assert/strict";
import test from "node:test";
import { getHandDrawnInkFromMarkup } from "../../../primitives/SteadyShape/__tests__/getHandDrawnInkFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getOverlap,
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { inputSchema, type Input } from "../ProportionalSymbolArea.schema";
import { getAreaSitePlaces } from "../useAreaPlan/getAreaSitePlaces";
import { AREA_INPUT_NAMES, AREA_INPUTS, areaStage } from "./areaStage";

const { draw, getTheme, paintThemes } = areaStage;
const MAP: Box = { left: 48, top: 148, right: 448, bottom: 548 };

function _getMiddle({ left, top, right, bottom }: Box) {
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

/** How far a box stands from the edge of a circle. Less than 0 is inside. */
function _getGap({
  box,
  circle: { left, top, right, bottom },
}: Readonly<{ box: Box; circle: Box }>): number {
  const { x, y } = _getMiddle({ left, top, right, bottom });
  const distance = Math.hypot(
    Math.max(0, box.left - x, x - box.right),
    Math.max(0, box.top - y, y - box.bottom),
  );
  return distance - (right - left) / 2;
}

/** The farthest corner of a box from the middle of a circle. */
function _getReach({ box, circle }: Readonly<{ box: Box; circle: Box }>) {
  const { x, y } = _getMiddle(circle);
  return Math.hypot(
    Math.max(x - box.left, box.right - x),
    Math.max(y - box.top, box.bottom - y),
  );
}

/** A frame without its hand-drawn outlines, and those by site. */
function _splitOutlines(markup: string): [string, Record<string, string>] {
  const outlines: Record<string, string> = {};
  const straight = markup.replaceAll(
    /(<g data-outline="([^"]*)"[^>]*>(?:<g[^>]*>)*)((?:<path[^>]*><\/path>)+)/gu,
    (_, start: string, siteId: string, paths: string) => {
      outlines[siteId] = paths;
      return start;
    },
  );
  return [straight, outlines];
}

/** How close a hand-drawn outline comes to the middle of its circle. */
function _getInnerRadius({
  paths,
  circle,
}: Readonly<{ paths: string; circle: Box }>): number {
  const { x, y } = _getMiddle(circle);
  const distances = getHandDrawnInkFromMarkup(paths).flatMap((ink) => {
    const reach = (ink.right - ink.left) / 2;
    const xs = ink.points.map((point) => {
      return point.x;
    });
    const halfStroke = reach - (Math.max(...xs) - Math.min(...xs)) / 2;
    // Whole curves: one start, then two controls and an end for each.
    return Array.from({ length: (ink.points.length - 1) / 3 }, (_, curve) => {
      const ends = ink.points.slice(curve * 3, curve * 3 + 4);
      return [0, 0.25, 0.5, 0.75, 1].map((at) => {
        const shares = [
          (1 - at) ** 3,
          3 * at * (1 - at) ** 2,
          3 * at ** 2 * (1 - at),
          at ** 3,
        ];
        const getAlong = (axis: "x" | "y"): number => {
          return ends.reduce((sum, end, index) => {
            return sum + end[axis] * shares[index];
          }, 0);
        };
        return Math.hypot(getAlong("x") - x, getAlong("y") - y) - halfStroke;
      });
    }).flat();
  });
  return Math.min(...distances);
}

/** The discs of a settled frame, by site. */
function _getDiscs(markup: string): Box[] {
  return getPaintedInkFromMarkup(markup).filter(({ data, color }) => {
    return data["data-symbol"] !== undefined && color !== "none";
  });
}

AREA_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, circles, tiles or the edge: ${name}`, () => {
    const input = AREA_INPUTS[name];
    paintThemes.forEach((themeName) => {
      const isRough = getTheme(themeName).semantic.sketch.shape.roughness > 0;
      [46, 60, 77, 91, 105, 150].forEach((frame) => {
        const where = `${themeName} f${frame}`;
        const markup = draw({ frame, input, themeName });
        const isMark = ({ data }: { data: Record<string, string> }) => {
          return data["data-unit-tile"] !== undefined;
        };
        // Outlines are curves, so the boxes around their parts say too much.
        const [straight, outlines] = _splitOutlines(markup);
        const clashes = listWordClashes({ markup: straight, isMark });
        assert.deepEqual(clashes, [], where);
        const words = getWordsFromMarkup(markup);
        _getDiscs(markup).forEach((circle, index) => {
          const near = words.filter((box) => {
            return _getGap({ box, circle }) < 2;
          });
          const inside = near.filter((box) => {
            const radius = (circle.right - circle.left) / 2;
            return _getReach({ box, circle }) < radius - 1;
          });
          // Only its own value stands in a disc.
          assert.deepEqual(near, inside, where);
          const paths = outlines[input.sites[index].id];
          assert.equal(paths !== undefined, isRough);
          const inner = paths ? _getInnerRadius({ paths, circle }) : Infinity;
          inside.forEach((box) => {
            assert.equal(box.label, String(input.sites[index].value), where);
            assert.ok(_getReach({ box, circle }) < inner, `${where} ${inner}`);
          });
        });
      });
    });
  });
});

test("tiles have one size, stay on the map and touch no other site", () => {
  AREA_INPUT_NAMES.forEach((name) => {
    const input = AREA_INPUTS[name];
    const markup = draw({ frame: 46, input });
    const side = Math.sqrt(input.areaPerUnit);
    const tiles = getPaintedInkFromMarkup(markup).filter((ink) => {
      const isTile = ink.data["data-unit-tile"] !== undefined;
      return isTile && ink.right - ink.left >= side - 1e-6;
    });
    const areas = tiles.filter(({ left, right, top, bottom }) => {
      return (
        Math.abs(right - left - side) < 1e-6 &&
        Math.abs(bottom - top - side) < 1e-6
      );
    });
    const numUnits = input.sites.reduce((sum, { value }) => {
      return sum + value;
    }, 0);
    // The key has one tile of its own, in the same size.
    assert.equal(areas.length, numUnits + 1, name);
    const discs = _getDiscs(draw({ frame: 150, input }));
    areas.forEach((tile) => {
      const [siteId] = tile.data["data-unit-tile"].split(":");
      const onMap = getOverlap(tile, MAP);
      assert.ok(!onMap || isInside(tile, MAP), name);
      input.sites.forEach(({ id }, index) => {
        if (onMap && id !== siteId) {
          assert.ok(_getGap({ box: tile, circle: discs[index] }) > 4, name);
        }
      });
    });
    areas.forEach((tile, index) => {
      areas.slice(index + 1).forEach((other) => {
        const overlap = getOverlap(tile, other);
        const isTouching =
          !overlap ||
          Math.min(overlap.right - overlap.left, overlap.bottom - overlap.top) <
            1e-6;
        assert.ok(isTouching, name);
      });
    });
  });
});

test("the tiles go around the middle as the parts of the circle do", () => {
  const input = AREA_INPUTS.nineToOne;
  const [, { x, y, tiles, side }] = getAreaSitePlaces({
    input,
    needsCallout: [false, false],
    tagSize: { width: 18, height: 12 },
  });
  const turns = tiles.slice(0, 8).map((tile) => {
    const angle = Math.atan2(tile.x + side / 2 - x, y - tile.y - side / 2);
    return (angle / (2 * Math.PI) + 1) % 1;
  });
  const sorted = [...turns].sort((one, other) => {
    return one - other;
  });
  assert.deepEqual(turns, sorted);
  assert.ok(Math.abs(tiles[8].x + side / 2 - x) < 1e-9);
});

test("tiles that would leave the map stand in their row of the list", () => {
  const markup = draw({ frame: 46, input: AREA_INPUTS.edgeTwo });
  const tiles = getPaintedInkFromMarkup(markup).filter(({ data }) => {
    return data["data-unit-tile"]?.startsWith("a:");
  });
  assert.ok(tiles.length > 0);
  const name = getWordsFromMarkup(markup).find(({ label }) => {
    return label === "#1 · Site A";
  });
  assert.ok(name);
  tiles.forEach((tile) => {
    assert.ok(tile.left > 516 && tile.top > name.bottom, JSON.stringify(tile));
    assert.ok(tile.bottom < 228);
  });
});

test("every text at a circle has a free place wherever sites may stand", () => {
  let seed = 7;
  const getRandom = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const tagSize = { width: 18, height: 12 };
  let numInputs = 0;
  for (let index = 0; index < 40_000 && numInputs < 1500; index += 1) {
    // Closer together than chance would have it, and often at an edge.
    const spread = 30 + getRandom() * 70;
    const input: Input = {
      ...AREA_INPUTS.default,
      areaPerUnit: 100 + Math.round(getRandom() * 800),
      sites: Array.from({ length: 4 }, (_, site) => {
        return {
          id: String(site),
          label: "Site",
          x: getRandom() * spread,
          y: getRandom() * spread,
          value: 1 + Math.floor(getRandom() * 9),
        };
      }),
    };
    if (inputSchema.safeParse(input).success) {
      numInputs += 1;
      const needsCallout = input.sites.map(({ value }) => {
        return (value * input.areaPerUnit) / Math.PI < 100;
      });
      const places = getAreaSitePlaces({ input, needsCallout, tagSize });
      const texts = places.flatMap(({ tag, callout }, own) => {
        return [tag, ...(needsCallout[own] ? [callout] : [])].map((place) => {
          return { own, place };
        });
      });
      const boxes = texts.map(({ place: { x, y } }) => {
        return { left: x - 9, right: x + 9, top: y - 6, bottom: y + 6 };
      });
      boxes.forEach((box, boxIndex) => {
        const where = JSON.stringify(input.sites);
        assert.ok(isInside(box, MAP), where);
        boxes.slice(boxIndex + 1).forEach((other) => {
          assert.ok(!isOverlapping(box, other), where);
        });
        const gaps = places.map(({ x, y, radius }) => {
          const circle = {
            left: x - radius,
            right: x + radius,
            top: y - radius,
            bottom: y + radius,
          };
          return _getGap({ box, circle });
        });
        assert.ok(Math.min(...gaps) > 5, where);
        // Every text is read at the circle it stands closest to.
        const { own } = texts[boxIndex];
        assert.ok(gaps[own] <= Math.min(...gaps), where);
      });
    }
  }
  assert.ok(numInputs > 300, String(numInputs));
});

test("a value that its disc is too small for stands whole beside it", () => {
  const input = AREA_INPUTS.minimum;
  ["inter-studio", ...paintThemes].forEach((themeName) => {
    const markup = draw({ frame: 150, input, themeName });
    const [disc] = _getDiscs(markup);
    const words = getWordsFromMarkup(markup).filter((word) => {
      return isInside(word, MAP);
    });
    const [value, ...more] = words.filter(({ label }) => {
      return label === "1";
    });
    assert.ok(value && more.length === 0, themeName);
    const gap = _getGap({ box: value, circle: disc });
    assert.ok(gap >= 2 && gap < 20, `${themeName} ${gap}`);
    // Both numbers and the other value.
    assert.equal(words.length, 4, themeName);
    words.forEach((word) => {
      assert.ok(word === value || !isOverlapping(word, value), themeName);
    });
    getPaintedInkFromMarkup(markup).forEach((ink) => {
      const isMap = ink.right - ink.left > 390 || ink.bottom - ink.top > 390;
      assert.ok(isMap || !isOverlapping(ink, value), themeName);
    });
  });
});

test("every word is readable on the map, beside it and in its disc", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    AREA_INPUT_NAMES.forEach((name) => {
      const input = AREA_INPUTS[name];
      const where = `${themeName} ${name}`;
      [46, 150].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        const values = [
          ...markup.matchAll(
            /data-disc-color="([^"]*)" data-value-color="([^"]*)"/g,
          ),
        ];
        // The helper knows no circles. Values in discs are checked below.
        const discs = _getDiscs(markup);
        const faint = listFaintWords({ markup, ground }).filter((word) => {
          return discs.every((circle) => {
            const box = { ...word, right: word.left, bottom: word.top };
            return _getGap({ box, circle }) > 0;
          });
        });
        assert.deepEqual(faint, [], where);
        assert.equal(values.length > 0, frame === 150, where);
        values.forEach(([, disc, fill]) => {
          const contrast = getPaintedContrast({
            fill,
            opacity: 1,
            ground: disc,
          });
          assert.ok(contrast >= 4.5, `${where} ${contrast}`);
        });
      });
    });
  });
});

test("a tile is never stronger than the disc it goes into", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground, surface } = getTheme(themeName).semantic.color;
    const getStrength = (frame: number): number => {
      const [ink] = getPaintedInkFromMarkup(
        draw({
          frame,
          input: AREA_INPUTS.default,
          themeName,
        }),
      ).filter(({ data }) => {
        const name = frame === 46 ? "data-unit-tile" : "data-symbol";
        return data[name] !== undefined;
      });
      const behind = surface.length > 7 ? ground : surface;
      return getPaintedContrast({
        fill: ink.color,
        opacity: ink.opacity,
        ground: behind,
      });
    };
    assert.ok(getStrength(46) <= getStrength(150), themeName);
  });
});

test("everything stays on the stage in the wildest lines", () => {
  ["wildest-lines", "thickest-lines"].forEach((themeName) => {
    AREA_INPUT_NAMES.forEach((name) => {
      [46, 77, 150].forEach((frame) => {
        const markup = draw({ frame, input: AREA_INPUTS[name], themeName });
        getPaintedInkFromMarkup(markup).forEach((ink) => {
          const where = `${themeName} ${name} ${JSON.stringify(ink)}`;
          assert.ok(ink.left >= 0 && ink.right <= 960, where);
          assert.ok(ink.top >= 0 && ink.bottom <= 600, where);
        });
      });
    });
  });
});
