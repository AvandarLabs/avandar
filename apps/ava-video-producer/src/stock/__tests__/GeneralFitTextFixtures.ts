import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getChartSource } from "./chartSlots.fixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

/** Supplies data-role theme sources to stock renderer integration tests. */
export const GeneralFitTextFixtures = {
  /** Resolves data styles with a Classic body for role-isolation checks. */
  source: (
    font: string,
    weight = "400",
    letterSpacing = 0.1,
  ): VideoThemeSource => {
    return getScopedVideoThemeSource({
      outer: getChartSource(font, 2),
      inner: {
        patches: [
          {
            other: {
              video: {
                semantic: {
                  text: {
                    graphic: {
                      body: { family: "courier" },
                      data: {
                        weight,
                        letterSpacing,
                        transform: "uppercase",
                        numeric: "tabular-nums",
                      },
                    },
                  },
                },
              },
            },
          },
        ],
      },
    });
  },
};
