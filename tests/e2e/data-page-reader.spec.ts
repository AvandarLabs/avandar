/** Reader filters use the author's defaults without changing them. */
import { writeFile } from "node:fs/promises";
import { expect, test } from "./fixtures/e2e.fixture";
import { test as viewerTest } from "./fixtures/e2eWithGlobalViewerMembership.fixture";
import { assignE2ESecondaryMemberBuiltinRoleGroup, restoreE2ESecondaryMemberRoleGroup } from "./helpers/assignE2ESecondaryMemberRole";
import { deleteDatasetFixture } from "./helpers/deleteDatasetFixture";
import { deleteMapsByIds } from "./helpers/deleteMapsByIds";
import { seedAvaMap } from "./helpers/seedAvaMap";
import { seedDatasetForMap } from "./helpers/seedDatasetForMap";
import { provisionFreshE2EWorkspaceForOwner, purgeE2EWorkspacesForOwner } from "./setup/e2eTestWorkspaceLifecycle";
import { signInAtPath, withDataPageContext } from "./dataPagePublicLinkTestHelpers";
import { AREA, createCanvasPage, makeLine, narrowCanvasPage } from "./helpers/dataPageCanvasHelpers";
import { dragBlock, getPointIn } from "./helpers/dataPageLayoutHelpers";
import { openDevDataPage } from "./helpers/openDevDataPage";
import { getDifferentPixelShare } from "./helpers/getDifferentPixelShare";
import { readBlockBoxes } from "./helpers/readBlockBoxes";
import { seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import { importCsvRows } from "./helpers/pageFilters/importCsvRows";
import { getPageFilterBlock, PAGE_FILTER_BLOCK_IDS } from "./helpers/pageFilters/pageFilterBlocksHelpers";
import { addCountyFilter, chooseCounty } from "./helpers/pageFilters/pageFilterControlsHelpers";
import { CASE_ROWS } from "./helpers/pageFilters/pageFilterRowsHelpers";
import { setUpPageFilterSuite } from "./helpers/pageFilters/setUpPageFilterSuite";
import { deleteDataPagesByIds, seedDataPage } from "./helpers/seedDataPage";
import { createE2ESupabaseViewerClient } from "./helpers/supabase";
import { createSupabaseAdminClient, getDatasetParquetObjectPath, getWorkspaceIdBySlug, WORKSPACES_STORAGE_BUCKET } from "./helpers/supabaseAdminClient";
import { MEDIUM_WAIT } from "./helpers/timeouts";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Locator, Page } from "@playwright/test";

const ROWS = [...CASE_ROWS, { county: "Alpine", date: "2020-01-01", cases: 13 }];

function _total(county: string): string {
  return String(ROWS.filter((row) => row.county === county).reduce((sum, row) => sum + row.cases, 0));
}

async function _makeFullReaderDocument(page: Page, gadget: DataPageDocument.GadgetBlock): Promise<DataPageDocument.T> {
  return await page.evaluate(async (liveGadget) => {
    const fixturePath = "/shared/models/DataPage/DataPageDocument/fixtures/makeFullDataPage.ts";
    const readerPath = "/shared/models/DataPage/reader/makeReaderDocument/makeReaderDocument.ts";
    const { makeFullDataPage } = await import(/* @vite-ignore */ fixturePath);
    const { makeReaderDocument } = await import(/* @vite-ignore */ readerPath);
    return makeReaderDocument(makeFullDataPage({ gadget: liveGadget }));
  }, gadget);
}

function _emptyDocument(): DataPageDocument.T {
  return {
    version: 1,
    header: { title: "Private draft" },
    style: { width: "standard", theme: "default", typography: "system" },
    filters: [],
    fieldLinks: [],
    blocks: [{ type: "paragraph", id: "intro", content: [{ type: "text", text: "Private introduction" }] }],
  };
}

async function _watchMapQueries(page: Page, datasetIds: readonly string[]): Promise<void> {
  await page.addInitScript((ids) => {
    const win = window as typeof window & { mapRowQueries: string[] };
    win.mapRowQueries = [];
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function captureRows(this: Worker, ...args: unknown[]) {
      try {
        const payload = JSON.stringify(args[0]);
        if (payload && ids.some((id) => payload.includes(id)) && /select|read_parquet|copy|arrow/i.test(payload)) {
          win.mapRowQueries.push(payload);
        }
      } catch {
        // A non-JSON worker message is still passed to the worker unchanged.
      }
      post.apply(this, args as Parameters<typeof post>);
    } as typeof post;
  }, [...datasetIds]);
}

function _watchMapRequests(page: Page, datasetIds: readonly string[]): string[] {
  const requests: string[] = [];
  page.on("request", (request) => {
    const url = request.url();
    const body = request.postData() ?? "";
    const namesDataset = datasetIds.some((id) => url.includes(id) || body.includes(id));
    const loadsRows = /\.parquet(?:\?|$)|\/rows(?:\/|\?|$)|\/query(?:\/|\?|$)/i.test(url) || /\b(select|read_parquet|copy)\b/i.test(body);
    if (namesDataset && loadsRows) {
      requests.push(url);
    }
  });
  return requests;
}

async function _expectNoMapRows(page: Page, requests: readonly string[]): Promise<void> {
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => (window as typeof window & { mapRowQueries: string[] }).mapRowQueries)).toEqual([]);
}

async function _chooseView(page: Page, value: "reader" | "phone"): Promise<void> {
  const id = await page.locator(`input[value="${value}"]`).getAttribute("id");
  if (!id) {
    throw new Error(`Missing ${value} view control`);
  }
  await page.locator(`label[for="${id}"]`).click();
}

function _clearFilterDefaults(filter: DataPageDocument.Filter): DataPageDocument.Filter {
  switch (filter.mode) {
    case "select_single":
    case "select_multi":
      return { ...filter, defaults: [] };
    case "contains":
      return { ...filter, default: "" };
    case "date_range": {
      const { start: _start, end: _end, ...empty } = filter;
      return empty;
    }
  }
}

function _clearBlockFilterDefaults(blocks: readonly DataPageDocument.Block[]): void {
  blocks.forEach((block) => {
    if (block.type === "gadget" && block.ownFilters) {
      block.ownFilters = block.ownFilters.map(_clearFilterDefaults);
    } else if (block.type === "row") {
      block.columns.forEach((column) => _clearBlockFilterDefaults(column.blocks));
    } else if (block.type === "canvas") {
      block.items.forEach((item) => _clearBlockFilterDefaults(item.blocks));
    } else if (block.type === "container") {
      _clearBlockFilterDefaults(block.blocks);
    }
  });
}

async function _tabTo(page: Page, target: Locator, browserName: string): Promise<void> {
  for (let index = 0; index < 80; index += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) {
      return;
    }
    await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  }
  throw new Error("Could not reach the control by keyboard");
}

async function _gapMidpoint(page: Page, first: string, second: string): Promise<number> {
  const a = await page.locator(`[data-tile-id="${first}"]:visible`).first().boundingBox();
  const b = await page.locator(`[data-tile-id="${second}"]:visible`).first().boundingBox();
  if (!a || !b) {
    throw new Error("Missing row columns");
  }
  return a.x < b.x ? (a.x + a.width + b.x) / 2 : (b.x + b.width + a.x) / 2;
}

async function _takeBlockPicture(
  page: Page,
  block: Locator,
  size: Readonly<{ width: number; height: number }>,
): Promise<{ image: Buffer; phase: object }> {
  const bottom = await block.evaluate((element) => {
    const root = element.closest<HTMLElement>(".ProseMirror") ?? element.closest<HTMLElement>("article");
    if (!root) {
      throw new Error("Missing page content root for block capture");
    }
    const value = root.style.getPropertyValue("padding-bottom");
    const priority = root.style.getPropertyPriority("padding-bottom");
    root.style.setProperty("padding-bottom", `${parseFloat(getComputedStyle(root).paddingBottom) + window.innerHeight}px`);
    return { value, priority };
  });
  let top: { value: string; priority: string; before: { x: number; y: number }; offset: number } | undefined;
  try {
    await block.evaluate((element) => {
      element.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    });
    await page.evaluate(async () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    await page.mouse.move(0, 0);
    top = await block.evaluate((element) => {
      const root = element.closest<HTMLElement>(".ProseMirror") ?? element.closest<HTMLElement>("article");
      if (!root) {
        throw new Error("Missing page content root for block capture");
      }
      const rect = element.getBoundingClientRect();
      const scale = window.devicePixelRatio;
      const offset = Math.ceil(rect.y * scale) / scale - rect.y;
      const value = root.style.getPropertyValue("padding-top");
      const priority = root.style.getPropertyPriority("padding-top");
      root.style.setProperty("padding-top", `${parseFloat(getComputedStyle(root).paddingTop) + offset}px`);
      return { value, priority, before: { x: rect.x, y: rect.y }, offset };
    });
    await page.evaluate(async () => new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    }));
    const capture = await block.evaluate((element, dimensions) => {
      const rect = element.getBoundingClientRect();
      const scale = window.devicePixelRatio;
      return {
        after: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        clip: {
          x: Math.floor(rect.x * scale) / scale + window.scrollX,
          y: Math.floor(rect.y * scale) / scale + window.scrollY,
          width: Math.ceil((dimensions.width + rect.x - Math.floor(rect.x * scale) / scale) * scale) / scale,
          height: Math.ceil((dimensions.height + rect.y - Math.floor(rect.y * scale) / scale) * scale) / scale,
        },
      };
    }, size);
    expect(Math.abs(capture.after.width - size.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(capture.after.height - size.height)).toBeLessThanOrEqual(1);
    return { image: await page.screenshot({ clip: capture.clip }), phase: { ...top, after: capture.after, clip: capture.clip } };
  } finally {
    await block.evaluate((element, saved) => {
      const root = element.closest<HTMLElement>(".ProseMirror") ?? element.closest<HTMLElement>("article");
      if (!root) {
        throw new Error("Missing page content root after block capture");
      }
      [
        { name: "padding-top", style: saved.top },
        { name: "padding-bottom", style: saved.bottom },
      ].forEach(({ name, style }) => {
        if (!style) {
          return;
        }
        if (style.value) {
          root.style.setProperty(name, style.value, style.priority);
        } else {
          root.style.removeProperty(name);
        }
      });
    }, { top, bottom });
  }
}

async function _textDiagnostics(block: Locator): Promise<object> {
  return await block.evaluate((element) => {
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    let ancestor: Element | null = element;
    let nearestBackground = "transparent";
    while (ancestor) {
      const color = getComputedStyle(ancestor).backgroundColor;
      if (color !== "transparent" && color !== "rgba(0, 0, 0, 0)") {
        nearestBackground = color;
        break;
      }
      ancestor = ancestor.parentElement;
    }
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const textNode = walker.nextNode();
    const range = document.createRange();
    if (textNode) {
      range.selectNodeContents(textNode);
    }
    const text = textNode ? range.getBoundingClientRect() : null;
    return {
      x: rect.x, y: rect.y, width: rect.width, height: rect.height,
      textRange: text ? { x: text.x - rect.x, y: text.y - rect.y, width: text.width, height: text.height } : null,
      cite: Array.from(element.querySelectorAll("cite")).map((child) => {
        const citeStyle = getComputedStyle(child);
        const citeRect = child.getBoundingClientRect();
        return { text: child.textContent, x: citeRect.x - rect.x, y: citeRect.y - rect.y,
          width: citeRect.width, height: citeRect.height, font: citeStyle.font,
          fontFamily: citeStyle.fontFamily, fontSize: citeStyle.fontSize,
          fontWeight: citeStyle.fontWeight, fontStyle: citeStyle.fontStyle, color: citeStyle.color };
      }),
      font: style.font, fontFamily: style.fontFamily, fontSize: style.fontSize,
      fontWeight: style.fontWeight, fontKerning: style.fontKerning,
      fontVariantLigatures: style.fontVariantLigatures, fontOpticalSizing: style.fontOpticalSizing,
      lineHeight: style.lineHeight, letterSpacing: style.letterSpacing,
      color: style.color, background: style.backgroundColor, nearestBackground, direction: style.direction,
      textAlign: style.textAlign, padding: style.padding, margin: style.margin,
    };
  });
}

async function _expectCanvasPicture(page: Page): Promise<void> {
  const item = page.locator('[data-tile-id="picture-item"]:visible').first();
  await expect(item.locator("img[data-page-picture]")).toBeVisible();
  const dimensions = await item.evaluate((element) => {
    const itemBox = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    const picture = element.querySelector("img[data-page-picture]")!.getBoundingClientRect();
    return {
      innerWidth: itemBox.width - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth) - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight),
      innerHeight: itemBox.height - parseFloat(style.borderTopWidth) - parseFloat(style.borderBottomWidth) - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom),
      pictureWidth: picture.width,
      pictureHeight: picture.height,
    };
  });
  expect(Math.abs(dimensions.innerWidth - dimensions.pictureWidth)).toBeLessThanOrEqual(1);
  expect(Math.abs(dimensions.innerHeight - dimensions.pictureHeight)).toBeLessThanOrEqual(1);
}

async function _expectSurfaces(page: Page): Promise<void> {
  const surfaces = await Promise.all(["subtle", "neutral"].map(async (surface) => {
    return page.locator(`[data-tile-id="surface-${surface}"]:visible`).first().evaluate((element) => {
      const background = getComputedStyle(element).backgroundColor;
      const color = getComputedStyle(element.querySelector("p")!).color;
      const luminance = (value: string) => {
        const channels = value.match(/[\d.]+/g)!.slice(0, 3).map(Number).map((channel) => {
          const component = channel / 255;
          return component <= 0.04045 ? component / 12.92 : ((component + 0.055) / 1.055) ** 2.4;
        });
        return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
      };
      const values = [luminance(background), luminance(color)].sort((a, b) => b - a);
      return { background, contrast: (values[0]! + 0.05) / (values[1]! + 0.05) };
    });
  }));
  expect(surfaces[0]!.background).not.toBe(surfaces[1]!.background);
  surfaces.forEach(({ contrast }) => expect(contrast).toBeGreaterThanOrEqual(4.5));
}

test.describe("reader filters", () => {
  const { withPage } = setUpPageFilterSuite({ caseRows: ROWS });

  test("reader choices reset and reload to the author's county", async ({ browser, baseURL, e2eWorkerDb }) => {
    await withPage({ browser, baseURL, e2eWorkerDb, run: async (editor, devPage) => {
      await addCountyFilter(editor);
      await chooseCounty({ page: editor, county: "Kern" });
      const document = await devPage.read();
      expect(document.filters).toMatchObject([{ defaults: ["Kern"] }]);
      document.blocks = document.blocks.filter((block) => "id" in block && block.id === PAGE_FILTER_BLOCK_IDS.total);
      const admin = createSupabaseAdminClient();
      const workspaceId = await getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: e2eWorkerDb.workspaceSlug });
      const id = await seedDataPageWithDraft({ admin, workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, document });
      try {
        const reader = await editor.context().newPage();
        await reader.goto(`/${e2eWorkerDb.workspaceSlug}/dashboards/preview/${id}`);
        const total = getPageFilterBlock({ page: reader, name: "total" });
        await expect(total.getByText(_total("Kern"), { exact: true })).toBeVisible({ timeout: MEDIUM_WAIT });
        await reader.getByRole("button", { name: "county, Kern" }).click();
        await reader.getByRole("option", { name: "Alpine", exact: true }).click();
        await chooseCounty({ page: reader, county: "Kern" });
        await expect(total.getByText(_total("Alpine"), { exact: true })).toBeVisible({ timeout: MEDIUM_WAIT });
        await reader.getByRole("button", { name: "Reset", exact: true }).click();
        await expect(total.getByText(_total("Kern"), { exact: true })).toBeVisible({ timeout: MEDIUM_WAIT });
        await reader.getByRole("button", { name: "county, Kern" }).click();
        await reader.getByRole("option", { name: "Alpine", exact: true }).click();
        await chooseCounty({ page: reader, county: "Kern" });
        await expect(total.getByText(_total("Alpine"), { exact: true })).toBeVisible({ timeout: MEDIUM_WAIT });
        await reader.reload();
        await expect(total.getByText(_total("Kern"), { exact: true })).toBeVisible({ timeout: MEDIUM_WAIT });
      } finally {
        await deleteDataPagesByIds({ admin, dataPageIds: [id] });
      }
    } });
  });

  (["narrow", "standard", "full"] as const).forEach((width) => {
    ([undefined, "ar"] as const).forEach((language) => {
      test(`reader matches editor blocks at ${width} width in ${language ?? "en"}`, async ({ browser, baseURL, e2eWorkerDb }, testInfo) => {
        await withPage({ browser, baseURL, e2eWorkerDb, language, deviceScaleFactor: 1, numberOnly: true, run: async (editor, devPage) => {
          await editor.setViewportSize({ width: 1440, height: 900 });
          const liveDocument = await devPage.read();
          const number = liveDocument.blocks.find((block) => block.type === "gadget" && block.kind === "number");
          if (!number || number.type !== "gadget") {
            throw new Error("Missing live number fixture");
          }
          const fixtureDocument = await _makeFullReaderDocument(editor, number);
          fixtureDocument.style.width = width;
          fixtureDocument.filters = fixtureDocument.filters.map(_clearFilterDefaults);
          _clearBlockFilterDefaults(fixtureDocument.blocks);
          const urlPicture = fixtureDocument.blocks.find((block) => block.type === "image" && block.id === "image-url");
          if (!urlPicture || urlPicture.type !== "image") {
            throw new Error("Missing URL picture fixture");
          }
          urlPicture.alt = "A clinic";
          const four = fixtureDocument.blocks.find((block) => block.type === "row" && block.id === "row-four");
          const canvas = fixtureDocument.blocks.find((block) => block.type === "canvas" && block.id === "canvas-1");
          if (!four || four.type !== "row" || !canvas || canvas.type !== "canvas") {
            throw new Error("Missing layout fixture");
          }
          fixtureDocument.blocks.push({
            type: "row", id: "row-aligned", wide: true,
            columns: [300, 900].map((columnWidth, index) => ({
              id: `aligned-column-${index}`, width: columnWidth,
              blocks: [{ ...number, id: `aligned-number-${index}` }],
            })),
          });
          canvas.items.push({ id: "picture-item", x: 100, y: 80, width: 300, height: 180, blocks: [{ type: "image", id: "canvas-picture", picture: { url: "https://example.org/image.png" }, alt: "Canvas picture" }] });
          (["subtle", "neutral"] as const).forEach((surface) => {
            fixtureDocument.blocks.push({ type: "container", id: `surface-${surface}`, surface, blocks: [{ type: "paragraph", id: `surface-text-${surface}`, content: [{ type: "text", text: `${surface} surface` }] }] });
          });
          const admin = createSupabaseAdminClient();
          const workspaceId = await getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: e2eWorkerDb.workspaceSlug });
          const id = await seedDataPageWithDraft({ admin, workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, document: fixtureDocument });
          try {
            const page = await editor.context().newPage();
            await page.setViewportSize({ width: 1440, height: 900 });
            await page.route("https://example.org/**", async (route) => {
              await route.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aLsAAAAASUVORK5CYII=", "base64") });
            });
            await page.goto(`/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${id}`);
            await expect(page.locator(".ProseMirror")).toBeVisible({ timeout: MEDIUM_WAIT });
            expect(Math.abs(await _gapMidpoint(page, "column-four-1", "column-four-2") - await _gapMidpoint(page, "aligned-column-0", "aligned-column-1"))).toBeLessThanOrEqual(1);
            await _expectSurfaces(page);
            await _expectCanvasPicture(page);
            const editorRoot = page.locator(".ProseMirror");
            const previousReadOnly = await editorRoot.getAttribute("aria-readonly");
            await editorRoot.evaluate((element) => element.setAttribute("aria-readonly", "true"));
            await expect(page.getByText(String(ROWS.reduce((sum, row) => sum + row.cases, 0))).first()).toBeVisible({ timeout: MEDIUM_WAIT });
            await page.evaluate(async () => document.fonts.ready);
            await page.mouse.move(0, 0);
            const editorBoxes = await readBlockBoxes(page);
            expect(editorBoxes.length).toBeGreaterThan(0);
            const pictures = new Map<string, Buffer>();
            const editorText = new Map<string, object>();
            const editorPhases = new Map<string, object>();
            for (const box of editorBoxes) {
              const block = page.locator(`[data-tile-id="${box.id}"]:visible`).first();
              const captured = await _takeBlockPicture(page, block, box);
              pictures.set(box.id, captured.image);
              editorPhases.set(box.id, captured.phase);
              if (/^(heading|paragraph|list|quote|code)/.test(box.id)) {
                editorText.set(box.id, await _textDiagnostics(block));
              }
            }
            await editorRoot.evaluate((element, previous) => {
              if (previous === null) {
                element.removeAttribute("aria-readonly");
              } else {
                element.setAttribute("aria-readonly", previous);
              }
            }, previousReadOnly);
            await _chooseView(page, "reader");
            const article = page.getByRole("article");
            await expect(article).toBeVisible({ timeout: MEDIUM_WAIT });
            await expect(article.getByText(String(ROWS.reduce((sum, row) => sum + row.cases, 0))).first()).toBeVisible({ timeout: MEDIUM_WAIT });
            await page.evaluate(async () => document.fonts.ready);
            await page.mouse.move(0, 0);
            expect(Math.abs(await _gapMidpoint(page, "column-four-1", "column-four-2") - await _gapMidpoint(page, "aligned-column-0", "aligned-column-1"))).toBeLessThanOrEqual(1);
            await _expectSurfaces(page);
            await _expectCanvasPicture(page);
            const readerBoxes = await readBlockBoxes(page);
            expect(readerBoxes.map((box) => box.id).toSorted()).toEqual(editorBoxes.map((box) => box.id).toSorted());
            const blankPage = await page.context().newPage();
            const differences: object[] = [];
            const measurements: object[] = [];
            for (const box of readerBoxes) {
              const original = editorBoxes.find((item) => item.id === box.id)!;
              const delta = Object.fromEntries((["x", "y", "width", "height"] as const).map((key) => [key, box[key] - original[key]]));
              const block = page.locator(`[data-tile-id="${box.id}"]:visible`).first();
              const captured = await _takeBlockPicture(page, block, original);
              const second = captured.image;
              const first = pictures.get(box.id)!;
              const share = await getDifferentPixelShare({ blankPage, first, second });
              measurements.push({ id: box.id, delta, share, editorPhase: editorPhases.get(box.id), readerPhase: captured.phase });
              if (share > 0.002 || Object.values(delta).some((value) => Math.abs(value) > 1)) {
                const name = box.id.replace(/[^a-zA-Z0-9_-]/g, "_");
                const firstPath = testInfo.outputPath(`${name}-editor.png`);
                const secondPath = testInfo.outputPath(`${name}-reader.png`);
                await writeFile(firstPath, first);
                await writeFile(secondPath, second);
                await testInfo.attach(`${box.id}-editor`, { path: firstPath, contentType: "image/png" });
                await testInfo.attach(`${box.id}-reader`, { path: secondPath, contentType: "image/png" });
                differences.push({ id: box.id, delta, share, ...(editorText.has(box.id) ? { editorText: editorText.get(box.id), readerText: await _textDiagnostics(block) } : {}) });
              }
            }
            await blankPage.close();
            await testInfo.attach("parity-measurements", { body: JSON.stringify(measurements, null, 2), contentType: "application/json" });
            expect(differences).toEqual([]);
          } finally {
            await deleteDataPagesByIds({ admin, dataPageIds: [id] });
          }
        } });
      });
    });
  });

  ([undefined, "ar"] as const).forEach((language) => {
    test(`phone reader fits blocks and keeps number order in ${language ?? "en"}`, async ({ browser, baseURL, e2eWorkerDb }) => {
      await withPage({ browser, baseURL, e2eWorkerDb, language, hasTouch: true, run: async (editor, devPage) => {
        const liveDocument = await devPage.read();
        const number = liveDocument.blocks.find((block) => block.type === "gadget" && block.kind === "number");
        if (!number || number.type !== "gadget") {
          throw new Error("Missing live number fixture");
        }
        const fixtureDocument = await _makeFullReaderDocument(editor, number);
        const row = fixtureDocument.blocks.find((block) => block.type === "row" && block.id === "row-four");
        if (!row || row.type !== "row") {
          throw new Error("Missing four-number row");
        }
        fixtureDocument.blocks.push({ type: "paragraph", id: "arabic-paragraph", content: [{ type: "text", text: "هذا نص باللغة العربية" }] });
        fixtureDocument.blocks.push({
          ...structuredClone(row),
          id: "row-three",
          columns: row.columns.slice(0, 3).map((column, index) => ({
            ...column,
            id: `column-three-${index}`,
            width: 400,
            blocks: column.blocks.map((block) => ({ ...block, id: `number-three-${index}` })),
          })),
        });
        const admin = createSupabaseAdminClient();
        const workspaceId = await getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: e2eWorkerDb.workspaceSlug });
        const id = await seedDataPageWithDraft({ admin, workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, document: fixtureDocument });
        try {
          const page = await editor.context().newPage();
          await page.setViewportSize({ width: 375, height: 667 });
          await page.route("https://example.org/**", async (route) => {
            await route.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aLsAAAAASUVORK5CYII=", "base64") });
          });
          await page.goto(`/${e2eWorkerDb.workspaceSlug}/dashboards/preview/${id}`);
          const article = page.getByRole("article");
          await expect(article).toBeVisible({ timeout: MEDIUM_WAIT });
          await expect(article.getByText(String(ROWS.reduce((sum, row) => sum + row.cases, 0))).first()).toBeVisible({ timeout: MEDIUM_WAIT });
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(await page.evaluate(() => document.documentElement.clientWidth));
          const overflowing = await article.locator("[data-tile-id]:visible").evaluateAll((elements) => elements.filter((element) => !element.querySelector("table") && element.scrollWidth > element.clientWidth).map((element) => element.getAttribute("data-tile-id")));
          expect(overflowing).toEqual([]);
          const boxes = await Promise.all([1, 2, 3, 4].map(async (index) => page.locator(`[data-tile-id="gadget-four-${index}"]`).boundingBox()));
          expect(boxes.every(Boolean)).toBe(true);
          expect(Math.abs(boxes[0]!.y - boxes[1]!.y)).toBeLessThanOrEqual(1);
          expect(Math.abs(boxes[2]!.y - boxes[3]!.y)).toBeLessThanOrEqual(1);
          expect(boxes[2]!.y).toBeGreaterThan(boxes[0]!.y);
          if (language === "ar") {
            expect(boxes[0]!.x).toBeGreaterThan(boxes[1]!.x);
          }
          const orderedIds = fixtureDocument.blocks.flatMap((block) => "id" in block ? [block.id] : []);
          const positions = await Promise.all(orderedIds.map(async (blockId) => page.locator(`[data-tile-id="${blockId}"]:visible`).first().boundingBox()));
          const tops = positions.filter((position) => position !== null).map((position) => position.y);
          expect(tops).toEqual([...tops].sort((a, b) => a - b));
          const canvasFirst = await page.locator('[data-tile-id="gadget-canvas-map"]:visible').boundingBox();
          const canvasSecond = await page.locator('[data-tile-id="canvas-text"]:visible').boundingBox();
          expect(canvasFirst!.y).toBeLessThan(canvasSecond!.y);
          if (!language) {
            const alignment = await page.locator('[data-tile-id="arabic-paragraph"]:visible').evaluate((element) => {
              const range = document.createRange();
              range.selectNodeContents(element);
              return { textRight: range.getBoundingClientRect().right, blockRight: element.getBoundingClientRect().right };
            });
            expect(Math.abs(alignment.textRight - alignment.blockRight)).toBeLessThanOrEqual(1);
          }
          const third = await page.locator('[data-tile-id="number-three-2"]').boundingBox();
          const rowBox = await page.locator('[data-tile-id="row-three"]').boundingBox();
          expect(third).not.toBeNull();
          expect(rowBox).not.toBeNull();
          expect(Math.abs(third!.width - rowBox!.width)).toBeLessThanOrEqual(1);
        } finally {
          await deleteDataPagesByIds({ admin, dataPageIds: [id] });
        }
      } });
    });
  });

  test("a chart link places and focuses the chart below the filter bar", async ({ browser, baseURL, e2eWorkerDb }) => {
    await withPage({ browser, baseURL, e2eWorkerDb, run: async (editor, devPage) => {
      await addCountyFilter(editor);
      await chooseCounty({ page: editor, county: "Kern" });
      const document = await devPage.read();
      document.blocks.unshift({ type: "image", id: "link-picture", picture: { url: "https://example.org/image.png" }, alt: "A picture" });
      const admin = createSupabaseAdminClient();
      const workspaceId = await getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: e2eWorkerDb.workspaceSlug });
      const id = await seedDataPageWithDraft({ admin, workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, document });
      try {
        const page = await editor.context().newPage();
        await page.route("https://example.org/**", async (route) => {
          await route.fulfill({ contentType: "image/png", body: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aLsAAAAASUVORK5CYII=", "base64") });
        });
        const path = `/${e2eWorkerDb.workspaceSlug}/dashboards/preview/${id}`;
        await page.goto(`${path}?tile=${PAGE_FILTER_BLOCK_IDS.beds}`);
        const chart = getPageFilterBlock({ page, name: "beds" });
        await expect(chart.getByText("Beds by county")).toBeInViewport({ timeout: MEDIUM_WAIT });
        await expect(chart).toBeFocused();
        const chartBox = await chart.boundingBox();
        const barBox = await page.getByRole("group", { name: "Page filters" }).boundingBox();
        expect(chartBox!.y).toBeGreaterThanOrEqual(barBox!.y + barBox!.height);
        const other = await editor.context().newPage();
        await other.goto(`${path}?tile=missing-block`);
        await expect(other.getByRole("heading", { name: "Test page" })).toBeInViewport({ timeout: MEDIUM_WAIT });
      } finally {
        await deleteDataPagesByIds({ admin, dataPageIds: [id] });
      }
    } });
  });

  test("a touch phone reads the edit address while a narrow mouse window edits", async ({ browser, baseURL, e2eWorkerDb }) => {
    await withPage({ browser, baseURL, e2eWorkerDb, run: async (editor, devPage) => {
      const document = await devPage.read();
      const admin = createSupabaseAdminClient();
      const workspaceId = await getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: e2eWorkerDb.workspaceSlug });
      const id = await seedDataPageWithDraft({ admin, workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, document });
      const storageState = await editor.context().storageState();
      const phone = await browser.newContext({ baseURL, storageState, hasTouch: true, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } });
      const mouse = await browser.newContext({ baseURL, storageState, viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } });
      try {
        const path = `/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${id}`;
        const phonePage = await phone.newPage();
        await phonePage.goto(path);
        await expect(phonePage.getByRole("article")).toBeVisible({ timeout: MEDIUM_WAIT });
        await expect(phonePage.getByText("Open this page on a computer to edit it.")).toBeVisible();
        const mousePage = await mouse.newPage();
        await mousePage.goto(path);
        await expect(mousePage.getByLabel("Page content")).toBeVisible({ timeout: MEDIUM_WAIT });
      } finally {
        await phone.close();
        await mouse.close();
        await deleteDataPagesByIds({ admin, dataPageIds: [id] });
      }
    } });
  });

  (["pointer", "keyboard"] as const).forEach((input) => {
    test(`phone view keeps the chart in frame with ${input} controls`, async ({ browser, baseURL, e2eWorkerDb, browserName }) => {
      await withPage({ browser, baseURL, e2eWorkerDb, run: async (editor, sourcePage) => {
        const document = await sourcePage.read();
        const shares = document.blocks.find((block) => "id" in block && block.id === PAGE_FILTER_BLOCK_IDS.shares);
        const months = document.blocks.find((block) => "id" in block && block.id === PAGE_FILTER_BLOCK_IDS.months);
        if (!shares || !months) {
          throw new Error("Missing chart fixtures");
        }
        const page = await editor.context().newPage();
        await page.setViewportSize({ width: 1440, height: 900 });
        await openDevDataPage(page, { e2eWorkerDb, authenticatedTab: editor, blocks: [
          makeLine({ id: "before-charts", text: "Before the charts" }),
          { type: "row", id: "preview-row", columns: [
            { id: "preview-column-1", width: 600, blocks: [shares] },
            { id: "preview-column-2", width: 600, blocks: [months] },
          ] },
          makeLine({ id: "after-charts", text: "After the charts" }),
        ] });
        const chart = getPageFilterBlock({ page, name: "shares" });
        await chart.scrollIntoViewIfNeeded();
        await expect(chart).toBeInViewport();
        if (input === "pointer") {
          await _chooseView(page, "phone");
        } else {
          await _tabTo(page, page.getByRole("radio", { name: "Edit", exact: true }), browserName);
          await page.keyboard.press("ArrowRight");
          await page.keyboard.press("ArrowRight");
        }
        const frame = page.getByRole("region", { name: "Phone view" });
        await expect(frame).toBeVisible({ timeout: MEDIUM_WAIT });
        const first = frame.locator(`[data-tile-id="${PAGE_FILTER_BLOCK_IDS.shares}"]`);
        const second = frame.locator(`[data-tile-id="${PAGE_FILTER_BLOCK_IDS.months}"]`);
        await expect(first).toBeInViewport();
        await expect(second).toBeVisible();
        const firstBox = await first.boundingBox();
        const secondBox = await second.boundingBox();
        expect(firstBox).not.toBeNull();
        expect(secondBox).not.toBeNull();
        expect(Math.abs(firstBox!.x - secondBox!.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(firstBox!.width - secondBox!.width)).toBeLessThanOrEqual(1);
        expect(secondBox!.y).toBeGreaterThanOrEqual(firstBox!.y + firstBox!.height - 1);
        const back = page.getByRole("button", { name: "Back to editing" });
        if (input === "pointer") {
          await back.click();
        } else {
          await _tabTo(page, back, browserName);
          await page.keyboard.press("Enter");
        }
        await expect(chart).toBeInViewport();
      } });
    });
  });
  test("a paragraph dropped on the third number enters its column at 500 pixels", async ({ browser, baseURL, e2eWorkerDb }) => {
    await withPage({ browser, baseURL, e2eWorkerDb, run: async (editor, sourcePage) => {
      const source = await sourcePage.read();
      const number = source.blocks.find((block) => block.type === "gadget" && block.kind === "number");
      if (!number || number.type !== "gadget") {
        throw new Error("Missing live number fixture");
      }
      const page = await editor.context().newPage();
      await page.setViewportSize({ width: 500, height: 900 });
      const devPage = await openDevDataPage(page, { e2eWorkerDb, authenticatedTab: editor, blocks: [
        { type: "row", id: "numbers", columns: [0, 1, 2].map((index) => ({ id: `number-column-${index}`, width: 400, blocks: [{ ...number, id: `number-${index}` }] })) },
        makeLine({ id: "move-me", text: "Move this paragraph" }),
      ] });
      const first = await page.locator('[data-tile-id="number-0"]').boundingBox();
      const second = await page.locator('[data-tile-id="number-1"]').boundingBox();
      const third = page.locator('[data-tile-id="number-2"]');
      expect(Math.abs(first!.y - second!.y)).toBeLessThanOrEqual(1);
      expect((await third.boundingBox())!.y).toBeGreaterThan(first!.y);
      await dragBlock(page, { block: page.locator('[data-tile-id="move-me"]'), getTarget: () => getPointIn(third, { x: 0.5, y: 0.8 }) });
      const stored = await devPage.read();
      const row = stored.blocks.find((block) => block.type === "row" && block.id === "numbers");
      expect(row?.type === "row" && row.columns[2]!.blocks.some((block) => "id" in block && block.id === "move-me")).toBe(true);
    } });
  });

});

viewerTest("only the author receives a shared page's draft", async ({ browser, baseURL, e2eWorkerDb, e2eViewerMembership }) => {
  const { admin, workspaceId, viewerUserId } = e2eViewerMembership;
  const document = _emptyDocument();
  const secret = "Private paragraph visible only to the author";
  document.blocks.unshift({ type: "paragraph", id: "private-paragraph", content: [{ type: "text", text: secret }] });
  const id = await seedDataPage({ admin, workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, name: document.header.title, visibility: "workspace", snapshotRevision: crypto.randomUUID() });
  await admin.from("data_pages").update({ config: {} }).eq("id", id).throwOnError();
  await admin.from("data_pages__drafts").insert({ data_page_id: id, document, revision: 1 }).throwOnError();
  const { error } = await admin.from("resource_shares").insert({ resource_type: "data_page", resource_id: id, workspace_id: workspaceId, principal_type: "user", principal_id: viewerUserId, role: "viewer" });
  if (error) {
    throw error;
  }
  const author = await browser.newContext({ baseURL });
  const viewer = await browser.newContext({ baseURL });
  try {
    const path = `/${e2eWorkerDb.workspaceSlug}/dashboards/preview/${id}`;
    const authorPage = await author.newPage();
    await signInAtPath({ page: authorPage, path, user: e2eWorkerDb.primaryUser });
    await expect(authorPage.getByText(secret)).toBeVisible({ timeout: MEDIUM_WAIT });
    await expect(authorPage.getByText("Draft. Only people who can edit this page can see it.")).toBeVisible();
    const viewerPage = await viewer.newPage();
    const responses: Promise<string>[] = [];
    viewerPage.on("response", (response) => {
      responses.push(response.text().catch(() => ""));
    });
    await signInAtPath({ page: viewerPage, path, user: e2eWorkerDb.secondaryUser });
    await expect(viewerPage.getByText("This page is not published yet")).toBeVisible({ timeout: MEDIUM_WAIT });
    expect((await Promise.all(responses)).join("\n")).not.toContain(secret);
  } finally {
    await author.close();
    await viewer.close();
    await admin.from("resource_shares").delete().eq("resource_type", "data_page").eq("resource_id", id).eq("principal_id", viewerUserId);
    await deleteDataPagesByIds({ admin, dataPageIds: [id] });
  }
});

viewerTest("an editor cannot load any layer or its title from a map with private data", async ({ browser, baseURL, e2eWorkerDb, e2eViewerMembership }) => {
  const { workspaceId, viewerUserId } = e2eViewerMembership;
  const admin = createSupabaseAdminClient();
  let readableId: string | undefined;
  let dataset: Awaited<ReturnType<typeof seedDatasetForMap>> | undefined;
  let mapId: string | undefined;
  let id: string | undefined;
  let role: Awaited<ReturnType<typeof assignE2ESecondaryMemberBuiltinRoleGroup>> | undefined;
  try {
    await importCsvRows({
      browser, baseURL, e2eWorkerDb, fileName: "reader-map-readable.csv",
      rows: [{ latitude: 35.37, longitude: -119.02, cases: 7 }],
      onDatasetCreated: (created) => { readableId = created; },
    });
    if (!readableId) {
      throw new Error("Missing readable map dataset");
    }
    role = await assignE2ESecondaryMemberBuiltinRoleGroup({ supabaseAdminClient: admin, workspaceId, viewerUserId, builtinName: "Global Editor" });
    dataset = await seedDatasetForMap({ admin, workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, name: "Private map source" });
    await admin.from("datasets").update({ is_restricted: true }).eq("id", dataset.id).throwOnError();
    await admin.from("resource_shares").insert({ resource_type: "dataset", resource_id: readableId, workspace_id: workspaceId, principal_type: "user", principal_id: viewerUserId, role: "viewer" }).throwOnError();
    const viewer = await createE2ESupabaseViewerClient(e2eWorkerDb.secondaryUser);
    const { data: readableRows, error: readError } = await viewer.storage.from(WORKSPACES_STORAGE_BUCKET).download(getDatasetParquetObjectPath({ workspaceId, datasetId: readableId }));
    expect(readError).toBeNull();
    expect(readableRows?.size).toBeGreaterThan(0);
    mapId = await seedAvaMap({
      admin, workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, name: "Private source map", sourceDataset: dataset,
      additionalSourceDatasets: [{ ...dataset, id: readableId, name: "Readable map source" }],
    });
    const document = _emptyDocument();
    document.blocks = [{ type: "gadget", id: "private-map", kind: "map", name: "Confidential map title", height: 360, settings: { mapId, view: { type: "saved" }, showLegend: true, isInteractive: true } }];
    id = await seedDataPageWithDraft({ admin, workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, document });
    await admin.from("resource_shares").insert({ resource_type: "data_page", resource_id: id, workspace_id: workspaceId, principal_type: "user", principal_id: viewerUserId, role: "editor" }).throwOnError();
    const datasetIds = [dataset.id, readableId];
    await withDataPageContext({ browser, baseURL, run: async (context) => {
    const syncPage = await context.newPage();
    const replication = syncPage.waitForResponse((response) => {
      return response.url().includes(readableId!) && response.url().includes(".parquet") && response.ok();
    }, { timeout: MEDIUM_WAIT });
    await signInAtPath({ page: syncPage, path: `/${e2eWorkerDb.workspaceSlug}`, user: e2eWorkerDb.secondaryUser });
    await replication;
    await expect.poll(async () => {
      return await syncPage.evaluate(async (datasetId) => {
        const clientPath = "/src/clients/datasets/LocalDatasetClient/LocalDatasetClient.ts";
        const { LocalDatasetClient } = await import(/* @vite-ignore */ clientPath);
        return Boolean(await LocalDatasetClient.getById({ id: datasetId }));
      }, readableId!);
    }, { timeout: MEDIUM_WAIT }).toBe(true);
    await syncPage.close();
    const page = await context.newPage();
    await _watchMapQueries(page, datasetIds);
    const draftRequests = _watchMapRequests(page, datasetIds);
    const path = `/${e2eWorkerDb.workspaceSlug}/dashboards/preview/${id}`;
    await page.goto(path);
    const article = page.getByRole("article");
    const unavailable = article.getByRole("region", { name: "Not available" });
    await expect(unavailable).toBeVisible({ timeout: MEDIUM_WAIT });
    expect(Math.abs((await unavailable.boundingBox())!.height - 360)).toBeLessThanOrEqual(1);
    await expect(article.getByText("Confidential map title")).toHaveCount(0);
    await _expectNoMapRows(page, draftRequests);
    const editor = await context.newPage();
    await _watchMapQueries(editor, datasetIds);
    await editor.goto(`/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${id}`);
    await expect(editor.getByRole("radio", { name: "Edit" })).toBeChecked({ timeout: MEDIUM_WAIT });
    await expect(editor.getByRole("button", { name: "Edit map" })).toBeVisible({ timeout: MEDIUM_WAIT });
    await expect(editor.getByText("You don't have access to this map. Ask its owner to share it with you.")).toBeVisible({ timeout: MEDIUM_WAIT });
    await editor.evaluate(() => { (window as typeof window & { mapRowQueries: string[] }).mapRowQueries.length = 0; });
    const editorRequests = _watchMapRequests(editor, datasetIds);
    await _chooseView(editor, "reader");
    const reader = editor.getByRole("article");
    const editorUnavailable = reader.getByRole("region", { name: "Not available" });
    await expect(editorUnavailable).toBeVisible({ timeout: MEDIUM_WAIT });
    expect(Math.abs((await editorUnavailable.boundingBox())!.height - 360)).toBeLessThanOrEqual(1);
    await expect(reader.getByText("Confidential map title")).toHaveCount(0);
    await _expectNoMapRows(editor, editorRequests);
    } });
  } finally {
    if (id) {
      await admin.from("resource_shares").delete().eq("resource_type", "data_page").eq("resource_id", id).eq("principal_id", viewerUserId);
      await deleteDataPagesByIds({ admin, dataPageIds: [id] });
    }
    if (mapId) {
      await deleteMapsByIds({ admin, mapIds: [mapId] });
    }
    if (dataset) {
      await deleteDatasetFixture({ admin, workspaceId, datasetId: dataset.id });
    }
    if (readableId) {
      await deleteDatasetFixture({ admin, workspaceId, datasetId: readableId });
    }
    if (role) {
      await restoreE2ESecondaryMemberRoleGroup({ supabaseAdminClient: admin, workspaceId, viewerUserId, ...role });
    }
  }
});

test("a person from another workspace cannot find a draft", async ({ browser, baseURL, e2eWorkerDb }) => {
  const admin = createSupabaseAdminClient();
  const workspaceId = await getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: e2eWorkerDb.workspaceSlug });
  const document = _emptyDocument();
  const id = await seedDataPageWithDraft({ admin, workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, document });
  const otherSlug = `${e2eWorkerDb.workspaceSlug}-reader-other`;
  const context = await browser.newContext({ baseURL });
  try {
    await provisionFreshE2EWorkspaceForOwner({ ownerEmail: e2eWorkerDb.secondaryUser.email, workspaceSlug: otherSlug });
    const page = await context.newPage();
    await signInAtPath({ page, path: `/${otherSlug}/dashboards/preview/${id}`, user: e2eWorkerDb.secondaryUser });
    await expect(page.getByText("Not Found", { exact: true })).toBeVisible({ timeout: MEDIUM_WAIT });
  } finally {
    await context.close();
    await deleteDataPagesByIds({ admin, dataPageIds: [id] });
    await purgeE2EWorkspacesForOwner({ supabaseAdminClient: admin, ownerEmail: e2eWorkerDb.secondaryUser.email, workspaceSlug: otherSlug });
  }
});

async function _expectWideCanvasDrop(
  page: Page,
  canvas: ReturnType<typeof createCanvasPage>,
): Promise<void> {
  const area = canvas.getBlock("area");
  const direction = await area.evaluate((element) => getComputedStyle(element).direction);
  let pointer: { x: number; y: number } | undefined;
  await dragBlock(page, {
    block: canvas.getBlock("after"),
    gripName: direction === "rtl" ? "تحريك وخيارات" : "Move and options",
    getTarget: async () => {
      pointer = await getPointIn(area, { x: direction === "rtl" ? 0.35 : 0.65, y: 0.85 });
      return pointer;
    },
  });
  const items = await canvas.getItems();
  expect(items).toHaveLength(AREA.items.length + 1);
  const added = items.find((item) => item.blocks.some((block) => "id" in block && block.id === "after"));
  expect(added).toBeDefined();
  const [areaBox, itemBox] = await Promise.all([
    area.boundingBox(),
    canvas.getBlock(added!.id).boundingBox(),
  ]);
  expect(areaBox).not.toBeNull();
  expect(itemBox).not.toBeNull();
  expect(pointer).toBeDefined();
  const expectedX = direction === "rtl"
    ? areaBox!.x + areaBox!.width * (1200 - added!.x - added!.width) / 1200
    : areaBox!.x + areaBox!.width * added!.x / 1200;
  expect(Math.abs(itemBox!.x - expectedX)).toBeLessThanOrEqual(1);
  expect(Math.abs(itemBox!.y - (areaBox!.y + added!.y))).toBeLessThanOrEqual(1);
  expect(Math.abs(itemBox!.width - areaBox!.width * added!.width / 1200)).toBeLessThanOrEqual(1);
  expect(pointer!.x).toBeGreaterThanOrEqual(itemBox!.x);
  expect(pointer!.x).toBeLessThanOrEqual(itemBox!.x + itemBox!.width);
  expect(pointer!.y).toBeGreaterThanOrEqual(itemBox!.y);
  expect(pointer!.y).toBeLessThanOrEqual(itemBox!.y + itemBox!.height);
}

test("a canvas accepts drops when wide and keeps them beside it when stacked", async ({ page, e2eWorkerDb }) => {
  const devPage = await openDevDataPage(page, { e2eWorkerDb, blocks: [makeLine({ id: "before", text: "Before" }), AREA, makeLine({ id: "after", text: "After" })] });
  const canvas = createCanvasPage({ page, devPage });
  const area = canvas.getBlock("area");
  await _expectWideCanvasDrop(page, canvas);
  await page.keyboard.press("ControlOrMeta+z");
  await narrowCanvasPage({ page, area });
  await dragBlock(page, { block: canvas.getBlock("after"), getTarget: () => getPointIn(area, { x: 0.3, y: 0.25 }) });
  const blocks = (await devPage.read()).blocks;
  expect(blocks.map((block) => "id" in block ? block.id : "unknown")).toEqual(["before", "after", "area"]);
  expect(await canvas.getItems()).toHaveLength(AREA.items.length);
  await canvas.selectByEdge("note");
  await page.keyboard.press("ArrowDown");
  expect(await canvas.getItem("note")).toMatchObject({ x: 60, y: 40 });
  await canvas.selectByEdge("note");
  await page.keyboard.press("Shift+F10");
  const menu = page.getByRole("menu", { name: "Block options" });
  await expect(menu.getByRole("menuitem", { name: "Take off the canvas area" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Wider", exact: true })).toHaveCount(0);
  await expect(menu.getByRole("menuitem", { name: "Bring forward" })).toHaveCount(0);
});


test("a wide Arabic canvas places a dropped block under the pointer", async ({ page, e2eWorkerDb }) => {
  const devPage = await openDevDataPage(page, {
    e2eWorkerDb,
    language: "ar",
    blocks: [makeLine({ id: "before", text: "Before" }), AREA, makeLine({ id: "after", text: "After" })],
  });
  const canvas = createCanvasPage({ page, devPage });
  await expect(canvas.getBlock("area")).toHaveCSS("direction", "rtl");
  await _expectWideCanvasDrop(page, canvas);
});
