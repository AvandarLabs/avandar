import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { mountInDom } from "../../../../../tests/helpers/mountInDom/mountInDom";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getLanesFromMarkup,
  getLettersFromMarkup,
  REHEARSAL_INPUTS,
  rehearsalStage,
  TIMING_THEMES,
} from "./rehearsalStage";
import type { Input } from "../LinkedParameterRehearsal.schema";

const { draw } = rehearsalStage;
const MOVING_INPUTS: Input[] = [
  REHEARSAL_INPUTS.default,
  REHEARSAL_INPUTS.changed,
  REHEARSAL_INPUTS.zeroTrial,
  REHEARSAL_INPUTS.extremeSpan,
];

/** The phase titles a frame shows, each with how far it has faded in. */
function _getTitles({
  markup,
  input,
}: Readonly<{ markup: string; input: Input }>): Record<string, number> {
  const shown = getLettersFromMarkup(markup).map(prop("label"));
  return Object.fromEntries(
    Object.entries(input.phaseLabels)
      .filter(([, label]) => {
        return shown.includes(label);
      })
      .map(([phase]) => {
        const fade = new RegExp(`data-phase="${phase}" opacity="([^"]*)"`);
        return [phase, Number(markup.match(fade)?.[1] ?? 1)];
      }),
  );
}

test("each phase title stands for its own move and the return has none", () => {
  TIMING_THEMES.forEach((themeName) => {
    const input = REHEARSAL_INPUTS.default;
    const read = (frame: number) => {
      return _getTitles({ markup: draw({ frame, input, themeName }), input });
    };
    [30, 36].forEach((frame) => {
      assert.deepEqual(read(frame), { baseline: 1 }, `${themeName} f${frame}`);
    });
    const [phase, opacity] = Object.entries(read(37))[0];
    assert.equal(phase, "trial", themeName);
    assert.ok(opacity > 0, themeName);
    [48, 84, 102].forEach((frame) => {
      assert.deepEqual(read(frame), { trial: 1 }, `${themeName} f${frame}`);
    });
    assert.ok((read(103).trial ?? 0) < 1, themeName);
    [112, 143, 143.75].forEach((frame) => {
      assert.deepEqual(read(frame), {}, `${themeName} f${frame}`);
    });
    assert.ok(read(144).restored > 0, themeName);
    assert.deepEqual(read(152), { restored: 1 }, themeName);
  });
});

test("the source goes to its exact trial and back without leaving their span", () => {
  TIMING_THEMES.forEach((themeName) => {
    MOVING_INPUTS.forEach((input) => {
      const { baseline, trial } = input.source;
      const read = (frame: number) => {
        return getLanesFromMarkup(draw({ frame, input, themeName }))[0].value;
      };
      const getShares = (move: Readonly<{ from: number; to: number }>) => {
        const frames = getQuarterFrames(move);
        // The first and last frame of every move, and all of the shipped one.
        const looks =
          input === REHEARSAL_INPUTS.default
            ? frames
            : [...frames.slice(0, 5), ...frames.slice(-5)];
        return looks.map((frame) => {
          // Halves keep a span of 2e308 finite.
          const gone = read(frame) / 2 - baseline / 2;
          return Math.abs(gone / (trial / 2 - baseline / 2));
        });
      };
      [
        getShares({ from: 36, to: 84 }),
        getShares({ from: 102, to: 144 }).reverse(),
      ].forEach((shares) => {
        assert.equal(shares[0], 0, themeName);
        assert.equal(shares.at(-1), 1, themeName);
        assert.ok(shares[4] > 0 && shares.at(-5)! < 1, themeName);
        shares.slice(1).forEach((share, index) => {
          assert.ok(share >= shares[index] - 1e-12, `${themeName} ${index}`);
        });
      });
      [12, 24, 36, 144, 167].forEach((frame) => {
        assert.equal(read(frame), baseline, `${themeName} f${frame}`);
      });
      [84, 93, 102].forEach((frame) => {
        assert.equal(read(frame), trial, `${themeName} f${frame}`);
      });
    });
  });
});

test("a trial of zero settles on its exact values and returns to the baseline", () => {
  const input = REHEARSAL_INPUTS.zeroTrial;
  const read = (frame: number) => {
    return getLanesFromMarkup(draw({ frame, input })).map(
      ({ value, shown, isRounded }) => {
        return [value, shown, isRounded];
      },
    );
  };
  const getExact = (values: readonly number[]) => {
    return values.map((value) => {
      return [value, String(value), false];
    });
  };
  assert.deepEqual(read(84), getExact([0, 0, 12, 1]));
  assert.deepEqual(read(36), getExact([2, 6, 8, 1]));
  assert.deepEqual(read(144), getExact([2, 6, 8, 1]));
});

test("the hold stresses rings and pointers once and leaves the fixed output calm", () => {
  TIMING_THEMES.forEach((themeName) => {
    const input = REHEARSAL_INPUTS.default;
    const read = (frame: number) => {
      const markup = draw({ frame, input, themeName });
      const rings = [...markup.matchAll(/data-ring-stress="([^"]*)"/g)];
      return {
        rings: rings.map(([, stress]) => {
          return Number(stress);
        }),
        radii: getLanesFromMarkup(markup).map(prop("radius")),
      };
    };
    const [settled, stressed, calm] = [84, 93, 102].map(read);
    assert.deepEqual(settled.rings, [0, 0, 0, 0], themeName);
    assert.deepEqual(stressed.rings, [1, 1, 1, 0], themeName);
    assert.deepEqual(calm, settled, themeName);
    stressed.radii.forEach((radius, index) => {
      const isFixed = index === 3;
      assert.equal(radius > settled.radii[index], !isFixed, themeName);
    });
  });
});

test("the baseline stands before the move, and nothing moves in either hold", () => {
  TIMING_THEMES.forEach((themeName) => {
    [REHEARSAL_INPUTS.default, REHEARSAL_INPUTS.dense].forEach((input) => {
      [
        [35, 35.5, 36],
        [152, 156, 167],
      ].forEach(([first, ...others]) => {
        const held = draw({ frame: first, input, themeName });
        assert.doesNotMatch(held, /NaN|Infinity/);
        others.forEach((frame) => {
          assert.equal(
            draw({ frame, input, themeName }),
            held,
            `${themeName} f${frame}`,
          );
        });
      });
    });
  });
});

test("any order of seeks in one mounted tree draws what a fresh one does", async (context) => {
  const { draw: seek, drawFresh } = mountInDom(context);
  const frames = [150, 37, 36, 84, 60.5, 93, 103, 143, 144, 20, 120, 90];
  for (const input of [REHEARSAL_INPUTS.default, REHEARSAL_INPUTS.dense]) {
    for (const frame of frames) {
      const element = rehearsalStage.makeElement({ frame, input });
      assert.equal(await seek(element), await drawFresh(element), `f${frame}`);
    }
  }
});
