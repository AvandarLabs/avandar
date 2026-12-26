import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import {
  getDistance,
  type Box,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  ALL_FRAMES,
  drawStormwater,
  FLOOR,
  getMark,
  getMarkedInk,
  getRuleY,
  getSurfaceY,
  listLabels,
  STORMWATER_INPUT_NAMES,
  STORMWATER_INPUTS,
  stormwaterStage,
  type Shot,
} from "./stormwaterStage";

const { timingThemes } = stormwaterStage;

/** The four end amounts of the default input that a frame shows. */
function _listEndAmounts(shot: Readonly<Shot>): string[] {
  return listLabels(shot).filter((label) => {
    return ["20 m3", "40 m3", "50 m3", "10 m3"].includes(label);
  });
}

function _getSpill(shot: Readonly<Shot>): Box | undefined {
  return getMark({ ...shot, name: "data-crest" });
}

test("each amount waits until its water has arrived", () => {
  // The capacity is 40 as well, and shows from the start.
  const steps = [
    { amounts: ["40 m3"], frames: [0, 14, 24, 50, 64, 79.75] },
    { amounts: ["20 m3", "40 m3", "50 m3"], frames: [80, 83.75] },
    {
      amounts: ["20 m3", "40 m3", "40 m3", "50 m3"],
      frames: [84, 85, 100, 105.75],
    },
    {
      amounts: ["10 m3", "20 m3", "40 m3", "40 m3", "50 m3"],
      frames: [106, 114, 150, 167],
    },
  ];
  timingThemes.forEach((themeName) => {
    steps.forEach(({ amounts, frames }) => {
      frames.forEach((frame) => {
        assert.deepEqual(
          _listEndAmounts({ frame, themeName }).sort(),
          amounts,
          `${themeName} f${frame}`,
        );
      });
    });
  });
});

test("the equation comes after all amounts and is whole at f114", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      return listLabels({ frame, themeName }).some((label) => {
        return label.includes("=");
      });
    };
    assert.ok(!read(106), `${themeName} f106`);
    assert.ok(!read(107.75), `${themeName} f107.75`);
    assert.ok(read(114), `${themeName} f114`);
  });
});

test("every word and mark is whole on the frame it is read", () => {
  timingThemes.forEach((themeName) => {
    [24, 80, 84, 106, 114].forEach((frame) => {
      const markup = drawStormwater({ frame, themeName });
      const where = `${themeName} f${frame}`;
      listWordOpacities(markup).forEach(({ label, opacity }) => {
        assert.ok(opacity >= 0.9, `${where} ${label} ${opacity}`);
      });
      const keys = getMarkedInk({ markup, name: "data-water-key" });
      assert.ok(keys.length >= 8, where);
      keys.forEach(({ opacity }) => {
        assert.ok(opacity >= 0.9, `${where} key ${opacity}`);
      });
    });
  });
});

test("the inflow runs from beside its label to the floor on f50", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      return getMark({ frame, themeName, name: "data-inflow" });
    };
    assert.equal(read(31), undefined, `${themeName} f31`);
    assert.equal(read(40.75), undefined, `${themeName} f40.75`);
    const parts = getQuarterFrames({ from: 41, to: 50 }).map(read);
    parts.forEach((part, step) => {
      assert.ok(part, `${themeName} step ${step}`);
      assert.ok(step === 0 || part.bottom >= parts[step - 1]!.bottom);
    });
    assert.ok(Math.abs(read(50)!.bottom - FLOOR) <= 1, `${themeName} f50`);
    assert.ok(read(49)!.bottom < FLOOR - 1, `${themeName} f49`);
    const label = getWordsFromMarkup(
      drawStormwater({ frame: 50, themeName }),
    ).find(propEq("label", "Event inflow"))!;
    const { left, right, top, bottom } = read(50)!;
    const start = { left, right, top, bottom: Math.min(bottom, top + 20) };
    assert.ok(getDistance(label, start) < 16, `${themeName} label`);
  });
});

test("the inflow stays on the surface as the water rises", () => {
  (["default", "belowRule", "changed", "tinyOverflow"] as const).forEach(
    (name) => {
      const input = STORMWATER_INPUTS[name];
      timingThemes.forEach((themeName) => {
        [50, 56, 62.5, 70, 78, 84, 90, 113, 150].forEach((frame) => {
          const shot = { frame, themeName, input };
          const surface = getSurfaceY(shot) ?? FLOOR;
          const { bottom } = getMark({ ...shot, name: "data-inflow" })!;
          assert.ok(
            Math.abs(bottom - surface) <= 1,
            `${themeName} ${name} f${frame} ${bottom} ${surface}`,
          );
        });
      });
    },
  );
});

test("the operator sets the wheel by f50 and holds it from then on", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      return getMark({ frame, themeName, name: "data-hand" })!;
    };
    const { left, top } = read(31);
    const set = read(50);
    assert.deepEqual(read(12), read(31), `${themeName} waits for f32`);
    const way = Math.hypot(set.left - left, set.top - top);
    assert.ok(way > 12, `${themeName} turns the wheel ${way}`);
    [51, 84, 114, 167].forEach((frame) => {
      assert.deepEqual(read(frame), set, `${themeName} f${frame}`);
    });
  });
});

test("the water only rises, from f51 to its level at f84", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      return getSurfaceY({ frame, themeName }) ?? FLOOR;
    };
    assert.equal(read(50.75), FLOOR, themeName);
    const levels = getQuarterFrames({ from: 51, to: 84 }).map(read);
    levels.slice(1).forEach((level, step) => {
      assert.ok(level <= levels[step], `${themeName} step ${step}`);
    });
    assert.ok(levels[4] < FLOOR, `${themeName} f52`);
    [84, 85, 114, 167].forEach((frame) => {
      const difference = read(frame) - (FLOOR - (140 * 40) / 120);
      assert.ok(Math.abs(difference) < 1e-6, `${themeName} f${frame}`);
    });
  });
});

test("the surface meets the rule when full and stays under it otherwise", () => {
  const read = (name: keyof typeof STORMWATER_INPUTS) => {
    const shot = { frame: 150, input: STORMWATER_INPUTS[name] };
    return getSurfaceY(shot)! - getRuleY(shot);
  };
  assert.ok(Math.abs(read("justFull")) <= 1e-6);
  assert.ok(Math.abs(read("noOverflow")) <= 1e-6);
  assert.ok(Math.abs(read("belowRule") - (140 * 10) / 120) < 1e-6);
  // 50 of a capacity of 1200 fill a small part of the basin.
  assert.ok(read("largeBasin") > 100);
});

test("a destination without water paints no line and no deposit", () => {
  const inputs = [
    { name: "allInfiltrated", dry: ["discharge"] },
    { name: "allDischarged", dry: ["infiltration"] },
    { name: "overflowOnly", dry: ["infiltration", "discharge"] },
    { name: "minimum", dry: ["infiltration", "discharge"] },
  ] as const;
  inputs.forEach(({ name, dry }) => {
    ALL_FRAMES.forEach((frame) => {
      const markup = drawStormwater({ frame, input: STORMWATER_INPUTS[name] });
      dry.forEach((value) => {
        ["data-outlet", "data-deposit"].forEach((mark) => {
          const ink = getMarkedInk({ markup, name: mark, value });
          assert.equal(ink.length, 0, `${name} ${value} f${frame}`);
        });
      });
    });
  });
});

test("the outlets run from f51 and fill their places from f64 on", () => {
  timingThemes.forEach((themeName) => {
    ["infiltration", "discharge"].forEach((value) => {
      const where = `${themeName} ${value}`;
      const line = (frame: number) => {
        return getMark({ frame, themeName, name: "data-outlet", value });
      };
      const pool = (frame: number) => {
        return getMark({ frame, themeName, name: "data-deposit", value });
      };
      assert.equal(line(50.75), undefined, `${where} f50.75`);
      assert.ok(line(51), `${where} f51`);
      assert.equal(pool(63.75), undefined, `${where} f63.75`);
      assert.ok(pool(64), `${where} f64`);
      assert.ok(getDistance(line(64)!, pool(64)!) <= 1, `${where} gap`);
      assert.deepEqual(pool(80), pool(150), `${where} f80`);
    });
  });
});

test("the basin, its crest and its rule never move", () => {
  (["default", "changed", "belowRule"] as const).forEach((name) => {
    const read = (frame: number) => {
      const markup = drawStormwater({ frame, input: STORMWATER_INPUTS[name] });
      return ["data-terrain", "data-lip"].map((mark) => {
        return getMarkedInk({ markup, name: mark });
      });
    };
    const first = read(12);
    assert.ok(
      first.every((ink) => {
        return ink.length > 0;
      }),
    );
    ALL_FRAMES.forEach((frame) => {
      assert.deepEqual(read(frame), first, `${name} f${frame}`);
    });
  });
});

test("a faster theme fills the basin sooner, and the spill still waits", () => {
  const read = (themeName: string) => {
    return getSurfaceY({ frame: 68, themeName })!;
  };
  assert.ok(read("fast-tempo") < read("classic") - 1);
  const spill = _getSpill({ frame: 84.75, themeName: "fast-tempo" });
  assert.equal(spill, undefined);
});

test("a slower theme turns the wheel and drains the basin more slowly", () => {
  const read = (themeName: string) => {
    const hand = getMark({ frame: 36, themeName, name: "data-hand" })!;
    const pool = getMark({
      ...{ frame: 72, themeName },
      ...{ name: "data-deposit", value: "discharge" },
    })!;
    return { turned: -hand.top, drained: pool.right - pool.left };
  };
  const [usual, slow] = [read("classic"), read("slow-tempo")];
  assert.ok(slow.turned < usual.turned - 0.5, `${slow.turned}`);
  assert.ok(slow.drained < usual.drained - 0.5, `${slow.drained}`);
});

test("the picture is settled from f114 to the loop fade", () => {
  STORMWATER_INPUT_NAMES.forEach((name) => {
    const input = STORMWATER_INPUTS[name];
    timingThemes.forEach((themeName) => {
      const settled = drawStormwater({ frame: 114, input, themeName });
      [115, 130.5, 150, 167].forEach((frame) => {
        const drawn = drawStormwater({ frame, input, themeName });
        assert.equal(drawn, settled, `${themeName} ${name} f${frame}`);
      });
    });
  });
});
