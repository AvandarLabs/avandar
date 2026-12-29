import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { DraftThemeResolution } from "../DraftThemeResolution/DraftThemeResolution";
import { isBuiltInThemeDraft } from "../isBuiltInThemeDraft/isBuiltInThemeDraft";
import { createCatalogWorkerRunner } from "./createCatalogWorkerRunner/createCatalogWorkerRunner";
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

type ScheduleCatalogCheckOptions = {
  runner: CatalogFitRunner;
  revision: string;
  library: VideoThemeLibrary;
  themeId: string;
  draft: ThemeDraft;
  setSnapshot: (snapshot: CatalogFitSnapshot) => void;
};

const CATALOG_CHECK_DEBOUNCE_MS = 250;

const IDLE_SNAPSHOT: CatalogFitSnapshot = {
  revision: "",
  total: 0,
  checked: 0,
  pending: 0,
  failed: 0,
  failedIds: [],
  failedExamples: [],
  isComplete: true,
};

/**
 * The revision a pass is keyed by: the theme, its resolved hash, whether it is
 * an edited built-in theme, and every item override. Undefined when the draft
 * has capability issues or does not resolve, so no pass starts.
 */
function _buildRevision(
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
  const isBuiltInDraft = isBuiltInThemeDraft({
    themeId: options.themeId,
    draft: options.draft,
  });
  const overridesPayload = Object.keys(options.draft.overrides)
    .sort()
    .map((itemId) => {
      return [itemId, options.draft.overrides[itemId]];
    });
  return `${options.themeId}:${result.theme.hash}:${isBuiltInDraft ? "1" : "0"}:${JSON.stringify(overridesPayload)}`;
}

/** Creates the runner the hook keeps in a ref. Every update goes to state. */
function _createSnapshotRunner(
  setSnapshot: (snapshot: CatalogFitSnapshot) => void,
): CatalogFitRunner {
  return createCatalogWorkerRunner({
    chunkSize: 3,
    onUpdate: (updated) => {
      startTransition(() => {
        setSnapshot({ ...updated });
      });
    },
  });
}

/**
 * Starts one pass over every built-in example after the debounce delay.
 * Returns the cleanup that cancels the pending pass and stops the runner.
 */
function _scheduleCatalogCheckPass(
  options: Readonly<ScheduleCatalogCheckOptions>,
): () => void {
  const { runner, revision, library, themeId, draft, setSnapshot } = options;
  const timerId = window.setTimeout(() => {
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
  }, CATALOG_CHECK_DEBOUNCE_MS);
  return () => {
    window.clearTimeout(timerId);
    runner.cancel();
  };
}

/**
 * Runs debounced background text-fit checks of every built-in example under
 * the draft's effective overrides, restarted from scratch on each change.
 * `MotionWorkspace` reads it for the Atlas catalog summary and error list.
 */
export function useCatalogFitReport(
  options: Readonly<CatalogFitReportOptions>,
): CatalogFitSnapshot {
  const { library, themeId, draft, hasCapabilityIssues } = options;
  const revision = useMemo(() => {
    return _buildRevision({ library, themeId, draft, hasCapabilityIssues });
  }, [library, themeId, draft, hasCapabilityIssues]);
  const [snapshot, setSnapshot] = useState<CatalogFitSnapshot>(IDLE_SNAPSHOT);
  const runnerRef = useRef<CatalogFitRunner | undefined>(undefined);
  useEffect(
    function runCatalogFitChecks() {
      runnerRef.current ??= _createSnapshotRunner(setSnapshot);
      const runner = runnerRef.current;
      runner.cancel();
      if (revision === undefined) {
        return;
      }
      return _scheduleCatalogCheckPass({
        runner,
        revision,
        library,
        themeId,
        draft,
        setSnapshot,
      });
    },
    [revision, library, themeId, draft],
  );
  return revision !== undefined && snapshot.revision === revision
    ? snapshot
    : IDLE_SNAPSHOT;
}
