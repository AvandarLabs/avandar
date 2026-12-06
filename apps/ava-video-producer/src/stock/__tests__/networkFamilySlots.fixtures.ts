import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

const ROLES = [
  "eyebrow",
  "caption",
  "label",
  "detail",
  "title",
  "heading",
  "footnote",
  "data",
  "pill",
  "code",
] as const;

/** Theme source for curated network integration checks. */
export function getNetworkFamilySource(
  font = "figtreeStudio",
): VideoThemeSource {
  return VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: "network-family-test",
      patches: [],
      documents: [
        {
          schemaVersion: 1,
          id: "network-family-test",
          label: "Network family test",
          extends: "classic",
          other: {
            video: {
              atomic: { fontFamily: { selected: font } },
              semantic: {
                text: {
                  graphic: Object.fromEntries(
                    ROLES.map((role) => {
                      return [
                        role,
                        {
                          family: "$atomic.fontFamily.selected",
                          lineHeight: 1.5,
                        },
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
