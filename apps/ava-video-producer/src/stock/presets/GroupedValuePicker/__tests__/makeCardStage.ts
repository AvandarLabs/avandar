import { makeStockTextExtremes } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import {
  makeClassicTheme,
  makePresetStage,
  type PresetStage,
} from "../../PrivateCaseConversation/__tests__/makePresetStage";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";

type StageParts<Input> = Omit<
  Parameters<typeof makePresetStage<Input>>[0],
  "themes"
>;
type TypeStep = "3xs" | "xs" | "md" | "xl" | "2xl";

/** A preset's stage and the themes that differ for what a test looks at. */
export type CardStage<Input> = PresetStage<Input> & {
  /** One theme for every way a theme can time the preset, Classic first. */
  timingThemes: string[];
  /** One theme for every way a theme can paint a settled frame. */
  paintThemes: string[];
};

/** The themes that decide whether words can be read on their card. */
export const INK_THEMES = [
  "classic",
  "avandar",
  "figtree-studio",
  "inter-studio",
  "light-surface",
  "white-cards",
  "clear-cards",
  "clear-colors",
  "bright-muted",
];

/** Classic with every type step at one size and a letter spacing. */
function _makeTypeTheme({
  size,
  letterSpacing,
  steps,
  themeId = "classic",
}: Readonly<{
  size: number;
  letterSpacing: number;
  steps: readonly TypeStep[];
  themeId?: string;
}>) {
  return {
    name: `${themeId}-type-${size}-spaced-${letterSpacing}`,
    themeId,
    patches: [
      {
        fontSizes: Object.fromEntries(
          steps.map((step) => {
            return [step, `${size}px`];
          }),
        ),
        other: {
          video: {
            semantic: { text: { graphic: { data: { letterSpacing } } } },
          },
        },
      },
    ],
  };
}

/** The extremes for a graphic whose words stand on cards. */
function _makeThemes(steps: readonly TypeStep[]) {
  return [
    ...makeStockTextExtremes({ fontSizeSteps: steps }),
    ...[20, 40, 96].flatMap((size) => {
      return [0, 0.125, 0.4].map((letterSpacing) => {
        return _makeTypeTheme({ steps, size, letterSpacing });
      });
    }),
    _makeTypeTheme({
      steps,
      size: 40,
      letterSpacing: 0.24,
      themeId: "inter-studio",
    }),
    makeClassicTheme({
      name: "zero-tempo-and-stagger",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
    // Light cards on the dark ground, under the light words of Classic.
    makeClassicTheme({
      name: "light-surface",
      semantic: { color: { surface: "#eef2f5" } },
    }),
    makeClassicTheme({
      name: "white-cards",
      semantic: {
        color: {
          surface: "#ffffff",
          elevated: "#ffffff",
          textMuted: "#ffffff",
        },
      },
    }),
    makeClassicTheme({
      name: "clear-cards",
      semantic: { color: { surface: "#ffffff40", elevated: "#ffffff40" } },
    }),
    makeClassicTheme({
      name: "clear-colors",
      semantic: { color: { accent: "#ffffff40", inactive: "#ffffff00" } },
    }),
  ];
}

/** One theme for each distinct value read from the themes, Classic first. */
function _getDistinctThemes({
  stage: { themeNames, getTheme },
  read,
}: Readonly<{
  stage: Pick<PresetStage<never>, "themeNames" | "getTheme">;
  read: (theme: ResolvedVideoTheme) => unknown;
}>): string[] {
  const values = themeNames.map((name) => {
    return JSON.stringify(read(getTheme(name)));
  });
  return themeNames.filter((_name, index) => {
    return values.indexOf(values[index]) === index;
  });
}

/**
 * A stage for a preset whose words stand on cards: the themes of every preset
 * with the type steps it reads at their largest, light and clear cards, and a
 * theme without tempo.
 */
export function makeCardStage<Input>({
  typeSteps,
  ...parts
}: Readonly<
  StageParts<Input> & { typeSteps: readonly TypeStep[] }
>): CardStage<Input> {
  const stage = makePresetStage<Input>({
    ...parts,
    themes: _makeThemes(typeSteps),
  });
  return {
    ...stage,
    timingThemes: _getDistinctThemes({
      stage,
      read: ({ semantic }) => {
        return semantic.motion;
      },
    }),
    paintThemes: _getDistinctThemes({
      stage,
      read: ({ semantic, atomic, mantine }) => {
        return {
          semantic: { ...semantic, motion: undefined },
          atomic,
          fontSizes: mantine.fontSizes,
        };
      },
    }),
  };
}
