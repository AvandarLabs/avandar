import { objectEntries } from "@avandar/utils";
import { stockContracts } from "../../stock/registry/stockContracts";
import { makeCatalogFixtureCheck } from "./catalogFixtureHelpers";
import { hasUnsupportedLegacyStressScript } from "./hasUnsupportedLegacyStressScript";
import type { VideoThemeLibrary } from "../../videoTheme/videoTheme.types";
import type { ThemeDraft } from "../ThemeDrafts/ThemeDrafts";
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

const DEFAULT_CONTRACT_ENTRIES: readonly StockContractEntry[] =
  objectEntries(stockContracts);

/**
 * Checks each shipped default once and every declared variant with the
 * effective overrides for its motion.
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
    const defaultFixture = makeCatalogFixtureCheck({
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
          fixture.id !== "default" &&
          (!excludeLegacyScriptStressFixtures ||
            !hasUnsupportedLegacyStressScript(fixture.input))
        );
      })
      .map((fixture) => {
        return makeCatalogFixtureCheck({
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
