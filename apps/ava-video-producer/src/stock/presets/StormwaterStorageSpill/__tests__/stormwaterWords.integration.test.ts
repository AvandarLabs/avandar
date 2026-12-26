import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { listFaintWords } from "../../GroupedValuePicker/__tests__/getWordContrastsFromMarkup";
import {
  getWordsFromMarkup,
  listWordClashes,
} from "../../GroupedValuePicker/__tests__/listWordClashes";
import { INK_THEMES } from "../../GroupedValuePicker/__tests__/makeCardStage";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getMarkupWithoutHandDrawnLines,
  listStruckWords,
} from "../../SpatialGridBinning/__tests__/listStruckWords";
import {
  drawStormwater,
  getMarkedInk,
  listLabels,
  STORMWATER_INPUT_NAMES,
  STORMWATER_INPUTS,
  stormwaterStage,
} from "./stormwaterStage";
import type { Input } from "../StormwaterStorageSpill.schema";

const { getTheme, paintThemes } = stormwaterStage;
const KEY_CIRCLE = /(<g data-water-key="[^"]*">)<circle[^>]*><\/circle>/g;
const KEYS =
  /<g data-water-key="([a-z]+)-([a-z]+)"><circle[^>]*fill="([^"]*)"[^>]*><\/circle>.*?<tspan[^>]*>(\d)<\/tspan>/g;
/** The room of a key around its number. */
const KEY_RADIUS = 8;

/** Every numbered key of a frame, from left to right within each place. */
function _listKeys(input: Input) {
  const markup = drawStormwater({ frame: 114, input });
  return [...markup.matchAll(KEYS)].map(
    ([, place, destination, color, number]) => {
      return { place, destination, color, number };
    },
  );
}

STORMWATER_INPUT_NAMES.forEach((name) => {
  test(`no words run into words, lines or figures: ${name}`, () => {
    const input = STORMWATER_INPUTS[name];
    paintThemes.forEach((themeName) => {
      [24, 50, 84, 114].forEach((frame) => {
        const markup = drawStormwater({ frame, input, themeName });
        const where = `${themeName} f${frame}`;
        // A number stands inside its own key.
        const clashes = listWordClashes({
          markup: getMarkupWithoutHandDrawnLines(markup).replaceAll(
            KEY_CIRCLE,
            "$1",
          ),
        });
        assert.deepEqual(clashes, [], where);
        const struck = listStruckWords(markup).filter((label) => {
          return !/^[1-4]$/u.test(label);
        });
        assert.deepEqual(struck, [], where);
      });
    });
  });
});

test("the keys stay clear of all other words", () => {
  (["default", "changed", "largest", "dense"] as const).forEach((name) => {
    const input = STORMWATER_INPUTS[name];
    paintThemes.forEach((themeName) => {
      const markup = drawStormwater({ frame: 114, input, themeName });
      const keys = getMarkedInk({ markup, name: "data-water-key" });
      getWordsFromMarkup(
        markup.replaceAll(/<g data-water-key="[^"]*">.*?<\/g>/g, ""),
      ).forEach((word) => {
        keys.forEach((key) => {
          const x = (key.left + key.right) / 2;
          const y = (key.top + key.bottom) / 2;
          const gap = Math.hypot(
            Math.max(0, word.left - x, x - word.right),
            Math.max(0, word.top - y, y - word.bottom),
          );
          assert.ok(
            gap >= KEY_RADIUS + 1,
            `${themeName} ${name} ${word.label} ${gap}`,
          );
        });
      });
    });
  });
});

test("the equation repeats the rail: same order, numbers and colors", () => {
  const orders = {
    right: ["infiltration", "detained", "discharge", "overflow"],
    left: ["overflow", "infiltration", "detained", "discharge"],
  };
  (["default", "changed", "belowRule", "largest"] as const).forEach((name) => {
    const input = STORMWATER_INPUTS[name];
    const keys = _listKeys(input);
    const pick = (place: string) => {
      return keys.filter(propEq("place", place));
    };
    const [rail, equation, physical] = ["caption", "equation", "physical"].map(
      (place) => {
        return pick(place).map(({ destination, color, number }) => {
          return { destination, color, number };
        });
      },
    );
    assert.deepEqual(
      rail.map(({ destination }) => {
        return destination;
      }),
      orders[input.overflowSide],
    );
    assert.deepEqual(equation, rail, name);
    const byNumber = (keysOfPlace: typeof rail) => {
      return [...keysOfPlace].sort((one, other) => {
        return Number(one.number) - Number(other.number);
      });
    };
    assert.deepEqual(byNumber(physical), byNumber(rail), name);
    assert.equal(
      new Set(
        rail.map(({ color }) => {
          return color;
        }),
      ).size,
      4,
    );
  });
});

test("the equation reads as a sum of the amounts in the rail", () => {
  const read = (input: Input) => {
    const markup = drawStormwater({ frame: 114, input });
    const equation = markup.slice(markup.indexOf("data-balance"));
    return [...equation.matchAll(/<text[^>]*aria-label="([^"]*)"/g)]
      .map(([, label]) => {
        return label;
      })
      .join(" ");
  };
  assert.match(
    read(STORMWATER_INPUTS.default),
    /^120 = 1 20 \+ 3 40 \+ 2 50 \+ 4 10 m3/u,
  );
  assert.match(
    read(STORMWATER_INPUTS.changed),
    /^120 = 4 50 \+ 1 20 \+ 3 0 \+ 2 50 m3/u,
  );
  assert.match(
    read(STORMWATER_INPUTS.tinyOverflow),
    /^110.01 = 1 20 \+ 3 40 \+ 2 50 \+ 4 0.01 m3/u,
  );
  assert.match(
    read(STORMWATER_INPUTS.largest),
    /^9999.99 = 1 2222.22 \+ 3 1111.11 \+ 2 3333.33 \+ 4 3333.33 WWWWWWWW/u,
  );
});

test("a hidden equation leaves all four amounts in the rail", () => {
  const input = { ...STORMWATER_INPUTS.default, showBalance: false };
  const labels = listLabels({ frame: 150, input });
  ["20 m3", "40 m3", "50 m3", "10 m3"].forEach((amount) => {
    assert.ok(labels.includes(amount), amount);
  });
  assert.ok(
    !labels.some((label) => {
      return label.includes("=");
    }),
  );
});

test("words can be read on what they stand on, in light themes too", () => {
  INK_THEMES.forEach((themeName) => {
    const { ground } = getTheme(themeName).semantic.color;
    (["default", "changed", "largest"] as const).forEach((name) => {
      [24, 84, 114].forEach((frame) => {
        const input = STORMWATER_INPUTS[name];
        const markup = drawStormwater({ frame, themeName, input });
        const faint = listFaintWords({ markup, ground }).filter(({ label }) => {
          return !/^[1-4]$/u.test(label);
        });
        assert.deepEqual(faint, [], `${themeName} ${name} f${frame}`);
      });
    });
  });
});

test("each number can be read on its key", () => {
  INK_THEMES.forEach((themeName) => {
    (["default", "belowRule"] as const).forEach((name) => {
      const input = STORMWATER_INPUTS[name];
      const markup = drawStormwater({ frame: 114, themeName, input });
      const keys = [
        ...markup.matchAll(
          /<g data-water-key="([^"]*)"><circle[^>]*fill="([^"]*)"[^>]*><\/circle>.*?<text[^>]*fill="([^"]*)"/g,
        ),
      ];
      assert.equal(keys.length, 12, themeName);
      keys.forEach(([, key, ground, fill]) => {
        const contrast = getPaintedContrast({ fill, opacity: 1, ground });
        assert.ok(contrast >= 4.5, `${themeName} ${name} ${key} ${contrast}`);
      });
    });
  });
});

test("amounts are larger than names, and both follow the theme's sizes", () => {
  const read = (themeName: string) => {
    const words = drawStormwater({ frame: 114, themeName });
    return ["Infiltrated", "20 m3"].map((label) => {
      const [tag] = words.match(
        new RegExp(`<text aria-label="${label}"[^>]*>`),
      )!;
      return Number(tag.match(/font-size="([^"]*)"/)![1]);
    });
  };
  assert.deepEqual(read("classic"), [12, 16]);
  const [name, amount] = read("font-step-3xs-at-36");
  assert.ok(name > 12, `names ${name}`);
  assert.equal(amount, 16);
  assert.ok(read("font-step-md-at-36")[1] > 16);
});
