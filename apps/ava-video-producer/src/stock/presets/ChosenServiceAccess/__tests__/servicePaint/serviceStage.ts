import { makeStockTextExtremes } from "../../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import {
  makeClassicTheme,
  makePresetStage,
} from "../../../PrivateCaseConversation/__tests__/makePresetStage";
import { ChosenServiceAccess } from "../../ChosenServiceAccess";
import {
  CHANGED_INPUT,
  DEFAULT_INPUT,
  DENSE_INPUT,
  MINIMUM_INPUT,
} from "../../ChosenServiceAccess.fixtures";
import { inputSchema, type Input } from "../../ChosenServiceAccess.schema";
import { getServiceInkFromMarkup } from "./getServiceInkFromMarkup";
import type { ResolvedVideoTheme } from "../../../../../videoTheme/videoTheme.types";
import type { ServiceInk } from "./getServiceInkFromMarkup";

/** The steps of the type scale that the labels stand for. */
const TYPE_STEPS = ["xs", "3xs"] as const;

/** Draws the preset under every theme its tests use. */
export const serviceStage = makePresetStage<Input>({
  presetId: "chosen-service-access",
  Preset: ChosenServiceAccess,
  inputSchema,
  themes: [
    ...makeStockTextExtremes({ fontSizeSteps: TYPE_STEPS }),
    ...["classic", "avandar", "inter-studio"].map((themeId) => {
      return {
        name: `every-step-of-${themeId}-at-96`,
        themeId,
        patches: [{ fontSizes: { xs: "96px", "3xs": "96px" } }],
      };
    }),
    ...[0.125, 0.24, 0.4].map((letterSpacing) => {
      return makeClassicTheme({
        name: `tracking-${letterSpacing}`,
        semantic: { text: { graphic: { data: { letterSpacing } } } },
      });
    }),
    {
      name: "tracking-0.4-at-96",
      themeId: "classic",
      patches: [
        { fontSizes: { xs: "96px", "3xs": "96px" } },
        {
          other: {
            video: {
              semantic: { text: { graphic: { data: { letterSpacing: 0.4 } } } },
            },
          },
        },
      ],
    },
    ...[
      { name: "light-surface", color: { surface: "#eef2f5" } },
      {
        name: "white-cards",
        color: {
          surface: "#ffffff",
          elevated: "#ffffff",
          textMuted: "#ffffff",
        },
      },
      { name: "clear-accent", color: { accent: "#ffffff40" } },
      { name: "clear-inactive", color: { inactive: "#ffffff00" } },
      { name: "white-inactive", color: { inactive: "#ffffff" } },
      {
        name: "white-quiet-colors",
        color: {
          inactive: "#ffffff",
          textMuted: "#ffffff",
          highlight: "#ffffff",
        },
      },
      {
        name: "light-ground",
        color: {
          ground: "#f7f9fb",
          surface: "#ffffff",
          line: "#c3ced6",
          text: "#10202b",
          inactive: "#6c7f8c",
          accent: "#0a5fb4",
          highlight: "#a85a10",
        },
      },
    ].map(({ name, color }) => {
      return makeClassicTheme({ name, semantic: { color } });
    }),
    makeClassicTheme({
      name: "zero-tempo-and-stagger",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
  ],
});

/** The themes that ship with the app. */
export const BUILT_IN_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
];

/** One theme for each distinct value read from the themes, Classic first. */
function _getDistinctThemes(
  read: (theme: ResolvedVideoTheme) => unknown,
): string[] {
  const { themeNames, getTheme } = serviceStage;
  const values = themeNames.map((name) => {
    return JSON.stringify(read(getTheme(name)));
  });
  return themeNames.filter((_name, index) => {
    return values.indexOf(values[index]) === index;
  });
}

/** One theme for every way a theme can time the scene. */
export const TIMING_THEMES = _getDistinctThemes(({ semantic }) => {
  return semantic.motion;
});

/** One theme for every way a theme can draw the scene's shapes. */
export const SHAPE_THEMES = _getDistinctThemes(({ semantic }) => {
  const { color, stroke, sketch, alpha } = semantic;
  return { color, stroke, sketch, alpha };
});

/** One theme for every way a theme can set the scene's words. */
export const TYPE_THEMES = _getDistinctThemes(({ semantic, mantine }) => {
  return { text: semantic.text, fontSizes: mantine.fontSizes };
});

/** Three services, which stand closest together. */
const THREE_SERVICES: Input = {
  ...DEFAULT_INPUT,
  services: [
    ...DEFAULT_INPUT.services,
    { id: "water", label: "Example water point", symbol: "water" },
  ],
};

/** The inputs that have a clip, and the one with an empty ID. */
export const NAMED_INPUTS: Readonly<Record<string, Input>> = {
  default: DEFAULT_INPUT,
  minimum: MINIMUM_INPUT,
  dense: DENSE_INPUT,
  changed: CHANGED_INPUT,
  "other-choice": { ...DEFAULT_INPUT, chosenServiceId: "information" },
  "wheelchair-level": { ...DEFAULT_INPUT, accessChange: "clear-entrance" },
  "walking-ramp": { ...DEFAULT_INPUT, participantMobility: "walking" },
};

/** Every door, two or three of them, in each access change and mobility. */
export const JOURNEYS: Readonly<Record<string, Input>> = Object.fromEntries(
  [DEFAULT_INPUT, THREE_SERVICES].flatMap((base) => {
    return base.services.flatMap(({ id }) => {
      return (["unfold-ramp", "clear-entrance"] as const).flatMap(
        (accessChange) => {
          return (["wheelchair", "walking"] as const).map(
            (participantMobility) => {
              return [
                `${base.services.length} services, ${id}, ${accessChange}, ${participantMobility}`,
                {
                  ...base,
                  chosenServiceId: id,
                  accessChange,
                  participantMobility,
                },
              ];
            },
          );
        },
      );
    });
  }),
);

/** The shapes of one frame. */
export function getInk(
  options: Parameters<typeof serviceStage.draw>[0],
): ServiceInk[] {
  return getServiceInkFromMarkup(serviceStage.draw(options));
}

/** The shapes that have a mark, or that have it with one of the values. */
export function getMarked({
  ink,
  mark,
  value,
}: Readonly<{
  ink: readonly ServiceInk[];
  mark: string;
  value?: string;
}>): ServiceInk[] {
  return ink.filter(({ marks }) => {
    return mark in marks && (value === undefined || marks[mark] === value);
  });
}
