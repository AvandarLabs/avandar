import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { stockContracts } from "../../stock/registry/stockContracts";
import { ThemeDrafts, type ThemeDraft } from "../ThemeDrafts/ThemeDrafts";
import type { StockRequest } from "../../stock/contracts/StockContract.types";
import type { VideoThemeLibrary } from "../../videoTheme/videoTheme.types";
import type { CatalogFitFixture } from "./catalogFitReport.types";

type StockPresetKey = keyof typeof stockContracts;
type StockContractEntry = readonly [
  StockPresetKey,
  (typeof stockContracts)[StockPresetKey],
];

type BuildCatalogFixturesOptions = {
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  revision: string;
  contracts?: Readonly<Record<string, (typeof stockContracts)[StockPresetKey]>>;
};

type StockFixtureCheckOptions = {
  presetId: StockPresetKey;
  fixtureId: string;
  input: unknown;
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  revision: string;
};

const DEFAULT_CONTRACT_ENTRIES = Object.entries(
  stockContracts,
) as readonly StockContractEntry[];

function _makeFixtureCheck(
  options: Readonly<StockFixtureCheckOptions>,
): CatalogFitFixture {
  const { presetId, fixtureId, input, library, themeId, draft, revision } =
    options;
  return {
    id: `${presetId}:${fixtureId}`,
    label: `${presetId} (${fixtureId})`,
    check: () => {
      const snapshot = ThemeDrafts.toSnapshot({
        library,
        themeId,
        draft,
        itemId: presetId,
      });
      const report = getStockRequestTextFitReport({
        request: {
          preset: presetId,
          schemaVersion: 1,
          input,
        } as StockRequest,
        theme: snapshot,
        revision,
        item: presetId,
        overrideIds: [presetId],
      });
      return report.ok;
    },
  };
}

/**
 * Builds catalog fit checks across shipped defaults and every declared preset
 * fixture, applying each item's effective overrides.
 */
export function buildCatalogFitFixturesFromContracts(
  options: Readonly<BuildCatalogFixturesOptions>,
): CatalogFitFixture[] {
  const { library, themeId, draft, revision } = options;
  const entries = options.contracts
    ? (Object.entries(options.contracts) as StockContractEntry[])
    : DEFAULT_CONTRACT_ENTRIES;
  return entries.flatMap(([presetId, contract]) => {
    const defaultFixture = _makeFixtureCheck({
      presetId,
      fixtureId: "default",
      input: contract.defaultInput,
      library,
      themeId,
      draft,
      revision,
    });
    const declaredFixtures = contract.fixtures.map((fixture) => {
      return _makeFixtureCheck({
        presetId,
        fixtureId: fixture.id,
        input: fixture.input,
        library,
        themeId,
        draft,
        revision,
      });
    });
    return [defaultFixture, ...declaredFixtures];
  });
}
