import { BUILT_IN_VIDEO_THEMES } from "../../../src/videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../src/videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type {
  ResolvedVideoSemantic,
  VideoThemePatch,
  VideoThemeSource,
} from "../../../src/videoTheme/videoTheme.types";
import type classicTheme from "../../../themes/classic.theme.json";

/**
 * One theme at the edge of what the theme editor allows: a built-in theme
 * and the patches that push it there. A preset's tests draw under it to show
 * that no theme can break the preset. `name` labels it in a failure.
 */
export type StockThemeExtreme = {
  name: string;
  themeId: string;
  patches: VideoThemePatch[];
};

/** A step of Classic's type scale, such as `28` or `md`. */
type FontSizeStep = keyof (typeof classicTheme)["fontSizes"];
/** A text style graphics draw with, such as `label` or `data`. */
type GraphicTextRole = keyof ResolvedVideoSemantic["text"]["graphic"];

/** Classic with one patch of its semantic video tokens. */
function _makeClassicExtreme({
  name,
  semantic,
}: Readonly<{
  name: string;
  semantic: Readonly<Record<string, unknown>>;
}>): StockThemeExtreme {
  return {
    name,
    themeId: "classic",
    patches: [{ other: { video: { semantic } } }],
  };
}

function _makeLineHeightExtremes(
  textRole: GraphicTextRole,
): StockThemeExtreme[] {
  return [0.8, 2.4, 3.5].map((lineHeight) => {
    return _makeClassicExtreme({
      name: `${textRole}-line-height-${lineHeight}`,
      semantic: { text: { graphic: { [textRole]: { lineHeight } } } },
    });
  });
}

const WILDEST_SKETCH = { roughness: 3, bowing: 10, seed: 5, randomness: 10 };

/**
 * The theme extremes that apply to every stock preset, whatever text it
 * draws. Loop over them in a preset's test, for example to check that travel
 * never runs backward, next to the built-in themes. Add the rows of
 * `makeStockTextExtremes` for the type sizes and text roles the preset reads.
 */
export const STOCK_THEME_EXTREMES: readonly StockThemeExtreme[] = [
  _makeClassicExtreme({
    name: "heavy-lines",
    semantic: { stroke: { scale: 3 } },
  }),
  // The roughest hand-drawn lines a theme can name.
  _makeClassicExtreme({
    name: "rough-lines",
    semantic: {
      sketch: {
        shape: "$sketch.profile.rough",
        box: "$sketch.profile.rough",
      },
    },
  }),
  // The largest wobble a custom profile may hold, in the heaviest lines.
  _makeClassicExtreme({
    name: "wildest-lines",
    semantic: {
      sketch: { shape: WILDEST_SKETCH, box: WILDEST_SKETCH },
      stroke: { scale: 3 },
    },
  }),
  // The ends of the tempo token's range.
  _makeClassicExtreme({
    name: "slow-tempo",
    semantic: { motion: { tempo: 0.8 } },
  }),
  _makeClassicExtreme({
    name: "fast-tempo",
    semantic: { motion: { tempo: 1.5 } },
  }),
  _makeClassicExtreme({
    name: "together-stagger",
    semantic: { motion: { staggerScale: 0 } },
  }),
  _makeClassicExtreme({
    name: "loose-stagger",
    semantic: { motion: { staggerScale: 2 } },
  }),
  _makeClassicExtreme({
    name: "wide-stagger",
    semantic: { motion: { staggerScale: 3 } },
  }),
  // A curve that runs forward, back and forward again, and one that passes
  // its target and settles back.
  ...["travel", "entrance", "depart"].flatMap((step) => {
    return [
      _makeClassicExtreme({
        name: `reversing-${step}`,
        semantic: { motion: { [step]: { easing: [0.25, 2, 0.75, -1] } } },
      }),
      _makeClassicExtreme({
        name: `overshooting-${step}`,
        semantic: { motion: { [step]: { easing: [0.34, 1.56, 0.64, 1] } } },
      }),
    ];
  }),
  // Classic's own loop fade, held here if Classic changes, and the longest.
  ...[12, 30].map((frames) => {
    return _makeClassicExtreme({
      name: `loop-fade-${frames}`,
      semantic: { motion: { loopFade: { graphic: frames } } },
    });
  }),
  ..._makeLineHeightExtremes("data"),
];

/**
 * Theme extremes for the text one preset draws: each Classic type step it
 * reads at 36, 40 and 96 px, and each graphic text role it uses at a tight
 * and two loose line heights. For example, a preset with 28 px figures and
 * labels passes `fontSizeSteps: ["28"]` and `textRoles: ["label"]`.
 *
 * @param options.fontSizeSteps Keys of the theme's `fontSizes`.
 * @param options.textRoles Keys of `text.graphic`. `STOCK_THEME_EXTREMES`
 *   already covers `data`.
 */
export function makeStockTextExtremes({
  fontSizeSteps,
  textRoles = [],
}: Readonly<{
  fontSizeSteps: readonly FontSizeStep[];
  textRoles?: readonly GraphicTextRole[];
}>): StockThemeExtreme[] {
  return [
    ...fontSizeSteps.flatMap((step) => {
      return [36, 40, 96].map((size) => {
        return {
          name: `font-step-${step}-at-${size}`,
          themeId: "classic",
          patches: [{ fontSizes: { [step]: `${size}px` } }],
        };
      });
    }),
    ...textRoles.flatMap(_makeLineHeightExtremes),
  ];
}

/**
 * The theme source that draws one preset under one extreme, with the
 * preset's own theme overrides in place. Pass it to `VideoThemeProvider`, or
 * resolve it to read the tokens the preset will see.
 */
export function makeVideoThemeSourceFromStockThemeExtreme({
  extreme,
  presetId,
}: Readonly<{
  extreme: StockThemeExtreme;
  presetId: string;
}>): VideoThemeSource {
  return VideoThemeSnapshots.toSource({
    snapshot: VideoThemeSnapshots.fromLibrary({
      library: BUILT_IN_VIDEO_THEMES,
      themeId: extreme.themeId,
      patches: extreme.patches,
    }),
    overrideIds: [presetId],
  });
}
