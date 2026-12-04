import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { BUILT_IN_VIDEO_THEMES } from "../../videoTheme/makeVideoThemeLibraryFromDocuments/makeVideoThemeLibraryFromDocuments";
import { DraftThemeResolution } from "../DraftThemeResolution/DraftThemeResolution";
import { ThemeDrafts, type ThemeDraft } from "../ThemeDrafts/ThemeDrafts";
import {
  buildIncrementalCatalogSnapshot,
  getChangedOverrideItemIds,
  selectChangedStockContracts,
} from "./catalogIncrementalHelpers";
import { createCatalogWorkerRunner } from "./createCatalogWorkerRunner";
import { makeCatalogFitFixturesFromContracts } from "./makeCatalogFitFixturesFromContracts";
import type { VideoThemeLibrary } from "../../videoTheme/videoTheme.types";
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

type RevisionInfo = Readonly<{
  revision: string;
  themeBaseKey: string;
}>;

type CompletedCatalogRun = Readonly<{
  themeBaseKey: string;
  overrides: ThemeDraft["overrides"];
  snapshot: CatalogFitSnapshot;
}>;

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

function _buildRevisionInfo(
  options: Readonly<CatalogFitReportOptions>,
): RevisionInfo | undefined {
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
  const isBuiltInDraft =
    options.themeId in BUILT_IN_VIDEO_THEMES &&
    !ThemeDrafts.isThemeDraftEmpty(options.draft);
  const themeBaseKey = `${options.themeId}:${result.theme.hash}:${isBuiltInDraft ? "1" : "0"}`;
  const overrideKeys = Object.keys(options.draft.overrides).sort();
  const overridesPayload = overrideKeys.map((itemId) => {
    return [itemId, options.draft.overrides[itemId]];
  });
  return {
    themeBaseKey,
    revision: `${themeBaseKey}:${JSON.stringify(overridesPayload)}`,
  };
}

function _tryIncrementalSnapshot(
  options: Readonly<{
    completed: CompletedCatalogRun | undefined;
    revisionInfo: RevisionInfo;
    library: VideoThemeLibrary;
    themeId: string;
    draft: ThemeDraft;
  }>,
): CatalogFitSnapshot | undefined {
  const { completed, revisionInfo, library, themeId, draft } = options;
  if (
    !completed ||
    !completed.snapshot.isComplete ||
    completed.themeBaseKey !== revisionInfo.themeBaseKey
  ) {
    return undefined;
  }
  const changedIds = getChangedOverrideItemIds({
    previousOverrides: completed.overrides,
    nextOverrides: draft.overrides,
  });
  if (changedIds.length === 0) {
    return { ...completed.snapshot, revision: revisionInfo.revision };
  }
  const contracts = selectChangedStockContracts(changedIds);
  if (!contracts) {
    return undefined;
  }
  const fixtures = makeCatalogFitFixturesFromContracts({
    library,
    themeId,
    draft,
    revision: revisionInfo.revision,
    excludeLegacyScriptStressFixtures: true,
    contracts,
  });
  const updatedFailures = fixtures.flatMap(({ check, ...fixture }) => {
    const issues = check().slice(0, 3);
    return issues.length ? [{ ...fixture, issues }] : [];
  });
  return buildIncrementalCatalogSnapshot({
    previousSnapshot: completed.snapshot,
    updatedPresetIds: changedIds,
    updatedFailures,
    revision: revisionInfo.revision,
  });
}

function _runCatalogCheckPass(
  options: Readonly<{
    runner: CatalogFitRunner;
    completedRef: { current: CompletedCatalogRun | undefined };
    activeRunMetaRef: {
      current:
        | Readonly<{
            themeBaseKey: string;
            overrides: ThemeDraft["overrides"];
          }>
        | undefined;
    };
    revisionInfo: RevisionInfo;
    library: VideoThemeLibrary;
    themeId: string;
    draft: ThemeDraft;
    onSnapshot: (next: CatalogFitSnapshot) => void;
  }>,
): void {
  const {
    runner,
    completedRef,
    activeRunMetaRef,
    revisionInfo,
    library,
    themeId,
    draft,
    onSnapshot,
  } = options;
  const meta = {
    themeBaseKey: revisionInfo.themeBaseKey,
    overrides: draft.overrides,
  };
  const incremental =
    typeof Worker !== "undefined"
      ? undefined
      : _tryIncrementalSnapshot({
          completed: completedRef.current,
          revisionInfo,
          library,
          themeId,
          draft,
        });
  if (incremental) {
    completedRef.current = { ...meta, snapshot: incremental };
    onSnapshot(incremental);
    return;
  }
  activeRunMetaRef.current = meta;
  const initialSnapshot = runner.start({
    revision: revisionInfo.revision,
    fixtures: makeCatalogFitFixturesFromContracts({
      library,
      themeId,
      draft,
      revision: revisionInfo.revision,
      excludeLegacyScriptStressFixtures: true,
    }),
  });
  if (initialSnapshot.isComplete) {
    completedRef.current = { ...meta, snapshot: initialSnapshot };
  }
  onSnapshot(initialSnapshot);
}

/**
 * Schedules debounced, non-blocking background text-fit checks across shipped
 * motions with effective per-item overrides. When only a single item's
 * override changes, re-checks only that item's fixtures and merges the result.
 */
export function useCatalogFitReport(
  options: Readonly<CatalogFitReportOptions>,
): CatalogFitSnapshot {
  const { library, themeId, draft, hasCapabilityIssues } = options;
  const revisionInfo = useMemo(() => {
    return _buildRevisionInfo({ library, themeId, draft, hasCapabilityIssues });
  }, [library, themeId, draft, hasCapabilityIssues]);
  const [snapshot, setSnapshot] = useState<CatalogFitSnapshot>(IDLE_SNAPSHOT);
  const runnerRef = useRef<CatalogFitRunner | undefined>(undefined);
  const completedRef = useRef<CompletedCatalogRun | undefined>(undefined);
  const activeRunMetaRef = useRef<
    | Readonly<{ themeBaseKey: string; overrides: ThemeDraft["overrides"] }>
    | undefined
  >(undefined);
  useEffect(
    function runCatalogFitChecks() {
      runnerRef.current ??= createCatalogWorkerRunner({
        chunkSize: 3,
        onUpdate: (updated) => {
          if (updated.isComplete && activeRunMetaRef.current) {
            completedRef.current = {
              ...activeRunMetaRef.current,
              snapshot: { ...updated },
            };
          }
          startTransition(() => {
            setSnapshot({ ...updated });
          });
        },
      });
      const runner = runnerRef.current;
      runner.cancel();
      if (!revisionInfo) {
        return;
      }
      const timerId = window.setTimeout(() => {
        _runCatalogCheckPass({
          runner,
          completedRef,
          activeRunMetaRef,
          revisionInfo,
          library,
          themeId,
          draft,
          onSnapshot: (next) => {
            startTransition(() => {
              setSnapshot(next);
            });
          },
        });
      }, CATALOG_CHECK_DEBOUNCE_MS);
      return () => {
        window.clearTimeout(timerId);
        runner.cancel();
      };
    },
    [revisionInfo, library, themeId, draft],
  );
  return revisionInfo && snapshot.revision === revisionInfo.revision
    ? snapshot
    : IDLE_SNAPSHOT;
}
