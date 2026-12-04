import { objectEntries } from "@avandar/utils";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { stockContracts } from "../../stock/registry/stockContracts";
import { STOCK_CATALOG } from "../../stock/stockEntry";
import { ThemeDrafts, type ThemeDraft } from "../ThemeDrafts/ThemeDrafts";
import { hasUnsupportedLegacyStressScript } from "./hasUnsupportedLegacyStressScript";
import type { StockRequest } from "../../stock/contracts/StockContract.types";
import type { VideoThemeLibrary } from "../../videoTheme/videoTheme.types";
import type { VideoThemeSnapshot } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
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

export type StockFixtureCheckOptions = {
  presetId: StockPresetKey;
  fixtureId: string;
  input: unknown;
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  revision: string;
};

const SNAPSHOTS = new WeakMap<
  VideoThemeLibrary,
  WeakMap<ThemeDraft, Map<string, VideoThemeSnapshot>>
>();

function _getFixtureSnapshot(
  options: Readonly<StockFixtureCheckOptions>,
): VideoThemeSnapshot {
  let drafts = SNAPSHOTS.get(options.library);
  if (!drafts) {
    drafts = new WeakMap();
    SNAPSHOTS.set(options.library, drafts);
  }
  let snapshots = drafts.get(options.draft);
  if (!snapshots) {
    snapshots = new Map();
    drafts.set(options.draft, snapshots);
  }
  const key = JSON.stringify([
    options.themeId,
    options.revision,
    options.presetId,
  ]);
  let snapshot = snapshots.get(key);
  if (!snapshot) {
    snapshot = ThemeDrafts.toSnapshot({
      library: options.library,
      themeId: options.themeId,
      draft: options.draft,
      itemId: options.presetId,
    });
    snapshots.set(key, snapshot);
  }
  return snapshot;
}

const DEFAULT_CONTRACT_ENTRIES: readonly StockContractEntry[] =
  objectEntries(stockContracts);

const FIXTURE_OPTIONS = new WeakMap<
  CatalogFitFixture,
  StockFixtureCheckOptions
>();

/** Returns the serializable inputs for a generated fixture. */
export function getCatalogFixtureOptions(
  fixture: CatalogFitFixture,
): StockFixtureCheckOptions | undefined {
  return FIXTURE_OPTIONS.get(fixture);
}

/** Copies a fixture while retaining the inputs needed by a worker. */
export function copyCatalogFixtureWithId(
  fixture: CatalogFitFixture,
  id: string,
): CatalogFitFixture {
  const copy = { ...fixture, id };
  const options = FIXTURE_OPTIONS.get(fixture);
  if (options) {
    FIXTURE_OPTIONS.set(copy, options);
  }
  return copy;
}

/** Reconstructs one fixture from its serializable options. */
export function makeCatalogFixtureCheck(
  options: Readonly<StockFixtureCheckOptions>,
): CatalogFitFixture {
  const { presetId, fixtureId, input, revision } = options;
  const fixture: CatalogFitFixture = {
    id: `${presetId}:${fixtureId}`,
    presetId,
    fixtureId,
    label: `${
      STOCK_CATALOG.find((preset) => {
        return preset.id === presetId;
      })?.name ?? presetId
    }${fixtureId === "default" ? "" : ` (${fixtureId})`}`,
    check: () => {
      const snapshot = _getFixtureSnapshot(options);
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
  FIXTURE_OPTIONS.set(fixture, options);
  return fixture;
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
          !excludeLegacyScriptStressFixtures ||
          !hasUnsupportedLegacyStressScript(fixture.input)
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
