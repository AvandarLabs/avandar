import assert from "node:assert/strict";
import test from "node:test";
import {
  isInside,
  isOverlapping,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { inputSchema, type Input } from "../ProportionalSymbolArea.schema";
import { getAreaSitePlaces } from "../useAreaPlan/getAreaSitePlaces";
import { AREA_INPUTS } from "./areaStage";

const MAP: Box = { left: 48, top: 148, right: 448, bottom: 548 };

type Layout = Pick<Input, "sites" | "areaPerUnit">;
/** A text on the map, and how far it stands from the circle of each site. */
type PlacedText = { own: number; box: Box; gaps: number[] };

/** Every number, and every value whose disc is too small for it. */
function _getTexts({
  layout: { sites, areaPerUnit },
  tagSize,
}: Readonly<{
  layout: Layout;
  tagSize: { width: number; height: number };
}>): PlacedText[] {
  const needsCallout = sites.map(({ value }) => {
    return (value * areaPerUnit) / Math.PI < 100;
  });
  const input = { sites, areaPerUnit };
  const places = getAreaSitePlaces({ input, needsCallout, tagSize });
  const [across, down] = [tagSize.width / 2, tagSize.height / 2];
  return places.flatMap(({ tag, callout }, own) => {
    return [tag, ...(needsCallout[own] ? [callout] : [])].map((middle) => {
      const box = {
        left: middle.x - across,
        right: middle.x + across,
        top: middle.y - down,
        bottom: middle.y + down,
      };
      const gaps = places.map(({ x, y, radius }) => {
        const [width, height] = [
          Math.max(0, box.left - x, x - box.right),
          Math.max(0, box.top - y, y - box.bottom),
        ];
        return Math.hypot(width, height) - radius;
      });
      return { own, box, gaps };
    });
  });
}

/** Fails if a text leaves the map or touches a circle or another text. */
function _assertClear({
  texts,
  where,
}: Readonly<{ texts: readonly PlacedText[]; where: string }>): void {
  texts.forEach(({ box, gaps }, index) => {
    assert.ok(isInside(box, MAP), `${where} leaves the map`);
    assert.ok(Math.min(...gaps) > 5, `${where} touches a circle`);
    texts.slice(index + 1).forEach((other) => {
      assert.ok(!isOverlapping(box, other.box), `${where} covers a text`);
    });
  });
}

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
      const texts = _getTexts({ layout: input, tagSize });
      const where = JSON.stringify(input.sites);
      _assertClear({ texts, where });
      // Every text is read at the circle it stands closest to.
      texts.forEach(({ own, gaps }) => {
        assert.ok(gaps[own] <= Math.min(...gaps), where);
      });
    }
  }
  assert.ok(numInputs > 300, String(numInputs));
});

test("a number with no room near its circle is not covered", () => {
  // Large numbers, and three circles that shut the last one into a corner.
  const input = inputSchema.parse({
    ...AREA_INPUTS.default,
    areaPerUnit: 330,
    sites: [
      { id: "a", label: "Site", x: 16.73, y: 28.59, value: 6 },
      { id: "b", label: "Site", x: 25.39, y: 10.01, value: 9 },
      { id: "c", label: "Site", x: 8.63, y: 14.43, value: 2 },
      { id: "d", label: "Site", x: 4.41, y: 2.58, value: 1 },
    ],
  });
  const tagSize = { width: 32, height: 20 };
  const texts = _getTexts({ layout: input, tagSize });
  _assertClear({ texts, where: "crammed corner" });
});
