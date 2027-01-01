import { expect, test } from "./fixtures/e2e.fixture";
import { readDraft, seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import { parseDataPageIdFromEditorUrl } from "./helpers/parseDataPageIdFromEditorUrl";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { signInToDataPageWorkspace } from "./helpers/signInToDataPageWorkspace";
import { createE2ESupabaseViewerClient } from "./helpers/supabase";
import { createSupabaseAdminClient, getWorkspaceIdBySlug } from "./helpers/supabaseAdminClient";
import { LONG_WAIT } from "./helpers/timeouts";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Page, Locator } from "@playwright/test";

async function createPage(page: Page, ids: string[]): Promise<string> {
  await page.getByRole("link", { name: "Dashboards" }).click();
  await page.getByRole("button", { name: "Create a dashboard" }).first().click();
  await expect(page.getByLabel("Page title")).toBeVisible({ timeout: LONG_WAIT });
  const id = parseDataPageIdFromEditorUrl(page.url());
  if (!id) throw new Error("No page id in editor URL");
  ids.push(id);
  return id;
}

async function saved(page: Page): Promise<void> {
  await expect(page.getByRole("paragraph").filter({ hasText: /^Saved$/ })).toBeVisible({ timeout: LONG_WAIT });
}

async function tabTo(page: Page, target: Locator, tab: string): Promise<void> {
  for (let i = 0; i < 40 && !(await target.evaluate((element) => element === document.activeElement)); i++) {
    await page.keyboard.press(tab);
  }
  await expect(target).toBeFocused();
}

async function expectWidth(locator: Locator, width: number): Promise<void> {
  await expect.poll(async () => (await locator.boundingBox())?.width).toBeCloseTo(width, 0);
}

test.describe("Data page templates and setup", () => {
  test("a donor report preserves its title, template, and type through undo and redo", async ({ page, e2eWorkerDb }) => {
    const admin = createSupabaseAdminClient();
    const ids: string[] = [];
    try {
      await signInToDataPageWorkspace({ page, options: { ...e2eWorkerDb.primaryUser, workspaceSlug: e2eWorkerDb.workspaceSlug } });
      const id = await createPage(page, ids);
      await page.getByLabel("Page title").fill("A gift report");
      await page.getByRole("button", { name: /Donor report/ }).click();
      await expect(page.getByLabel("Page title")).toHaveValue("A gift report");
      await expect(page.getByLabel("Page content")).toBeFocused();
      const firstSpot = page.getByLabel("Page content").locator("> p").first();
      await expect(firstSpot).toHaveAttribute("data-placeholder", /Thank them/);
      await expect.poll(() => firstSpot.evaluate((paragraph) => {
        const selection = document.getSelection();
        return selection?.isCollapsed === true && selection.anchorOffset === 0 &&
          (selection.anchorNode === paragraph || paragraph.contains(selection.anchorNode));
      })).toBe(true);
      const type = async () => (await admin.from("data_pages").select("page_type").eq("id", id).single().throwOnError()).data.page_type;
      await saved(page);
      await expect.poll(type, { timeout: LONG_WAIT }).toBe("donor_report");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(page.getByRole("group", { name: "Start with" })).toBeVisible();
      await expect(page.getByLabel("Page title")).toHaveValue("A gift report");
      await saved(page);
      await expect.poll(type, { timeout: LONG_WAIT }).toBe("blank");
      await page.keyboard.press("ControlOrMeta+Shift+z");
      await saved(page);
      await expect.poll(type, { timeout: LONG_WAIT }).toBe("donor_report");
      await page.reload();
      await expect(page.getByLabel("Page title")).toHaveValue("A gift report");
      await expect(page.getByLabel("Page content")).toContainText("What your gift did");
    } finally { await deleteDataPagesByIds({ admin, dataPageIds: ids }); }
  });

  test("typing a letter dismisses the template choices", async ({ page, e2eWorkerDb }) => {
    const admin = createSupabaseAdminClient(); const ids: string[] = [];
    try {
      await signInToDataPageWorkspace({ page, options: { ...e2eWorkerDb.primaryUser, workspaceSlug: e2eWorkerDb.workspaceSlug } });
      await createPage(page, ids);
      await page.getByLabel("Page title").press("Enter");
      await page.keyboard.type("A");
      await expect(page.getByRole("group", { name: "Start with" })).toHaveCount(0);
      await expect(page.getByLabel("Page content")).toHaveText("A");
    } finally { await deleteDataPagesByIds({ admin, dataPageIds: ids }); }
  });

  test("narrow wide blocks and page setup retain their dimensions and date", async ({ page, e2eWorkerDb }) => {
    const admin = createSupabaseAdminClient(); const ids: string[] = [];
    try {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.addInitScript(() => localStorage.setItem("ava.chat.aside.isOpen", "false"));
      await signInToDataPageWorkspace({ page, options: { ...e2eWorkerDb.primaryUser, workspaceSlug: e2eWorkerDb.workspaceSlug } });
      const id = await createPage(page, ids);
      await page.getByLabel("Page title").fill("Article");
      await page.getByRole("button", { name: "Page setup" }).click();
      await page.getByRole("radio", { name: /Narrow/ }).click();
      await page.getByRole("radio", { name: "Ocean" }).click();
      await page.keyboard.press("Escape");
      await page.getByLabel("Page title").press("Enter");
      await page.keyboard.type("/");
      await page.getByRole("option", { name: "Chart", exact: true }).click();
      const frame = page.locator("[data-page-width]");
      const content = page.getByLabel("Page content");
      const chart = content.locator("[data-page-gadget]").first();
      await expect(frame).toHaveCSS("background-color", "rgb(244, 248, 251)");
      await expectWidth(content, 680);
      await expectWidth(chart, 680);
      const [groundBox, slateBox] = await Promise.all([frame.boundingBox(), frame.locator("..").boundingBox()]);
      expect(groundBox!.x).toBeCloseTo(slateBox!.x, 0);
      expect(groundBox!.x + groundBox!.width).toBeCloseTo(slateBox!.x + slateBox!.width, 0);
      await chart.getByRole("button").first().focus();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Shift+F10");
      const menu = page.getByRole("menu", { name: "Block options" });
      const wide = menu.getByRole("menuitemcheckbox", { name: "Wider than the text" });
      await expect(wide).toHaveAttribute("aria-checked", "false");
      await wide.click();
      await expect(menu).toBeVisible();
      await expect(wide).toHaveAttribute("aria-checked", "true");
      await expectWidth(chart, 880);
      const [columnBox, chartBox] = await Promise.all([content.boundingBox(), chart.boundingBox()]);
      expect(Math.abs(columnBox!.x + columnBox!.width / 2 - chartBox!.x - chartBox!.width / 2)).toBeLessThanOrEqual(1);
      await wide.click();
      await expect(wide).toHaveAttribute("aria-checked", "false");
      await expectWidth(chart, 680);
      await wide.click();
      await expect(wide).toHaveAttribute("aria-checked", "true");
      await expectWidth(chart, 880);
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Page setup" }).click();
      await page.getByRole("radio", { name: /Standard/ }).click();
      await expectWidth(chart, 880);
      await expectWidth(content, 880);
      const [standardColumn, standardChart] = await Promise.all([content.boundingBox(), chart.boundingBox()]);
      expect(Math.abs(standardColumn!.x - standardChart!.x)).toBeLessThanOrEqual(1);
      await page.getByRole("switch", { name: "Author and date" }).check();
      await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Use today" }).click();
      const date = await page.getByLabel("Date").inputValue();
      expect(date).not.toBe("");
      await expect.poll(async () => (await readDraft({ admin, dataPageId: id })).header.date, { timeout: LONG_WAIT }).toBe(date);
      await saved(page);
      await page.reload();
      await expect(page.getByLabel("Date")).toHaveValue(date);
    } finally { await deleteDataPagesByIds({ admin, dataPageIds: ids }); }
  });

  for (const viewport of [1440, 1920]) {
    test(`paragraphs remain readable at every width at ${viewport}px`, async ({ page, e2eWorkerDb }) => {
      const admin = createSupabaseAdminClient(); const ids: string[] = [];
      try {
        await page.setViewportSize({ width: viewport, height: 900 });
        await signInToDataPageWorkspace({ page, options: { ...e2eWorkerDb.primaryUser, workspaceSlug: e2eWorkerDb.workspaceSlug } });
        await createPage(page, ids);
        await page.getByLabel("Page title").press("Enter");
        await page.keyboard.type("Words ".repeat(66) + "word".repeat(1));
        const paragraph = page.getByLabel("Page content").locator("> p").first();
        for (const width of ["Narrow", "Standard", "Full window"]) {
          await page.getByRole("button", { name: "Page setup" }).click();
          await page.getByRole("radio", { name: new RegExp(width) }).click();
          await page.keyboard.press("Escape");
          const metrics = await paragraph.evaluate((element) => ({ width: element.getBoundingClientRect().width, font: parseFloat(getComputedStyle(element).fontSize) }));
          expect(metrics.width).toBeLessThanOrEqual(38 * metrics.font + 1);
        }
      } finally { await deleteDataPagesByIds({ admin, dataPageIds: ids }); }
    });
  }

  for (const { viewport, width } of [{ viewport: 1440, width: "Standard" }, { viewport: 1920, width: "Full window" }]) {
    test(`header text stays within 38em at ${viewport}px in ${width}`, async ({ page, e2eWorkerDb }) => {
      const admin = createSupabaseAdminClient();
      const ids: string[] = [];
      try {
        await page.setViewportSize({ width: viewport, height: 900 });
        await page.addInitScript(() => localStorage.setItem("ava.chat.aside.isOpen", "false"));
        await signInToDataPageWorkspace({ page, options: { ...e2eWorkerDb.primaryUser, workspaceSlug: e2eWorkerDb.workspaceSlug } });
        await createPage(page, ids);
        await page.getByRole("button", { name: "Page setup" }).click();
        await page.getByRole("radio", { name: new RegExp(`^${width}`) }).click();
        await page.getByRole("switch", { name: "Subtitle" }).check();
        await page.getByRole("switch", { name: "Author and date" }).check();
        await page.keyboard.press("Escape");

        for (const label of ["Page title", "Subtitle", "Author", "Date"]) {
          const field = page.getByRole("textbox", { name: label, exact: true });
          const value = `${label} for the annual community program report `.repeat(12).trim();
          await field.fill(value);
          await expect(field).toHaveValue(value);
        }

        for (const label of ["Page title", "Subtitle", "Author", "Date"]) {
          const field = page.getByRole("textbox", { name: label, exact: true });
          const metrics = await field.evaluate((element) => {
            const bounds = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return { width: bounds.width, height: bounds.height, font: Number.parseFloat(style.fontSize), lineHeight: Number.parseFloat(style.lineHeight) };
          });
          expect.soft(metrics.width, `${label} line width`).toBeLessThanOrEqual(38 * metrics.font + 1);
          expect.soft(metrics.height, `${label} wraps`).toBeGreaterThan(1.5 * metrics.lineHeight);
        }
      } finally {
        await deleteDataPagesByIds({ admin, dataPageIds: ids });
      }
    });
  }

  test("template and page width are selectable with the keyboard", async ({ page, e2eWorkerDb, browserName }) => {
    const admin = createSupabaseAdminClient(); const ids: string[] = [];
    try {
      await signInToDataPageWorkspace({ page, options: { ...e2eWorkerDb.primaryUser, workspaceSlug: e2eWorkerDb.workspaceSlug } });
      await createPage(page, ids);
      const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
      await tabTo(page, page.getByRole("button", { name: /Article or blog post/ }), tab);
      await page.keyboard.press("Enter");
      await tabTo(page, page.getByRole("button", { name: "Page setup" }), browserName === "firefox" ? "Shift+Tab" : tab);
      await page.keyboard.press("Enter");
      const narrow = page.getByRole("radio", { name: /Narrow/ });
      await tabTo(page, narrow, tab);
      await page.keyboard.press("ArrowDown");
      await expect(page.getByRole("radio", { name: /Standard/ })).toHaveAttribute("aria-checked", "true");
    } finally { await deleteDataPagesByIds({ admin, dataPageIds: ids }); }
  });

  test("Arabic donor headings and row order follow the page language", async ({ page, e2eWorkerDb }) => {
    const admin = createSupabaseAdminClient(); const ids: string[] = [];
    try {
      await signInToDataPageWorkspace({ page, options: { ...e2eWorkerDb.primaryUser, workspaceSlug: e2eWorkerDb.workspaceSlug } });
      await createPage(page, ids);
      const settings = await page.context().newPage();
      await settings.goto(`/${e2eWorkerDb.workspaceSlug}/settings/language`);
      await settings.getByRole("radio", { name: /Arabic/ }).check();
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await page.locator("[data-page-title]").fill("تقرير");
      await page.getByRole("button", { name: /تقرير المانحين/ }).click();
      await settings.close();
      const content = page.locator('[contenteditable="true"]');
      await expect(content.getByRole("heading")).toHaveText([
        "ما الذي حققه تبرعك", "قصة واحدة", "كيف أُنفقت الأموال", "ما التالي",
      ]);
      const columns = content.locator("[data-page-row]").first().locator(":scope > [data-page-column]");
      expect((await columns.nth(0).boundingBox())!.x).toBeGreaterThan((await columns.nth(1).boundingBox())!.x);
    } finally { await deleteDataPagesByIds({ admin, dataPageIds: ids }); }
  });

  test("wrapped Portuguese donor quote leaves room for the next hint", async ({ page, e2eWorkerDb }) => {
    const admin = createSupabaseAdminClient();
    const ids: string[] = [];
    try {
      await page.setViewportSize({ width: 1024, height: 900 });
      await page.addInitScript(() => localStorage.setItem("ava.chat.aside.isOpen", "false"));
      await signInToDataPageWorkspace({ page, options: { ...e2eWorkerDb.primaryUser, workspaceSlug: e2eWorkerDb.workspaceSlug } });
      await createPage(page, ids);
      const settings = await page.context().newPage();
      await settings.goto(`/${e2eWorkerDb.workspaceSlug}/settings/language`);
      await settings.getByRole("radio", { name: /Portuguese/ }).check();
      await page.getByLabel("Título da página").fill("Relatório");
      await page.getByRole("button", { name: /Relatório para doadores/ }).click();
      await settings.close();

      const content = page.getByLabel("Conteúdo da página");
      const quote = content.locator("blockquote");
      const next = content.locator("blockquote + p");
      await expect(quote).toHaveAttribute("data-placeholder", /Uma frase nas próprias palavras/);
      await expect(next).toHaveAttribute("data-placeholder", "Quem são e o que mudou para eles.");
      await expect.poll(() => quote.evaluate((element) => {
        const lineHeight = Number.parseFloat(getComputedStyle(element).lineHeight);
        const quoteTop = element.getBoundingClientRect().top;
        const nextTop = element.nextElementSibling!.getBoundingClientRect().top;
        return (nextTop - quoteTop) / lineHeight;
      })).toBeGreaterThanOrEqual(1.95);

      await quote.click({ position: { x: 2, y: 10 } });
      await page.keyboard.type("A");
      await expect(quote).toHaveText("A");
      await expect(quote).not.toHaveAttribute("data-placeholder", /./);
      await expect(next).toHaveAttribute("data-placeholder", "Quem são e o que mudou para eles.");
      await page.keyboard.press("ControlOrMeta+z");
      await expect(quote).toHaveAttribute("data-placeholder", /Uma frase nas próprias palavras/);
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds: ids });
    }
  });

  test("an old dashboard saves in the editor and accepts the three-argument save", async ({ page, e2eWorkerDb }) => {
    const admin = createSupabaseAdminClient(); const ids: string[] = [];
    try {
      const workspaceId = await getWorkspaceIdBySlug({ supabaseAdminClient: admin, slug: e2eWorkerDb.workspaceSlug });
      const document = DataPageDocument.makeEmpty(); document.header.title = "Old dashboard";
      const id = await seedDataPageWithDraft({ admin, workspaceId, ownerEmail: e2eWorkerDb.primaryUser.email, document }); ids.push(id);
      await signInToDataPageWorkspace({ page, options: { ...e2eWorkerDb.primaryUser, workspaceSlug: e2eWorkerDb.workspaceSlug } });
      await page.goto(`/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${id}`);
      await page.getByLabel("Page content").click(); await page.keyboard.type("Saved today");
      await expect.poll(async () => JSON.stringify(await readDraft({ admin, dataPageId: id })), { timeout: LONG_WAIT }).toContain("Saved today");
      await saved(page);
      const row = await admin.from("data_pages").select("page_type").eq("id", id).single().throwOnError();
      expect(row.data.page_type).toBe("dashboard");
      const draft = await admin.from("data_pages__drafts").select("document,revision").eq("data_page_id", id).single().throwOnError();
      const client = await createE2ESupabaseViewerClient(e2eWorkerDb.primaryUser);
      const legacyDocument = { ...draft.data.document, header: { ...draft.data.document.header, title: "Saved by the earlier app" } };
      const result = await client.rpc("rpc_data_pages__save_draft", { p_data_page_id: id, p_expected_revision: draft.data.revision, p_document: legacyDocument });
      expect(result.error).toBeNull();
      expect(result.data).toBe(draft.data.revision + 1);
      const after = await admin.from("data_pages__drafts").select("document,revision").eq("data_page_id", id).single().throwOnError();
      expect(after.data.document.header.title).toBe("Saved by the earlier app");
      expect(after.data.revision).toBe(draft.data.revision + 1);
      const afterPage = await admin.from("data_pages").select("page_type").eq("id", id).single().throwOnError();
      expect(afterPage.data.page_type).toBe("dashboard");
    } finally { await deleteDataPagesByIds({ admin, dataPageIds: ids }); }
  });

  for (const method of ["mouse", "keyboard"] as const) {
    test(`${method} writes a paragraph on the page below the last dashboard row`, async ({ page, e2eWorkerDb }) => {
      const admin = createSupabaseAdminClient(); const ids: string[] = [];
      try {
        await signInToDataPageWorkspace({ page, options: { ...e2eWorkerDb.primaryUser, workspaceSlug: e2eWorkerDb.workspaceSlug } });
        const id = await createPage(page, ids);
        await page.getByLabel("Page title").fill("Dashboard");
        await page.getByRole("button", { name: /^Dashboard/ }).click();
        const content = page.getByLabel("Page content");
        await expect(content.locator(":scope > [data-page-row]")).toHaveCount(3);
        await expect(content.locator(":scope > :last-child")).toHaveAttribute("data-page-row", "");
        await expect(content.locator(":scope > p")).toHaveCount(0);
        if (method === "mouse") {
          const end = page.locator('[class*="pageBodyEnd"]');
          await end.click({ position: { x: 20, y: 28 } });
        } else {
          const last = content.locator("[data-page-gadget]").last();
          await expect(content.locator("[data-page-gadget]").first()).toHaveClass(/ProseMirror-selectednode/);
          const limit = await content.locator("[data-page-gadget]").count() * 5;
          for (let i = 0; i < limit && !(await last.evaluate((element) => element.classList.contains("ProseMirror-selectednode"))); i++) {
            await page.keyboard.press("ArrowDown");
          }
          await expect(last).toHaveClass(/ProseMirror-selectednode/);
          await page.keyboard.press("Escape");
          await expect(content.locator(":scope > [data-page-row]").last()).toHaveClass(/ProseMirror-selectednode/);
          await page.keyboard.press("Enter");
        }
        await page.keyboard.type("Below the charts");
        await expect(content.locator(":scope > p").last()).toHaveText("Below the charts");
        await expect.poll(async () => (await readDraft({ admin, dataPageId: id })).blocks.at(-1), { timeout: LONG_WAIT }).toMatchObject({ type: "paragraph", content: [{ type: "text", text: "Below the charts" }] });
      } finally { await deleteDataPagesByIds({ admin, dataPageIds: ids }); }
    });
  }
});
