/** How things look: readable numbers, and lines that follow the theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { propEq } from "@avandar/utils";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getQuarterFrames } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import { INPUTS } from "./clinicInputs";
import {
  ACCENT_THEME_NAMES,
  BUILT_IN_THEMES,
  draw,
  FILL_THEME_NAMES,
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
  getGroundColorsAt,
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

/** Every theme that a color may get lost under. */
const COLOR_THEMES = [...themeNames, ...FILL_THEME_NAMES];

COLOR_THEMES.forEach((themeName) => {
  test(`the numbers of the tags can be read: ${themeName}`, () => {
    const { groundFill: fill, accent } = getTheme(themeName).semantic.color;
    const [ground] = getGroundColorsAt({ fill, x: 720, y: 180 });
    // An accent that lets something through still looks like one color.
    const tag = getMixedColor({ over: accent, under: ground });
    [108, 150].forEach((frame) => {
      const drawn = readFrame({ frame, themeName, input: INPUTS.default });
      const numbers = _getNumbers({ drawn, ground });
      assert.ok(numbers.length >= 6, `${numbers.length} numbers`);
      numbers.forEach(({ fill: color, behind }) => {
        const contrast = getContrastOn({ color, behind });
        const found = `${color} on ${behind}: ${contrast} on f${frame}`;
        assert.ok(contrast >= READABLE, found);
        assert.equal(behind, tag, `a tag in another color on f${frame}`);
      });
    });
  });
});

/** The least contrast of a shape that carries a meaning. */
const DISTINCT = 3;

/**
 * What must be left of a contrast that is too low on the bare ground already:
 * all of a name's, but for what is lost to rounding, and nearly all of a
 * shape's.
 */
const LEFT = { name: 0.99, shape: 0.9 };

type AssertStandsOutOptions = {
  themeName: string;
  /** The ink under what is looked at. */
  ink: readonly Ink[];
  color: string;
  x: number;
  y: number;
  kind: keyof typeof LEFT;
  name: string;
};

/** Checks that something stands out from a lit row as it has to. */
function _assertStandsOut({
  themeName,
  ink,
  color,
  x,
  y,
  kind,
  name,
}: Readonly<AssertStandsOutOptions>): void {
  const fill = getTheme(themeName).semantic.color.groundFill;
  const least = kind === "name" ? READABLE : DISTINCT;
  getGroundColorsAt({ fill, x, y }).forEach((ground) => {
    const bare = getContrastOn({ color, behind: ground });
    const behind = getPaintedColor({ ink, ground, x, y });
    const contrast = getContrastOn({ color, behind });
    const needed = bare < least ? LEFT[kind] * bare : least;
    const found = `${name}: ${color} on ${behind} is ${contrast}`;
    assert.ok(contrast >= needed - 0.01, `${found}, on the ground ${bare}`);
  });
}

type PairOnFrame = {
  drawn: ClinicFrame;
  themeName: string;
  slotId: string;
  frame: number;
};

/** Checks both names of a pair at their start, middle and end. */
function _assertNamesCanBeRead({
  drawn: { ink, texts },
  themeName,
  slotId,
  frame,
}: Readonly<PairOnFrame>): void {
  const { slots, people } = INPUTS.default;
  const slot = slots.find(propEq("id", slotId))!;
  const person = people.find(propEq("slotId", slotId))!;
  [slot, person].forEach(({ label }) => {
    const { left, right, top, bottom, attributes } = texts.find(
      propEq("label", label),
    )!;
    const y = (top + bottom) / 2;
    const name = `${label} on f${frame}`;
    [left, (left + right) / 2, right].forEach((x) => {
      const at = { x, y, color: attributes.fill, ink, themeName };
      _assertStandsOut({ ...at, kind: "name", name });
    });
  });
}

/** Checks the rings of a pair and the figure of its person. */
function _assertShapesAreClear({
  drawn: { ink },
  themeName,
  slotId,
  frame,
}: Readonly<PairOnFrame>): void {
  const person = INPUTS.default.people.find(propEq("slotId", slotId))!;
  const isMark = ({ data }: Ink): boolean => {
    return "data-ring" in data || data["data-person-glyph"] === person.id;
  };
  const marks = ink.filter(isMark);
  assert.ok(marks.length > 4, `${marks.length} marks on f${frame}`);
  const others = ink.filter((piece) => {
    return !isMark(piece);
  });
  marks.forEach(({ color, left, right, top, bottom }) => {
    const at = { x: (left + right) / 2, y: (top + bottom) / 2, color };
    const name = `a mark of ${slotId} on f${frame}`;
    const options = { ...at, ink: others, themeName, name };
    _assertStandsOut({ ...options, kind: "shape" });
  });
}

COLOR_THEMES.forEach((themeName) => {
  test(`a pair that lights up can still be read: ${themeName}`, () => {
    [
      { frame: 108, slotId: "s1" },
      { frame: 118, slotId: "s2" },
      { frame: 128, slotId: "s3" },
    ].forEach(({ frame, slotId }) => {
      const drawn = readFrame({ frame, themeName, input: INPUTS.default });
      _assertNamesCanBeRead({ drawn, themeName, slotId, frame });
      _assertShapesAreClear({ drawn, themeName, slotId, frame });
    });
  });
});

[...BUILT_IN_THEMES, ...ACCENT_THEME_NAMES, ...FILL_THEME_NAMES].forEach(
  (themeName) => {
    test(`names can be read while a pair lights up and fades: ${themeName}`, () => {
      getQuarterFrames({ from: 103, to: 113 }).forEach((frame) => {
        const drawn = readFrame({ frame, themeName, input: INPUTS.default });
        const pair = { drawn, themeName, slotId: "s1", frame };
        _assertNamesCanBeRead(pair);
      });
    });
  },
);

/** Their names are barely readable at best, so any tint is too much. */
const TIGHTEST_THEMES = [
  "text-between-ground-and-accent",
  "faint-text-on-dark-fill",
];

TIGHTEST_THEMES.forEach((themeName) => {
  test(`rings alone mark names with no contrast to spare: ${themeName}`, () => {
    const ink = readInk({ frame: 108, themeName, input: INPUTS.default });
    assert.equal(getStrongest(getInkByData({ ink, name: "data-band" })), 0);
    ["slot", "person"].forEach((value) => {
      const ring = getInkByData({ ink, name: "data-ring", value });
      assert.equal(getStrongest(ring), 1, `no ring at the ${value}`);
    });
  });
});

COLOR_THEMES.filter((themeName) => {
  return !TIGHTEST_THEMES.includes(themeName);
}).forEach((themeName) => {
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
