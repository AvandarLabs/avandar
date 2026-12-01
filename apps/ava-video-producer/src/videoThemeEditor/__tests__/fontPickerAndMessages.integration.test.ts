/**
 * Integration tests covering font picker admission/labeling, primary and code
 * atomic font row scope summaries, role capability validation, extended
 * FilmThemeMessages schemas, and strict ThemeExportState readiness checks.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { prop, propEq } from "@avandar/utils";
import { ThemeExportState } from "../../continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState";
import { FilmThemeMessages } from "../../showcase/FilmThemeMessages/FilmThemeMessages";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import {
  BUILT_IN_VIDEO_THEMES,
  makeVideoThemeLibraryFromDocuments,
} from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { getFontPickerOptionsFromRegistry } from "../controls/getFontPickerOptionsFromRegistry";
import { DraftThemeResolution } from "../DraftThemeResolution/DraftThemeResolution";
import { EMPTY_THEME_DRAFT, ThemeDrafts } from "../ThemeDrafts/ThemeDrafts";
import { getFontFamilyScopeFromRows } from "../TokenRow/getFontFamilyScopeFromRows";
import { TokenRows } from "../TokenRows/TokenRows";
import type { VideoThemeDocument } from "../../videoTheme/videoTheme.types";

const STUDIO_TEST_THEME: VideoThemeDocument = {
  schemaVersion: 1,
  id: "studio-test",
  label: "Studio Test",
  extends: "classic",
  other: {
    video: {
      atomic: {
        fontFamily: {
          primary: "figtreeStudio",
          code: "jetbrainsMono",
        },
      },
      semantic: {
        text: {
          graphic: {
            label: { family: "$atomic.fontFamily.primary" },
            code: { family: "$atomic.fontFamily.code" },
          },
          stage: {
            heading: { family: "$atomic.fontFamily.primary" },
          },
        },
      },
    },
  },
};

const STUDIO_LIBRARY = makeVideoThemeLibraryFromDocuments([STUDIO_TEST_THEME]);

test("font picker admits curated studio faces by default", () => {
  const options = getFontPickerOptionsFromRegistry({ kind: "fontFamily" });
  assert.deepEqual(options.map(prop("fontId")), [
    "figtree",
    "arial",
    "courier",
    "systemMono",
    "figtreeStudio",
    "inter",
    "jetbrainsMono",
  ]);
  const figtree = options.find(propEq("fontId", "figtree"));
  assert.match(figtree?.label ?? "", /Classic.*stage only/i);
});

test("font picker filters unadmitted faces when explicitly gated", () => {
  const classicOnly = getFontPickerOptionsFromRegistry({
    kind: "fontFamily",
    admittedFontIds: ["figtree", "arial", "courier", "systemMono"],
  });
  assert.deepEqual(classicOnly.map(prop("fontId")), [
    "figtree",
    "arial",
    "courier",
    "systemMono",
  ]);
});

test("font picker labels measured Figtree Studio distinctly with exact weights and tabular support", () => {
  const options = getFontPickerOptionsFromRegistry({
    kind: "fontFamily",
    themeFontIds: ["figtreeStudio", "inter", "jetbrainsMono"],
  });
  const classicFigtree = options.find(propEq("fontId", "figtree"));
  const studioFigtree = options.find(propEq("fontId", "figtreeStudio"));
  assert.ok(classicFigtree && studioFigtree);
  assert.notEqual(classicFigtree.label, studioFigtree.label);
  assert.match(studioFigtree.label, /Figtree Studio/);
  assert.match(studioFigtree.label, /400\/500\/600\/700/);
  assert.match(studioFigtree.label, /tabular/i);
});

test("primary and code atomic font rows surface in Essentials with accurate scope summaries", () => {
  const resolved = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library: STUDIO_LIBRARY,
    themeId: "studio-test",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
  });
  assert.equal(resolved.ok, true);
  if (!resolved.ok) {
    return;
  }
  const rows = TokenRows.listTokenRows({
    library: STUDIO_LIBRARY,
    themeId: "studio-test",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    merged: resolved.merged,
    theme: resolved.theme,
  });
  const essentialPaths = TokenRows.getEssentialRows(rows).map(prop("path"));
  assert.ok(essentialPaths.includes("atomic.fontFamily.primary"));
  assert.ok(essentialPaths.includes("atomic.fontFamily.code"));
  const primaryScope = getFontFamilyScopeFromRows({
    rows,
    tokenPath: "atomic.fontFamily.primary",
    scopeLabel: "Whole theme",
  });
  assert.match(primaryScope, /1 graphic role and 1 stage role/);
  assert.match(primaryScope, /roles pointing elsewhere stay unchanged/);
});

test("avandar surfaces graphic font family tokens in Essentials before stage fonts so motion font edits update graphic roles", () => {
  const resolved = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "avandar",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
  });
  assert.equal(resolved.ok, true);
  if (!resolved.ok) {
    return;
  }
  const rows = TokenRows.listTokenRows({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "avandar",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    merged: resolved.merged,
    theme: resolved.theme,
  });
  const essentialFontPaths = TokenRows.getEssentialRows(rows)
    .map(prop("path"))
    .filter((path) => {
      return path.startsWith("atomic.fontFamily.");
    });
  assert.deepEqual(essentialFontPaths, [
    "atomic.fontFamily.arial",
    "atomic.fontFamily.courier",
    "atomic.fontFamily.figtree",
    "atomic.fontFamily.systemMono",
  ]);
  const updatedDraft = ThemeDrafts.setTokenInDraft({
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    tokenPath: "atomic.fontFamily.arial",
    value: "inter",
  });
  const updatedSnapshot = ThemeDrafts.toSnapshot({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "avandar",
    draft: updatedDraft,
    itemId: "network-graph",
  });
  const fitReport = getStockRequestTextFitReport({
    request: { preset: "network-graph", schemaVersion: 1 },
    theme: updatedSnapshot,
    revision: "avandar-inter",
    item: "network-graph",
    overrideIds: ["stock-network-graph"],
  });
  assert.equal(fitReport.ok, true);
});

test("studio themes hide unlinked legacy font tokens from Essentials", () => {
  const resolved = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
  });
  assert.equal(resolved.ok, true);
  if (!resolved.ok) {
    return;
  }
  const rows = TokenRows.listTokenRows({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "figtree-studio",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    merged: resolved.merged,
    theme: resolved.theme,
  });
  const essentialFontPaths = TokenRows.getEssentialRows(rows)
    .map(prop("path"))
    .filter((path) => {
      return path.startsWith("atomic.fontFamily.");
    });
  assert.deepEqual(essentialFontPaths, [
    "atomic.fontFamily.primary",
    "atomic.fontFamily.code",
  ]);
});

test("DraftThemeResolution flags unsupported curated font weight as a role capability issue", () => {
  const withCustomWeight = ThemeDrafts.setTokenInDraft({
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    tokenPath: "atomic.fontWeight.unsupported",
    value: 900,
  });
  const invalidDraft = ThemeDrafts.setTokenInDraft({
    draft: withCustomWeight,
    scope: { kind: "theme" },
    tokenPath: "text.graphic.label",
    value: {
      family: "$atomic.fontFamily.primary",
      size: "$fontSizes.xl",
      weight: "$atomic.fontWeight.unsupported",
      color: "$color.text",
    },
  });
  const result = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library: STUDIO_LIBRARY,
    themeId: "studio-test",
    draft: invalidDraft,
    scope: { kind: "theme" },
  });
  assert.equal(result.ok, false);
  assert.ok(
    !result.ok && result.issues.some(propEq("path", "text.graphic.label")),
  );
  assert.equal(
    DraftThemeResolution.isThemeDraftValid({
      library: STUDIO_LIBRARY,
      themeId: "studio-test",
      draft: invalidDraft,
    }),
    false,
  );
});

test("graphic font pickers exclude stage-only legacy fonts unless currently selected", () => {
  const graphicOptions = getFontPickerOptionsFromRegistry({
    kind: "fontFamily",
    requireGraphicMeasured: true,
  });
  assert.deepEqual(graphicOptions.map(prop("fontId")), [
    "arial",
    "courier",
    "figtreeStudio",
    "inter",
    "jetbrainsMono",
  ]);
  const withInvalidCurrent = getFontPickerOptionsFromRegistry({
    kind: "fontFamily",
    requireGraphicMeasured: true,
    currentValue: "figtree",
  });
  assert.ok(withInvalidCurrent.some(propEq("fontId", "figtree")));
});

test("single-motion Essentials hide stage-only fonts and flag unused graphic font pickers", () => {
  const resolved = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "avandar",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
  });
  assert.equal(resolved.ok, true);
  if (!resolved.ok) {
    return;
  }
  const rows = TokenRows.listTokenRows({
    library: BUILT_IN_VIDEO_THEMES,
    themeId: "avandar",
    draft: EMPTY_THEME_DRAFT,
    scope: { kind: "theme" },
    merged: resolved.merged,
    theme: resolved.theme,
  });
  const motionEssentialFonts = TokenRows.getEssentialRows(rows, {
    surface: "graphic",
  })
    .map(prop("path"))
    .filter((path) => {
      return path.startsWith("atomic.fontFamily.");
    });
  assert.deepEqual(motionEssentialFonts, [
    "atomic.fontFamily.arial",
    "atomic.fontFamily.courier",
  ]);
  const unusedCourierNote = getFontFamilyScopeFromRows({
    rows,
    tokenPath: "atomic.fontFamily.courier",
    scopeLabel: "Whole theme",
    usedTokens: ["text.graphic.label", "text.graphic.eyebrow"],
    itemName: "this motion",
  });
  assert.match(unusedCourierNote, /Not used by this motion/i);
});

test("FilmThemeMessages.parseVideoThemeSnapshot preserves optional expectedTypographySignature", () => {
  const parsed = FilmThemeMessages.parseVideoThemeSnapshot({
    themeId: "classic",
    documents: [],
    patches: [],
    expectedTypographySignature: "sig-123",
  });
  assert.equal(parsed.expectedTypographySignature, "sig-123");
});

test("FilmThemeMessages.isFilmThemeAcknowledgement accepts matching ready acknowledgements and rejects mismatched ids", () => {
  const ready = FilmThemeMessages.makeReadyAcknowledgementFromTheme({
    id: "shared-object-handoff",
    hash: "hash-1",
    filmFontSignature: "font-sig-1",
    requestKey: "req-1",
  });
  assert.equal(
    FilmThemeMessages.isFilmThemeAcknowledgement({
      data: ready,
      id: "shared-object-handoff",
    }),
    true,
  );
  assert.equal(
    FilmThemeMessages.isFilmThemeAcknowledgement({
      data: ready,
      id: "other-film",
    }),
    false,
  );
});

test("ThemeExportState strict readiness requires requestKey, hash, font signature, fitOk, and fontsReady", () => {
  const base = {
    isScene: false,
    hasDraftIssues: false,
    expectedHash: "hash-1",
    expectedRequestKey: "req-1",
    expectedFilmFontSignature: "sig-1",
    requireStrictReadiness: true,
    isTimedOut: false,
  };
  const validAcknowledgement = {
    hash: "hash-1",
    issues: [],
    requestKey: "req-1",
    filmFontSignature: "sig-1",
    fitOk: true,
    fontsReady: true,
  };
  const pendingVariants = [
    { ...validAcknowledgement, requestKey: "req-stale" },
    { ...validAcknowledgement, hash: "hash-stale" },
    { ...validAcknowledgement, filmFontSignature: "sig-stale" },
    { ...validAcknowledgement, fontsReady: false },
  ];
  pendingVariants.forEach((acknowledgement) => {
    assert.deepEqual(
      ThemeExportState.getThemeExportState({ ...base, acknowledgement }),
      { kind: "pending" },
    );
  });
  assert.deepEqual(
    ThemeExportState.getThemeExportState({
      ...base,
      acknowledgement: { ...validAcknowledgement, fitOk: false },
    }),
    { kind: "refused", reason: "text-fit-failed" },
  );
  assert.deepEqual(
    ThemeExportState.getThemeExportState({
      ...base,
      acknowledgement: validAcknowledgement,
    }),
    { kind: "ready" },
  );
});
