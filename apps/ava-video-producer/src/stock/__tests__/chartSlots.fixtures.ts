import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const CHART_ROLES = [
  "eyebrow",
  "pill",
  "footnote",
  "lineNumber",
  "code",
  "field",
  "meta",
  "title",
  "body",
  "figure",
  "choice",
  "data",
  "detail",
  "note",
  "secondary",
] as const;

/** Curated fixtures declare the admitted line height for every actual role. */
export function getChartSource(
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  const graphic = Object.fromEntries(
    CHART_ROLES.map((role) => {
      return [role, { family: "$atomic.fontFamily.selected", lineHeight }];
    }),
  );
  return VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: "chart-test",
      patches: [],
      documents: [
        {
          schemaVersion: 1,
          id: "chart-test",
          label: "Chart test",
          extends: "classic",
          other: {
            video: {
              atomic: { fontFamily: { selected: font } },
              semantic: { text: { graphic } },
            },
          },
        },
      ],
    },
    overrideIds: [],
  });
}
