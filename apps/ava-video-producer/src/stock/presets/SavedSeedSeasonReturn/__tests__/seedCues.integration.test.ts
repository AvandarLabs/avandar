import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { listWordOpacities } from "../../BoundaryRegroupingEffect/__tests__/listWordOpacities";
import { getWordsFromMarkup } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { getPaintedInkFromMarkup } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { getHundredthsFromQuantity } from "../getHundredthsFromQuantity";
import {
  getMarkedBox,
  getMarkedInk,
  getShare,
  listAmounts,
  readSeedAmounts,
  SEED_PLACES,
  SHARE_MARKERS,
  type SeedReading,
} from "./seedReadings";
import {
  drawSeed,
  getSeedThemes,
  MOVE_THEMES,
  SEED_INPUT_NAMES,
  SEED_INPUTS,
  seedStage,
  type SeedInputName,
  type Shot,
} from "./seedStage";

const { getTheme, timingThemes } = seedStage;
/** The frames on which something is picked up or lands. */
const CUES = [24, 48, 74, 100, 124, 144, 145];
const LOOP_FRAMES = Array.from({ length: 180 }, (_, frame) => {
  return frame;
});

function _read(shot: Readonly<Shot>): SeedReading {
  const { input = SEED_INPUTS.default } = shot;
  return readSeedAmounts({ markup: drawSeed(shot), input });
}

/** The same amounts in hundredths, as a scene writes them. */
function _inHundredths(amounts: SeedReading): SeedReading {
  return Object.fromEntries(
    Object.entries(amounts).map(([place, amount]) => {
      return [place, Math.round(amount * 100)];
    }),
  );
}

/** Asserts what stands where on some frames, under every timing. */
function _assertAmounts({
  name,
  steps,
}: Readonly<{
  name: SeedInputName;
  steps: ReadonlyArray<{ frames: number[]; amounts: SeedReading }>;
}>): void {
  timingThemes.forEach((themeName) => {
    steps.forEach(({ frames, amounts }) => {
      frames.forEach((frame) => {
        assert.deepEqual(
          _read({ frame, themeName, input: SEED_INPUTS[name] }),
          _inHundredths(amounts),
          `${name} ${themeName} f${frame}`,
        );
      });
    });
  });
}

test("12 kg is the only amount until the harvest is split on f24", () => {
  _assertAmounts({
    name: "default",
    steps: [{ frames: [0, 12, 14, 23, 23.75], amounts: { used: 12 } }],
  });
  const labels = getWordsFromMarkup(drawSeed({ frame: 14 })).map(prop("label"));
  assert.deepEqual(
    labels.filter((label) => {
      return /\d/.test(label);
    }),
    ["12 kg"],
  );
});

test("each amount leaves its place at the pick up and joins the next where it lands", () => {
  _assertAmounts({
    name: "default",
    steps: [
      { frames: [24, 36, 47.75], amounts: { used: 8, onTheWay: 4 } },
      { frames: [48, 60, 73.75], amounts: { used: 8, stored: 4 } },
      {
        frames: [74, 87, 99.75],
        amounts: { used: 8, stored: 3, onTheWay: 1 },
      },
      { frames: [100, 123.75], amounts: { used: 8, stored: 3, lost: 1 } },
      {
        frames: [124, 134, 143.75],
        amounts: { used: 8, stored: 1, lost: 1, onTheWay: 2 },
      },
      {
        frames: [144, 145, 150, 165],
        amounts: { used: 8, stored: 1, lost: 1, sown: 2 },
      },
    ],
  });
});

test("decimals end as 5.02, 0.5, 0.01 and 2.5", () => {
  _assertAmounts({
    name: "changed",
    steps: [
      { frames: [30], amounts: { used: 5.02, onTheWay: 3.01 } },
      { frames: [80], amounts: { used: 5.02, stored: 3, onTheWay: 0.01 } },
      {
        frames: [145, 165],
        amounts: { used: 5.02, stored: 0.5, lost: 0.01, sown: 2.5 },
      },
    ],
  });
});

test("without a loss all 4 kept are sown, and nothing is lost or left", () => {
  _assertAmounts({
    name: "noLossAllSown",
    steps: [
      { frames: [48, 74, 87], amounts: { used: 8, stored: 4 } },
      { frames: [100, 123], amounts: { used: 8, stored: 4, lost: 0 } },
      { frames: [130], amounts: { used: 8, stored: 0, lost: 0, onTheWay: 4 } },
      { frames: [145, 165], amounts: { used: 8, stored: 0, lost: 0, sown: 4 } },
    ],
  });
});

SEED_INPUT_NAMES.forEach((name) => {
  test(`written and drawn amounts add up to the harvest on every frame: ${name}`, () => {
    const input = SEED_INPUTS[name];
    const harvest = getHundredthsFromQuantity(input.crop.harvestQuantity);
    LOOP_FRAMES.forEach((frame) => {
      const markup = drawSeed({ frame, input });
      const widths = SEED_PLACES.map((place) => {
        const share = getShare({ markup, place });
        return share ? share.right - share.left : 0;
      });
      const drawn = widths.reduce((sum, width) => {
        return sum + width;
      }, 0);
      assert.ok(Math.abs(drawn - 180) < 1e-9, `${name} f${frame} ${drawn}`);
      if (input.showQuantities) {
        // The last amount is the total over the bar, which counts nothing new.
        const amounts = listAmounts({ markup, input });
        const hasBar = frame >= 145 && input.crop.reservedQuantity > 0;
        const written = amounts
          .slice(0, hasBar ? -1 : undefined)
          .reduce((sum, { hundredths }) => {
            return sum + hundredths;
          }, 0);
        assert.equal(written, harvest, `${name} f${frame}`);
      }
    });
  });
});

test("the color of a loss first shows when a loss is picked up on f74", () => {
  SEED_INPUT_NAMES.forEach((name) => {
    const input = SEED_INPUTS[name];
    const { highlight } = getTheme("classic").semantic.color;
    const getLossInk = (frame: number) => {
      return getPaintedInkFromMarkup(drawSeed({ frame, input })).filter(
        ({ color }) => {
          return color === highlight;
        },
      );
    };
    [0, 14, 24, 36, 48, 60, 73, 73.75].forEach((frame) => {
      assert.deepEqual(getLossInk(frame), [], `${name} f${frame}`);
    });
    [74, 100, 124, 150, 165].forEach((frame) => {
      assert.equal(
        getLossInk(frame).length > 0,
        input.crop.storageLossQuantity > 0,
        `${name} f${frame}`,
      );
    });
  });
});

test("everything a cue brings is whole on the frame of the cue", () => {
  timingThemes.forEach((themeName) => {
    CUES.forEach((frame) => {
      const markup = drawSeed({ frame, themeName });
      const where = `${themeName} f${frame}`;
      listWordOpacities(markup).forEach(({ label, opacity }) => {
        assert.ok(opacity >= 0.9, `${where} ${label} ${opacity}`);
      });
      SEED_PLACES.forEach((place) => {
        const name = SHARE_MARKERS[place];
        getMarkedInk({ markup, name }).forEach(({ opacity }) => {
          assert.ok(opacity >= 0.9, `${where} ${place} ${opacity}`);
        });
      });
    });
  });
});

test("the choice is said when it is made, and each season on its first frame", () => {
  const { cultivator, seasons } = SEED_INPUTS.default;
  timingThemes.forEach((themeName) => {
    const says = ({ frame, text }: { frame: number; text: string }) => {
      return getWordsFromMarkup(drawSeed({ frame, themeName })).some(
        ({ label }) => {
          return label === text;
        },
      );
    };
    (
      [
        [cultivator.choiceLabel, 24, 179.75],
        [seasons.harvestLabel, 0, 48.75],
        [seasons.storageLabel, 49, 100.75],
        [seasons.plantingLabel, 101, 179.75],
      ] as const
    ).forEach(([text, from, to]) => {
      [0, 23.75, 24, 48.75, 49, 100.75, 101, 150].forEach((frame) => {
        assert.equal(
          says({ frame, text }),
          frame >= from && frame <= to,
          `${themeName} ${text} f${frame}`,
        );
      });
    });
  });
});

test("nothing is carried or opened for an amount of zero, but the seasons go on", () => {
  const isStill = ({
    name,
    from,
    to,
    marks,
  }: {
    name: SeedInputName;
    from: number;
    to: number;
    marks: string[];
  }) => {
    const input = SEED_INPUTS[name];
    MOVE_THEMES.forEach((themeName) => {
      const read = (frame: number) => {
        const markup = drawSeed({ frame, input, themeName });
        return marks.map((mark) => {
          return getMarkedBox({ markup, name: mark });
        });
      };
      const first = read(from);
      const frames =
        themeName === "classic"
          ? getQuarterFrames({ from, to })
          : LOOP_FRAMES.slice(from, to + 1);
      frames.forEach((frame) => {
        const where = `${name} ${themeName} f${frame}`;
        assert.deepEqual(read(frame), first, where);
        const markup = drawSeed({ frame, input, themeName });
        assert.doesNotMatch(markup, /data-seed-hand="[^f]/, where);
      });
    });
  };
  const shares = ["data-seed-current", "data-seed-remaining"];
  isStill({
    name: "minimum",
    from: 0,
    to: 167,
    marks: [...shares, "data-jar-lid", "data-cultivator"],
  });
  isStill({
    name: "noLossAllSown",
    from: 57,
    to: 101,
    marks: [...shares, "data-jar-lid"],
  });
  (["zeroSowing", "allLost"] as const).forEach((name) => {
    isStill({
      name,
      from: 104,
      to: 167,
      marks: [...shares, "data-seed-loss", "data-jar-lid", "data-cultivator"],
    });
    const markup = drawSeed({ frame: 120, input: SEED_INPUTS[name] });
    assert.doesNotMatch(markup, /data-furrow/);
  });
  const { seasons } = SEED_INPUTS.minimum;
  assert.ok(
    drawSeed({ frame: 60, input: SEED_INPUTS.minimum }).includes(
      seasons.storageLabel,
    ),
  );
});

test("with quantities off no frame shows a number or a unit", () => {
  const input = SEED_INPUTS.quantitiesOff;
  LOOP_FRAMES.forEach((frame) => {
    const labels = getWordsFromMarkup(drawSeed({ frame, input })).map(
      ({ label }) => {
        return label;
      },
    );
    labels.forEach((label) => {
      assert.doesNotMatch(label, /\d/, `f${frame}`);
      assert.doesNotMatch(label, /\bkg\b/, `f${frame}`);
    });
    if (frame >= 145) {
      assert.ok(labels.includes(input.balanceLabels.reserved), `f${frame}`);
    }
  });
});

test("the bar that splits the kept 4 comes whole on f145 and stays", () => {
  timingThemes.forEach((themeName) => {
    const read = (frame: number) => {
      return getMarkedInk({
        markup: drawSeed({ frame, themeName }),
        name: "data-seed-split",
      });
    };
    assert.deepEqual(read(144.75), [], themeName);
    const bar = read(145);
    assert.ok(bar.length > 0, themeName);
    bar.forEach(({ opacity }) => {
      assert.ok(opacity >= 0.9, themeName);
    });
    assert.deepEqual(read(167), bar, themeName);
    const { reserved } = SEED_INPUTS.default.balanceLabels;
    const words = getWordsFromMarkup(drawSeed({ frame: 145, themeName }));
    const total = words.filter(({ label }) => {
      return label === reserved || label === "4 kg";
    });
    assert.equal(total.length, 2, themeName);
  });
});

test("the picture stands still from f148 to the loop fade", () => {
  SEED_INPUT_NAMES.forEach((name) => {
    const input = SEED_INPUTS[name];
    getSeedThemes({ name, themes: timingThemes }).forEach((themeName) => {
      const settled = drawSeed({ frame: 148, input, themeName });
      [149, 150, 157.25, 167].forEach((frame) => {
        const drawn = drawSeed({ frame, input, themeName });
        assert.equal(drawn, settled, `${themeName} ${name} f${frame}`);
      });
    });
  });
});

test("a slower theme moves the lid and the empty hand more slowly", () => {
  const read = ({ marks, ...shot }: Readonly<Shot & { marks: string[] }>) => {
    const markup = drawSeed(shot);
    return marks.map((name) => {
      return getMarkedBox({ markup, name });
    });
  };
  const themeName = "slow-tempo";
  const empty = ["data-cultivator", "data-jar-lid"];
  [20, 52, 71, 105].forEach((frame) => {
    assert.notDeepEqual(
      read({ frame, themeName, marks: empty }),
      read({ frame, marks: empty }),
      `f${frame}`,
    );
  });
  // On f145 the hand has let go and is on its way back.
  const marks = [...Object.values(SHARE_MARKERS), "data-cultivator"];
  CUES.slice(0, -1).forEach((frame) => {
    assert.deepEqual(
      read({ frame, themeName, marks }),
      read({ frame, marks }),
      `f${frame} is held to its cue`,
    );
  });
});
