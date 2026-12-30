import { AvaSupabase } from "$/db/supabase/AvaSupabase";
import { getSupabaseApiKey } from "$/env/getSupabaseApiKey";
import { callIpc, handoffIpcRequest } from "$/platform/ipc/client";
import { RdbContracts } from "$/platform/ipc/contracts/RdbContracts";
import { isDesktop } from "$/platform/isDesktop";
import { waitForPlatform } from "$/platform/waitForPlatform/waitForPlatform";
import { ipcSqliteTransport } from "$/RdbCrudClient/ipcSqliteTransport";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { createDesktopDrafts } from "./desktopDrafts";
import { createWebDrafts } from "./webDrafts";
import type { DataPageDraftClientApi, DataPageDraftClientDependencies } from "./DataPageDraftClient.types";

export type { DataPageDraft, DataPageDraftSummary, SaveDraftOptions, SaveDraftResult } from "./DataPageDraftClient.types";

/** Builds a draft client with platform boundaries injectable for tests. */
export function createDataPageDraftClient(
  dependencies: Readonly<DataPageDraftClientDependencies>,
): DataPageDraftClientApi {
  const web = createWebDrafts(dependencies);
  const desktop = createDesktopDrafts(dependencies);
  const getTransport = async () => {
    const desktopRequest = desktop.createRequest();
    const webRequest = web.createRequest();
    return await dependencies.waitForPlatform() === "desktop" ? desktopRequest : webRequest;
  };
  return {
    getDraft: async (options) => (await getTransport()).getDraft(options),
    hasDraft: async (options) => (await getTransport()).hasDraft(options),
    getDraftSummaries: async (options) => (await getTransport()).getDraftSummaries(options),
    saveDraft: async (options) => (await getTransport()).saveDraft(options),
    createPage: async (options) => (await getTransport()).createPage(options),
    createPageCopy: async (options) => (await getTransport()).createPageCopy(options),
    saveDraftWhileClosing: (options) => {
      return (dependencies.isDesktop() ? desktop : web).saveDraftWhileClosing(options);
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
});
