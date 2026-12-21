import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useDebouncedCallback } from "@mantine/hooks";
import { useCallback, useEffect, useRef, useState } from "react";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { MapSaveConflictError } from "@/clients/maps/AvaMapClient/MapSaveConflictError";
import { MapSavePermissionError } from "@/clients/maps/AvaMapClient/MapSavePermissionError";
import { MapSaveValidationError } from "@/clients/maps/AvaMapClient/MapSaveValidationError";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { useWarnBeforeUnloadingUnsavedMap } from "@/views/GisApp/useAvaMapEditor/useWarnBeforeUnloadingUnsavedMap/useWarnBeforeUnloadingUnsavedMap";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { Dispatch, RefObject, SetStateAction } from "react";

/** Whether the map's latest changes are persisted. */
export type MapSaveState = "saved" | "saving" | "unsaved" | "failed";

/**
 * Why the latest save failed. `validation` means the map config broke its
 * schema before anything was sent, `conflict` means the map changed elsewhere
 * since this editor loaded it, `permission` means the user cannot edit the
 * map, and `network` covers every other failure.
 */
export type MapSaveFailureReason =
  | "validation"
  | "conflict"
  | "permission"
  | "network";

/**
 * What the top bar's indicator reports about persistence. `failureReason` is
 * the latest failure no save has resolved yet: always set while the save
 * failed, and kept while a retry is saving.
 */
export type MapSaveStatus =
  | { saveState: "saved" | "unsaved"; failureReason: undefined }
  | { saveState: "saving"; failureReason: MapSaveFailureReason | undefined }
  | { saveState: "failed"; failureReason: MapSaveFailureReason };

/** A failure no later save can fix, so saving stops once one happens. */
type TerminalFailureReason = Extract<
  MapSaveFailureReason,
  "conflict" | "permission"
>;

/** How long editing pauses before a save runs, in ms. */
const AUTOSAVE_DELAY_MS = 800;

const SAVED_STATUS: MapSaveStatus = {
  saveState: "saved",
  failureReason: undefined,
};

const UNSAVED_STATUS: MapSaveStatus = {
  saveState: "unsaved",
  failureReason: undefined,
};

const MAP_EDITOR_LOGGER = Logger.appendName("useAvaMapEditor");

type AvaMapEditor = {
  name: string;
  mapConfig: AvaMapConfig.T;
  saveStatus: MapSaveStatus;
  updateName: (name: string) => void;
  updateConfig: (update: (current: AvaMapConfig.T) => AvaMapConfig.T) => void;
  saveNow: () => void;
};

type PendingMapState = { name: string; mapConfig: AvaMapConfig.T };

type SaveQueueState = {
  editCount: number;
  updatedAt: string;
  requestedRevision: number;
  savedRevision: number;
  isSaveRunning: boolean;
  isMounted: boolean;
  /** Set by a failure no later save can fix. Every later save is skipped. */
  terminalFailureReason: TerminalFailureReason | undefined;
  /** The revision rejected during validation, if it is still unresolved. */
  failedValidationRevision: number | undefined;
};

type MapSaveController = {
  markEdited: () => void;
  pendingRef: RefObject<PendingMapState>;
  saveNow: () => void;
  saveStatus: MapSaveStatus;
};

type MapDraftController = Pick<
  AvaMapEditor,
  "mapConfig" | "name" | "updateConfig" | "updateName"
>;

function _getSaveFailureReason(error: unknown): MapSaveFailureReason {
  if (error instanceof MapSaveValidationError) {
    return "validation";
  }
  if (error instanceof MapSaveConflictError) {
    return "conflict";
  }
  if (error instanceof MapSavePermissionError) {
    return "permission";
  }
  return "network";
}

function _isTerminalFailureReason(
  failureReason: MapSaveFailureReason,
): failureReason is TerminalFailureReason {
  return failureReason === "conflict" || failureReason === "permission";
}

/**
 * Saves the pending map. Returns why the save failed, or undefined once it
 * went through.
 */
async function _saveMapRevision({
  avaMapId,
  pendingState,
  queue,
  revisionAtStart,
}: {
  avaMapId: AvaMap.Id;
  pendingState: PendingMapState;
  queue: SaveQueueState;
  revisionAtStart: number;
}): Promise<MapSaveFailureReason | undefined> {
  try {
    const savedMap = await AvaMapClient.saveMapConfig({
      mapId: avaMapId,
      name: pendingState.name,
      mapConfig: pendingState.mapConfig,
      expectedUpdatedAt: queue.updatedAt,
    });
    if (savedMap !== undefined) {
      queue.updatedAt = savedMap.updatedAt;
    }
    AvaQueryClient.invalidateQueries({
      queryKey: AvaMapClient.QueryKeys.getAll(),
    });
    queue.savedRevision = revisionAtStart;
    return undefined;
  } catch (error) {
    const failureReason = _getSaveFailureReason(error);
    MAP_EDITOR_LOGGER.error(error, { mapId: avaMapId, failureReason });
    if (_isTerminalFailureReason(failureReason)) {
      queue.terminalFailureReason = failureReason;
    }
    return failureReason;
  }
}

/** An edit keeps an unresolved failure on screen until a save resolves it. */
function _getEditedSaveStatus(current: MapSaveStatus): MapSaveStatus {
  return current.failureReason === undefined ? UNSAVED_STATUS : current;
}

function _getSavingStatus(current: MapSaveStatus): MapSaveStatus {
  return { saveState: "saving", failureReason: current.failureReason };
}

/** The status a finished save leaves, given any edits made during it. */
function _getSettledSaveStatus(options: {
  failureReason: MapSaveFailureReason | undefined;
  hasNewerEdit: boolean;
}): MapSaveStatus {
  if (options.failureReason !== undefined) {
    return { saveState: "failed", failureReason: options.failureReason };
  }
  return options.hasNewerEdit ? UNSAVED_STATUS : SAVED_STATUS;
}

/** Tells the author that the save sent as the editor closed failed. */
function _notifyUnmountedSaveFailure(): void {
  notifyError({
    title: i18n._(msg`Map changes not saved`),
    message: i18n._(
      msg`Your latest changes to the map could not be saved before you left it.`,
    ),
  });
}

/** Drains all requested revisions without overlapping persistence calls. */
async function _drainSaveQueue(options: {
  avaMapId: AvaMap.Id;
  pendingRef: RefObject<PendingMapState>;
  saveQueueRef: RefObject<SaveQueueState>;
  setSaveStatus: Dispatch<SetStateAction<MapSaveStatus>>;
}): Promise<void> {
  const queue = options.saveQueueRef.current;
  const revisionAtStart = queue.editCount;
  if (queue.isMounted) {
    options.setSaveStatus(_getSavingStatus);
  }
  const failureReason = await _saveMapRevision({
    avaMapId: options.avaMapId,
    pendingState: options.pendingRef.current,
    queue,
    revisionAtStart,
  });
  queue.failedValidationRevision =
    failureReason === "validation" ? revisionAtStart : undefined;
  if (queue.isMounted) {
    options.setSaveStatus(
      _getSettledSaveStatus({
        failureReason,
        hasNewerEdit: queue.editCount !== revisionAtStart,
      }),
    );
  }
  const canSaveAgain = queue.terminalFailureReason === undefined;
  if (canSaveAgain && queue.requestedRevision > revisionAtStart) {
    await _drainSaveQueue(options);
    return;
  }
  queue.isSaveRunning = false;
  if (!queue.isMounted && failureReason !== undefined) {
    _notifyUnmountedSaveFailure();
  }
}

function _makeSaveQueueState(avaMap: AvaMap.T): SaveQueueState {
  return {
    editCount: 0,
    updatedAt: avaMap.updatedAt,
    requestedRevision: 0,
    savedRevision: 0,
    isSaveRunning: false,
    isMounted: true,
    terminalFailureReason: undefined,
    failedValidationRevision: undefined,
  };
}

/** Flushes an edited map when its editor unmounts. */
function useFlushMapSaveOnUnmount({
  runSave,
  saveQueueRef,
  scheduleSave,
}: Readonly<{
  runSave: () => void;
  saveQueueRef: RefObject<SaveQueueState>;
  scheduleSave: ReturnType<typeof useDebouncedCallback>;
}>): void {
  const runSaveRef = useRef(runSave);
  const scheduleSaveRef = useRef(scheduleSave);
  useEffect(
    function syncMapSaveCallbacks() {
      runSaveRef.current = runSave;
      scheduleSaveRef.current = scheduleSave;
    },
    [runSave, scheduleSave],
  );
  useEffect(
    function flushPendingMapSaveOnUnmount() {
      const queue = saveQueueRef.current;
      queue.isMounted = true;
      return () => {
        queue.isMounted = false;
        scheduleSaveRef.current.cancel();
        if (
          queue.savedRevision < queue.editCount &&
          queue.failedValidationRevision !== queue.editCount
        ) {
          runSaveRef.current();
        }
      };
    },
    [saveQueueRef],
  );
}

/** Owns the queued persistence state and save commands. */
function useMapSaveController(avaMap: AvaMap.T): MapSaveController {
  const [saveStatus, setSaveStatus] = useState<MapSaveStatus>(SAVED_STATUS);
  const pendingRef = useRef<PendingMapState>({
    name: avaMap.name,
    mapConfig: avaMap.config,
  });
  const [initialSaveQueue] = useState(() => {
    return _makeSaveQueueState(avaMap);
  });
  const saveQueueRef = useRef(initialSaveQueue);
  const runSave = useCallback((): void => {
    const queue = saveQueueRef.current;
    if (queue.terminalFailureReason !== undefined) {
      return;
    }
    queue.requestedRevision = queue.editCount;
    if (queue.isSaveRunning) {
      return;
    }
    queue.isSaveRunning = true;
    void _drainSaveQueue({
      avaMapId: avaMap.id,
      pendingRef,
      saveQueueRef,
      setSaveStatus,
    });
  }, [avaMap.id]);
  const scheduleSave = useDebouncedCallback(runSave, AUTOSAVE_DELAY_MS);
  const markEdited = useCallback(() => {
    saveQueueRef.current.editCount += 1;
    setSaveStatus(_getEditedSaveStatus);
    scheduleSave();
  }, [scheduleSave]);
  const saveNow = useCallback(() => {
    scheduleSave.cancel();
    runSave();
  }, [runSave, scheduleSave]);
  useFlushMapSaveOnUnmount({ runSave, saveQueueRef, scheduleSave });
  useWarnBeforeUnloadingUnsavedMap(saveStatus);
  return { markEdited, pendingRef, saveNow, saveStatus };
}

/** Owns the editable name and map configuration. */
function useMapDraftController({
  avaMap,
  markEdited,
  pendingRef,
}: Readonly<{
  avaMap: AvaMap.T;
  markEdited: () => void;
  pendingRef: RefObject<PendingMapState>;
}>): MapDraftController {
  const [name, setName] = useState(avaMap.name);
  const [mapConfig, setMapConfig] = useState(avaMap.config);
  const updateName = useCallback(
    (updatedName: string) => {
      pendingRef.current = { ...pendingRef.current, name: updatedName };
      setName(updatedName);
      markEdited();
    },
    [markEdited, pendingRef],
  );
  const updateConfig = useCallback(
    (update: (current: AvaMapConfig.T) => AvaMapConfig.T) => {
      const currentConfig = pendingRef.current.mapConfig;
      const updatedConfig = update(currentConfig);
      if (updatedConfig === currentConfig) {
        return;
      }
      pendingRef.current = { ...pendingRef.current, mapConfig: updatedConfig };
      setMapConfig(updatedConfig);
      markEdited();
    },
    [markEdited, pendingRef],
  );
  return { mapConfig, name, updateConfig, updateName };
}

/**
 * Holds the map being edited and autosaves it.
 *
 * Autosave rather than an explicit Save button, because a map is composed by
 * dozens of small adjustments and an unsaved sitrep map is the failure this
 * feature exists to prevent. `mod+S` still forces an immediate save, because
 * users who have been burned by autosave elsewhere reach for it.
 *
 * A failed save never rolls the config back. The author's last change stays on
 * screen and the indicator says why the save failed until a later save
 * succeeds: discarding work to keep a status label honest is the wrong trade.
 * A conflict or a missing edit permission stops saving altogether, because no
 * retry can fix either one.
 */
export function useAvaMapEditor(avaMap: AvaMap.T): AvaMapEditor {
  const saveController = useMapSaveController(avaMap);
  const draftController = useMapDraftController({
    avaMap,
    pendingRef: saveController.pendingRef,
    markEdited: saveController.markEdited,
  });
  return {
    ...draftController,
    saveNow: saveController.saveNow,
    saveStatus: saveController.saveStatus,
  };
}
