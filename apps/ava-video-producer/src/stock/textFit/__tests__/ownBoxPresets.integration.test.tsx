import assert from "node:assert/strict";
import test from "node:test";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../registry/stockContracts";
import { DEFAULT_TEXT_FIT_FRAMES } from "../getRenderedTextFitReport/getRenderedTextFitReport";
import { REJECTED_FIXTURES } from "./ownBoxStockTextFit.constants";
import {
  drawStock,
  isOwnBoxFixtureRejected,
} from "./ownBoxStockTextFitTestHelpers";
import type {
  StockPresetId,
  StockRequest,
} from "../../contracts/StockContract.types";

const THEME_IDS = ["classic", "figtree-studio", "inter-studio"] as const;
const library = BUILT_IN_VIDEO_THEMES;
/** Stands for a preset's default input among its fixtures. */
const DEFAULT_ID = "__default";

test("every preset is measured, and no theme may refuse its default input", () => {
  assert.deepEqual(
    Object.keys(REJECTED_FIXTURES).sort(),
    Object.keys(stockContracts).sort(),
  );
  const rejected = Object.values(REJECTED_FIXTURES).flat();
  assert.deepEqual(
    rejected.filter((id) => {
      return id.endsWith(DEFAULT_ID);
    }),
    [],
  );
});

Object.entries(REJECTED_FIXTURES).forEach(([preset, rejected]) => {
  const contract = stockContracts[preset as StockPresetId];
  THEME_IDS.forEach((themeId) => {
    test(`${preset} under ${themeId} measures own text boxes`, () => {
      const theme = VideoThemeSnapshots.fromLibrary({ library, themeId });
      const scope = { snapshot: theme, overrideIds: [preset] };
      const source = VideoThemeSnapshots.toSource(scope);
      const defaultFixture = { id: DEFAULT_ID, input: contract.defaultInput };
      const inputs = [defaultFixture, ...contract.fixtures];
      inputs.forEach(({ id, input }) => {
        const request = { preset, input, schemaVersion: 1 } as StockRequest;
        // The published report draws every sampled frame and collects its text.
        const report = getStockRequestTextFitReport({
          request,
          theme,
          overrideIds: [preset],
        });
        const expected = !isOwnBoxFixtureRejected(rejected, themeId, id);
        const diagnostic = `${id}: ${JSON.stringify(report.issues)}`;
        assert.equal(report.ok, expected, diagnostic);
        if (expected) {
          DEFAULT_TEXT_FIT_FRAMES.forEach((frame) => {
            assert.doesNotThrow(drawStock.bind(null, request, source, frame));
          });
        }
      });
    });
  });
});
