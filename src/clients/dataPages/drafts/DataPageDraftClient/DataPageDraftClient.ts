import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { getSupabaseApiKey } from "$/env/getSupabaseApiKey";
import { DesktopAuthProvider } from "$/platform/desktop/DesktopAuthProvider";
import {
  callIpc,
  handoffIpcRequest,
  isIpcBridgeAvailable,
} from "$/platform/ipc/client";
import { RdbContracts } from "$/platform/ipc/contracts/RdbContracts";
import { isDesktop } from "$/platform/isDesktop";
import { isElectrobunPage } from "$/platform/isElectrobunPage/isElectrobunPage";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { ipcSqliteTransport } from "$/RdbCrudClient/ipcSqliteTransport";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { createDesktopDrafts } from "./desktopDrafts";
import { createWebDrafts } from "./webDrafts";
import type {
  DataPageDraftClientApi,
  DataPageDraftClientDependencies,
  RefreshDraftWhileClosing,
} from "./DataPageDraftClient.types";

export type {
  DataPageDraft,
  DataPageDraftSummary,
  SaveDraftOptions,
  SaveDraftResult,
} from "./DataPageDraftClient.types";

async function _getReadyTransport(
  options: Readonly<{
    dependencies: Readonly<DataPageDraftClientDependencies>;
    transports: {
      web: ReturnType<typeof createWebDrafts>;
      desktop: ReturnType<typeof createDesktopDrafts>;
    };
  }>,
): Promise<Omit<DataPageDraftClientApi, "saveDraftWhileClosing">> {
  const { dependencies, transports } = options;
  // A loading Electrobun page must never subscribe to web auth. Until the
  // native session is observable we cannot establish who began the request.
  const hasDesktopMarker = dependencies.isDesktop();
  const platform =
    hasDesktopMarker || dependencies.isElectrobunPage() ? "desktop" : "web";
  const canObserveAccount =
    platform === "web" ||
    (hasDesktopMarker && dependencies.isDesktopAuthReady());
  const request = canObserveAccount
    ? transports[platform].createRequest()
    : undefined;
  const readyPlatform = await dependencies.waitForPlatform();
  if (request === undefined || readyPlatform !== platform) {
    throw new Error(
      "The draft account could not be verified during platform startup",
    );
  }
  return request;
}

function _createReadyRequestMethods(
  getTransport: () => ReturnType<typeof _getReadyTransport>,
): Omit<DataPageDraftClientApi, "saveDraftWhileClosing"> {
  return {
    getDraft: async (options) => {
      return (await getTransport()).getDraft(options);
    },
    isCreatedLocally: async (options) => {
      return (await getTransport()).isCreatedLocally(options);
    },
    hasDraft: async (options) => {
      return (await getTransport()).hasDraft(options);
    },
    getLocalDrafts: async () => {
      return (await getTransport()).getLocalDrafts();
    },
    getDraftSummaries: async (options) => {
      return (await getTransport()).getDraftSummaries(options);
    },
    saveDraft: async (options) => {
      return (await getTransport()).saveDraft(options);
    },
    createPage: async (options) => {
      return (await getTransport()).createPage(options);
    },
    createPageCopy: async (options) => {
      return (await getTransport()).createPageCopy(options);
    },
  };
}

/** Builds a draft client with platform boundaries injectable for tests. */
export function createDataPageDraftClient(
  dependencies: Readonly<DataPageDraftClientDependencies>,
): DataPageDraftClientApi & {
  refreshDraftWhileClosing: RefreshDraftWhileClosing;
} {
  const transports = {
    web: createWebDrafts(dependencies),
    desktop: createDesktopDrafts(dependencies),
  };
  const getTransport = () => {
    return _getReadyTransport({ dependencies, transports });
  };
  return {
    ..._createReadyRequestMethods(getTransport),
    saveDraftWhileClosing: (options) => {
      return (
        dependencies.isDesktop() ? transports.desktop : transports.web
      ).saveDraftWhileClosing(options);
    },
    refreshDraftWhileClosing: (options) => {
      return (
        !dependencies.isDesktop() &&
        !dependencies.isElectrobunPage() &&
        transports.web.refreshDraftWhileClosing(options)
      );
    },
  };
}

/** Reads and saves page drafts using Supabase or the desktop SQLite mirror. */
export const DataPageDraftClient = createDataPageDraftClient({
  getDbClient: () => {
    return AvaSupabase.db();
  },
  getApiUrl: () => {
    return AvaSupabase.getAPIURL();
  },
  getApiKey: getSupabaseApiKey,
  fetch: (...args) => {
    return fetch(...args);
  },
  getCurrentSession: () => {
    return AuthClient.getCurrentSession();
  },
  onAuthStateChange: (callback) => {
    return AuthClient.onAuthStateChange(callback);
  },
  sqliteTransport: ipcSqliteTransport,
  transaction: (request) => {
    return callIpc(RdbContracts.transaction, request);
  },
  handoffTransaction: (request) => {
    return handoffIpcRequest(RdbContracts.transaction, request);
  },
  waitForPlatform,
  isDesktop,
  isElectrobunPage,
  isDesktopAuthReady: () => {
    return (
      isIpcBridgeAvailable() &&
      PlatformRegistry.getImpls().authProvider === DesktopAuthProvider
    );
  },
});
