/**
 * Guards that a saved per-preset override that changes a font is still a new
 * preview request in the composition viewer and the stock preview, although
 * it leaves the root theme hash unchanged.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { ThemeExportState } from "../../continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState";
import { advanceCompositionRequestRevision } from "../../continuity/gallery/CompositionViewer/useCompositionTheme/advanceCompositionRequestRevision";
import { buildCompositionTriggerKey } from "../../continuity/gallery/CompositionViewer/useCompositionTheme/buildCompositionTriggerKey";
import {
  makeMixedStoryboardFilm,
  makeMixedStoryboardPlan,
} from "../../showcase/textFit/__tests__/filmTextFit.fixtures";
import { getFilmTextFitReport } from "../../showcase/textFit/getFilmTextFitReport";
import { makeVideoThemeLibraryFromDocuments } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import {
  type VideoThemeSnapshot,
  VideoThemeSnapshots,
} from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type { VideoThemeDocument } from "../../videoTheme/videoTheme.types";

type GraphicRole = {
  family: string;
  size: number | string;
  weight: string;
  color: string;
};
type GraphicOverride = Readonly<Record<string, GraphicRole>>;

const THEME_ID = "nested-font-override";
const FONT_WEIGHTS = { regular: 400, medium: 500, semibold: 600, bold: 700 };

function _makeRole(
  weight: keyof typeof FONT_WEIGHTS,
  size: number | string,
): GraphicRole {
  return {
    family: "$atomic.fontFamily.primary",
    size,
    weight: `$atomic.fontWeight.${weight}`,
    color: "$color.text",
  };
}

const BOLD_CHOICE: GraphicOverride = {
  choice: _makeRole("bold", "$fontSizes.lg"),
};
const OVERFLOWING_CHOICE: GraphicOverride = {
  choice: _makeRole("medium", 28),
  data: _makeRole("regular", 28),
};

function _makeDocument(override?: GraphicOverride): VideoThemeDocument {
  const overrides = override
    ? {
        overrides: {
          "decision-fork": {
            other: { video: { semantic: { text: { graphic: override } } } },
          },
        },
      }
    : {};
  return {
    schemaVersion: 1,
    id: THEME_ID,
    label: "Nested Font Override",
    extends: "classic",
    other: {
      video: {
        atomic: {
          fontFamily: { primary: "figtreeStudio" },
          fontWeight: FONT_WEIGHTS,
        },
      },
    },
    ...overrides,
  };
}

function _makeSnapshot(override?: GraphicOverride): VideoThemeSnapshot {
  return VideoThemeSnapshots.fromLibrary({
    library: makeVideoThemeLibraryFromDocuments([_makeDocument(override)]),
    themeId: THEME_ID,
  });
}

function _getRootHash(
  options: Readonly<{ snapshot: VideoThemeSnapshot; id: string }>,
): string {
  return VideoThemeSnapshots.toResolvedTheme({
    snapshot: options.snapshot,
    overrideIds: [options.id],
  }).hash;
}

test("a nested preset font override keeps the root hash but makes a new composition request", () => {
  const { id } = makeMixedStoryboardPlan();
  const base = _makeSnapshot();
  const overridden = _makeSnapshot(BOLD_CHOICE);
  const hash = _getRootHash({ snapshot: base, id });
  assert.equal(_getRootHash({ snapshot: overridden, id }), hash);
  const first = {
    triggerKey: buildCompositionTriggerKey({
      id,
      snapshot: base,
      appearanceKey: "",
      attempt: 0,
    }),
    revision: 1,
  };
  const second = advanceCompositionRequestRevision({
    current: first,
    triggerKey: buildCompositionTriggerKey({
      id,
      snapshot: overridden,
      appearanceKey: "",
      attempt: 0,
    }),
  });
  assert.equal(second.revision, 2);
  const staleKey = `${id}:r${first.revision}:${hash}:0`;
  const currentKey = `${id}:r${second.revision}:${hash}:0`;
  const stateFor = (requestKey: string) => {
    return ThemeExportState.getThemeExportState({
      isScene: false,
      hasDraftIssues: false,
      expectedHash: hash,
      expectedRequestKey: currentKey,
      requireStrictReadiness: true,
      acknowledgement: {
        hash,
        issues: [],
        requestKey,
        filmFontSignature: "nested-override",
        fitOk: true,
        fontsReady: true,
      },
      isTimedOut: false,
    });
  };
  assert.deepEqual(stateFor(staleKey), { kind: "pending" });
  assert.deepEqual(stateFor(currentKey), { kind: "ready" });
});

test("the player's fit check refuses a nested preset font override that overflows its slot", () => {
  const plan = makeMixedStoryboardPlan();
  const fitting = getFilmTextFitReport({
    film: makeMixedStoryboardFilm({ plan, theme: _makeSnapshot() }),
  });
  const overflowing = getFilmTextFitReport({
    film: makeMixedStoryboardFilm({
      plan,
      theme: _makeSnapshot(OVERFLOWING_CHOICE),
    }),
  });
  assert.equal(fitting.ok, true);
  assert.equal(overflowing.ok, false);
  assert.ok(
    overflowing.issues.some((issue) => {
      return (
        issue.scopePath === "shot:0:shot-fork:stock:decision-fork" &&
        issue.tokenPath === "text.graphic.choice"
      );
    }),
  );
});
