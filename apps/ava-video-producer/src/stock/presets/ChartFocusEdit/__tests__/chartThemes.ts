import {
  makeStockTextExtremes,
  type StockThemeExtreme,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { makeClassicTheme } from "../../PrivateCaseConversation/__tests__/makePresetStage";

const TRACKED_THEMES = [
  // Letter spacing on both text roles, and past the widest a theme can name.
  makeClassicTheme({
    name: "tracked-everywhere",
    semantic: {
      text: {
        graphic: {
          data: { letterSpacing: 0.4 },
          value: { letterSpacing: 0.4 },
        },
      },
    },
  }),
  makeClassicTheme({
    name: "tracked-past-widest",
    semantic: { text: { graphic: { data: { letterSpacing: 0.6 } } } },
  }),
  {
    name: "tracked-and-tall-studio",
    themeId: "figtree-studio",
    patches: [
      {
        other: {
          video: {
            semantic: {
              text: {
                graphic: { data: { letterSpacing: 0.4, lineHeight: 3.5 } },
              },
            },
          },
        },
      },
    ],
  },
];

/** Data type that every label has room for, and smaller than it was. */
const OTHER_SIZES = [
  { name: "larger-names", themeId: "classic", size: "18px" },
  { name: "data-20", themeId: "classic", size: "20px" },
  { name: "data-13", themeId: "classic", size: "13px" },
  { name: "data-10", themeId: "classic", size: "10px" },
  { name: "data-10-studio", themeId: "figtree-studio", size: "10px" },
].map(({ name, themeId, size }) => {
  return { name, themeId, patches: [{ fontSizes: { "3xs": size } }] };
});

const STUDIO_THEMES = [
  // Type steps in fonts with measured letters.
  {
    name: "large-studio-figures",
    themeId: "inter-studio",
    patches: [{ fontSizes: { xs: "96px" } }],
  },
  {
    name: "large-studio-names",
    themeId: "figtree-studio",
    patches: [{ fontSizes: { "3xs": "36px" } }],
  },
  // Figures with letter spacing, and lines closer than letters are high.
  ...[
    { name: "tracked-studio-figures", value: { letterSpacing: 0.4 } },
    { name: "tight-studio", data: { lineHeight: 0.8 } },
  ].map(({ name, ...graphic }) => {
    return {
      name,
      themeId: "inter-studio",
      patches: [{ other: { video: { semantic: { text: { graphic } } } } }],
    };
  }),
];

/** The themes the chart is drawn under, next to those of every preset. */
export const CHART_THEMES: StockThemeExtreme[] = [
  ...makeStockTextExtremes({
    fontSizeSteps: ["3xs", "xs"],
    textRoles: ["value"],
  }),
  ...OTHER_SIZES,
  ...STUDIO_THEMES,
  ...TRACKED_THEMES,
  makeClassicTheme({
    name: "light-ground",
    semantic: {
      color: { ground: "#ffffff", surface: "#eef2f5", line: "#b8c4cc" },
    },
  }),
  makeClassicTheme({
    name: "transparent-surfaces",
    semantic: {
      color: {
        ground: "#0b121940",
        surface: "#101e2840",
        elevated: "#14263240",
      },
    },
  }),
  makeClassicTheme({
    name: "no-guides",
    semantic: { alpha: { guide: 0, dimmed: 0 } },
  }),
  // A curve that rises all the way, but hardly at all on its first frames.
  makeClassicTheme({
    name: "flat-reveal",
    semantic: {
      motion: { whip: 12, reveal: { easing: [0.25, 0, 0.75, 0] } },
    },
  }),
  // Outside the tempo's own range, where nothing may get out of order.
  makeClassicTheme({
    name: "tempo-0.5",
    semantic: {
      motion: { tempo: 0.5, staggerScale: 3, loopFade: { graphic: 30 } },
    },
  }),
  // A tempo of 0 makes every duration endless, and 0 frames of it nothing
  // a number stands for.
  makeClassicTheme({ name: "tempo-0", semantic: { motion: { tempo: 0 } } }),
  makeClassicTheme({
    name: "tempo-0-together",
    semantic: { motion: { tempo: 0, staggerScale: 0 } },
  }),
];
