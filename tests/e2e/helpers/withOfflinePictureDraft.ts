import { createHash } from "node:crypto";
import { DataPagePictures } from "$/models/DataPage/DataPagePictures/DataPagePictures";
import { expect } from "../fixtures/e2e.fixture";
import {
  openDashboards,
  openPictureDraft,
} from "./dataPagePictureEditorHelpers";
import { getSupabaseUrlFromEnv } from "./supabase";
import { MEDIUM_WAIT } from "./timeouts";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { BrowserContext, Page } from "@playwright/test";

type CachedPictureDraftRead = {
  bearerDigest: string;
  body: string;
  contentType: string;
  status: number;
};

type PictureDraftReplayWindow = Window & {
  replayedPictureDraftSelects?: Set<string>;
};

type OfflinePictureDraftOptions = {
  page: Page;
  context: BrowserContext;
  dataPageId: DataPage.Id;
  openOnline: () => Promise<void>;
  verify: (readReplayedDraftSelects: () => Promise<string[]>) => Promise<void>;
};

async function _capturePictureDraftReads({
  page,
  dataPageId,
}: Readonly<{
  page: Page;
  dataPageId: DataPage.Id;
}>): Promise<() => Promise<ReadonlyMap<string, CachedPictureDraftRead>>> {
  const supabaseOrigin = new URL(getSupabaseUrlFromEnv()).origin;
  const pageFilter = `eq.${dataPageId}`;
  const cachedReads = new Map<string, CachedPictureDraftRead>();
  const isFixtureRead = (url: URL) => {
    const isPage =
      url.pathname === "/rest/v1/data_pages" &&
      url.searchParams.get("id") === pageFilter;
    const isDraft =
      url.pathname === "/rest/v1/data_pages__drafts" &&
      url.searchParams.get("data_page_id") === pageFilter;
    return url.origin === supabaseOrigin && (isPage || isDraft);
  };
  await page.route(isFixtureRead, async (route) => {
    const request = route.request();
    const authorization = await request.headerValue("authorization");
    if (request.method() !== "GET" || !authorization?.startsWith("Bearer ")) {
      await route.fallback();
      return;
    }
    const response = await route.fetch();
    if (response.ok()) {
      cachedReads.set(request.url(), {
        bearerDigest: createHash("sha256").update(authorization).digest("hex"),
        body: await response.text(),
        contentType: response.headers()["content-type"] ?? "application/json",
        status: response.status(),
      });
    }
    await route.fulfill({ response });
  });
  return async () => {
    await page.unroute(isFixtureRead);
    return cachedReads;
  };
}

function _installOfflineReplay(
  reads: Array<[string, CachedPictureDraftRead]>,
): void {
  const browser: PictureDraftReplayWindow = window;
  const fetchFromNetwork = browser.fetch.bind(browser);
  const cached = new Map(reads);
  const replayedDraftSelects = new Set<string>();
  browser.replayedPictureDraftSelects = replayedDraftSelects;

  browser.fetch = async (input, init) => {
    const request = input instanceof Request ? input : undefined;
    const url = new URL(request?.url ?? String(input), location.href);
    const method = init?.method ?? request?.method ?? "GET";
    const response = cached.get(url.href);
    const isOfflineGet = !navigator.onLine && method.toUpperCase() === "GET";
    if (!isOfflineGet || response === undefined) {
      return fetchFromNetwork(input, init);
    }
    const headers = new Headers(init?.headers ?? request?.headers);
    const authorization = headers.get("authorization");
    if (!authorization?.startsWith("Bearer ")) {
      return fetchFromNetwork(input, init);
    }
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(authorization),
    );
    const bearerDigest = Array.from(new Uint8Array(digest), (byte) => {
      return byte.toString(16).padStart(2, "0");
    }).join("");
    if (bearerDigest !== response.bearerDigest) {
      return fetchFromNetwork(input, init);
    }
    const select = url.searchParams.get("select");
    if (url.pathname === "/rest/v1/data_pages__drafts" && select !== null) {
      replayedDraftSelects.add(select);
    }
    return new Response(response.body, {
      status: response.status,
      headers: { "Content-Type": response.contentType },
    });
  };
}

async function _replayPictureDraftReadsOffline({
  page,
  cachedReads,
}: Readonly<{
  page: Page;
  cachedReads: ReadonlyMap<string, CachedPictureDraftRead>;
}>): Promise<() => Promise<string[]>> {
  // Vite does not run Workbox in development. Serve this page's cached reads
  // before the browser needs a network connection to make the request.
  await page.evaluate(_installOfflineReplay, [...cachedReads]);

  return () => {
    return page.evaluate(() => {
      const browser: PictureDraftReplayWindow = window;
      return [...(browser.replayedPictureDraftSelects ?? [])].sort();
    });
  };
}

async function _deferPictureDownloads({
  page,
  dataPageId,
  isOffline,
  until,
}: Readonly<{
  page: Page;
  dataPageId: DataPage.Id;
  isOffline: () => boolean;
  until: Promise<void>;
}>): Promise<Set<string>> {
  const downloads = new Set<string>();
  const pictureRequests = new RegExp(
    `/storage/v1/object/(?:authenticated/)?${DataPagePictures.BUCKET}/${dataPageId}/`,
  );
  // Keep the online downloads pending so their bytes never enter the cache.
  await page.route(pictureRequests, async (route) => {
    if (!isOffline()) {
      downloads.add(route.request().url());
      await until;
    }
    await route.fallback();
  });
  return downloads;
}

async function _leaveDraftWithPendingPictures(
  options: Readonly<{ page: Page; downloads: ReadonlySet<string> }>,
): Promise<void> {
  const { page, downloads } = options;
  await expect
    .poll(
      () => {
        return downloads.size;
      },
      { timeout: MEDIUM_WAIT },
    )
    .toBe(2);
  const content = page.getByLabel("Page content");
  await expect(
    content.locator('[data-page-picture-placeholder][aria-busy="true"]'),
  ).toHaveCount(2);
  await openDashboards(page);
  await expect(content).toHaveCount(0);
}

/**
 * Reopens a draft offline with its saved reads available and its pictures
 * uncached, then runs the offline picture scenario's assertions.
 */
export async function withOfflinePictureDraft(
  options: Readonly<OfflinePictureDraftOptions>,
): Promise<void> {
  const { page, context, dataPageId, openOnline, verify } = options;
  const release = Promise.withResolvers<void>();
  let offline = false;
  try {
    const finishCapturingDraftReads = await _capturePictureDraftReads({
      page,
      dataPageId,
    });
    const downloads = await _deferPictureDownloads({
      page,
      dataPageId,
      isOffline: () => {
        return offline;
      },
      until: release.promise,
    });
    await openOnline();
    await _leaveDraftWithPendingPictures({ page, downloads });
    const cachedReads = await finishCapturingDraftReads();
    await context.setOffline(true);
    await page.waitForFunction(() => {
      return !navigator.onLine;
    });
    offline = true;
    const readReplayedDraftSelects = await _replayPictureDraftReadsOffline({
      page,
      cachedReads,
    });
    await openPictureDraft({ page, dataPageId });
    await verify(readReplayedDraftSelects);
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    release.resolve();
    await context.setOffline(false);
  }
}
