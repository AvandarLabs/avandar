/** How things look: readable numbers, and lines that follow the theme. */
import assert from "node:assert/strict";
import test from "node:test";
import { toRgba } from "@mantine/core";
import { TextContrast } from "../../../../videoTheme/TextContrast/TextContrast";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { INPUTS } from "./clinicInputs";
import {
  draw,
  getInkByData,
  getTheme,
  readFrame,
  themeNames,
  type ClinicFrame,
} from "./clinicStage";

/** The least contrast of a number in the size of the values. */
const READABLE = 4.5;

/** One color over another, either of which may be see-through. */
function _getMixed({
  over,
  under,
}: Readonly<{ over: string; under: string }>): string {
  const [ink, behind] = [toRgba(over), toRgba(under)];
  const [r, g, b] = (["r", "g", "b"] as const).map((channel) => {
    return Math.round(ink.a * ink[channel] + (1 - ink.a) * behind[channel]);
  });
  return `rgb(${r}, ${g}, ${b})`;
}

/** The numbers of a frame, each with the color it is painted on. */
function _getNumbers({
  drawn,
  ground,
}: Readonly<{ drawn: ClinicFrame; ground: string }>): Array<{
  fill: string;
  behind: string;
}> {
  return ["data-booking", "data-slot-tag"].flatMap((name) => {
    return getInkByData({ ink: drawn.ink, name }).flatMap((chip) => {
      return drawn.texts
        .filter(({ label, left, right, top, bottom }) => {
          const [x, y] = [(left + right) / 2, (top + bottom) / 2];
          const isInX = x > chip.left && x < chip.right;
          const isInY = y > chip.top && y < chip.bottom;
          return /^\d$/.test(label) && isInX && isInY;
        })
        .map(({ attributes }) => {
          return {
            fill: attributes.fill,
            behind: _getMixed({ over: chip.color, under: ground }),
          };
        });
    });
  });
}

themeNames.forEach((themeName) => {
  test(`the numbers of the tags can be read: ${themeName}`, () => {
    const drawn = readFrame({ frame: 150, themeName, input: INPUTS.default });
    const { ground } = getTheme(themeName).semantic.color;
    const numbers = _getNumbers({ drawn, ground });
    assert.ok(numbers.length >= 6, `${numbers.length} numbers`);
    numbers.forEach(({ fill, behind }) => {
      const contrast = TextContrast.getContrastRatioFromColors({
        foreground: _getMixed({ over: fill, under: behind }),
        background: behind,
      });
      assert.ok(contrast >= READABLE, `${fill} on ${behind}: ${contrast}`);
    });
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
