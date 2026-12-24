import assert from "node:assert/strict";
import test from "node:test";
import {
  getLanesFromMarkup,
  getPaintThemesForInput,
  REHEARSAL_INPUTS,
  rehearsalStage,
} from "./rehearsalStage";

const { draw } = rehearsalStage;
const FRAMES = Array.from({ length: 34 }, (_unused, index) => {
  return 30 + index * 3.5;
});
/** Moving, settled and returning, for the themes that only change the type. */
const FEW_FRAMES = [30, 61, 90, 121];
/** Two decimals at most, or the same in scientific notation. */
const SHORT_NUMBER = /^-?\d+(\.\d{1,2})?(e[+-]\d+)?$/;

test("a readout is marked as rounded exactly when it is not the raw value", () => {
  Object.entries(REHEARSAL_INPUTS).forEach(([name, input]) => {
    getPaintThemesForInput(input).forEach((themeName) => {
      const frames = themeName === "classic" ? FRAMES : FEW_FRAMES;
      frames.forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        getLanesFromMarkup(markup).forEach(
          ({ id, value, shown, isRounded }) => {
            const where = `${name} ${themeName} f${frame} ${id}: ${shown} for ${value}`;
            assert.notEqual(shown, "", where);
            assert.equal(isRounded, Number(shown) !== value, where);
          },
        );
      });
    });
  });
});

test("a moving readout is short, and a settled one is exact where it has room", () => {
  Object.entries(REHEARSAL_INPUTS).forEach(([name, input]) => {
    const read = (frame: number) => {
      return getLanesFromMarkup(draw({ frame, input }));
    };
    [40, 51.5, 66, 80, 110, 131].forEach((frame) => {
      const lanes = read(frame);
      lanes.forEach(({ shown }, index) => {
        const isFixed = index > 0 && input.outputs[index - 1].multiplier === 0;
        const where = `${name} f${frame}: ${shown}`;
        assert.ok(isFixed || SHORT_NUMBER.test(shown), where);
        assert.ok(isFixed || shown !== "-0.00", where);
      });
    });
    [30, 90, 150].forEach((frame) => {
      read(frame).forEach(({ value, shown }) => {
        const isShort = String(value).length <= 14;
        assert.ok(!isShort || shown === String(value), `${name}: ${shown}`);
      });
    });
  });
});

test("a fixed output never changes, not even its readout", () => {
  Object.entries(REHEARSAL_INPUTS).forEach(([name, input]) => {
    const read = (frame: number) => {
      return getLanesFromMarkup(draw({ frame, input })).filter((_, index) => {
        return index > 0 && input.outputs[index - 1].multiplier === 0;
      });
    };
    const before = read(36);
    assert.ok(before.length > 0, name);
    FRAMES.slice(2).forEach((frame) => {
      assert.deepEqual(read(frame), before, `${name} f${frame}`);
    });
  });
});

test("small steps stay visible while they move", () => {
  const shown = [45, 55, 65, 75].map((frame) => {
    const input = REHEARSAL_INPUTS.tinySteps;
    return getLanesFromMarkup(draw({ frame, input }))[0].shown;
  });
  assert.equal(new Set(shown).size, shown.length, shown.join(" "));
});
