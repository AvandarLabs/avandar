import assert from "node:assert/strict";
import test from "node:test";
import { getCaseAccents } from "../getCaseAccents";
import { getGlobeSweep } from "../getGlobeSweep";
import {
  getDataValues,
  GLOBE_INPUTS,
  globeStage,
  TIMING_THEMES,
} from "./globeStage";
import { propGt } from "@avandar/utils";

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

test("each match without a chip has a beat of its own in the one window", () => {
  const input = { ...GLOBE_INPUTS.crowdedLimb, showGraticule: false };
  TIMING_THEMES.forEach((themeName) => {
    const { end } = getGlobeSweep({
      longitudeSweep: input.longitudeSweep,
      motion: globeStage.getMotion(themeName),
    });
    const where = `${themeName}, still at f${end}`;
    const accented = Array.from({ length: 160 }, (_, quarter) => {
      const frame = end + quarter / 4;
      const markup = draw({ frame, input, themeName });
      return { frame, ids: getDataValues(markup, "data-accented") };
    }).filter(({ ids }) => {
      return ids.length > 0;
    });
    accented.forEach(({ frame, ids }) => {
      assert.equal(new Set(ids).size, 1, `${where} f${frame}: ${ids}`);
      // The mark and the row at least, and the chip of a case that has one.
      assert.ok(ids.length >= 2, `${where} f${frame}: ${ids}`);
    });
    const beats = accented
      .map(({ ids: [id] }) => {
        return id;
      })
      .filter((id, index, ids) => {
        return id !== ids[index - 1];
      });
    assert.deepEqual(beats, ["case-1", "case-2"], where);
    assert.equal(accented[0].frame, end + 1, where);
    const last = accented[accented.length - 1].frame;
    assert.ok(last <= end + 11, `${where}: f${last}`);
  });
});

test("up to four beats follow each other down the list at full strength", () => {
  const place = { x: 0, y: 0 };
  const [off, front] = [false, true].map((isFront) => {
    return { ...place, isFront };
  });
  TIMING_THEMES.forEach((themeName) => {
    [1, 2, 3, 4].forEach((numCases) => {
      const read = (frame: number) => {
        return getCaseAccents({
          opening: Array(numCases).fill(off),
          final: Array(numCases).fill(front),
          finalSides: Array(numCases).fill(undefined),
          sweepEnd: 108,
          frame,
          motion: globeStage.getMotion(themeName),
        });
      };
      const where = `${themeName}, ${numCases} cases`;
      const strengths = Array.from({ length: 180 }, (_, quarter) => {
        return read(105 + quarter / 4);
      });
      strengths.forEach((frame, quarter) => {
        const numLit = frame.filter(Boolean).length;
        assert.ok(numLit <= 1, `${where} f${105 + quarter / 4}: ${frame}`);
      });
      const peaks = Array.from({ length: numCases }, (_, index) => {
        const lit = Array.from({ length: 11 }, (_frame, offset) => {
          return { frame: 109 + offset, value: read(109 + offset)[index] };
        }).filter(propGt("value", 0));
        assert.ok(lit.length >= 2, `${where}: ${index + 1} is lit too briefly`);
        const peak = lit.reduce((best, sample) => {
          return sample.value > best.value ? sample : best;
        });
        assert.ok(peak.value > 0.95, `${where}: ${index + 1} ${peak.value}`);
        return peak.frame;
      });
      assert.deepEqual(
        peaks,
        [...peaks].sort((one, other) => {
          return one - other;
        }),
        where,
      );
      [119.25, 120, 125, 130].forEach((frame) => {
        assert.deepEqual(read(frame), Array(numCases).fill(0), where);
      });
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
