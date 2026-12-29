import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { drawStock } from "../../textFit/__tests__/ownBoxStockTextFitTestHelpers";
import { getRenderedTextFitReport } from "../../textFit/getRenderedTextFitReport/getRenderedTextFitReport";
import { DEFAULT_INPUT } from "./ProportionalSymbolArea.fixtures";
import { propEq } from "@avandar/utils";

const REQUEST = {
  preset: "proportional-symbol-area",
  schemaVersion: 1,
  input: DEFAULT_INPUT,
} as const;

const ROUGH_PATCH = {
  other: {
    video: {
      semantic: {
        sketch: { shape: { roughness: 2, bowing: 2, seed: 1, randomness: 1 } },
      },
    },
  },
};

function _getTheme(themeId: string) {
  return VideoThemeSnapshots.fromLibrary({
    library: BUILT_IN_VIDEO_THEMES,
    themeId,
    patches: [ROUGH_PATCH],
  });
}

test("Proportional Symbol Area refuses curated text inside its rough circle", () => {
  const theme = _getTheme("figtree-studio");
  const outerSource = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  const published = getStockRequestTextFitReport({ request: REQUEST, theme });
  assert.equal(published.ok, false);
  assert.ok(
    published.issues.some((issue) => {
      return (
        issue.slotId === "sites.0.number" &&
        issue.reason === "unsupported-geometry" &&
        issue.field === "input.sites.0"
      );
    }),
    JSON.stringify(published.issues),
  );
  const exact = getRenderedTextFitReport({
    request: REQUEST,
    outerSource,
    frames: [150],
  });
  const issue = exact.issues.find(propEq("slotId", "sites.0.number"));
  assert.equal(issue?.field, "sketch.shape");
  assert.deepEqual(issue.fieldPath, ["sites", 0]);
  assert.throws(
    drawStock.bind(null, REQUEST, outerSource, 150),
    /sites\.0\.number: unsupported-geometry \(field sites\.0\)/u,
  );
});

test("Proportional Symbol Area still admits and draws rough circles in Classic", () => {
  const theme = _getTheme("classic");
  assert.equal(
    getStockRequestTextFitReport({ request: REQUEST, theme }).ok,
    true,
  );
  const source = VideoThemeSnapshots.toSource({
    snapshot: theme,
    overrideIds: [],
  });
  assert.match(drawStock(REQUEST, source, 150), /data-rough-shape="2"/u);
});
