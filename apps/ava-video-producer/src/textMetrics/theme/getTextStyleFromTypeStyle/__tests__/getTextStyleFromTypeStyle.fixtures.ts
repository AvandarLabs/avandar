/**
 * Shared fixtures for the text-style tests: the built-in classic theme, a
 * stage role cloned from its heading, and a measured theme document with one
 * override.
 */
import { makeResolvedVideoThemeFromLibrary } from "../../../../videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import type {
  ResolvedTypeStyle,
  VideoThemeDocument,
} from "../../../../videoTheme/videoTheme.types";

/**
 * The built-in classic theme, resolved once for the tests that compare to it.
 */
export const CLASSIC = makeResolvedVideoThemeFromLibrary({
  library: BUILT_IN_VIDEO_THEMES,
  themeId: "classic",
});

/**
 * A stage role cloned from the classic heading, with `extra` fields replaced.
 */
export function makeRole(
  extra: Partial<ResolvedTypeStyle> = {},
): ResolvedTypeStyle {
  return { ...CLASSIC.semantic.text.stage.heading, ...extra };
}

type GraphicLabelStyle = {
  family: string;
  size: string;
  color: string;
  weight: string;
};

/**
 * A graphic label that reads `family` and the shared size, colour and weight.
 */
function _graphicLabelStyle(family: string): GraphicLabelStyle {
  return {
    family,
    size: "$fontSizes.md",
    color: "$color.text",
    weight: "$atomic.fontWeight.custom",
  };
}

/**
 * A measured theme document whose graphic label reads the primary family, and
 * whose `scoped` override reads the code family. Both use the custom weight.
 */
export function makeMeasuredDocument(weight = 600): VideoThemeDocument {
  return {
    schemaVersion: 1,
    id: "measured-test",
    label: "Measured test",
    extends: "classic",
    other: {
      video: {
        atomic: {
          fontFamily: { primary: "figtreeStudio", code: "jetbrainsMono" },
          fontWeight: { custom: weight },
        },
        semantic: {
          text: {
            graphic: {
              label: _graphicLabelStyle("$atomic.fontFamily.primary"),
            },
          },
        },
      },
    },
    overrides: {
      scoped: {
        other: {
          video: {
            semantic: {
              text: {
                graphic: {
                  label: _graphicLabelStyle("$atomic.fontFamily.code"),
                },
              },
            },
          },
        },
      },
    },
  };
}
