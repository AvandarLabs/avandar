/*
 * The editor picks capability guidance and one-click fixes from each issue's
 * reason code and token path. Rewording every resolver message leaves the
 * headline, the how-to-fix line and the offered fixes unchanged, for
 * capability issues and for broken weight values alike.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { prop } from "@avandar/utils";
import { makeVideoThemeLibraryFromDocuments } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { DraftThemeResolution } from "../DraftThemeResolution/DraftThemeResolution";
import {
  createProposedCapabilityFixesFromIssues,
  formatCapabilityDiagnostic,
} from "../FontFitStatus/capabilityIssues/capabilityIssueGuidance";
import {
  EMPTY_THEME_DRAFT,
  ThemeDrafts,
  type ThemeDraft,
} from "../ThemeDrafts/ThemeDrafts";
import type { VideoThemeIssue } from "../../videoTheme/videoTheme.types";

const LIBRARY = makeVideoThemeLibraryFromDocuments([]);
const THEME_SCOPE = { kind: "theme" } as const;
const UNMEASURED_FONT_HEADLINE = "This font cannot be used for motion graphics";
const WEIGHT_HEADLINE = "This font does not support the chosen weight";
const GENERIC_HEADLINE = "A font or theme setting cannot be used here";
const WEIGHT_FIX_IDS = [
  "capability-weight-regular",
  "capability-weight-semibold",
  "capability-weight-bold",
];

type GuidanceCase = Readonly<{
  name: string;
  themeId: string;
  draft: ThemeDraft;
  headline: string;
  fixIds: readonly string[];
}>;

type Guidance = Readonly<{
  diagnostics: ReadonlyArray<
    Readonly<{ headline: string; howToFix: string; why?: string }>
  >;
  fixes: ReadonlyArray<Readonly<{ id: string; title: string }>>;
}>;

function _setTokens(
  entries: ReadonlyArray<readonly [string, unknown]>,
): ThemeDraft {
  return entries.reduce<ThemeDraft>((draft, [tokenPath, value]) => {
    return ThemeDrafts.setTokenInDraft({
      draft,
      scope: THEME_SCOPE,
      tokenPath,
      value,
    });
  }, EMPTY_THEME_DRAFT);
}

function _makeLabelRole(weight: unknown): Readonly<Record<string, unknown>> {
  return {
    family: "$atomic.fontFamily.primary",
    size: "$fontSizes.xl",
    weight,
    color: "$color.text",
  };
}

const CASES: readonly GuidanceCase[] = [
  {
    name: "a stage-only font on graphic roles keeps its font guidance and font fixes",
    themeId: "avandar",
    draft: _setTokens([["atomic.fontFamily.arial", "figtree"]]),
    headline: UNMEASURED_FONT_HEADLINE,
    fixIds: [
      "capability-font-figtreeStudio",
      "capability-font-inter",
      "capability-font-arial",
    ],
  },
  {
    name: "an unsupported curated weight keeps its weight guidance and weight fixes",
    themeId: "figtree-studio",
    draft: _setTokens([
      ["atomic.fontWeight.unsupported", 900],
      ["text.graphic.label", _makeLabelRole("$atomic.fontWeight.unsupported")],
    ]),
    headline: WEIGHT_HEADLINE,
    fixIds: WEIGHT_FIX_IDS,
  },
  {
    name: "a weight that resolves to a font name keeps the weight guidance and weight fixes",
    themeId: "figtree-studio",
    draft: _setTokens([
      ["text.graphic.label", _makeLabelRole("$atomic.fontFamily.primary")],
    ]),
    headline: WEIGHT_HEADLINE,
    fixIds: WEIGHT_FIX_IDS,
  },
  {
    name: "a weight that points at no token keeps the weight guidance and weight fixes",
    themeId: "figtree-studio",
    draft: _setTokens([
      ["text.graphic.label", _makeLabelRole("$atomic.fontWeight.missing")],
    ]),
    headline: WEIGHT_HEADLINE,
    fixIds: WEIGHT_FIX_IDS,
  },
  {
    name: "a weight that references itself keeps the weight guidance and weight fixes",
    themeId: "figtree-studio",
    draft: _setTokens([
      ["text.graphic.label", _makeLabelRole("$text.graphic.label.weight")],
    ]),
    headline: WEIGHT_HEADLINE,
    fixIds: WEIGHT_FIX_IDS,
  },
  {
    name: "a non-numeric atomic weight keeps the generic guidance and no fixes",
    themeId: "figtree-studio",
    draft: _setTokens([["atomic.fontWeight.regular", "heavy"]]),
    headline: GENERIC_HEADLINE,
    fixIds: [],
  },
];

function _getGuidance(
  options: Readonly<{
    themeId: string;
    draft: ThemeDraft;
    issues: readonly VideoThemeIssue[];
  }>,
): Guidance {
  const { themeId, draft, issues } = options;
  return {
    diagnostics: issues.map((issue) => {
      const { headline, why, howToFix } = formatCapabilityDiagnostic(issue);
      // Only the unmeasured-font copy has a fixed `why`; the others show the
      // resolver's message as their detail line.
      return headline === UNMEASURED_FONT_HEADLINE
        ? { headline, why, howToFix }
        : { headline, howToFix };
    }),
    fixes: createProposedCapabilityFixesFromIssues({
      library: LIBRARY,
      themeId,
      draft,
      scope: THEME_SCOPE,
      issues,
    }).map((fix) => {
      return { id: fix.id, title: fix.title };
    }),
  };
}

function _rewordIssues(issues: readonly VideoThemeIssue[]): VideoThemeIssue[] {
  return issues.map((issue, index) => {
    return { ...issue, message: `Reworded resolver message ${index + 1}` };
  });
}

CASES.forEach((guidanceCase) => {
  test(`${guidanceCase.name} when every message is reworded`, () => {
    const { themeId, draft } = guidanceCase;
    const resolved = DraftThemeResolution.makeDraftThemeResultFromDraft({
      library: LIBRARY,
      themeId,
      draft,
      scope: THEME_SCOPE,
    });
    assert.equal(resolved.ok, false);
    if (resolved.ok) {
      return;
    }
    const original = _getGuidance({ themeId, draft, issues: resolved.issues });
    assert.deepEqual(
      new Set(original.diagnostics.map(prop("headline"))),
      new Set([guidanceCase.headline]),
    );
    assert.deepEqual(original.fixes.map(prop("id")), guidanceCase.fixIds);
    assert.deepEqual(
      _getGuidance({ themeId, draft, issues: _rewordIssues(resolved.issues) }),
      original,
    );
  });
});
