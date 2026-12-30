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

test("a settled readout is the number a person would write", () => {
  const makeInput = ({
    multiplier,
    offset = 0,
    trial,
  }: Readonly<{ multiplier: number; offset?: number; trial: number }>) => {
    const [linked, ...others] = REHEARSAL_INPUTS.default.outputs;
    return {
      ...REHEARSAL_INPUTS.default,
      source: { ...REHEARSAL_INPUTS.default.source, baseline: 2, trial },
      outputs: [{ ...linked, multiplier, offset }, ...others],
    };
  };
  const cases = [
    { rule: { multiplier: 3, trial: 0.1 }, shown: "0.3" },
    { rule: { multiplier: 1.1, trial: 3 }, shown: "3.3" },
    { rule: { multiplier: 1.1, offset: -2.2, trial: 3 }, shown: "1.1" },
    { rule: { multiplier: 0.7, trial: 0.1 }, shown: "0.07" },
  ];
  cases.forEach(({ rule, shown }) => {
    const input = makeInput(rule);
    getPaintThemesForInput(input).forEach((themeName) => {
      const lanes = getLanesFromMarkup(draw({ frame: 90, input, themeName }));
      const where = `${shown} under ${themeName}`;
      assert.equal(lanes[1].shown, shown, where);
      assert.equal(lanes[1].isRounded, false, where);
    });
  });
});

test("an ordinary number without room for all its digits keeps two decimals", () => {
  const input = {
    ...REHEARSAL_INPUTS.default,
    source: { ...REHEARSAL_INPUTS.default.source, trial: 0.12345678901234568 },
  };
  const [source] = getLanesFromMarkup(draw({ frame: 90, input }));
  assert.equal(source.shown, "0.12");
  assert.equal(source.isRounded, true);
});

test("a written result a trace outside its ruler is still drawn", () => {
  const [linked, ...others] = REHEARSAL_INPUTS.default.outputs;
  const input = {
    ...REHEARSAL_INPUTS.default,
    source: { ...REHEARSAL_INPUTS.default.source, trial: 0.1 },
    outputs: [{ ...linked, min: 3 * 0.1 }, ...others],
  };
  const [, output] = getLanesFromMarkup(draw({ frame: 90, input }));
  assert.equal(output.value, 3 * 0.1);
});
