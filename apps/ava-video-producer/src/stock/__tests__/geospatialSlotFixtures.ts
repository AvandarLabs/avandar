import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { getChartSource } from "./chartSlots.fixtures";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

/** Large classic raw-role edits exercise preserved unbudgeted admission. */
export function getGeospatialHugeSource(font: string): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: getChartSource(font),
    inner: {
      patches: [
        {
          fontSizes: { geospatialHuge: "500px" },
          other: {
            video: {
              atomic: {
                fontWeight: { geospatialHeavy: 700 },
                letterSpacing: { geospatialWide: 3 },
              },
              semantic: {
                text: {
                  graphic: {
                    data: {
                      size: "$fontSizes.geospatialHuge",
                      weight: "$atomic.fontWeight.geospatialHeavy",
                      letterSpacing: "$atomic.letterSpacing.geospatialWide",
                    },
                    body: { size: "$fontSizes.geospatialHuge" },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
}
