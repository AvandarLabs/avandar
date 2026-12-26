/** How marks, lines and glyphs are painted, and what a theme decides of it. */
import assert from "node:assert/strict";
import test from "node:test";
import { assertFollowsSentinelTheme } from "../../PrivateCaseConversation/__tests__/assertFollowsSentinelTheme";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import { BUILT_IN_THEMES, getTheme, INPUTS, readFrame } from "./custodyStage";
import type { Input } from "../ColdChainCustody.schema";

const HOLD = 150;

/** How much the boldest ink that carries one mark stands out from a row. */
function _getContrast({
  mark,
  themeName,
}: Readonly<{ mark: string; themeName: string }>): number {
  const { ink } = readFrame({ frame: 127, input: INPUTS.default, themeName });
  const { surface } = getTheme(themeName).semantic.color;
  const contrasts = ink
    .filter(({ data }) => {
      return mark in data;
    })
    .map(({ color, opacity }) => {
      return getPaintedContrast({ fill: color, opacity, ground: surface });
    });
  assert.ok(contrasts.length > 0, `${mark} is not drawn`);
  return Math.max(...contrasts);
}

[...BUILT_IN_THEMES, "bright-muted", "no-guides"].forEach((themeName) => {
  test(`rails and bracket step behind the outlines around open facts: ${themeName}`, () => {
    const outline = _getContrast({ mark: "data-exceptions", themeName });
    ["data-rail", "data-last-stop-bracket"].forEach((mark) => {
      const contrast = _getContrast({ mark, themeName });
      assert.ok(contrast <= 0.75 * outline, `${mark}: ${contrast}/${outline}`);
      assert.ok(contrast >= 1.5, `${mark} is hardly seen: ${contrast}`);
    });
  });
});

/** The dashes of every unticked acknowledgement box in a frame. */
function _getUntickedDashes(themeName: string): string[] {
  const { markup } = readFrame({
    frame: HOLD,
    input: INPUTS.default,
    themeName,
  });
  return [...markup.matchAll(/data-ack="false">(.*?)<\/g>/g)].map(([, box]) => {
    return /stroke-dasharray="([^"]*)"/.exec(box)?.[1] ?? "solid";
  });
}

test("a missing acknowledgement has the theme's dash for what is pending", () => {
  assert.deepEqual(_getUntickedDashes("classic"), ["4 4", "4 4"]);
  assert.deepEqual(_getUntickedDashes("own-dashes"), ["7 2", "7 2"]);
});

test("stops that carry are drawn unlike the ones that stand", () => {
  const getGlyph = (kind: Input["stops"][number]["kind"]): string => {
    const input: Input = {
      ...INPUTS.default,
      stops: INPUTS.default.stops.map((stop) => {
        return { ...stop, kind };
      }),
    };
    const { ink } = readFrame({ frame: 40, input });
    const glyph = ink.filter(({ data }) => {
      return data["data-stop-glyph"] === "vehicle";
    });
    assert.ok(glyph.length > 0, kind);
    return JSON.stringify(
      glyph.map(({ left, top, right, bottom }) => {
        return [left, top, right, bottom];
      }),
    );
  };
  const [vehicle, courier] = (["vehicle", "courier"] as const).map(getGlyph);
  const facilities = (
    ["depot", "clinic", "collector", "laboratory"] as const
  ).map(getGlyph);
  assert.equal(new Set(facilities).size, 1);
  assert.equal(new Set([vehicle, courier, facilities[0]]).size, 3);
  // Neither carries the screen outline of a computer glyph.
  [vehicle, courier].forEach((glyph) => {
    assert.ok(!glyph.includes("M-22 -17 H22 V12"));
  });
});

test("nothing on any frame keeps a value of Classic under another theme", () => {
  assertFollowsSentinelTheme({
    request: {
      preset: "cold-chain-custody",
      schemaVersion: 1,
      input: {
        ...INPUTS.changed,
        stops: INPUTS["other-stops"].stops,
      },
    },
    frames: [40, 66, 90, 120, 128, 150],
    marks: ["data-exceptions", "data-last-stop-bracket", "data-row-band"],
  });
});
