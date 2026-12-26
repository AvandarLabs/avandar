import assert from "node:assert/strict";
import test from "node:test";
import { listWordClashes } from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import { getDistance } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  BUILT_IN_THEMES,
  getInkOf,
  getTexts,
  SHELTER_INPUT_NAMES,
  SHELTER_INPUTS,
  shelterStage,
} from "./shelterStage";
import type { Input } from "../ShelterUsableAreaCapacity.schema";

const { draw, getTheme, paintThemes } = shelterStage;
/** The rows of the accounts that have a figure, in the order they are told. */
const FIELDS = [
  "gross",
  "usable",
  "benchmark",
  "capacity",
  "demand",
  "shortfall",
  "spare",
] as const;

SHELTER_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or edges: ${name}`, () => {
    const input = SHELTER_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [14, 69, 85, 103, 165].forEach((frame) => {
        const markup = draw({ frame, input, themeName });
        assert.deepEqual(
          listWordClashes({ markup }),
          [],
          `${themeName} f${frame}`,
        );
      });
    });
  });
});

/** Every label as one long word, or as words of one length. */
function _makePacked(numLetters: number): Input {
  const text = `${"界".repeat(numLetters)} `.repeat(48).slice(0, 48).trim();
  const { dense } = SHELTER_INPUTS;
  return {
    ...dense,
    illustrativeAreaPerPlace: 19.99,
    copy: Object.fromEntries(
      Object.keys(dense.copy).map((field) => {
        return [field, text];
      }),
    ) as Input["copy"],
  };
}

test("words without spaces, or of any length, stay in their rows", () => {
  [1, 5, 7, 9, 11, 12, 13, 14, 17, 23, 24, 25, 26, 48].forEach((numLetters) => {
    [
      "classic",
      "avandar",
      "font-step-xs-at-96",
      "data-line-height-3.5",
    ].forEach((themeName) => {
      [85, 165].forEach((frame) => {
        const markup = draw({
          frame,
          input: _makePacked(numLetters),
          themeName,
        });
        assert.deepEqual(
          listWordClashes({ markup }),
          [],
          `${themeName} ${numLetters} f${frame}`,
        );
      });
    });
  });
});

test("long role names alone also keep to their rows", () => {
  const { copy } = SHELTER_INPUTS.default;
  const { sleeping, circulation, storage, closed } = _makePacked(9).copy;
  const input = {
    ...SHELTER_INPUTS.default,
    copy: { ...copy, sleeping, circulation, storage, closed },
  };
  ["classic", "avandar", "font-step-xs-at-96"].forEach((themeName) => {
    const markup = draw({ frame: 165, input, themeName });
    assert.deepEqual(listWordClashes({ markup }), [], themeName);
  });
});

type Row = { field: string; words: string; figure: string };

function _getRows(input: Input): Row[] {
  const { copy, floorTiles, areaPerTile, registeredPeople } = input;
  const numSleeping = floorTiles.filter(({ role }) => {
    return role === "sleeping";
  }).length;
  const usable = Math.round(numSleeping * areaPerTile * 100) / 100;
  const places = Math.floor(
    Math.round(usable * 100) / Math.round(input.illustrativeAreaPerPlace * 100),
  );
  const figures: Record<(typeof FIELDS)[number], number> = {
    gross: Math.round(floorTiles.length * areaPerTile * 100) / 100,
    usable,
    benchmark: input.illustrativeAreaPerPlace,
    capacity: places,
    demand: registeredPeople,
    shortfall: Math.max(registeredPeople - places, 0),
    spare: Math.max(places - registeredPeople, 0),
  };
  return FIELDS.map((field) => {
    return { field, words: copy[field], figure: String(figures[field]) };
  });
}

test("on f165 all words stand closer to their own figure than to any other", () => {
  (
    ["default", "zeroUsable", "withRest", "maxPlaces", "changed"] as const
  ).forEach((name) => {
    const input = SHELTER_INPUTS[name];
    paintThemes.forEach((themeName) => {
      const texts = getTexts(draw({ frame: 165, input, themeName }));
      _getRows(input).forEach(({ field, words, figure }) => {
        const where = `${name} ${themeName} ${field}`;
        const own = texts.find((text) => {
          return text.label === words;
        })!;
        const [nearest, runnerUp] = texts
          .filter((text) => {
            return /^[\d.]+$/.test(text.label);
          })
          .map((text) => {
            return { label: text.label, distance: getDistance(text, own) };
          })
          .sort((first, second) => {
            return first.distance - second.distance;
          });
        assert.equal(nearest.label, figure, where);
        assert.ok(nearest.distance < runnerUp.distance, where);
        assert.ok(nearest.distance <= 60, `${where} ${nearest.distance}`);
      });
    });
  });
});

test("the registered people stand right under the places, in one column", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    const texts = getTexts(draw({ frame: 123, themeName }));
    const [places, people] = ["6", "8"].map((figure) => {
      return texts.find((text) => {
        return text.label === figure;
      })!;
    });
    assert.ok(Math.abs(places.right - people.right) < 1.5, themeName);
    assert.equal(places.fontSize, people.fontSize);
    assert.ok(people.top > places.bottom, themeName);
    assert.deepEqual(
      texts.filter((text) => {
        return (
          text.right > places.left &&
          text.left < places.right &&
          text.top > places.bottom &&
          text.bottom < people.top
        );
      }),
      [],
      themeName,
    );
  });
});

test("Classic keeps its type sizes wherever the words fit", () => {
  const getSizes = (input: Input): Record<string, number> => {
    const texts = getTexts(draw({ frame: 165, input }));
    return Object.fromEntries(
      texts.map(({ label, fontSize }) => {
        return [label, fontSize];
      }),
    );
  };
  const { copy } = SHELTER_INPUTS.default;
  const sizes = getSizes(SHELTER_INPUTS.default);
  Object.values(copy).forEach((label) => {
    assert.equal(sizes[label], 14, label);
  });
  ["24", "6", "8", "0"].forEach((figure) => {
    assert.equal(sizes[figure], 24, figure);
  });
  // No label is ever set smaller than the smallest step of the base.
  SHELTER_INPUT_NAMES.forEach((name) => {
    Object.entries(getSizes(SHELTER_INPUTS[name])).forEach(([label, size]) => {
      assert.ok(size >= 12, `${name} ${label} ${size}`);
    });
  });
});

/** The words of a label as they are broken into lines. */
function _getLines({
  markup,
  label,
}: Readonly<{ markup: string; label: string }>): string[] {
  const text = new RegExp(
    `<text\\b[^>]*aria-label="${label}"[^>]*>(.*?)</text>`,
  ).exec(markup)![1];
  // A line may be made of several spans, which then share one height.
  const lines = new Map<string, string>();
  [...text.matchAll(/<tspan\b([^>]*)>([^<]*)</g)].forEach(
    ([, attributes, span], index) => {
      const y = /\sy="([^"]*)"/.exec(attributes)?.[1] ?? `span ${index}`;
      lines.set(y, `${lines.get(y) ?? ""}${span}`);
    },
  );
  return [...lines.values()].map((line) => {
    return line.trim();
  });
}

test("no word of an ordinary label is broken", () => {
  BUILT_IN_THEMES.forEach((themeName) => {
    const { copy } = SHELTER_INPUTS.default;
    const markup = draw({ frame: 165, themeName });
    Object.values(copy).forEach((label) => {
      const lines = _getLines({ markup, label });
      assert.equal(lines.join(" ").replace(/\s+/g, " "), label, themeName);
    });
  });
});

/** The color a paint leaves on what is behind it. */
function _getColorOver({
  color,
  opacity,
  behind,
}: Readonly<{ color: string; opacity: number; behind: string }>): string {
  const [ink, ground] = [color, behind].map((hex) => {
    return (hex.slice(1).match(/../g) ?? []).map((pair) => {
      return Number.parseInt(pair, 16);
    });
  });
  const alpha = ((ink[3] ?? 255) / 255) * opacity;
  return `#${[0, 1, 2]
    .map((channel) => {
      return Math.round(alpha * ink[channel] + (1 - alpha) * ground[channel])
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;
}

/** Large areas under an attribute, by its value, as they are seen. */
function _getFills({
  attribute,
  ground,
  markup,
}: Readonly<{
  attribute: string;
  ground: string;
  markup: string;
}>): Map<string, string> {
  const fills = new Map<string, string>();
  getInkOf({ markup, attribute }).forEach((ink) => {
    if (ink.right - ink.left > 14 && ink.bottom - ink.top > 14) {
      const value = ink.data[attribute];
      fills.set(
        value,
        _getColorOver({
          color: ink.color,
          opacity: ink.opacity,
          behind: fills.get(value) ?? ground,
        }),
      );
    }
  });
  return fills;
}

/** The first text color inside each group that carries an attribute. */
function _getInks({
  attribute,
  markup,
}: Readonly<{ attribute: string; markup: string }>): Map<string, string> {
  return new Map(
    [
      ...markup.matchAll(
        new RegExp(`${attribute}="([^"]*)"[^]*?<text[^>]* fill="([^"]*)"`, "g"),
      ),
    ].map(([, value, fill]) => {
      return [value, fill] as const;
    }),
  );
}

const DIMMED_THEMES = ["dimmed-0", "dimmed-1"];

test("numbers can be read on all four roles and on the ruler", () => {
  [...INK_THEMES, ...DIMMED_THEMES].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "maxPlaces", "dense"] as const).forEach((name) => {
      const input = SHELTER_INPUTS[name];
      [12, 39.75, 40, 41.5, 43, 45, 48, 52, 60, 69, 103, 165].forEach(
        (frame) => {
          const markup = draw({ frame, input, themeName });
          ["data-floor-tile", "data-used-piece"].forEach((attribute) => {
            const fills = _getFills({ markup, attribute, ground });
            const inks = _getInks({ markup, attribute });
            if (attribute === "data-floor-tile") {
              assert.equal(inks.size, input.floorTiles.length);
            }
            fills.forEach((fill, value) => {
              const ink = inks.get(value);
              if (frame < 91 && attribute === "data-used-piece") {
                return;
              }
              const contrast = getPaintedContrast({
                fill: ink!,
                opacity: 1,
                ground: fill,
              });
              const where = `${themeName} ${name} f${frame} ${attribute} ${value}`;
              assert.ok(contrast >= 4.5, `${where} ${contrast}`);
            });
          });
        },
      );
    });
  });
});

test("the other roles and the outline step back behind the sleeping tiles", () => {
  [...INK_THEMES, ...DIMMED_THEMES].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const getStrongest = ({
      markup,
      attribute,
      values,
    }: Readonly<{
      markup: string;
      attribute: string;
      values?: readonly string[];
    }>): number => {
      return Math.max(
        ...getInkOf({ markup, attribute })
          .filter(({ data }) => {
            return !values || values.includes(data[attribute]);
          })
          .map(({ color, opacity }) => {
            return getPaintedContrast({ fill: color, opacity, ground });
          }),
      );
    };
    [60, 69, 103, 165].forEach((frame) => {
      const markup = draw({ frame, themeName });
      const [sleeping, others] = [
        ["a", "b", "d"],
        ["c", "e", "f"],
      ].map((values) => {
        return getStrongest({ markup, attribute: "data-floor-tile", values });
      });
      const [outline, ruler] = ["data-gross-outline", "data-area-ruler"].map(
        (attribute) => {
          return getStrongest({ markup, attribute });
        },
      );
      const where = `${themeName} f${frame}`;
      assert.ok(others <= sleeping + 0.05, `${where} ${others} ${sleeping}`);
      assert.ok(outline <= ruler + 0.05, `${where} ${outline} ${ruler}`);
      // Stepping back is not vanishing.
      assert.ok(others >= 1.4, `${where} ${others}`);
      assert.ok(outline >= 1.4, `${where} ${outline}`);
    });
  });
});

test("sleeping tiles stay filled and look the same from f12 to f165", () => {
  [...INK_THEMES, ...DIMMED_THEMES].forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    const getSleeping = (frame: number): string[] => {
      const markup = draw({ frame, themeName });
      const fills = _getFills({ markup, attribute: "data-floor-tile", ground });
      return ["a", "b", "d"].map((id) => {
        return fills.get(id)!;
      });
    };
    const first = getSleeping(12);
    first.forEach((fill) => {
      const contrast = getPaintedContrast({ fill, opacity: 1, ground });
      assert.ok(contrast >= 1.3, `${themeName} ${contrast}`);
    });
    [39, 47, 55, 69, 96, 124, 165].forEach((frame) => {
      assert.deepEqual(getSleeping(frame), first, `${themeName} f${frame}`);
    });
  });
});
