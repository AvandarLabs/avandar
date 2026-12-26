import assert from "node:assert/strict";
import test from "node:test";
import { getProducerTestShard } from "../../../../scripts/testing/getProducerTestShard";
import { getStockRequestTextFitReport } from "../../../showcase/textFit/getStockRequestTextFitReport";
import { BUILT_IN_VIDEO_THEMES } from "../../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { VideoThemeSnapshots } from "../../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { stockContracts } from "../../registry/stockContracts";
import {
  DEFAULT_TEXT_FIT_FRAMES,
  getRenderedTextFitReport,
} from "../getRenderedTextFitReport/getRenderedTextFitReport";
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
const shard = getProducerTestShard(process.env.AVA_PRODUCER_TEST_SHARD);
const presets = Object.entries(REJECTED_FIXTURES).filter((_, index) => {
  return shard.includes(index);
});
presets.forEach(([preset, rejected]) => {
  const contract = stockContracts[preset as StockPresetId];
  THEME_IDS.forEach((themeId) => {
    test(`${preset} under ${themeId} measures own text boxes`, () => {
      const theme = VideoThemeSnapshots.fromLibrary({ library, themeId });
      const scope = { snapshot: theme, overrideIds: [preset] };
      const source = VideoThemeSnapshots.toSource(scope);
      const defaultFixture = { id: "__default", input: contract.defaultInput };
      const inputs = [defaultFixture, ...contract.fixtures];
      inputs.forEach(({ id, input }) => {
        const request = { preset, input, schemaVersion: 1 } as StockRequest;
        const rendered = getRenderedTextFitReport({ request, theme });
        const published = getStockRequestTextFitReport({ request, theme });
        const expected = !isOwnBoxFixtureRejected(rejected, themeId, id);
        const diagnostic = `${id}: ${JSON.stringify(rendered.issues)}`;
        assert.equal(rendered.ok, expected, diagnostic);
        assert.equal(published.ok, expected, id);
        if (expected) {
          DEFAULT_TEXT_FIT_FRAMES.forEach((frame) => {
            assert.doesNotThrow(drawStock.bind(null, request, source, frame));
          });
        }
      });
    });
  });
});
