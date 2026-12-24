/** That whatever holds a parcel can be seen, whatever colors a theme has. */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { VideoThemeScope } from "../../../../videoTheme/VideoThemeScope/VideoThemeScope";
import { StockGraphic } from "../../../StockGraphic/StockGraphic";
import { getPaintedContrast } from "../../PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import { getOpaqueColor } from "../cargoLook/getOpaqueColor";
import { INPUTS } from "./cargoInputs";
import {
  BUILT_IN_THEMES,
  getInkByData,
  getTheme,
  readFrame,
} from "./cargoStage";

type Colors = Readonly<Record<string, unknown>>;

/** The contrast from which WCAG 2 calls a shape that means something clear. */
const CLEAR = 3;
const HIDDEN = "#ffffff00";
const [GROUND, SURFACE] = ["#0b1219", "#101e28"];

/** Colors that a theme may have, with all that Classic's lines stand on. */
const THEMES: ReadonlyArray<
  Readonly<{ name: string; color: Colors; behind: readonly string[] }>
> = [
  ...["inactive", "accent"].flatMap((role) => {
    return [
      ["transparent", HIDDEN],
      ["the ground", GROUND],
      ["the surface", SURFACE],
      ["nearly transparent", "#72879430"],
    ].map(([look, color]) => {
      return {
        name: `${role} like ${look}`,
        color: { [role]: color },
        behind: [GROUND, SURFACE],
      };
    });
  }),
  {
    name: "no color of its own",
    color: {
      inactive: HIDDEN,
      accent: HIDDEN,
      text: HIDDEN,
      textMuted: HIDDEN,
    },
    behind: [GROUND, SURFACE],
  },
  {
    name: "white lines on a white ground",
    color: { ground: "#ffffff", surface: "#eef2f5", inactive: "#ffffff" },
    behind: ["#ffffff", "#eef2f5"],
  },
  {
    name: "black bodies on a white ground",
    color: {
      ground: "#ffffff",
      surface: "#000000",
      inactive: "#ffffff",
      accent: "#000000",
    },
    behind: ["#ffffff", "#000000"],
  },
  {
    name: "a ground painted in another color",
    color: { groundFill: "#728794" },
    behind: ["#728794", SURFACE],
  },
  {
    name: "a ground painted in two colors",
    color: { groundFill: { from: "#0b1219", to: "#4a5a66", deg: 90 } },
    behind: ["#0b1219", "#2b3640", "#4a5a66", SURFACE],
  },
];

/** One frame as a film shows it, with the theme's own accent. */
function _drawInk({
  frame,
  color,
}: Readonly<{ frame: number; color: Colors }>): Ink[] {
  const markup = renderToStaticMarkup(
    createElement(VideoThemeScope, {
      patches: [{ other: { video: { semantic: { color } } } }],
      children: createElement(StockGraphic, {
        preset: "aid-cargo-mode-handoff",
        schemaVersion: 1,
        input: INPUTS["full load"],
        frame,
      }),
    }),
  );
  return getPaintedInkFromMarkup(markup);
}

/** What holds parcels, or tells where they go, on some frame. */
const HOLDERS = [
  { part: "the rail and the post", frame: 48, name: "data-mechanism" },
  { part: "the lines of the hoist", frame: 48, name: "data-hoist-line" },
  { part: "the frame of the cart", frame: 100, name: "data-mechanism" },
  { part: "the deck of the cart", frame: 100, name: "data-cart-deck" },
  { part: "the wheels of the cart", frame: 100, name: "data-cart-wheel" },
  { part: "the carriers", frame: 24, name: "data-carrier" },
  { part: "the last carrier", frame: 150, name: "data-carrier" },
  { part: "the parcels", frame: 100, name: "data-parcel" },
  { part: "the mark ahead", frame: 100, name: "data-stop-mark" },
  { part: "the mark reached", frame: 150, name: "data-stop-mark" },
];

/** The nearest name around some ink tells which part it belongs to. */
const INNER_NAMES = ["data-hoist-line", "data-cart-deck", "data-cart-wheel"];

/**
 * The lines of one part, without the parts inside of it that have a name of
 * their own, its fills, or the water under a boat.
 */
function _getLines({
  ink,
  name,
  color,
}: Readonly<{ ink: readonly Ink[]; name: string; color: Colors }>): Ink[] {
  const { accentAlt } = getTheme("classic").semantic.color;
  const { ground = GROUND, surface = SURFACE } = color;
  return getInkByData({ ink, name }).filter(({ data, color: painted }) => {
    return (
      ![ground, surface, accentAlt].includes(painted) &&
      INNER_NAMES.every((inner) => {
        return inner === name || !(inner in data);
      })
    );
  });
}

/** The least contrast of any line with anything that it may stand on. */
function _getLeastContrast({
  lines,
  behind,
}: Readonly<{ lines: readonly Ink[]; behind: readonly string[] }>): number {
  return Math.min(
    ...lines.flatMap(({ color: fill, opacity }) => {
      return behind.map((ground) => {
        return getPaintedContrast({ fill, opacity, ground });
      });
    }),
  );
}

THEMES.forEach(({ name: themeName, color, behind }) => {
  test(`what holds a parcel can be seen: ${themeName}`, () => {
    const inkByFrame = new Map(
      [24, 48, 100, 150].map((frame) => {
        return [frame, _drawInk({ frame, color })];
      }),
    );
    const lost = HOLDERS.flatMap(({ part, frame, name }) => {
      const lines = _getLines({ ink: inkByFrame.get(frame)!, name, color });
      const contrast = _getLeastContrast({ lines, behind });
      if (lines.length === 0) {
        return `${part} on f${frame}: in the color of a fill`;
      }
      return contrast >= CLEAR
        ? []
        : `${part} on f${frame}: ${contrast.toFixed(2)}`;
    });
    assert.deepEqual(lost, []);
  });
});

BUILT_IN_THEMES.forEach((themeName) => {
  test(`a color that can be seen stays as the theme has it: ${themeName}`, () => {
    const { inactive, surface, ground } = getTheme(themeName).semantic.color;
    const face = getOpaqueColor({ color: surface, behind: ground });
    [48, 100].forEach((frame) => {
      const { equipment } = readFrame({
        frame,
        themeName,
        input: INPUTS["full load"],
      });
      const colors = new Set(
        equipment.map(({ color }) => {
          return color;
        }),
      );
      [face, ground].forEach((fill) => {
        colors.delete(fill);
      });
      assert.deepEqual([...colors], [inactive], `f${frame}`);
    });
  });
});
