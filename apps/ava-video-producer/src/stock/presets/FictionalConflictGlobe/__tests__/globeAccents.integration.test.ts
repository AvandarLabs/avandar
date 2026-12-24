import assert from "node:assert/strict";
import test from "node:test";
import { getGlobeSweep } from "../getGlobeSweep";
import {
  getDataValues,
  GLOBE_INPUTS,
  globeStage,
  TIMING_THEMES,
} from "./globeStage";

const { draw } = globeStage;

test("only the newly visible case and its row are accented once", () => {
  // The grid only makes this many frames slow.
  const input = { ...GLOBE_INPUTS.default, showGraticule: false };
  TIMING_THEMES.forEach((themeName) => {
    const accented = Array.from({ length: 180 }, (_, frame) => {
      return getDataValues(draw({ frame, input, themeName }), "data-accented");
    });
    const frames = accented.flatMap((ids, frame) => {
      return ids.length > 0 ? [frame] : [];
    });
    if (themeName === "classic") {
      assert.deepEqual([frames[0], frames[frames.length - 1]], [109, 119]);
    }
    assert.ok(frames.length > 0 && frames[frames.length - 1] < 150);
    assert.equal(frames[frames.length - 1] - frames[0], frames.length - 1);
    frames.forEach((frame) => {
      // The mark, its chip and its row.
      assert.deepEqual(accented[frame], Array(3).fill("scenario-c"));
    });
  });
});

test("accents wait for a still globe and leave a calm hold in any theme", () => {
  const { crowdedLimb, arrivingTogether } = GLOBE_INPUTS;
  const ordinary = GLOBE_INPUTS.default;
  TIMING_THEMES.forEach((themeName) => {
    [ordinary, crowdedLimb, arrivingTogether].forEach((input) => {
      const { end } = getGlobeSweep({
        longitudeSweep: input.longitudeSweep,
        motion: globeStage.getMotion(themeName),
      });
      const isAccented = (frame: number) => {
        const markup = draw({
          frame,
          input: { ...input, showGraticule: false },
          themeName,
        });
        return getDataValues(markup, "data-accented").length > 0;
      };
      const where = `${themeName}: still at f${end}`;
      assert.ok(end <= 114, where);
      [0, 0.25, 0.5, 0.75].forEach((phase) => {
        assert.equal(isAccented(end + phase), false, `${where} + ${phase}`);
      });
      assert.equal(isAccented(end + 1), true, where);
      // The longest fade starts on f150.
      [135, 137.25, 140.5, 144.75, 149].forEach((frame) => {
        assert.equal(isAccented(frame), false, `${where}, f${frame}`);
      });
    });
  });
});

test("cases without a chip are accented in the one window with the rest", () => {
  const input = { ...GLOBE_INPUTS.crowdedLimb, showGraticule: false };
  TIMING_THEMES.forEach((themeName) => {
    const { end } = getGlobeSweep({
      longitudeSweep: input.longitudeSweep,
      motion: globeStage.getMotion(themeName),
    });
    const accented = Array.from({ length: 160 }, (_, quarter) => {
      const frame = end + quarter / 4;
      const markup = draw({ frame, input, themeName });
      return { frame, ids: getDataValues(markup, "data-accented") };
    }).filter(({ ids }) => {
      return ids.length > 0;
    });
    const where = `${themeName}, still at f${end}`;
    assert.equal(accented[0].frame, end + 1, where);
    const last = accented[accented.length - 1].frame;
    assert.ok(last <= end + 11, `${where}: f${last}`);
    // More than one case has no chip here, and all of them light up as one.
    assert.ok(new Set(accented[0].ids).size > 1, where);
    accented.forEach(({ frame, ids }) => {
      assert.deepEqual(ids, accented[0].ids, `${where} f${frame}`);
    });
  });
});

test("the accented cross lies over every other cross at its place", () => {
  const input = GLOBE_INPUTS.arrivingTogether;
  const markup = draw({ frame: 113, input });
  const accents = getDataValues(markup, "data-accented");
  assert.deepEqual(accents, Array(3).fill("case-2"));
  assert.equal(getDataValues(markup, "data-incident-cross").length, 3);
  assert.ok(
    markup.indexOf('data-accented="case-2"') >
      markup.lastIndexOf("data-incident-cross="),
    "Another cross covers the accent",
  );
});

test("nothing is accented when no case comes into view", () => {
  Array.from({ length: 60 }, (_, index) => {
    return 100 + index;
  }).forEach((frame) => {
    const markup = draw({ frame, input: GLOBE_INPUTS.dateline });
    assert.deepEqual(getDataValues(markup, "data-accented"), []);
  });
});
