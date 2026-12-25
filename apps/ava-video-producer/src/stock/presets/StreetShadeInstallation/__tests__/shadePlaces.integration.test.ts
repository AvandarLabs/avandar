import assert from "node:assert/strict";
import test from "node:test";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import {
  getPaintedInkFromMarkup,
  getUnion,
  isInside,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import {
  getMarkupWithoutHandDrawnLines,
  listStruckWords,
} from "../../SpatialGridBinning/__tests__/listStruckWords";
import {
  drawShade,
  getMarkedInk,
  SHADE_INPUT_NAMES,
  SHADE_INPUTS,
  shadeStage,
} from "./shadeStage";

const { getTheme, paintThemes } = shadeStage;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };
/** How far a hand-drawn line may leave its place. */
const WOBBLE = 1.5;

const HAND_DRAWN = /<path d="(M[^"a-zHVZ]*)"([^>]*)><\/path>/g;

/** A frame in which every stroke of a hand-drawn line is its own path. */
function _getMarkupWithSingleStrokes(markup: string): string {
  return markup.replaceAll(HAND_DRAWN, (_path, d: string, paint: string) => {
    return d
      .split(/(?=M)/)
      .map((stroke) => {
        return `<path d="${stroke.trim()}"${paint}></path>`;
      })
      .join("");
  });
}

/** The strips and keys, which no words may stand on. */
function _isObstacle({ data }: Ink): boolean {
  return [
    "data-ground",
    "data-existing",
    "data-installation-id",
    "data-installation-key",
    "data-pattern",
  ].some((name) => {
    return data[name] !== undefined;
  });
}

SHADE_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, strips or lines: ${name}`, () => {
    const input = SHADE_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [20, 60, 100, 119].forEach((frame) => {
        const drawn = drawShade({ frame, input, themeName });
        const where = `${themeName} f${frame}`;
        const markup = getMarkupWithoutHandDrawnLines(drawn);
        assert.deepEqual(
          listWordClashes({ markup, isMark: _isObstacle }),
          [],
          where,
        );
        const lines = _getMarkupWithSingleStrokes(drawn);
        assert.deepEqual(listStruckWords(lines), [], where);
      });
    });
  });
});

test("everything painted is on the stage", () => {
  (["default", "dense", "spread"] as const).forEach((name) => {
    const input = SHADE_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [40, 119].forEach((frame) => {
        const markup = drawShade({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} ${name} f${frame}`);
        });
      });
    });
  });
});

test("a strip and its mark stay inside the place they grow into", () => {
  (["default", "dense", "changed", "spread", "zeroFirst"] as const).forEach(
    (name) => {
      const input = SHADE_INPUTS[name];
      paintThemes.forEach((themeName) => {
        const isSampled = themeName !== "classic";
        const read = (frame: number) => {
          const markup = drawShade({ frame, input, themeName });
          return getMarkedInk({ markup, name: "data-strip" });
        };
        const rooms = read(119).filter(({ data }) => {
          return data["data-footprint"] !== undefined;
        });
        assert.ok(rooms.length > 0);
        getQuarterFrames({ from: 48, to: 95 })
          .filter((_frame, step) => {
            return !isSampled || step % 47 === 0;
          })
          .forEach((frame) => {
            read(frame).forEach((ink) => {
              const { left, top, right, bottom } = rooms.find(({ data }) => {
                return data["data-strip"] === ink.data["data-strip"];
              })!;
              const room = {
                left: left - WOBBLE,
                top: top - WOBBLE,
                right: right + WOBBLE,
                bottom: bottom + WOBBLE,
              };
              const where = `${themeName} ${name} f${frame}`;
              assert.ok(isInside(ink, room), where);
            });
          });
      });
    },
  );
});

test("a site keeps its names and amounts in its own row", () => {
  const input = {
    ...SHADE_INPUTS.default,
    zones: ["North", "South"].map((label, index) => {
      return {
        ...SHADE_INPUTS.default.zones[index],
        label,
        areaM2: [100, 200][index],
      };
    }),
  };
  paintThemes.forEach((themeName) => {
    const markup = drawShade({ frame: 150, input, themeName });
    const words = getWordsFromMarkup(markup);
    const getTop = (text: string) => {
      const word = words.find(({ label }) => {
        return label.startsWith(text);
      });
      assert.ok(word, `${themeName} ${text}`);
      return word.top;
    };
    const [first, second] = [0, 1].map((value) => {
      return getUnion(getMarkedInk({ markup, name: "data-ground", value }))!;
    });
    const order = [
      getTop("North"),
      first.bottom,
      getTop("Proposed awning"),
      getTop("South"),
      second.bottom,
      getTop("Authored"),
      getTop("Total"),
    ];
    const sorted = [...order].sort((one, other) => {
      return one - other;
    });
    assert.deepEqual(order, sorted, themeName);
    assert.ok(getTop("150") > getTop("South") - 6, themeName);
    assert.ok(getTop("150") < second.top, themeName);
  });
});

test("a strip is as wide as its share of its own site", () => {
  const input = SHADE_INPUTS.spread;
  const markup = drawShade({ frame: 150, input });
  input.zones.forEach(({ areaM2 }, value) => {
    const [old] = getMarkedInk({ markup, name: "data-existing", value });
    const [added] = getMarkedInk({ markup, name: "data-footprint", value });
    assert.ok(Math.abs(old.right - 285 - (50 / areaM2) * 600) < 1e-6);
    assert.ok(Math.abs(added.left - old.right) < 1e-6);
    const width = added.right - added.left;
    assert.ok(Math.abs(width - (40 / areaM2) * 600) < 1e-6);
  });
});

test("a strip too thin for an outline can still be seen", () => {
  const markup = drawShade({ frame: 150, input: SHADE_INPUTS.zeroFirst });
  const [strip] = getMarkedInk({ markup, name: "data-footprint", value: 1 });
  assert.ok(strip.right - strip.left < 4);
  assert.ok(strip.opacity > 0.9);
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "dense", "changed"] as const).forEach((name) => {
      [20, 47, 94, 104, 116].forEach((frame) => {
        const markup = drawShade({
          frame,
          themeName,
          input: SHADE_INPUTS[name],
        });
        const where = `${themeName} ${name} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});

test("the word for the stage stands at the new strip of its site", () => {
  (["default", "changed", "lateStrips", "zeroAdded"] as const).forEach(
    (name) => {
      const input = SHADE_INPUTS[name];
      const { copy, decision, installations, zones } = input;
      paintThemes.forEach((themeName) => {
        const markup = drawShade({ frame: 150, input, themeName });
        const where = `${themeName} ${name}`;
        const stages = getWordsFromMarkup(markup).filter(({ label }) => {
          return label === copy[decision.stage];
        });
        zones.forEach(({ id, areaM2, existingShadeM2 }, site) => {
          const { addedShadeM2 } = installations.find(({ zoneId }) => {
            return zoneId === id;
          })!;
          const [ground] = getMarkedInk({
            markup,
            name: "data-ground",
            value: site,
          });
          const left = 285 + (existingShadeM2 / areaM2) * 600;
          const right = left + (addedShadeM2 / areaM2) * 600;
          const isAtStrip = stages.some((word) => {
            const isUnderBar =
              word.top >= ground.bottom - 2 && word.top < ground.bottom + 30;
            // Its sample stands 22 units in front of it.
            return (
              isUnderBar && word.left - 22 <= right + 1 && word.right >= left
            );
          });
          assert.ok(isAtStrip, `${where} site ${site}`);
        });
      });
    },
  );
});
