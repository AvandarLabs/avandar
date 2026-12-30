import { ShelterUsableAreaCapacityTestState } from "./ShelterUsableAreaCapacityTestState";

const {
  render: _render,
  getVisibleTexts: _getVisibleTexts,
  EXCLUDED_TEXT_FIELDS,
} = ShelterUsableAreaCapacityTestState;
import assert from "node:assert/strict";
import test from "node:test";
import { registerStockPresetAssertions } from "../../../../../../tests/helpers/registerStockPresetAssertions";
import { registerStockTextLayoutAssertions } from "../../../../../../tests/helpers/registerStockTextLayoutAssertions/registerStockTextLayoutAssertions";
import { SvgAttributes } from "../../../../../../tests/helpers/SvgAttributes";
import { getCapacityFromFloorTiles } from "../../getCapacityFromFloorTiles";
import { shelterUsableAreaCapacityContract } from "../../ShelterUsableAreaCapacity.contract";
import {
  DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  changedInput,
} from "../../ShelterUsableAreaCapacity.fixtures";
import { inputSchema } from "../../ShelterUsableAreaCapacity.schema";

test("default gross 24 and usable 12 produce six equivalents with shortfall two", () => {
  assert.ok(
    _render({ frame: 150 }).includes(
      'data-gross="24" data-usable="12" data-equivalents="6" data-shortfall="2"',
    ),
  );
});

registerStockPresetAssertions({
  inputSchema,
  defaultInput: DEFAULT_INPUT,
  fixtures,
  invalidInputs,
  contract: shelterUsableAreaCapacityContract,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
  textFrames: [24, 72, 150],
});

registerStockTextLayoutAssertions({
  inputSchema,
  fixtures,
  render: _render,
  excludedTextFields: EXCLUDED_TEXT_FIELDS,
  getVisibleTexts: _getVisibleTexts,
});

test("every tile stays in its place while only sleeping tiles fill the ruler", () => {
  const frames = [0, 48, 72, 150].map((frame) => {
    return _render({ frame });
  });
  const getTile = ({
    markup,
    id,
  }: Readonly<{ markup: string; id: string }>) => {
    return [...markup.matchAll(/<rect data-floor-tile="([^"]*)"[^>]+>/g)].find(
      (match) => {
        return match[1] === id;
      },
    )![0];
  };
  const places = {
    a: [60, 145],
    b: [142, 145],
    c: [224, 145],
    d: [60, 207],
    e: [142, 207],
    f: [224, 207],
  };
  frames.forEach((markup) => {
    Object.entries(places).forEach(([id, [x, y]]) => {
      const attributes = getTile({ markup, id });
      const area = ["a", "b", "d"].includes(id) ? 4 : 0;
      const read = (name: string) => {
        return SvgAttributes.getNumberFromMarkup({ attributes, name });
      };
      assert.deepEqual(
        [read("x"), read("y"), read("width"), read("height")],
        [x, y, 82, 62],
      );
      assert.equal(read("data-usable-area"), area);
    });
  });
  const shares = [...frames[1].matchAll(/data-area-share="([^"]*)"/g)].map(
    (match) => {
      return match[1];
    },
  );
  assert.ok(shares.length > 0);
  assert.ok(
    shares.every((id) => {
      return ["a", "b", "d"].includes(id);
    }),
  );
});

test("the rest of the usable area is exact to the hundredth", () => {
  assert.equal(getCapacityFromFloorTiles(DEFAULT_INPUT).rest, 0);
  assert.equal(getCapacityFromFloorTiles(changedInput).rest, 0);
  // 3.3 divided by 0.55 is a little less than 6 in floating point.
  const exact = getCapacityFromFloorTiles({
    ...DEFAULT_INPUT,
    areaPerTile: 1.1,
    illustrativeAreaPerPlace: 0.55,
  });
  assert.deepEqual([exact.equivalents, exact.rest], [6, 0]);
  [
    { areas: [8.03, 0.73], equivalents: 11, rest: 0 },
    { areas: [8.04, 0.73], equivalents: 11, rest: 0.01 },
    { areas: [19.99, 0.6], equivalents: 33, rest: 0.19 },
    { areas: [1.25, 20], equivalents: 0, rest: 1.25 },
  ].forEach(({ areas, equivalents, rest }) => {
    const [areaPerTile, illustrativeAreaPerPlace] = areas;
    const values = getCapacityFromFloorTiles({
      ...DEFAULT_INPUT,
      floorTiles: DEFAULT_INPUT["floorTiles"].slice(0, 1),
      areaPerTile,
      illustrativeAreaPerPlace,
    });
    assert.equal(values.equivalents, equivalents);
    assert.equal(values.rest, rest);
  });
});

test("decimal hundredths yield exactly 33 places without double rounding", () => {
  assert.match(
    _render({ frame: 150, input: inputSchema.parse(changedInput) }),
    /data-gross="48.18" data-usable="24.09" data-equivalents="33" data-shortfall="0" data-spare="25"/,
  );
  [8.03, 1.01, 19.99].forEach((areaPerTile) => {
    return assert.equal(
      inputSchema.safeParse({ ...DEFAULT_INPUT, areaPerTile }).success,
      true,
    );
  });
  [8.030000000000001, 1.001].forEach((areaPerTile) => {
    return assert.equal(
      inputSchema.safeParse({ ...DEFAULT_INPUT, areaPerTile }).success,
      false,
    );
  });
  assert.match(
    _render({ frame: 150, input: fixtures[1].input }),
    /data-gross="16" data-usable="0" data-equivalents="0" data-shortfall="0" data-spare="0"/,
  );
  assert.match(
    _render({ frame: 150, input: { ...DEFAULT_INPUT, registeredPeople: 0 } }),
    /data-equivalents="6" data-shortfall="0" data-spare="6"/,
  );
});

test("the gross envelope follows the real perimeter instead of inventing missing tiles", () => {
  const markup = _render({ frame: 0 });
  assert.equal((markup.match(/data-gross-outline=/g) ?? []).length, 1);
  assert.match(
    SvgAttributes.fromMarker({ markup, marker: "gross-outline" }),
    /d="M60 145h82/,
  );
  assert.doesNotMatch(
    _render({ frame: 150, input: changedInput }),
    /data-gross-outline=/,
  );
});

test("the places are cut from the ruler and compared only after the usable area is told", () => {
  const countMarks = ({
    marker,
    frames,
  }: Readonly<{ marker: string; frames: number[] }>) => {
    return frames.map((frame) => {
      return _render({ frame }).split(`${marker}=`).length - 1;
    });
  };
  assert.deepEqual(
    countMarks({ marker: "data-place", frames: [0, 60, 81, 91, 150] }),
    [0, 0, 0, 6, 6],
  );
  assert.deepEqual(
    countMarks({ marker: "data-result-box", frames: [0, 90, 123, 124, 150] }),
    [0, 0, 0, 2, 2],
  );
});
