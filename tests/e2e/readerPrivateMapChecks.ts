import { signInAtPath } from "./dataPagePublicLinkTestHelpers";
import { expect } from "./fixtures/e2e.fixture";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import { choosePageView } from "./readerScenarioFixtures";
import type { E2EWorkerDb } from "./fixtures/e2e.fixture";
import type { BrowserContext, Page } from "@playwright/test";

async function _watchMapQueries({
  page,
  datasetIds,
}: Readonly<{ page: Page; datasetIds: readonly string[] }>): Promise<void> {
  await page.addInitScript(
    (ids) => {
      const win = window as typeof window & { mapRowQueries: string[] };
      win.mapRowQueries = [];
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function captureRows(
        this: Worker,
        ...args: unknown[]
      ) {
        try {
          const payload = JSON.stringify(args[0]);
          if (
            payload &&
            ids.some((id) => {
              return payload.includes(id);
            }) &&
            /select|read_parquet|copy|arrow/i.test(payload)
          ) {
            win.mapRowQueries.push(payload);
          }
        } catch {
          // A non-JSON worker message is still passed to the worker unchanged.
        }
        post.apply(this, args as Parameters<typeof post>);
      } as typeof post;
    },
    [...datasetIds],
  );
}

function _watchMapRequests({
  page,
  datasetIds,
}: Readonly<{ page: Page; datasetIds: readonly string[] }>): string[] {
  const requests: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    const body = request.postData() ?? "";
    const namesDataset = datasetIds.some((id) => {
      return url.includes(id) || body.includes(id);
    });
    const loadsRows =
      /\.parquet(?:\?|$)|\/rows(?:\/|\?|$)|\/query(?:\/|\?|$)/i.test(url) ||
      /\b(select|read_parquet|copy)\b/i.test(body);
    if (namesDataset && loadsRows) {
      requests.push(url);
    }
  });
  return requests;
}

async function _expectNoMapRows({
  page,
  requests,
}: Readonly<{ page: Page; requests: readonly string[] }>): Promise<void> {
  expect(requests).toEqual([]);
  expect(
    await page.evaluate(() => {
      return (window as typeof window & { mapRowQueries: string[] })
        .mapRowQueries;
    }),
  ).toEqual([]);
}

/** Waits for the readable map source to reach the local catalog. */
export async function replicateReadableMapDataset({
  context,
  e2eWorkerDb,
  readableId,
}: Readonly<{
  context: BrowserContext;
  e2eWorkerDb: E2EWorkerDb;
  readableId: string;
}>): Promise<void> {
  const syncPage = await context.newPage();
  const replication = syncPage.waitForResponse(
    (response) => {
      return (
        response.url().includes(readableId) &&
        response.url().includes(".parquet") &&
        response.ok()
      );
    },
    { timeout: MEDIUM_WAIT },
  );
  await signInAtPath({
    page: syncPage,
    path: `/${e2eWorkerDb.workspaceSlug}`,
    user: e2eWorkerDb.secondaryUser,
  });
  await replication;
  await expect
    .poll(
      async () => {
        return await syncPage.evaluate(async (datasetId) => {
          const clientPath =
            "/src/clients/datasets/LocalDatasetClient/LocalDatasetClient.ts";
          const { LocalDatasetClient } = await import(
            /* @vite-ignore */ clientPath
          );
          return Boolean(await LocalDatasetClient.getById({ id: datasetId }));
        }, readableId);
      },
      { timeout: MEDIUM_WAIT },
    )
    .toBe(true);
  await syncPage.close();
}

type ReaderCheck = {
  context: BrowserContext;
  e2eWorkerDb: E2EWorkerDb;
  datasetIds: readonly string[];
  id: string;
};
/** A reader's map is drawn only after every dataset in it has been checked. */
export async function checkPrivateDraftMap({
  context,
  e2eWorkerDb,
  datasetIds,
  id,
}: Readonly<ReaderCheck>): Promise<void> {
  const page = await context.newPage();
  await _watchMapQueries({ page, datasetIds });
  const draftRequests = _watchMapRequests({ page, datasetIds });
  const path = `/${e2eWorkerDb.workspaceSlug}/dashboards/preview/${id}`;
  await page.goto(path);
  const article = page.getByRole("article");
  const unavailable = article.getByRole("region", {
    name: "Not available",
  });
  await expect(unavailable).toBeVisible({ timeout: MEDIUM_WAIT });
  expect(
    Math.abs((await unavailable.boundingBox())!.height - 360),
  ).toBeLessThanOrEqual(1);
  await expect(article.getByText("Confidential map title")).toHaveCount(0);
  await _expectNoMapRows({ page, requests: draftRequests });
}

/** A reader's map is drawn only after every dataset in it has been checked. */
export async function checkPrivateEditorMap({
  context,
  e2eWorkerDb,
  datasetIds,
  id,
}: Readonly<ReaderCheck>): Promise<void> {
  const editor = await context.newPage();
  await _watchMapQueries({ page: editor, datasetIds });
  await editor.goto(`/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${id}`);
  await expect(editor.getByRole("radio", { name: "Edit" })).toBeChecked({
    timeout: MEDIUM_WAIT,
  });
  await expect(editor.getByRole("button", { name: "Edit map" })).toBeVisible({
    timeout: MEDIUM_WAIT,
  });
  await expect(
    editor.getByText(
      "You don't have access to this map. Ask its owner to share it with you.",
    ),
  ).toBeVisible({ timeout: MEDIUM_WAIT });
  await editor.evaluate(() => {
    (
      window as typeof window & { mapRowQueries: string[] }
    ).mapRowQueries.length = 0;
  });
  const editorRequests = _watchMapRequests({ page: editor, datasetIds });
  await choosePageView(editor, "reader");
  const reader = editor.getByRole("article");
  const editorUnavailable = reader.getByRole("region", {
    name: "Not available",
  });
  await expect(editorUnavailable).toBeVisible({ timeout: MEDIUM_WAIT });
  expect(
    Math.abs((await editorUnavailable.boundingBox())!.height - 360),
  ).toBeLessThanOrEqual(1);
  await expect(reader.getByText("Confidential map title")).toHaveCount(0);
  await _expectNoMapRows({ page: editor, requests: editorRequests });
}
