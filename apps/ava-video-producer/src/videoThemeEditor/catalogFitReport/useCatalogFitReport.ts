import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { DraftThemeResolution } from "../DraftThemeResolution/DraftThemeResolution";
import { createCatalogFitRunner } from "./createCatalogFitRunner";
import { makeCatalogFitFixturesFromContracts } from "./makeCatalogFitFixturesFromContracts";
import type { VideoThemeLibrary } from "../../videoTheme/videoTheme.types";
import type { ThemeDraft } from "../ThemeDrafts/ThemeDrafts";
import type {
  CatalogFitRunner,
  CatalogFitSnapshot,
} from "./catalogFitReport.types";

type CatalogFitReportOptions = {
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  hasCapabilityIssues: boolean;
};

const IDLE_SNAPSHOT: CatalogFitSnapshot = {
  revision: "",
  total: 0,
  checked: 0,
  pending: 0,
  failed: 0,
  failedIds: [],
  isComplete: true,
};

function _buildRevisionKey(
  options: Readonly<CatalogFitReportOptions>,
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
 * defaults and declared fixtures with effective per-item overrides, keyed by
 * draft revision so superseded runs cancel cleanly.
 */
export function useCatalogFitReport(
  options: Readonly<CatalogFitReportOptions>,
): CatalogFitSnapshot {
  const { library, themeId, draft, hasCapabilityIssues } = options;
  const revision = useMemo(() => {
    return _buildRevisionKey({ library, themeId, draft, hasCapabilityIssues });
  }, [library, themeId, draft, hasCapabilityIssues]);
  const [snapshot, setSnapshot] = useState<CatalogFitSnapshot>(IDLE_SNAPSHOT);
  const runnerRef = useRef<CatalogFitRunner | undefined>(undefined);
  useEffect(
    function runCatalogFitChecks() {
      runnerRef.current ??= createCatalogFitRunner({
        chunkSize: 3,
        onUpdate: (updated) => {
          startTransition(() => {
            setSnapshot({ ...updated });
          });
        },
      });
      const runner = runnerRef.current;
      if (!revision) {
        runner.cancel();
        return;
      }
      const initialSnapshot = runner.start({
        revision,
        fixtures: makeCatalogFitFixturesFromContracts({
          library,
          themeId,
          draft,
          revision,
          excludeLegacyScriptStressFixtures: true,
        }),
      });
      startTransition(() => {
        setSnapshot(initialSnapshot);
      });
      return () => {
        runner.cancel();
      };
    },
    [revision, library, themeId, draft],
  );
  return revision && snapshot.revision === revision ? snapshot : IDLE_SNAPSHOT;
}
