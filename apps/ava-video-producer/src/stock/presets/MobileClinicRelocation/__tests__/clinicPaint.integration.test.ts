/** How things look: readable numbers, and lines that follow the theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { INPUTS } from "./clinicInputs";
import {
  BUILT_IN_THEMES,
  draw,
  getInkByData,
  getStrongest,
  getTheme,
  readFrame,
  readInk,
  themeNames,
  type ClinicFrame,
} from "./clinicStage";
import {
  getContrastOn,
  getMixedColor,
  getPaintedColor,
} from "./getPaintedColor";
import type { Ink } from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";

/** The least contrast of a number in the size of the values. */
const READABLE = 4.5;

/** The numbers of a frame, each with the color it is painted on. */
function _getNumbers({
  drawn: { ink, texts },
  ground,
}: Readonly<{ drawn: ClinicFrame; ground: string }>): Array<{
  fill: string;
  behind: string;
}> {
  return ["data-booking", "data-slot-tag"].flatMap((name) => {
    return getInkByData({ ink, name }).flatMap((chip) => {
      const [left, right] = [chip.left, chip.right];
      return texts
        .map((text) => {
          const x = (text.left + text.right) / 2;
          return { ...text, x, y: (text.top + text.bottom) / 2 };
        })
        .filter(({ label, x, y }) => {
          const isInY = y > chip.top && y < chip.bottom;
          return /^\d$/.test(label) && x > left && x < right && isInY;
        })
        .map(({ attributes: { fill }, x, y }) => {
          return { fill, behind: getPaintedColor({ ink, ground, x, y }) };
        });
    });
  });
}

themeNames.forEach((themeName) => {
  test(`the numbers of the tags can be read: ${themeName}`, () => {
    const { ground, accent } = getTheme(themeName).semantic.color;
    // An accent that lets something through still looks like one color.
    const tag = getMixedColor({ over: accent, under: ground });
    [108, 150].forEach((frame) => {
      const drawn = readFrame({ frame, themeName, input: INPUTS.default });
      const numbers = _getNumbers({ drawn, ground });
      assert.ok(numbers.length >= 6, `${numbers.length} numbers`);
      numbers.forEach(({ fill, behind }) => {
        const contrast = getContrastOn({ color: fill, behind });
        const found = `${fill} on ${behind}: ${contrast} on f${frame}`;
        assert.ok(contrast >= READABLE, found);
        assert.equal(behind, tag, `a tag in another color on f${frame}`);
      });
    });
  });
});

/** The least contrast of a shape that carries a meaning. */
const DISTINCT = 3;

type AssertStandsOutOptions = {
  color: string;
  behind: string;
  ground: string;
  least: number;
  name: string;
};

/**
 * Checks that something stands out from a lit row as it has to. What does not
 * stand out from the bare ground either keeps nearly all it has there.
 */
function _assertStandsOut({
  color,
  behind,
  ground,
  least,
  name,
}: Readonly<AssertStandsOutOptions>): void {
  const bare = getContrastOn({ color, behind: ground });
  const contrast = getContrastOn({ color, behind });
  const needed = bare < least ? 0.9 * bare : least;
  const found = `${name}: ${color} on ${behind} is ${contrast}`;
  assert.ok(contrast >= needed - 0.01, `${found}, on the ground ${bare}`);
}

themeNames.forEach((themeName) => {
  test(`a pair that lights up can still be read: ${themeName}`, () => {
    const input = INPUTS.default;
    const { ground } = getTheme(themeName).semantic.color;
    [
      { frame: 108, slotId: "s1" },
      { frame: 118, slotId: "s2" },
      { frame: 128, slotId: "s3" },
    ].forEach(({ frame, slotId }) => {
      const drawn = readFrame({ frame, themeName, input });
      const slot = input.slots.find(propEq("id", slotId))!;
      const person = input.people.find(propEq("slotId", slotId))!;
      [slot, person].forEach(({ label }) => {
        const text = drawn.texts.find(propEq("label", label))!;
        const { fill: color } = text.attributes;
        const y = (text.top + text.bottom) / 2;
        const name = `${label} on f${frame}`;
        [text.left, (text.left + text.right) / 2, text.right].forEach((x) => {
          const behind = getPaintedColor({ ink: drawn.ink, ground, x, y });
          _assertStandsOut({ color, behind, ground, least: READABLE, name });
        });
      });
      const isMark = ({ data }: Ink): boolean => {
        return "data-ring" in data || data["data-person-glyph"] === person.id;
      };
      const marks = drawn.ink.filter(isMark);
      assert.ok(marks.length > 4, `${marks.length} marks on f${frame}`);
      const others = drawn.ink.filter((piece) => {
        return !isMark(piece);
      });
      marks.forEach(({ color, left, right, top, bottom }) => {
        const [x, y] = [(left + right) / 2, (top + bottom) / 2];
        const behind = getPaintedColor({ ink: others, ground, x, y });
        const name = `a mark of ${slotId} on f${frame}`;
        _assertStandsOut({ color, behind, ground, least: DISTINCT, name });
      });
    });
  });
});

themeNames.forEach((themeName) => {
  test(`a pair that lights up has a ground of its own: ${themeName}`, () => {
    const ink = readInk({ frame: 108, themeName, input: INPUTS.default });
    const { tint } = getTheme(themeName).semantic.alpha;
    const strongest = getStrongest(getInkByData({ ink, name: "data-band" }));
    // The faintest ground that is seen on a dark screen.
    const least = Math.min(tint, 0.05);
    assert.ok(strongest >= least, `${strongest} of ${tint}`);
  });
});

BUILT_IN_THEMES.forEach((themeName) => {
  test(`a pair lights up in the theme's own tint: ${themeName}`, () => {
    const { alpha, color } = getTheme(themeName).semantic;
    const { ink } = readFrame({ frame: 108, themeName, input: INPUTS.default });
    const [band] = getInkByData({ ink, name: "data-band" });
    assert.equal(band.opacity, alpha.tint);
    assert.equal(band.color, color.accent);
  });
});

test("a pair that lights up leaves everyone else as they are", () => {
  const read = (frame: number): Array<[string, string, number]> => {
    const { ink, texts } = readFrame({ frame, input: INPUTS.default });
    const drawn = ink.flatMap(({ data, color, opacity }) => {
      const id = data["data-person-id"] ?? data["data-slot-id"];
      const isRing = "data-highlight" in data;
      return id === undefined || isRing
        ? []
        : [[id, color, opacity] as [string, string, number]];
    });
    const words = texts.map(({ label, attributes, lines }) => {
      const { fill } = attributes;
      return [label, fill, lines[0].opacity] as [string, string, number];
    });
    return [...drawn, ...words];
  };
  const usual = read(102);
  [103, 108, 112, 115, 125, 132].forEach((frame) => {
    assert.deepEqual(read(frame), usual, `f${frame}`);
  });
});

["classic", "light-ground", "rough-lines"].forEach((themeName) => {
  test(`the rings of a pair are lines and fill nothing: ${themeName}`, () => {
    const { text } = getTheme(themeName).semantic.color;
    const { ink } = readFrame({ frame: 108, themeName, input: INPUTS.default });
    const rings = getInkByData({ ink, name: "data-ring" });
    assert.ok(rings.length >= 2);
    rings.forEach(({ color }) => {
      assert.equal(color, text);
    });
  });
});

test("nobody without a slot looks disabled", () => {
  const { color } = getTheme("classic").semantic;
  const { ink } = readFrame({ frame: 150, input: INPUTS.default });
  INPUTS.default.people.forEach(({ id, slotId }) => {
    const glyph = getInkByData({ ink, name: "data-person-glyph", value: id });
    const lines = glyph.filter(({ opacity }) => {
      return opacity === 1;
    });
    assert.ok(lines.length > 0, `${id} is faint`);
    lines.forEach((line) => {
      assert.notEqual(line.color, color.inactive, id);
      assert.equal(line.color === color.highlight, slotId === null, id);
    });
  });
});

test("every line, color and size comes from the theme", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "mobile-clinic-relocation",
      schemaVersion: 1,
      input: INPUTS["globe-default"],
    },
    frames: [30, 60, 88, 108, 150],
    marks: ["data-globe", "data-ring", "data-ledger", "data-roster-rule"],
  });
});

themeNames
  .filter((themeName) => {
    return themeName.startsWith("tempo-") || themeName.endsWith("-reveal");
  })
  .forEach((themeName) => {
    test(`every frame is drawn with numbers: ${themeName}`, () => {
      Array.from({ length: 180 }, (_, frame) => {
        const input = INPUTS["globe-default"];
        const markup = draw({ frame, themeName, input });
        assert.doesNotMatch(markup, /NaN|Infinity|undefined/, `f${frame}`);
      });
    });
  });
