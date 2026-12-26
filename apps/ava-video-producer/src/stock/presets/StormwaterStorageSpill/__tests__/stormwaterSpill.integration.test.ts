import assert from "node:assert/strict";
import test from "node:test";
import {
  getDistance,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  ALL_FRAMES,
  DRY_CREST_INPUT_NAMES,
  drawStormwater,
  FLOOR,
  getMark,
  getRuleY,
  getSurfaceY,
  listLabels,
  STORMWATER_INPUTS,
  stormwaterStage,
  type Shot,
} from "./stormwaterStage";

const { timingThemes, getTheme } = stormwaterStage;

function _getSpill(shot: Readonly<Shot>): Box | undefined {
  return getMark({ ...shot, name: "data-crest" });
}

/** How far the spill has come: along the bank and then down. */
function _getSpillReach(shot: Readonly<Shot>): number {
  const spill = _getSpill(shot)!;
  return spill.right - spill.left + (spill.bottom - spill.top);
}

test("the spill opens on f85, when the surface is at the crest", () => {
  (["default", "largest", "tinyOverflow", "highCrestLeft"] as const).forEach(
    (name) => {
      const input = STORMWATER_INPUTS[name];
      timingThemes.forEach((themeName) => {
        const where = `${themeName} ${name}`;
        [60, 83, 84, 84.75].forEach((frame) => {
          const spill = _getSpill({ frame, themeName, input });
          assert.equal(spill, undefined, `${where} f${frame}`);
        });
        [85, 86].forEach((frame) => {
          const shot = { frame, themeName, input };
          const spill = _getSpill(shot)!;
          const width = spill?.right - spill?.left;
          assert.ok(width >= 4, `${where} f${frame} ${width}`);
          const gap = Math.abs(getSurfaceY(shot)! - getRuleY(shot));
          assert.ok(gap <= 1, `${where} f${frame} ${gap}`);
        });
      });
    },
  );
});

test("the spill only goes on, and lands on f100 without a jump", () => {
  (["default", "changed"] as const).forEach((name) => {
    const input = STORMWATER_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const where = `${themeName} ${name}`;
      const read = (frame: number) => {
        return _getSpillReach({ frame, themeName, input });
      };
      const reaches = getQuarterFrames({ from: 85, to: 100 }).map(read);
      reaches.slice(1).forEach((reach, step) => {
        assert.ok(reach >= reaches[step] - 1e-6, `${where} step ${step}`);
      });
      assert.ok(read(99) < read(100), `${where} f99`);
      assert.ok(Math.abs(read(100) - read(150)) < 1e-6, `${where} f100`);
    });
    const steps = [97, 98, 99, 100].map((frame) => {
      return _getSpillReach({ frame, input });
    });
    const last = steps[3] - steps[2];
    assert.ok(last <= 1.5 * (steps[2] - steps[1]), `${name} last step`);
  });
});

test("the deposit begins where and when the spill lands", () => {
  (["default", "changed", "tinyOverflow"] as const).forEach((name) => {
    const input = STORMWATER_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const where = `${themeName} ${name}`;
      const read = (frame: number) => {
        return getMark({
          ...{ frame, themeName, input },
          name: "data-deposit",
          value: "overflow",
        });
      };
      [85, 96, 99, 99.75].forEach((frame) => {
        assert.equal(read(frame), undefined, `${where} f${frame}`);
      });
      const pools = getQuarterFrames({ from: 100, to: 106 }).map(read);
      const spill = _getSpill({ frame: 100, themeName, input })!;
      pools.forEach((pool, step) => {
        assert.ok(pool && pool.right - pool.left >= 1, `${where} ${step}`);
        const width = pool.right - pool.left;
        const previous = pools[step - 1] ?? pool;
        assert.ok(width >= previous.right - previous.left - 1e-6, where);
      });
      const landing = {
        ...spill,
        top: spill.bottom - 4,
        [name === "changed" ? "right" : "left"]:
          name === "changed" ? spill.left + 8 : spill.right - 8,
      };
      assert.ok(getDistance(pools[0]!, landing) <= 2, `${where} landing`);
    });
  });
});

test("without an excess nothing orange shows on any frame", () => {
  DRY_CREST_INPUT_NAMES.forEach((name) => {
    const input = STORMWATER_INPUTS[name];
    ["classic", "avandar"].forEach((themeName) => {
      const { categorical, highlight } = getTheme(themeName).semantic.color;
      ALL_FRAMES.forEach((frame) => {
        const markup = drawStormwater({ frame, input, themeName });
        [categorical["3"], highlight].forEach((orange) => {
          assert.ok(!markup.includes(orange), `${themeName} ${name} f${frame}`);
        });
        assert.equal(_getSpill({ frame, input, themeName }), undefined);
      });
    });
    const labels = listLabels({ frame: 106, input });
    assert.ok(labels.includes("0 m3"), `${name} says that nothing spilled`);
  });
});

test("a basin without capacity holds nothing and spills at its floor", () => {
  (["changed", "overflowOnly"] as const).forEach((name) => {
    const input = STORMWATER_INPUTS[name];
    ALL_FRAMES.forEach((frame) => {
      assert.equal(
        getSurfaceY({ frame, input }),
        undefined,
        `${name} ${frame}`,
      );
    });
    assert.ok(Math.abs(getRuleY({ frame: 150, input }) - FLOOR) <= 1);
    const first = _getSpill({ frame: 86, input })!;
    assert.ok(FLOOR - first.bottom <= 2 && first.bottom <= FLOOR, name);
    assert.ok(listLabels({ frame: 84, input }).includes("0 m3"), name);
  });
});

test("a tiny excess still shows its line, its deposit and its amount", () => {
  const input = STORMWATER_INPUTS.tinyOverflow;
  stormwaterStage.paintThemes.forEach((themeName) => {
    const shot = { frame: 114, input, themeName };
    const pool = getMark({
      ...shot,
      name: "data-deposit",
      value: "overflow",
    })!;
    assert.ok(pool.right - pool.left >= 1, themeName);
    assert.ok(_getSpill(shot), themeName);
    assert.ok(listLabels(shot).includes("0.01 m3"), themeName);
  });
});
