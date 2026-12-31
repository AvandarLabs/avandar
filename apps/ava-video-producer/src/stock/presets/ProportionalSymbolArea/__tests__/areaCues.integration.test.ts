import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { getDrawnStockPaintFromMarkup } from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  AREA_INPUT_NAMES,
  AREA_INPUTS,
  areaStage,
  makeAreaInput,
} from "./areaStage";
import {
  getAreaInk as _getInk,
  getAreaMarks as _getMarks,
  type AreaShot as Shot,
} from "./getAreaInk";

const { draw, getMotion, timingThemes } = areaStage;

function _draw({
  input = AREA_INPUTS.default,
  ...shot
}: Readonly<Shot>): string {
  return draw({ input, ...shot });
}

function _getTexts(shot: Readonly<Shot>): string[] {
  return getDrawnStockPaintFromMarkup(_draw(shot)).texts.map(prop("label"));
}

/** The texts of a frame that compare the first two sites. */
function _getRatios(shot: Readonly<Shot>): string[] {
  return _getTexts(shot).filter((text) => {
    return text.startsWith("A₂") || text.startsWith("r₂");
  });
}

/** The value in every disc, or beside it. */
function _getSiteValues(shot: Readonly<Shot>): string[] {
  return [..._draw(shot).matchAll(/ data-site-value="([^"]*)"/g)].map(
    ([, value]) => {
      return value;
    },
  );
}

test("sites, tiles and key come in at f12 and stand by f46", () => {
  timingThemes.forEach((themeName) => {
    const before = { frame: 11.75, themeName };
    assert.deepEqual(
      _getMarks({ ...before, name: "unit-tile" }),
      [],
      themeName,
    );
    assert.ok(!_getTexts(before).includes("1 = 400 px²"), themeName);
    assert.ok(!_getTexts(before).includes("#1 · Site A"), themeName);
    const first = _getMarks({ frame: 12, themeName, name: "unit-tile" });
    // A theme without stagger brings all sites in at once.
    const isStaggered = getMotion(themeName).scaleStagger(1) > 0;
    assert.deepEqual(
      isStaggered ? first : first.slice(0, 1),
      ["a:0"],
      themeName,
    );
    const stand = { frame: 46, themeName };
    const tiles = _getInk({ ...stand, name: "unit-tile" });
    const areas = tiles.filter(({ right, left }) => {
      return right - left >= 19;
    });
    const sites = areas.map(({ data }) => {
      return data["data-unit-tile"];
    });
    assert.deepEqual(
      [...new Set(sites)],
      ["a:0", "b:0", "b:1", "b:2", "b:3", "key:0"],
      themeName,
    );
    assert.equal(_draw(stand), _draw({ frame: 46.75, themeName }), themeName);
    const texts = _getTexts(stand);
    ["#1 · Site A", "#2 · Site B", "1", "4", "1 = 400 px²", "items"].forEach(
      (text) => {
        assert.ok(texts.includes(text), `${themeName} ${text}`);
      },
    );
  });
});

test("each disc holds the exact area of its units", () => {
  AREA_INPUT_NAMES.forEach((name) => {
    const input = AREA_INPUTS[name];
    [105, 133, 165].forEach((frame) => {
      const circles = [
        ..._draw({ frame, input }).matchAll(/<circle [^>]*data-symbol[^>]*>/g),
      ].map(([tag]) => {
        return ["cx", "cy", "r"].map((attribute) => {
          return Number(tag.match(new RegExp(` ${attribute}="([^"]*)"`))![1]);
        });
      });
      assert.equal(circles.length, input.sites.length);
      circles.forEach(([x, y, radius], index) => {
        const site = input.sites[index];
        const area = Math.PI * radius ** 2;
        const expected = site.value * input.areaPerUnit;
        assert.ok(Math.abs(area / expected - 1) < 0.01, `${name} f${frame}`);
        assert.ok(Math.abs(x - 48 - site.x * 4) < 1e-9);
        assert.ok(Math.abs(y - 148 - site.y * 4) < 1e-9);
      });
    });
  });
});

test("the values come after f78 and stand by f105", () => {
  timingThemes.forEach((themeName) => {
    [46, 77, 78, 91.75].forEach((frame) => {
      assert.deepEqual(_getSiteValues({ frame, themeName }), [], themeName);
    });
    assert.deepEqual(_getSiteValues({ frame: 92, themeName }), ["1", "4"]);
    // From here to the comparison nothing changes any more.
    const stand = _draw({ frame: 105, themeName });
    assert.equal(stand, _draw({ frame: 105.75, themeName }), themeName);
  });
});

test("areas are compared from f106, radiuses once both lines are drawn", () => {
  const [area, radius] = ["A₂ : A₁ = 4 : 1", "r₂ : r₁ = 2 : 1"];
  timingThemes.forEach((themeName) => {
    [46, 105, 105.75].forEach((frame) => {
      assert.deepEqual(_getRatios({ frame, themeName }), [], themeName);
      const lines = _getMarks({ frame, themeName, name: "radius-line" });
      assert.deepEqual(lines, [], themeName);
    });
    assert.deepEqual(_getRatios({ frame: 106, themeName }), [area], themeName);
    assert.deepEqual(_getRatios({ frame: 123.75, themeName }), [area]);
    assert.deepEqual(_getRatios({ frame: 124, themeName }), [area, radius]);
    const settled = _draw({ frame: 132, themeName });
    [133, 141.25, 150, 165].forEach((frame) => {
      assert.equal(settled, _draw({ frame, themeName }), `${themeName}`);
    });
  });
});

test("both radius lines grow at one rate to one enlargement", () => {
  timingThemes.forEach((themeName) => {
    let previous = 0;
    getQuarterFrames({ from: 112, to: 124 }).forEach((frame) => {
      const lines = _getInk({ frame, themeName, name: "radius-line" });
      const lengths = lines.map(({ left, right }) => {
        return right - left;
      });
      assert.ok((lengths[1] ?? 0) >= previous, `${themeName} f${frame}`);
      previous = lengths[1] ?? 0;
    });
  });
  (
    [
      [1, 4],
      [1, 9],
      [9, 1],
      [2, 7],
      [3, 3],
    ] as const
  ).forEach((values) => {
    const input = makeAreaInput(values);
    const lines = _getInk({ frame: 150, input, name: "radius-line" });
    const [first, second] = lines.map(({ left, right }) => {
      return right - left;
    });
    const ratio = Math.sqrt(values[1] / values[0]);
    assert.ok(Math.abs(second / first - ratio) < 1e-9, values.join());
    assert.ok(Math.max(first, second) <= 356);
  });
});

test("ratios stand in the smallest numbers, second site to first", () => {
  (
    [
      [[1, 9], "9 : 1", "= 3 : 1"],
      [[9, 1], "1 : 9", "= 1 : 3"],
      [[2, 8], "4 : 1", "= 2 : 1"],
      [[3, 3], "1 : 1", "= 1 : 1"],
      [[2, 7], "7 : 2", "≈ 1.87 : 1"],
      [[8, 4], "1 : 2", "≈ 1 : 1.41"],
      [[4, 9], "9 : 4", "= 3 : 2"],
    ] as const
  ).forEach(([values, area, radius]) => {
    assert.deepEqual(_getRatios({ frame: 150, input: makeAreaInput(values) }), [
      `A₂ : A₁ = ${area}`,
      `r₂ : r₁ ${radius}`,
    ]);
  });
});

test("without the comparison the key stays and nothing is compared", () => {
  getQuarterFrames({ from: 105, to: 134 }).forEach((frame) => {
    const shot = { frame, input: AREA_INPUTS.changed };
    assert.deepEqual(_getRatios(shot), []);
    assert.deepEqual(_getMarks({ ...shot, name: "radius-line" }), []);
    assert.ok(_getTexts(shot).includes("1 = 400 px²"));
  });
});
