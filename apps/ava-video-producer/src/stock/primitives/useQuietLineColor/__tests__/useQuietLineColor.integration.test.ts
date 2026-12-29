import assert from "node:assert/strict";
import test from "node:test";
import { CatchmentUnionGaps } from "../../../presets/CatchmentUnionGaps/CatchmentUnionGaps";
import { fixtures as catchmentFixtures } from "../../../presets/CatchmentUnionGaps/CatchmentUnionGaps.fixtures";
import { inputSchema as catchmentSchema } from "../../../presets/CatchmentUnionGaps/CatchmentUnionGaps.schema";
import { ParcelSetbackInset } from "../../../presets/ParcelSetbackInset/ParcelSetbackInset";
import { fixtures as setbackFixtures } from "../../../presets/ParcelSetbackInset/ParcelSetbackInset.fixtures";
import { inputSchema as setbackSchema } from "../../../presets/ParcelSetbackInset/ParcelSetbackInset.schema";
import { getPaintedContrast } from "../../../presets/PrivateCaseConversation/__tests__/getPaintedContrast";
import {
  getPaintedInkFromMarkup,
  type Ink,
} from "../../../presets/PrivateCaseConversation/__tests__/getPaintedInkFromMarkup";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../../presets/PrivateCaseConversation/__tests__/makePresetStage";
import { StratifiedSpatialSample } from "../../../presets/StratifiedSpatialSample/StratifiedSpatialSample";
import { fixtures as sampleFixtures } from "../../../presets/StratifiedSpatialSample/StratifiedSpatialSample.fixtures";
import { inputSchema as sampleSchema } from "../../../presets/StratifiedSpatialSample/StratifiedSpatialSample.schema";
import { getCardColorFromTheme } from "./getCardColorFromTheme";
import { prop } from "@avandar/utils";

/** Cards whose colors a line has to be told from, and not from the ground. */
const themes = [
  makeClassicTheme({
    name: "cards-like-quiet-lines",
    semantic: { color: { surface: "#4b5a68", inactive: "#52616f" } },
  }),
  makeClassicTheme({
    name: "cards-like-muted-words",
    semantic: {
      color: { surface: "#ffffff", inactive: "#f4f4f4", textMuted: "#eeeeee" },
    },
  }),
  makeClassicTheme({
    name: "clear-cards",
    semantic: { color: { surface: "#ffffff80", inactive: "#8a8f94" } },
  }),
];
const THEME_NAMES = [
  "classic",
  ...themes.map(prop("name")),
];

const catchment = makePresetStage({
  presetId: "catchment-union-gaps",
  Preset: CatchmentUnionGaps,
  inputSchema: catchmentSchema,
  themes,
});
const sample = makePresetStage({
  presetId: "stratified-spatial-sample",
  Preset: StratifiedSpatialSample,
  inputSchema: sampleSchema,
  themes,
});
const setback = makePresetStage({
  presetId: "parcel-setback-inset",
  Preset: ParcelSetbackInset,
  inputSchema: setbackSchema,
  themes,
});

/** Each map on a card, while its quiet lines stand, and what they carry. */
const MAPS = [
  {
    name: "catchments",
    getTheme: catchment.getTheme,
    draw: (themeName: string) => {
      const [{ input }] = catchmentFixtures;
      return catchment.draw({ frame: 100, input, themeName });
    },
    lines: ["data-home-line", "data-home-anchor", "data-inner-outline"],
  },
  {
    name: "sample",
    getTheme: sample.getTheme,
    draw: (themeName: string) => {
      const [{ input }] = sampleFixtures;
      return sample.draw({ frame: 39, input, themeName });
    },
    lines: [
      "data-site-line",
      "data-site-anchor",
      "data-stratum-boundary",
      "data-map-site",
    ],
  },
  {
    name: "setback",
    getTheme: setback.getTheme,
    draw: (themeName: string) => {
      const [{ input }] = setbackFixtures;
      return setback.draw({ frame: 38, input, themeName });
    },
    lines: ["data-original-parcel", "data-map-badge"],
  },
];

/** The last ink with each name: a line itself, or the line around a dot. */
function _getLines({
  ink,
  names,
}: Readonly<{ ink: readonly Ink[]; names: readonly string[] }>): Ink[] {
  return names.map((name) => {
    const own = ink.filter(({ data }) => {
      return name === "data-map-badge"
        ? data["data-badge"]?.startsWith("map-")
        : data[name] !== undefined;
    });
    assert.ok(own.length > 0, name);
    return own[own.length - 1];
  });
}

MAPS.forEach(({ name, getTheme, draw, lines }) => {
  test(`quiet lines can be told from the card they lie on: ${name}`, () => {
    THEME_NAMES.forEach((themeName) => {
      const theme = getTheme(themeName);
      const card = getCardColorFromTheme(theme);
      const getContrast = ({
        color: fill,
        opacity,
      }: Pick<Ink, "color" | "opacity">) => {
        return getPaintedContrast({ fill, opacity, ground: card });
      };
      const ink = getPaintedInkFromMarkup(draw(themeName));
      const most = getContrast({
        color: theme.semantic.color.accent,
        opacity: 1,
      });
      _getLines({ ink, names: lines }).forEach((line, index) => {
        const where = `${themeName} ${lines[index]} ${line.color}`;
        const contrast = getContrast(line);
        assert.ok(contrast >= 1.45, `${where} ${contrast} on ${card}`);
        assert.ok(contrast <= Math.max(most, 1.5) + 0.01, `${where} ${most}`);
      });
    });
  });
});
