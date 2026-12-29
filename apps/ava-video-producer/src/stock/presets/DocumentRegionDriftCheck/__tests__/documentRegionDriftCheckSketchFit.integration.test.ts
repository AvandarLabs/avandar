import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { drawStock } from "../../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { DEFAULT_INPUT } from "../DocumentRegionDriftCheck.fixtures";

const REQUEST = {
  preset: "document-region-drift-check",
  schemaVersion: 1,
  input: DEFAULT_INPUT,
} as const;
const SETTLED_FRAME = 150;
const ROUGH_PAGE_PATCH = {
  other: {
    video: {
      semantic: {
        sketch: {
          box: { roughness: 3, bowing: 10, randomness: 10, seed: 15 },
        },
      },
    },
  },
};

function _getRoughPageTheme(themeId: "figtree-studio" | "classic") {
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [ROUGH_PAGE_PATCH],
  });
}

const FIGTREE_ROUGH = _getRoughPageTheme("figtree-studio");
const OVERRIDE_IDS = [REQUEST.preset];

test("all-frame preflight rejects the curated caption in a sketched saved page", () => {
  const report = getStockRequestTextFitReport({
    request: REQUEST,
    theme: FIGTREE_ROUGH,
    overrideIds: OVERRIDE_IDS,
    frameCoverage: "all",
  });
  assert.equal(report.frameCoverage, "all");
  assert.equal(report.ok, false);
  assert.equal(report.issues.length, 1);
  assert.partialDeepStrictEqual(report.issues, [
    {
      slotId: "saved.page",
      fieldPath: ["input", "saved", "page"],
      reason: "unsupported-geometry",
    },
  ]);
});

test("drawing refuses the curated caption in a sketched saved page", () => {
  const source = VideoThemeSnapshots.toSource({
    snapshot: FIGTREE_ROUGH,
    overrideIds: OVERRIDE_IDS,
  });
  assert.throws(() => {
    drawStock(REQUEST, source, SETTLED_FRAME);
  }, /\/saved\.page: unsupported-geometry/u);
});

test("Classic admits and draws the caption in a sketched saved page", () => {
  const theme = _getRoughPageTheme("classic");
  const report = getStockRequestTextFitReport({
    request: REQUEST,
    theme,
    overrideIds: OVERRIDE_IDS,
    frameCoverage: "all",
  });
  assert.equal(report.ok, true, JSON.stringify(report.issues));
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: OVERRIDE_IDS,
  });
  const markup = drawStock(REQUEST, source, SETTLED_FRAME);
  assert.match(
    markup,
    /<g[^>]*data-page-outline="saved"[^>]*data-rough-box="3"/u,
  );
  assert.match(markup, /aria-label="Page: 2" x="52" y="360"/u);
});
