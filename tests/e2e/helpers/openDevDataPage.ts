import { submitSignInForm } from "./auth";
import { dismissBillingModalIfVisible } from "./dismissBillingModal";
import { createSupabaseAdminClient } from "./supabaseAdminClient";
import { LONG_WAIT } from "./timeouts";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { E2EWorkerDb } from "../fixtures/e2e.fixture";
import type { Page } from "@playwright/test";

/** The development page of a workspace, in the browser's own storage. */
export type DevDataPage = {
  /** What is stored now, with everything done up to here. */
  read: () => Promise<DataPageDocument.T>;
};

/** Names and values for the browser's storage. No value takes a name away. */
type StorageItems = Array<[name: string, value: string | undefined]>;
type PageWidth = DataPageDocument.T["style"]["width"];

async function _getWorkspaceId(workspaceSlug: string): Promise<string> {
  const { data } = await createSupabaseAdminClient()
    .from("workspaces")
    .select("id")
    .eq("slug", workspaceSlug)
    .single()
    .throwOnError();
  return data.id;
}

/** A stored page with these blocks, or nothing when there are none. */
function _makeStoredPage(
  options: Readonly<{
    blocks: readonly object[] | undefined;
    width?: PageWidth;
  }>,
): string | undefined {
  const { blocks, width = "standard" } = options;
  return blocks?.length
    ? JSON.stringify({
        revision: 1,
        document: {
          version: 1,
          header: { title: "Test page" },
          style: { width, theme: "default", typography: "system" },
          filters: [],
          fieldLinks: [],
          blocks,
        },
      })
    : undefined;
}

async function _store(
  options: Readonly<{ page: Page; items: StorageItems }>,
): Promise<void> {
  const { page, items } = options;
  await page.evaluate((storageItems) => {
    storageItems.forEach(([name, value]) => {
      if (value === undefined) {
        localStorage.removeItem(name);
        return;
      }
      localStorage.setItem(name, value);
    });
  }, items);
}

async function _readDevDataPage({
  page,
  key,
}: {
  page: Page;
  key: string;
}): ReturnType<DevDataPage["read"]> {
  const value = await page.evaluate(async (storageKey) => {
    // The page stores what is waiting when it is about to be closed.
    window.dispatchEvent(new Event("pagehide"));
    await new Promise((resolve) => {
      setTimeout(resolve);
    });
    return localStorage.getItem(storageKey);
  }, key);
  if (value === null) {
    throw new Error(`No stored data page found for key "${key}"`);
  }
  return JSON.parse(value).document;
}

type OpenDevDataPageOptions = {
  e2eWorkerDb: E2EWorkerDb;
  blocks?: readonly object[];
  language?: "ar" | "fr" | "pt" | "sw";
  /**
   * An authenticated tab in the same context when opening a fresh editor
   * tab.
   */
  authenticatedTab?: Page;
  width?: PageWidth;
};

/**
 * Signs in and opens the page editor on its development address, with `blocks`
 * already on the page, in the form they are stored in. Without blocks it opens
 * an empty page. The app is in English unless another language is asked for.
 */
export async function openDevDataPage(
  page: Page,
  options: Readonly<OpenDevDataPageOptions>,
): Promise<DevDataPage> {
  const { e2eWorkerDb, blocks, language, width } = options;
  const { workspaceSlug, primaryUser } = e2eWorkerDb;
  const workspaceId = await _getWorkspaceId(workspaceSlug);
  const key = `avandar:dev-data-page:${workspaceId}`;
  const editorPath = `/${workspaceSlug}/page-editor-dev`;
  if (!options.authenticatedTab) {
    await page.goto(`/signin?redirect=${encodeURIComponent(editorPath)}`, {
      waitUntil: "domcontentloaded",
    });
  }
  await _store({
    page: options.authenticatedTab ?? page,
    items: [
      [key, _makeStoredPage({ blocks, width })],
      [`avandar:workspace-language:${workspaceId}`, language],
    ],
  });
  if (options.authenticatedTab) {
    await page.goto(editorPath, { waitUntil: "domcontentloaded" });
  } else {
    await submitSignInForm(page, primaryUser);
  }
  await page.locator("[data-page-title]").waitFor({ timeout: LONG_WAIT });
  await dismissBillingModalIfVisible(page);
  return {
    read: async () => {
      return _readDevDataPage({ page, key });
    },
  };
}
