import assert from "node:assert/strict";
import test from "node:test";
import {
  getArmCounts,
  getPeopleFromMarkup,
} from "../../../primitives/PersonGlyph/__tests__/getPeopleFromMarkup";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getDistance,
  getPaintedInkFromMarkup,
  isInside,
  isOverlapping,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  drawMaterial,
  getMarkedBox,
  getMarkedInk,
  listParts,
  MATERIAL_INPUT_NAMES,
  MATERIAL_INPUTS,
  materialStage,
} from "./materialStage";
import type { Input } from "../ComponentMaterialReturn.schema";

const { getTheme, paintThemes } = materialStage;
const { default: usual, allRepaired, changed, dense } = MATERIAL_INPUTS;
const STAGE = { left: 0, top: 0, right: 960, bottom: 600 };

/** An input with every authored text at its longest, in one character. */
function _makeLongest({
  input,
  letter,
}: Readonly<{ input: Input; letter: string }>): Input {
  return {
    ...input,
    parts: input.parts.map((part) => {
      return { ...part, label: letter.repeat(22) };
    }),
    replacementInputs: input.replacementInputs.map((part) => {
      return { ...part, label: letter.repeat(26) };
    }),
    decision: {
      actorLabel: letter.repeat(34),
      actionLabel: letter.repeat(34),
    },
    copy: {
      returned: letter.repeat(30),
      replacement: letter.repeat(30),
      reuse: letter.repeat(30),
      repair: letter.repeat(30),
      recycle: letter.repeat(30),
      residue: letter.repeat(30),
      output: letter.repeat(30),
      unit: letter.repeat(8),
      disclaimer: letter.repeat(48),
    },
  };
}

/** Every authored text of a group in words of one length, as long as it was. */
function _makeWords<Fields extends Record<string, string>>({
  text,
  fields,
}: Readonly<{ text: string; fields: Fields }>): Fields {
  return Object.fromEntries(
    Object.entries(fields).map(([name, { length }]) => {
      return [name, text.slice(0, length).trim()];
    }),
  ) as Fields;
}

test("no word runs into a word, a line or the edge of the stage", () => {
  paintThemes.forEach((themeName) => {
    MATERIAL_INPUT_NAMES.forEach((name) => {
      [14, 51, 150].forEach((frame) => {
        const input = MATERIAL_INPUTS[name];
        const markup = drawMaterial({ frame, input, themeName });
        assert.deepEqual(
          listWordClashes({ markup }),
          [],
          `${themeName} ${name} f${frame}`,
        );
      });
    });
  });
});

test("the longest words of every field stay apart, whatever they are", () => {
  ["classic", "avandar", "figtree-studio", "inter-studio"].forEach(
    (themeName) => {
      ["W", "@", "m"].forEach((letter) => {
        [usual, dense].forEach((source) => {
          const input = _makeLongest({ input: source, letter });
          const markup = drawMaterial({ frame: 150, input, themeName });
          const where = `${themeName} ${letter} ${source.parts.length}`;
          assert.deepEqual(listWordClashes({ markup }), [], where);
        });
      });
    },
  );
  // Only the system font of Classic has these, and they are the widest.
  [7, 8, 9, 13, 17, 30].forEach((length) => {
    const text = `${"界".repeat(length)} `.repeat(5);
    const input = _makeLongest({ input: dense, letter: "界" });
    const { decision, copy } = input;
    const crowded = {
      ...input,
      copy: _makeWords({ text, fields: copy }),
      decision: _makeWords({ text, fields: decision }),
    };
    const markup = drawMaterial({ frame: 150, input: crowded });
    assert.deepEqual(listWordClashes({ markup }), [], `${length}`);
  });
});

test("everything painted is on the stage", () => {
  paintThemes.forEach((themeName) => {
    [usual, dense].forEach((input) => {
      [14, 38, 150].forEach((frame) => {
        const markup = drawMaterial({ frame, input, themeName });
        getPaintedInkFromMarkup(markup).forEach((box) => {
          assert.ok(isInside(box, STAGE), `${themeName} f${frame}`);
        });
      });
    });
  });
});

/** Every frame on which the operator is on the way. */
const WORKING = Array.from({ length: 89 }, (_, index) => {
  return 24 + index;
});

test("the operator passes no word on the way", () => {
  const crowded = _makeLongest({ input: dense, letter: "@" });
  paintThemes.forEach((themeName) => {
    [usual, allRepaired, crowded].forEach((input) => {
      const frames =
        themeName === "classic"
          ? WORKING
          : [14, 34.5, 41, 51, 88, 97, 110, 150];
      frames.forEach((frame) => {
        const markup = drawMaterial({ frame, input, themeName });
        const ink = getPaintedInkFromMarkup(markup);
        const words = getWordsFromMarkup(markup);
        getMarkedInk({ ink, name: "data-operator" }).forEach((piece) => {
          words.forEach((word) => {
            const where = `${themeName} f${frame} ${word.label}`;
            assert.ok(!isOverlapping(piece, word), where);
          });
        });
      });
    });
  });
});

test("the number of a part stays inside it while it travels", () => {
  paintThemes.forEach((themeName) => {
    [usual, allRepaired].forEach((input) => {
      [14, 32, 36, 47, 51, 54, 94, 150].forEach((frame) => {
        const markup = drawMaterial({ frame, input, themeName });
        const words = getWordsFromMarkup(markup);
        listParts(markup).forEach((part) => {
          const number = String(part.index + 1);
          const isNumbered = words.some((word) => {
            return word.label === number && isInside(word, part);
          });
          assert.ok(isNumbered, `${themeName} f${frame} ${part.index + 1}`);
        });
      });
    });
  });
});

test("the mass of every part can be read, on it or behind its name", () => {
  const shown = (input: Input): string[][] => {
    const markup = drawMaterial({ frame: 150, input });
    const words = getWordsFromMarkup(markup);
    const parts = listParts(markup);
    return [...input.parts, ...input.replacementInputs].map(
      ({ massKg }, index) => {
        const text = `${Number(massKg.toPrecision(12))} ${input.copy.unit}`;
        return words
          .filter(({ label }) => {
            return (
              label === text ||
              (label.startsWith(`${index + 1}. `) && label.endsWith(text))
            );
          })
          .map((word) => {
            return isInside(word, parts[index]) ? "part" : "elsewhere";
          });
      },
    );
  };
  shown(usual).forEach((places) => {
    assert.ok(places.includes("part"));
  });
  [dense, MATERIAL_INPUTS.extremeMasses].forEach((input) => {
    shown(input).forEach((places) => {
      assert.ok(places.includes("elsewhere"));
      assert.ok(!places.includes("part"));
    });
  });
});

test("the total and the name of a zone stand under that zone", () => {
  MATERIAL_INPUT_NAMES.forEach((name) => {
    const input = MATERIAL_INPUTS[name];
    const markup = drawMaterial({ frame: 150, input });
    const words = getWordsFromMarkup(markup);
    ["returned", "replacement", "assembled", "recycle", "residue"].forEach(
      (zone) => {
        const box = getMarkedBox({ markup, name: "data-zone", value: zone });
        assert.ok(box, `${name} ${zone}`);
        const total = markup.match(
          new RegExp(`data-mass-total="${zone}"[^>]*>.*?aria-label="([^"]*)"`),
        )![1];
        const isUnder = words.some((word) => {
          return (
            word.label === total &&
            word.top > box.bottom &&
            getDistance(word, box) < 30 &&
            word.left < box.right &&
            word.right > box.left
          );
        });
        assert.ok(isUnder, `${name} ${zone} ${total}`);
      },
    );
  });
});

test("the picture keeps its larger type where the words have room", () => {
  const sizes = (input: Input): Record<string, number> => {
    const markup = drawMaterial({ frame: 150, input });
    return Object.fromEntries(
      [
        ["total", /data-mass-total="assembled"[^>]*>.*?font-size="(\d+)"/],
        ["number", /data-part-number="0"[^>]*>.*?font-size="(\d+)"/],
        ["name", /data-zone-name="output"[^>]*>.*?font-size="(\d+)"/],
      ].map(([name, pattern]) => {
        return [String(name), Number(markup.match(pattern)?.[1])];
      }),
    );
  };
  assert.deepEqual(sizes(usual), { total: 18, number: 16, name: 14 });
  assert.deepEqual(sizes(dense), { total: 12, number: 16, name: 12 });
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    [usual, changed, dense].forEach((input) => {
      [14, 51, 116].forEach((frame) => {
        const markup = drawMaterial({ frame, input, themeName });
        const where = `${themeName} f${frame}`;
        assert.deepEqual(listFaintWords({ markup, ground }), [], where);
      });
    });
  });
});

test("empty zones and the parked operator are quieter than a moving part", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const getContrast = (
      shot: Readonly<{ frame: number; name: string; value?: string }>,
    ): number => {
      const { frame, ...mark } = shot;
      const ink = getPaintedInkFromMarkup(drawMaterial({ frame, themeName }));
      return Math.max(
        ...getMarkedInk({ ink, ...mark }).map(({ color, opacity }) => {
          return getPaintedContrast({ fill: color, opacity, ground });
        }),
      );
    };
    const part = getContrast({ frame: 48, name: "data-part", value: "1" });
    ["recycle", "residue", "assembled"].forEach((value) => {
      const zone = getContrast({ frame: 38, name: "data-zone", value });
      assert.ok(zone <= part, `${themeName} ${value} ${zone} ${part}`);
      assert.ok(zone >= 1.4, `${themeName} ${value} is not seen: ${zone}`);
    });
    const parked = getContrast({ frame: 150, name: "data-operator" });
    assert.ok(parked <= Math.max(part, 1), `${themeName} ${parked} ${part}`);
  });
});

test("each part has the mark of its route, and so has the key", () => {
  paintThemes.forEach((themeName) => {
    [14, 51, 150].forEach((frame) => {
      const ink = getPaintedInkFromMarkup(drawMaterial({ frame, themeName }));
      const items = [
        ...usual.parts.map(({ route }) => {
          return route;
        }),
        "replacement",
      ];
      items.forEach((route, index) => {
        const getColors = (
          mark: Readonly<{ name: string; value: string }>,
        ): string[] => {
          return [
            ...new Set(
              getMarkedInk({ ink, ...mark }).map(({ color }) => {
                return color;
              }),
            ),
          ];
        };
        const key = getColors({ name: "data-route-key", value: route });
        const tag = getColors({ name: "data-part-tag", value: String(index) });
        assert.equal(key.length, 1, `${themeName} ${route}`);
        assert.deepEqual(tag, key, `${themeName} ${route}`);
      });
    });
  });
});

test("the operator has a head, a body and exactly two arms on every frame", () => {
  MATERIAL_INPUT_NAMES.forEach((name) => {
    Array.from({ length: 180 }, (_, frame) => {
      return frame;
    }).forEach((frame) => {
      const markup = drawMaterial({ frame, input: MATERIAL_INPUTS[name] });
      const people = getPeopleFromMarkup(markup);
      const where = `${name} f${frame}`;
      assert.equal(people.length, 1, where);
      const { clear, apart } = getArmCounts(people[0]);
      assert.deepEqual({ clear, apart }, { clear: 2, apart: 2 }, where);
      assert.equal(people[0].addedArms.length, 1, where);
    });
  });
});
