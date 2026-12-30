import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { getSupabaseApiKey } from "$/env/getSupabaseApiKey";
import { DesktopAuthProvider } from "$/platform/desktop/DesktopAuthProvider";
import { callIpc, handoffIpcRequest, isIpcBridgeAvailable } from "$/platform/ipc/client";
import { RdbContracts } from "$/platform/ipc/contracts/RdbContracts";
import { isDesktop } from "$/platform/isDesktop";
import { isElectrobunPage } from "$/platform/isElectrobunPage/isElectrobunPage";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { ipcSqliteTransport } from "$/RdbCrudClient/ipcSqliteTransport";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { PlatformRegistry } from "@/config/platform/PlatformRegistry/PlatformRegistry";
import { createDesktopDrafts } from "./desktopDrafts";
import { createWebDrafts } from "./webDrafts";
import type { DataPageDraftClientApi, DataPageDraftClientDependencies } from "./DataPageDraftClient.types";

export type { DataPageDraft, DataPageDraftSummary, SaveDraftOptions, SaveDraftResult } from "./DataPageDraftClient.types";

/** Builds a draft client with platform boundaries injectable for tests. */
export function createDataPageDraftClient(
  dependencies: Readonly<DataPageDraftClientDependencies>,
): DataPageDraftClientApi {
  const transports = {
    web: createWebDrafts(dependencies),
    desktop: createDesktopDrafts(dependencies),
  };
  const getTransport = async () => {
    // A loading Electrobun page must never subscribe to web auth. Until the
    // native session is observable we cannot establish who began the request.
    const hasDesktopMarker = dependencies.isDesktop();
    const platform = hasDesktopMarker || dependencies.isElectrobunPage() ? "desktop" : "web";
    const canObserveAccount = platform === "web" || (hasDesktopMarker && dependencies.isDesktopAuthReady());
    const request = canObserveAccount ? transports[platform].createRequest() : undefined;
    const readyPlatform = await dependencies.waitForPlatform();
    if (request === undefined || readyPlatform !== platform) {
      throw new Error("The draft account could not be verified during platform startup");
    }
    return request;
  };
  return {
    getDraft: async (options) => (await getTransport()).getDraft(options),
    isCreatedLocally: async (options) => (await getTransport()).isCreatedLocally(options),
    hasDraft: async (options) => (await getTransport()).hasDraft(options),
    getDraftSummaries: async (options) => (await getTransport()).getDraftSummaries(options),
    saveDraft: async (options) => (await getTransport()).saveDraft(options),
    createPage: async (options) => (await getTransport()).createPage(options),
    createPageCopy: async (options) => (await getTransport()).createPageCopy(options),
    saveDraftWhileClosing: (options) => {
      return (dependencies.isDesktop() ? transports.desktop : transports.web).saveDraftWhileClosing(options);
    },
  };
}

/** Reads and saves page drafts using Supabase or the desktop SQLite mirror. */
export const DataPageDraftClient = createDataPageDraftClient({
  getDbClient: () => AvaSupabase.db(),
  getApiUrl: () => AvaSupabase.getAPIURL(),
  getApiKey: getSupabaseApiKey,
  fetch: (...args) => fetch(...args),
  getCurrentSession: () => AuthClient.getCurrentSession(),
  onAuthStateChange: (callback) => AuthClient.onAuthStateChange(callback),
  sqliteTransport: ipcSqliteTransport,
  transaction: (request) => callIpc(RdbContracts.transaction, request),
  handoffTransaction: (request) => handoffIpcRequest(RdbContracts.transaction, request),
  waitForPlatform,
  isDesktop,
  isElectrobunPage,
  isDesktopAuthReady: () => isIpcBridgeAvailable() && PlatformRegistry.getImpls().authProvider === DesktopAuthProvider,
});
