import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

/** Curated fixtures declare the admitted line height for every actual role. */
export function getCodeSource(
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: "code-test",
      patches: [],
      documents: [
        {
          schemaVersion: 1,
          id: "code-test",
          label: "Code test",
          extends: "classic",
          other: {
            video: {
              atomic: { fontFamily: { selected: font } },
              semantic: {
                text: {
                  graphic: Object.fromEntries(
                    [
                      "eyebrow",
                      "pill",
                      "footnote",
                      "lineNumber",
                      "code",
                      "field",
                      "meta",
                    ].map((role) => {
                      return [
                        role,
                        { family: "$atomic.fontFamily.selected", lineHeight },
                      ];
                    }),
                  ),
                },
              },
            },
          },
        },
      ],
    },
    overrideIds: [],
  });
}
