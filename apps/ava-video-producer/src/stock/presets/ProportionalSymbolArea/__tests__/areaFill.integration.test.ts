import assert from "node:assert/strict";
import test from "node:test";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { AREA_INPUT_NAMES, AREA_INPUTS, areaStage } from "./areaStage";
import { getAreaMarks as _getMarks } from "./getAreaInk";

const { draw: _draw, timingThemes } = areaStage;

test("the circles show from f47 and fill one unit after the other by f77", () => {
  timingThemes.forEach((themeName) => {
    const outlines = { themeName, name: "outline" };
    assert.deepEqual(_getMarks({ ...outlines, frame: 46.75 }), [], themeName);
    assert.deepEqual(_getMarks({ ...outlines, frame: 47 }), ["a", "b"]);
    [AREA_INPUTS.default, AREA_INPUTS.nineToOne].forEach((input) => {
      const numbers = getQuarterFrames({ from: 46, to: 77 }).map((frame) => {
        const shot = { frame, input, themeName };
        return _getMarks({ ...shot, name: "sector" }).length;
      });
      const numUnits = input.sites[1].value;
      assert.equal(numbers[0], 0, themeName);
      assert.equal(numbers.at(-1), 1 + numUnits, themeName);
      numbers.slice(1).forEach((number, index) => {
        const more = number - numbers[index];
        // Both sites take their first unit at once.
        const most = index > 0 && numbers[index] === 0 ? 2 : 1;
        assert.ok(more >= 0 && more <= most, `${themeName} ${index} ${more}`);
      });
      const filled = { frame: 77, input, themeName, name: "sector" };
      assert.equal(
        _getMarks({ ...filled, atLeast: 0.99 }).length,
        1 + numUnits,
        themeName,
      );
    });
  });
});

test("a tile goes as its own unit fills, and none is left from f78", () => {
  timingThemes.forEach((themeName) => {
    // Only the most units of a site decide when each of them moves.
    const names =
      themeName === "classic"
        ? AREA_INPUT_NAMES
        : (["default", "nineToOne"] as const);
    names.forEach((name) => {
      const input = AREA_INPUTS[name];
      getQuarterFrames({ from: 47, to: 77 }).forEach((frame) => {
        const shot = { frame, input, themeName };
        const filled = _getMarks({ ...shot, name: "sector", atLeast: 0.99 });
        const tiles = _getMarks({ ...shot, name: "unit-tile", atLeast: 0.02 });
        const both = tiles.filter((tile) => {
          return filled.includes(tile);
        });
        assert.deepEqual(both, [], `${themeName} ${name} f${frame}`);
      });
      [78, 92, 105, 106, 150, 165].forEach((frame) => {
        const markup = _draw({ frame, input, themeName });
        const where = `${themeName} ${name} f${frame}`;
        assert.doesNotMatch(markup, /data-unit-tile/, where);
      });
    });
  });
});

test("a disc of one unit is never cut, and no disc is from f105", () => {
  timingThemes.forEach((themeName) => {
    const shot = { themeName, name: "divider" };
    [60, 77, 78].forEach((frame) => {
      assert.deepEqual(_getMarks({ ...shot, frame }), ["b"], themeName);
    });
    [92, 105, 150].forEach((frame) => {
      const markup = _draw({ frame, input: AREA_INPUTS.default, themeName });
      assert.doesNotMatch(markup, /data-(divider|sector)/, themeName);
    });
  });
});
