import assert from "node:assert/strict";
import test from "node:test";
import { getValueAtPath } from "../../../videoTheme/getValueAtPath";
import { DRAFT_THEME_ID } from "../../../videoTheme/makeDraftThemeTargetFromLibrary/makeDraftThemeTargetFromLibrary";
import { makeResolvedVideoThemeFromLibrary } from "../../../videoTheme/makeResolvedVideoThemeFromLibrary/makeResolvedVideoThemeFromLibrary";
import {
  BUILT_IN_VIDEO_THEMES,
  makeVideoThemeLibraryFromDocuments,
} from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSchemas } from "../../../videoTheme/VideoThemeSchemas/VideoThemeSchemas";
import { DraftThemeResolution } from "../../DraftThemeResolution/DraftThemeResolution";
import { setCompositeFieldOnRolesInDraft } from "../../FontFitStatus/proposedFitFixes/proposedFitFixDraftHelpers";
import {
  EMPTY_THEME_DRAFT,
  type ThemeDraft,
  ThemeDrafts,
} from "../ThemeDrafts";
import { THEME, ITEM, HEADING, STUDIO, LIBRARY } from "./themeDraftFixtures";
import type {
  ResolvedTypeStyle,
  VideoThemeDocument,
  VideoThemeLibrary,
} from "../../../videoTheme/videoTheme.types";

test("saving replaces a composite token instead of merging its fields", () => {
  const base: VideoThemeDocument = {
    ...STUDIO,
    other: {
      video: {
        semantic: {
          text: {
            stage: {
              heading: {
                ...HEADING,
                letterSpacing: "$atomic.letterSpacing.tight",
              },
            },
          },
        },
      },
    },
  };
  const saved = ThemeDrafts.toSavedDocument({
    document: base,
    draft: ThemeDrafts.setTokenInDraft({
      draft: EMPTY_THEME_DRAFT,
      scope: THEME,
      tokenPath: "text.stage.heading",
      value: HEADING,
    }),
  });
  assert.deepEqual(
    getValueAtPath({
      source: saved,
      path: ["other", "video", "semantic", "text", "stage", "heading"],
    }),
    HEADING,
  );
});
test("a save merges item edits into the stored overrides without changing the stored theme", () => {
  const stored = JSON.stringify(STUDIO);
  const draft = ThemeDrafts.setTokenInDraft({
    draft: ThemeDrafts.setTokenInDraft({
      draft: EMPTY_THEME_DRAFT,
      scope: ITEM,
      tokenPath: "color.accent",
      value: "#111111",
    }),
    scope: { kind: "item", itemId: "bar-chart" },
    tokenPath: "color.accent",
    value: "#222222",
  });
  const saved = ThemeDrafts.toSavedDocument({
    document: STUDIO,
    draft,
  });
  assert.deepEqual(Object.keys(saved.overrides ?? {}).sort(), [
    "bar-chart",
    "network-graph",
  ]);
  assert.equal(JSON.stringify(STUDIO), stored);
});
test("a new theme made from a built-in extends it and holds only the draft", () => {
  const draft = ThemeDrafts.setTokenInDraft({
    draft: EMPTY_THEME_DRAFT,
    scope: THEME,
    tokenPath: "atomic.swatch.mint",
    value: "#123456",
  });
  assert.deepEqual(
    ThemeDrafts.makeNewDocumentFromBase({
      base: LIBRARY.get("classic")!,
      draft,
      id: "minty",
      label: "Minty",
    }),
    {
      schemaVersion: 1,
      id: "minty",
      label: "Minty",
      extends: "classic",
      other: { video: { atomic: { swatch: { mint: "#123456" } } } },
    },
  );
});
test("theme ids made from labels are unique slugs", () => {
  assert.equal(
    ThemeDrafts.makeThemeIdFromLabel({
      label: "Warm Studio!",
      takenIds: ["warm-studio"],
    }),
    "warm-studio-2",
  );
});
test("a label never becomes the reserved draft theme id", () => {
  assert.equal(
    ThemeDrafts.makeThemeIdFromLabel({
      label: "Unsaved draft",
      takenIds: [],
    }),
    `${DRAFT_THEME_ID}-2`,
  );
});

const BODY_PATH = ["other", "video", "semantic", "text", "graphic", "body"];
/** A custom theme whose body text role states only its line height. */
const ONE_FIELD_BODY_THEME: VideoThemeDocument = {
  schemaVersion: 1,
  id: "loose",
  label: "Loose",
  extends: "classic",
  other: {
    video: {
      semantic: {
        text: { graphic: { body: { lineHeight: "$lineHeights.lg" } } },
      },
    },
  },
};
type DraftSource = Readonly<{ library: VideoThemeLibrary; themeId: string }>;

// Edits the body role's size the way the editor's field controls and one-click
// fixes do: onto the role the unedited draft resolves.
function _makeBodySizeDraft(options: DraftSource): ThemeDraft {
  const unedited = DraftThemeResolution.makeDraftThemeResultFromDraft({
    ...options,
    draft: EMPTY_THEME_DRAFT,
    scope: THEME,
  });
  const draft = setCompositeFieldOnRolesInDraft({
    draft: EMPTY_THEME_DRAFT,
    scope: THEME,
    merged: unedited.merged,
    rolePaths: ["text.graphic.body"],
    fieldName: "size",
    getFieldValue: () => {
      return "$fontSizes.4xl";
    },
  });
  assert.ok(draft);
  return draft;
}
function _getPreviewedBody(
  options: DraftSource & Readonly<{ draft: ThemeDraft }>,
): ResolvedTypeStyle {
  const preview = DraftThemeResolution.makeDraftThemeResultFromDraft({
    ...options,
    scope: THEME,
  });
  assert.ok(preview.ok);
  return preview.theme.semantic.text.graphic.body;
}
function _getSavedBody(document: VideoThemeDocument): ResolvedTypeStyle {
  const parsed = VideoThemeSchemas.parseVideoThemeDocument(document);
  return makeResolvedVideoThemeFromLibrary({
    library: makeVideoThemeLibraryFromDocuments([parsed]),
    themeId: parsed.id,
  }).semantic.text.graphic.body;
}
test("saving a custom theme keeps a one-field text role the draft does not touch", () => {
  const saved = ThemeDrafts.toSavedDocument({
    document: ONE_FIELD_BODY_THEME,
    draft: ThemeDrafts.setTokenInDraft({
      draft: EMPTY_THEME_DRAFT,
      scope: THEME,
      tokenPath: "color.accent",
      value: "$atomic.swatch.orange",
    }),
  });
  assert.deepEqual(
    getValueAtPath({
      source: VideoThemeSchemas.parseVideoThemeDocument(saved),
      path: BODY_PATH,
    }),
    { lineHeight: "$lineHeights.lg" },
  );
});
test("a one-field edit to a sparse text role saves the whole role the preview resolved", () => {
  const source = {
    library: makeVideoThemeLibraryFromDocuments([ONE_FIELD_BODY_THEME]),
    themeId: "loose",
  };
  const draft = _makeBodySizeDraft(source);
  const saved = ThemeDrafts.toSavedDocument({
    document: ONE_FIELD_BODY_THEME,
    draft,
  });
  // The merged role: classic's body references and the theme's line height,
  // with the edited size.
  assert.deepEqual(getValueAtPath({ source: saved, path: BODY_PATH }), {
    family: "$atomic.fontFamily.arial",
    size: "$fontSizes.4xl",
    weight: "$atomic.fontWeight.regular",
    color: "$color.text",
    lineHeight: "$lineHeights.lg",
  });
  assert.deepEqual(
    _getSavedBody(saved),
    _getPreviewedBody({ ...source, draft }),
  );
});
test("Save as new theme from inter-studio after a one-field text role edit writes a theme that parses and resolves to the previewed role", () => {
  const source = { library: BUILT_IN_VIDEO_THEMES, themeId: "inter-studio" };
  const draft = _makeBodySizeDraft(source);
  const created = ThemeDrafts.makeNewDocumentFromBase({
    base: BUILT_IN_VIDEO_THEMES.get("inter-studio")!,
    draft,
    id: "inter-larger",
    label: "Inter larger",
  });
  assert.deepEqual(
    _getSavedBody(created),
    _getPreviewedBody({ ...source, draft }),
  );
});
