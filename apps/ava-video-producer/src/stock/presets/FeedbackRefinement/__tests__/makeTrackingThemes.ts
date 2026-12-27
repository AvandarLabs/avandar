import { makeClassicTheme } from "../../PrivateCaseConversation/__tests__/makePresetStage";
import type { StockThemeExtreme } from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";

/**
 * Classic, Avandar and Inter Studio with letters far apart, and Classic with
 * neither tempo nor stagger, for a preset stage. They go past the rows every
 * stage has, for example to show that a schedule stays finite.
 */
export function makeTrackingThemes(): StockThemeExtreme[] {
  return [
    ...[
      { themeId: "avandar", letterSpacing: 0.4 },
      { themeId: "classic", letterSpacing: 1.5 },
      { themeId: "inter-studio", letterSpacing: 0.6 },
    ].map(({ themeId, letterSpacing }) => {
      return {
        name: `loosest-tracking-${themeId}`,
        themeId,
        patches: [
          {
            other: {
              video: {
                semantic: { text: { graphic: { data: { letterSpacing } } } },
              },
            },
          },
        ],
      };
    }),
    makeClassicTheme({
      name: "zero-tempo-and-stagger",
      semantic: { motion: { tempo: 0, staggerScale: 0 } },
    }),
  ];
}
