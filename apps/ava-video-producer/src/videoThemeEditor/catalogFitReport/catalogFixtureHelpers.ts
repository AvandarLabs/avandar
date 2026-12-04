import { getOrInsertCacheEntry } from "../../stock/caching/getOrInsertCacheEntry";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { stockEntry } from "../../stock/stockEntry";
import { ThemeDrafts, type ThemeDraft } from "../ThemeDrafts/ThemeDrafts";
import type { StockRequest } from "../../stock/contracts/StockContract.types";
import type { stockContracts } from "../../stock/registry/stockContracts";
import type { VideoThemeLibrary } from "../../videoTheme/videoTheme.types";
import type { VideoThemeSnapshot } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import type {
  CatalogFitFailure,
  CatalogFitFixture,
} from "./catalogFitReport.types";

/**
 * The serializable inputs one catalog fixture is checked from. A worker
 * rebuilds the fixture's check from these.
 */
export type StockFixtureCheckOptions = {
  presetId: keyof typeof stockContracts;
  fixtureId: string;
  input: unknown;
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  revision: string;
};

type CopyFixtureOptions = {
  fixture: CatalogFitFixture;
  id: string;
};

/** How many issues one failing example keeps for display. */
export const MAX_RETAINED_ISSUES_PER_EXAMPLE = 3;

const SNAPSHOTS = new WeakMap<
  VideoThemeLibrary,
  WeakMap<ThemeDraft, Map<string, VideoThemeSnapshot>>
>();

const FIXTURE_OPTIONS = new WeakMap<
  CatalogFitFixture,
  StockFixtureCheckOptions
>();

function _getFixtureSnapshot(
  options: Readonly<StockFixtureCheckOptions>,
): VideoThemeSnapshot {
  const drafts = getOrInsertCacheEntry({
    cache: SNAPSHOTS,
    key: options.library,
    create: () => {
      return new WeakMap<ThemeDraft, Map<string, VideoThemeSnapshot>>();
    },
  });
  const snapshots = getOrInsertCacheEntry({
    cache: drafts,
    key: options.draft,
    create: () => {
      return new Map<string, VideoThemeSnapshot>();
    },
  });
  return getOrInsertCacheEntry({
    cache: snapshots,
    key: JSON.stringify([options.themeId, options.revision, options.presetId]),
    create: () => {
      return ThemeDrafts.toSnapshot({
        library: options.library,
        themeId: options.themeId,
        draft: options.draft,
        itemId: options.presetId,
      });
    },
  });
}

/** Returns the serializable inputs for a generated fixture. */
export function getCatalogFixtureOptions(
  fixture: CatalogFitFixture,
): StockFixtureCheckOptions | undefined {
  return FIXTURE_OPTIONS.get(fixture);
}

/** Copies a fixture while retaining the inputs needed by a worker. */
export function copyCatalogFixtureWithId({
  fixture,
  id,
}: Readonly<CopyFixtureOptions>): CatalogFitFixture {
  const copy = { ...fixture, id };
  const options = FIXTURE_OPTIONS.get(fixture);
  if (options) {
    FIXTURE_OPTIONS.set(copy, options);
  }
  return copy;
}

/** Runs each fixture's check and keeps the ones that fail. */
export function getCatalogFailuresFromFixtures(
  fixtures: readonly CatalogFitFixture[],
): CatalogFitFailure[] {
  return fixtures.flatMap(({ check, ...fixture }) => {
    const issues = check().slice(0, MAX_RETAINED_ISSUES_PER_EXAMPLE);
    return issues.length ? [{ ...fixture, issues }] : [];
  });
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
    label: `${stockEntry(presetId).name}${fixtureId === "default" ? "" : ` (${fixtureId})`}`,
    check: () => {
      const report = getStockRequestTextFitReport({
        // Runtime validation of the correlated preset/input union happens
        // inside `getStockRequestTextFitReport`.
        request: {
          preset: presetId,
          schemaVersion: 1,
          input,
        } as StockRequest,
        theme: _getFixtureSnapshot(options),
        revision,
        item: presetId,
        overrideIds: [presetId],
      });
      return report.issues.slice(0, MAX_RETAINED_ISSUES_PER_EXAMPLE);
    },
  };
  FIXTURE_OPTIONS.set(fixture, options);
  return fixture;
}
