import { VideoThemeSchemas } from "../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";

type GraphicRolePatch = {
  family: string;
  size: string;
  weight: string;
  lineHeight: string;
  color: string;
};

function _graphicRole({
  size,
  color,
}: Readonly<{ size: string; color: string }>): GraphicRolePatch {
  return {
    family: "$atomic.fontFamily.selected",
    size,
    weight: "$atomic.fontWeight.regular",
    lineHeight: "$lineHeights.selected",
    color,
  };
}

function _theme(font = "figtreeStudio", lineHeight = 1.5): VideoThemeSource {
  const document = VideoThemeSchemas.parseVideoThemeDocument({
    schemaVersion: 1,
    id: "support-allocation-alignment-gis-base",
    label: "Support Allocation Alignment Gis Base",
    extends: "classic",
    lineHeights: { md: String(lineHeight), selected: String(lineHeight) },
    other: {
      video: {
        atomic: {
          fontFamily: { arial: font, courier: font, selected: font },
        },
        semantic: {
          text: {
            graphic: {
              data: _graphicRole({
                size: "$fontSizes.3xs",
                color: "$color.text",
              }),
              secondary: _graphicRole({
                size: "$fontSizes.md",
                color: "$color.textMuted",
              }),
              value: _graphicRole({
                size: "$fontSizes.xs",
                color: "$color.text",
              }),
            },
          },
        },
      },
    },
  });
  return VideoThemeSnapshots.toSource({
    snapshot: { themeId: document.id, patches: [], documents: [document] },
    overrideIds: [],
  });
}

/** Theme source for render assertions on the calendar. */
export const SupportAllocationAlignmentGisFixtures = {
  /** Returns the preset test theme with the supplied font and line height. */
  theme: _theme,
};
