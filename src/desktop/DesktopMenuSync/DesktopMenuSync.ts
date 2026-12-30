import { i18n } from "@/i18n/i18n";
import { DesktopDiagnostics } from "../DesktopDiagnostics";
import { DesktopErrorClassification } from "../DesktopErrorClassification";
import { windowMenu } from "../windowMenu";
import type { MenuLabels } from "$/platform/ipc/contracts/HostContracts";
import type { I18n } from "@lingui/core";

type MenuSyncSender = (labels: MenuLabels) => Promise<void>;

type MenuSyncState = {
  isActive: boolean;
  activeKey: string | undefined;
  retryTimer: ReturnType<typeof setTimeout> | undefined;
};

type MenuSyncAttemptOptions = {
  syncMenu: MenuSyncSender;
  labels: MenuLabels;
  menuKey: string;
  attempt: number;
  state: MenuSyncState;
};

const MAX_MENU_SYNC_RETRIES = 2;
const MENU_SYNC_RETRY_BACKOFF_MS = 25;

function _clearRetryTimer(state: MenuSyncState): void {
  if (state.retryTimer !== undefined) {
    clearTimeout(state.retryTimer);
    state.retryTimer = undefined;
  }
}

function _runAttempt(options: MenuSyncAttemptOptions): void {
  const { syncMenu, labels, menuKey, attempt, state } = options;
  void Promise.resolve()
    .then(() => {
      return syncMenu(labels);
    })
    .catch((error: unknown) => {
      if (!state.isActive || state.activeKey !== menuKey) {
        return undefined;
      }
      const failure =
        DesktopErrorClassification.getMenuSyncFailureFromError(error);
      DesktopDiagnostics.recordMenu(failure);
      if (!failure.retryable || attempt >= MAX_MENU_SYNC_RETRIES) {
        return undefined;
      }
      _clearRetryTimer(state);
      state.retryTimer = setTimeout(
        () => {
          state.retryTimer = undefined;
          if (!state.isActive || state.activeKey !== menuKey) {
            return;
          }
          _runAttempt({
            syncMenu,
            labels,
            menuKey,
            attempt: attempt + 1,
            state,
          });
        },
        MENU_SYNC_RETRY_BACKOFF_MS * (attempt + 1),
      );
      return undefined;
    });
}

function _syncCurrentLabels(options: {
  activeI18n: I18n;
  syncMenu: MenuSyncSender;
  state: MenuSyncState;
}): void {
  const { activeI18n, syncMenu, state } = options;
  // On cold launch the provider activates its first locale after mount.
  // Lingui emits "change" once the corresponding catalog is ready.
  if (!state.isActive || !activeI18n.locale) {
    return;
  }
  const labels = windowMenu(activeI18n);
  const menuKey = JSON.stringify(labels);
  if (state.activeKey === menuKey) {
    return;
  }
  _clearRetryTimer(state);
  state.activeKey = menuKey;
  _runAttempt({ syncMenu, labels, menuKey, attempt: 0, state });
}

function _start(options: {
  syncMenu: MenuSyncSender;
  activeI18n?: I18n;
}): () => void {
  const activeI18n = options.activeI18n ?? i18n;
  const state: MenuSyncState = {
    isActive: true,
    activeKey: undefined,
    retryTimer: undefined,
  };
  const onLocaleChange = (): void => {
    _syncCurrentLabels({ activeI18n, syncMenu: options.syncMenu, state });
  };
  activeI18n.on("change", onLocaleChange);
  onLocaleChange();
  return () => {
    state.isActive = false;
    activeI18n.removeListener("change", onLocaleChange);
    _clearRetryTimer(state);
  };
}

/**
 * Synchronizes translated native window menu labels with the desktop host on
 * mount and whenever the active Lingui locale changes.
 *
 * Subscribes directly to the shared Lingui instance, keeping `host_set_menu`
 * IPC retry/backoff and diagnostics out of React view components.
 */
export const DesktopMenuSync = {
  /**
   * Starts syncing localized native menu labels via `syncMenu` and returns a
   * stop callback that unsubscribes from locale changes and clears retry
   * timers.
   */
  start: _start,
} as const;
