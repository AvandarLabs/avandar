/**
 * Curated test theme snapshots for themed text-fit integration tests.
 */
import { makeVideoThemeLibraryFromDocuments } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  VideoThemeSnapshots,
  type VideoThemeSnapshot,
} from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { VideoThemeDocument } from "../../../videoTheme/videoTheme.types";

const TEST_FONT_WEIGHTS = {
  regular: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
};

function _makePrimaryRole(
  options: Readonly<{
    weight: "regular" | "medium" | "semibold";
    size: number;
  }>,
): { family: string; weight: string; size: number } {
  return {
    family: "$atomic.fontFamily.primary",
    weight: `$atomic.fontWeight.${options.weight}`,
    size: options.size,
  };
}

function _toSnapshot(document: VideoThemeDocument): VideoThemeSnapshot {
  return VideoThemeSnapshots.fromLibrary({
    library: makeVideoThemeLibraryFromDocuments([document]),
    themeId: document.id,
  });
}

/** Builds a curated test theme with configurable choice and data sizes. */
export function makeChoiceTestTheme(size: number): VideoThemeSnapshot {
  return _toSnapshot({
    schemaVersion: 1,
    id: `studio-choice-${size}`,
    label: `Studio Choice ${size}`,
    extends: "classic",
    other: {
      video: {
        atomic: {
          fontFamily: { primary: "figtreeStudio", code: "inter" },
          fontWeight: TEST_FONT_WEIGHTS,
        },
        semantic: {
          text: {
            graphic: {
              question: _makePrimaryRole({ weight: "semibold", size: 16 }),
              choice: _makePrimaryRole({ weight: "medium", size }),
              secondary: _makePrimaryRole({ weight: "regular", size: 12 }),
              data: _makePrimaryRole({ weight: "regular", size }),
            },
            stage: {
              caption: _makePrimaryRole({ weight: "medium", size: 36 }),
              sceneBody: _makePrimaryRole({ weight: "regular", size: 22 }),
              cardTitle: _makePrimaryRole({ weight: "semibold", size: 28 }),
              figure: _makePrimaryRole({ weight: "semibold", size: 132 }),
            },
          },
        },
      },
    },
  });
}

/** Builds a curated theme with a compact 28px Figtree caption face. */
export function makeCompactCaptionTestTheme(): VideoThemeSnapshot {
  return _toSnapshot({
    schemaVersion: 1,
    id: "compact-caption-test",
    label: "Compact Caption Test",
    extends: "classic",
    other: {
      video: {
        atomic: {
          fontFamily: { primary: "figtreeStudio", code: "inter" },
          fontWeight: TEST_FONT_WEIGHTS,
        },
        semantic: {
          text: {
            stage: {
              caption: _makePrimaryRole({ weight: "medium", size: 28 }),
            },
          },
        },
      },
    },
  });
}

/** Builds a theme whose `custom-scope-id` override switches choice font. */
export function makeOverrideScopeTestTheme(): VideoThemeSnapshot {
  return _toSnapshot({
    schemaVersion: 1,
    id: "override-scope-test",
    label: "Override Scope Test",
    extends: "classic",
    other: {
      video: {
        atomic: {
          fontFamily: { primary: "figtreeStudio", code: "inter" },
          fontWeight: TEST_FONT_WEIGHTS,
        },
        semantic: {
          text: {
            graphic: {
              choice: _makePrimaryRole({ weight: "medium", size: 11 }),
            },
          },
        },
        overrides: {
          "custom-scope-id": {
            semantic: {
              text: {
                graphic: {
                  choice: {
                    family: "$atomic.fontFamily.code",
                    weight: "$atomic.fontWeight.bold",
                    size: 11,
                  },
                },
              },
            },
          },
        },
      },
    },
  });
}

/** Builds a registration theme whose outer semantic accent is transparent. */
export function makeTransparentAccentTestTheme(): VideoThemeSnapshot {
  return _toSnapshot({
    schemaVersion: 1,
    id: "transparent-accent",
    label: "Transparent Accent",
    extends: "classic",
    other: {
      video: {
        atomic: {
          fontFamily: { primary: "figtreeStudio", code: "inter" },
          fontWeight: TEST_FONT_WEIGHTS,
          swatch: { accent: "#ff550000" },
        },
        semantic: {
          color: {
            accent: "#ff550000",
            line: "#00000000",
            positive: "#00000000",
            inactive: "#00000000",
          },
          text: {
            graphic: {
              data: _makePrimaryRole({ weight: "regular", size: 12 }),
            },
          },
        },
      },
    },
  });
}
