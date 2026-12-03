import { objectEntries } from "@avandar/utils";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { stockContracts } from "../../stock/registry/stockContracts";
import { STOCK_CATALOG } from "../../stock/stockEntry";
import { ThemeDrafts, type ThemeDraft } from "../ThemeDrafts/ThemeDrafts";
import { hasUnsupportedLegacyStressScript } from "./hasUnsupportedLegacyStressScript";
import type { StockRequest } from "../../stock/contracts/StockContract.types";
import type { VideoThemeLibrary } from "../../videoTheme/videoTheme.types";
import type { CatalogFitFixture } from "./catalogFitReport.types";

type StockPresetKey = keyof typeof stockContracts;
type StockContractEntry = readonly [
  StockPresetKey,
  (typeof stockContracts)[StockPresetKey],
];

type MakeCatalogFixturesOptions = {
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  revision: string;
  /** Omits declared CJK, Greek, and emoji legacy stress fixtures. */
  excludeLegacyScriptStressFixtures?: boolean;
  contracts?: Readonly<
    Partial<Record<StockPresetKey, (typeof stockContracts)[StockPresetKey]>>
  >;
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

const DEFAULT_CONTRACT_ENTRIES: readonly StockContractEntry[] =
  objectEntries(stockContracts);

function _makeFixtureCheck(
  options: Readonly<StockFixtureCheckOptions>,
): CatalogFitFixture {
  const { presetId, fixtureId, input, library, themeId, draft, revision } =
    options;
  return {
    id: `${presetId}:${fixtureId}`,
    presetId,
    fixtureId,
    label: `${
      STOCK_CATALOG.find((preset) => {
        return preset.id === presetId;
      })?.name ?? presetId
    }${fixtureId === "default" ? "" : ` (${fixtureId})`}`,
    check: () => {
      const snapshot = ThemeDrafts.toSnapshot({
        library,
        themeId,
        draft,
        itemId: presetId,
      });
      const report = getStockRequestTextFitReport({
        // Runtime validation of the correlated preset/input union happens
        // inside `getStockRequestTextFitReport`.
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
      return report.issues.slice(0, 3);
    },
  };
}

/**
 * Builds catalog fit checks across shipped defaults and every declared preset
 * fixture, applying each item's effective overrides.
 */
export function makeCatalogFitFixturesFromContracts(
  options: Readonly<MakeCatalogFixturesOptions>,
): CatalogFitFixture[] {
  const {
    library,
    themeId,
    draft,
    revision,
    excludeLegacyScriptStressFixtures = false,
  } = options;
  const entries: readonly StockContractEntry[] = options.contracts
    ? objectEntries(options.contracts).flatMap(([presetId, contract]) => {
        return contract ? ([[presetId, contract]] as const) : [];
      })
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
    const declaredFixtures = contract.fixtures
      .filter((fixture) => {
        return (
          !excludeLegacyScriptStressFixtures ||
          !hasUnsupportedLegacyStressScript(fixture.input)
        );
      })
      .map((fixture) => {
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
