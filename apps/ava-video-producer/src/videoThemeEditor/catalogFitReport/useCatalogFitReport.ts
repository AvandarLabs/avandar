import { useEffect, useMemo, useRef, useState } from "react";
import { getStockRequestTextFitReport } from "../../showcase/textFit/getStockRequestTextFitReport";
import { stockContracts } from "../../stock/registry/stockContracts";
import { DraftThemeResolution } from "../DraftThemeResolution/DraftThemeResolution";
import { ThemeDrafts, type ThemeDraft } from "../ThemeDrafts/ThemeDrafts";
import { createCatalogFitRunner } from "./createCatalogFitRunner";
import type { StockRequest } from "../../stock/contracts/StockContract.types";
import type { VideoThemeLibrary } from "../../videoTheme/videoTheme.types";
import type {
  CatalogFitFixture,
  CatalogFitRunner,
  CatalogFitSnapshot,
} from "./CatalogFitReport.types";

type StockPresetKey = keyof typeof stockContracts;
type StockContractEntry = readonly [
  StockPresetKey,
  (typeof stockContracts)[StockPresetKey],
];

const PRESET_ENTRIES = Object.entries(
  stockContracts,
) as readonly StockContractEntry[];

const IDLE_SNAPSHOT: CatalogFitSnapshot = {
  revision: "",
  total: 0,
  checked: 0,
  pending: 0,
  failed: 0,
  failedIds: [],
  isComplete: true,
};

function _buildCatalogFixtures(
  options: Readonly<{
    library: VideoThemeLibrary;
    themeId: string;
    draft: ThemeDraft;
    revision: string;
  }>,
): readonly CatalogFitFixture[] {
  const { library, themeId, draft, revision } = options;
  return PRESET_ENTRIES.map(([presetId, contract]) => {
    return {
      id: presetId,
      label: presetId,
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
            input: contract.defaultInput,
          } as StockRequest,
          theme: snapshot,
          revision,
          item: presetId,
          overrideIds: [presetId],
        });
        return report.ok;
      },
    };
  });
}

function _buildRevisionKey(
  options: Readonly<{
    library: VideoThemeLibrary;
    themeId: string;
    draft: ThemeDraft;
    hasCapabilityIssues: boolean;
  }>,
): string | undefined {
  if (options.hasCapabilityIssues) {
    return undefined;
  }
  const result = DraftThemeResolution.makeDraftThemeResultFromDraft({
    library: options.library,
    themeId: options.themeId,
    draft: options.draft,
    scope: { kind: "theme" },
  });
  if (!result.ok) {
    return undefined;
  }
  const overrideKeys = Object.keys(options.draft.overrides).sort();
  const overridesPayload = overrideKeys.map((itemId) => {
    return [itemId, options.draft.overrides[itemId]];
  });
  return `${options.themeId}:${result.theme.hash}:${JSON.stringify(overridesPayload)}`;
}

/**
 * Schedules non-blocking background text-fit checks across shipped stock
 * defaults with effective per-item overrides, keyed by draft revision and
 * cancelling superseded runs so editor controls stay responsive.
 */
export function useCatalogFitReport(
  options: Readonly<{
    library: VideoThemeLibrary;
    themeId: string;
    draft: ThemeDraft;
    hasCapabilityIssues: boolean;
  }>,
): CatalogFitSnapshot {
  const { library, themeId, draft, hasCapabilityIssues } = options;
  const revision = useMemo(() => {
    return _buildRevisionKey({ library, themeId, draft, hasCapabilityIssues });
  }, [library, themeId, draft, hasCapabilityIssues]);
  const [snapshot, setSnapshot] = useState<CatalogFitSnapshot>(IDLE_SNAPSHOT);
  const runnerRef = useRef<CatalogFitRunner | undefined>(undefined);
  useEffect(() => {
    runnerRef.current ??= createCatalogFitRunner({
      chunkSize: 3,
      onUpdate: (updated) => {
        setSnapshot({ ...updated });
      },
    });
    const runner = runnerRef.current;
    if (!revision) {
      runner.cancel();
      setSnapshot(IDLE_SNAPSHOT);
      return;
    }
    setSnapshot(
      runner.start({
        revision,
        fixtures: _buildCatalogFixtures({ library, themeId, draft, revision }),
      }),
    );
    return () => {
      runner.cancel();
    };
  }, [revision, library, themeId, draft]);
  return revision ? snapshot : IDLE_SNAPSHOT;
}
