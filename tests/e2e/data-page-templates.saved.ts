import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { expect, test } from "./fixtures/e2e.fixture";
import { readDraft, seedDataPageWithDraft } from "./helpers/dataPageHelpers";
import { saved, createPage } from "./helpers/dataPageTemplateChecks";
import { deleteDataPagesByIds } from "./helpers/seedDataPage";
import { signInToDataPageWorkspace } from "./helpers/signInToDataPageWorkspace";
import { createE2ESupabaseViewerClient } from "./helpers/supabase";
import {
  createSupabaseAdminClient,
  getWorkspaceIdBySlug,
} from "./helpers/supabaseAdminClient";
import { LONG_WAIT } from "./helpers/timeouts";
import type { Locator, Page } from "@playwright/test";

async function _openWritingLine({
  page,
  content,
  method,
}: {
  page: Page;
  content: Locator;
  method: "mouse" | "keyboard";
}): Promise<void> {
  if (method === "mouse") {
    const end = page.locator('[class*="pageBodyEnd"]');
    await end.click({ position: { x: 20, y: 28 } });
  } else {
    const last = content.locator("[data-page-gadget]").last();
    await expect(content.locator("[data-page-gadget]").first()).toHaveClass(
      /ProseMirror-selectednode/,
    );
    const limit = (await content.locator("[data-page-gadget]").count()) * 5;
    for (
      let i = 0;
      i < limit &&
      !(await last.evaluate((element) => {
        return element.classList.contains("ProseMirror-selectednode");
      }));
      i++
    ) {
      await page.keyboard.press("ArrowDown");
    }
    await expect(last).toHaveClass(/ProseMirror-selectednode/);
    await page.keyboard.press("Escape");
    await expect(
      content.locator(":scope > [data-page-row]").last(),
    ).toHaveClass(/ProseMirror-selectednode/);
    await page.keyboard.press("Enter");
  }
}

async function _expectWritingLine({
  page,
  content,
  admin,
  id,
}: {
  page: Page;
  content: Locator;
  admin: ReturnType<typeof createSupabaseAdminClient>;
  id: string;
}): Promise<void> {
  await page.keyboard.type("Below the charts");
  await expect(content.locator(":scope > p").last()).toHaveText(
    "Below the charts",
  );
  await expect
    .poll(
      async () => {
        return (await readDraft({ admin, dataPageId: id })).blocks.at(-1);
      },
      { timeout: LONG_WAIT },
    )
    .toMatchObject({
      type: "paragraph",
      content: [{ type: "text", text: "Below the charts" }],
    });
}

test.describe("Data page templates and setup", () => {
  test("Arabic donor headings and row order follow the page language", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const ids: string[] = [];
    try {
      await signInToDataPageWorkspace({
        page,
        options: {
          ...e2eWorkerDb.primaryUser,
          workspaceSlug: e2eWorkerDb.workspaceSlug,
        },
      });
      await createPage({ page, ids });
      const settings = await page.context().newPage();
      await settings.goto(`/${e2eWorkerDb.workspaceSlug}/settings/language`);
      await settings.getByRole("radio", { name: /Arabic/ }).check();
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await page.locator("[data-page-title]").fill("تقرير");
      await page.getByRole("button", { name: /تقرير المانحين/ }).click();
      await settings.close();
      const content = page.locator('[contenteditable="true"]');
      await expect(content.getByRole("heading")).toHaveText([
        "ما الذي حققه تبرعك",
        "قصة واحدة",
        "كيف أُنفقت الأموال",
        "ما التالي",
      ]);
      const columns = content
        .locator("[data-page-row]")
        .first()
        .locator(":scope > [data-page-column]");
      expect((await columns.nth(0).boundingBox())!.x).toBeGreaterThan(
        (await columns.nth(1).boundingBox())!.x,
      );
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds: ids });
    }
  });

  test("wrapped Portuguese donor quote leaves room for the next hint", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const ids: string[] = [];
    try {
      await page.setViewportSize({ width: 1024, height: 900 });
      await page.addInitScript(() => {
        return localStorage.setItem("ava.chat.aside.isOpen", "false");
      });
      await signInToDataPageWorkspace({
        page,
        options: {
          ...e2eWorkerDb.primaryUser,
          workspaceSlug: e2eWorkerDb.workspaceSlug,
        },
      });
      await createPage({ page, ids });
      const settings = await page.context().newPage();
      await settings.goto(`/${e2eWorkerDb.workspaceSlug}/settings/language`);
      await settings.getByRole("radio", { name: /Portuguese/ }).check();
      await page.getByLabel("Título da página").fill("Relatório");
      await page
        .getByRole("button", { name: /Relatório para doadores/ })
        .click();
      await settings.close();

      const content = page.getByLabel("Conteúdo da página");
      const quote = content.locator("blockquote");
      const nextHint = content.locator("blockquote + p");
      await expect(quote).toHaveAttribute(
        "data-placeholder",
        /Uma frase nas próprias palavras/,
      );
      await expect(nextHint).toHaveAttribute(
        "data-placeholder",
        "Quem são e o que mudou para eles.",
      );
      await expect
        .poll(() => {
          return quote.evaluate((element) => {
            const lineHeight = Number.parseFloat(
              getComputedStyle(element).lineHeight,
            );
            const quoteTop = element.getBoundingClientRect().top;
            const nextTop =
              element.nextElementSibling!.getBoundingClientRect().top;
            return (nextTop - quoteTop) / lineHeight;
          });
        })
        .toBeGreaterThanOrEqual(1.95);

      await quote.click({ position: { x: 2, y: 10 } });
      await page.keyboard.type("A");
      await expect(quote).toHaveText("A");
      await expect(quote).not.toHaveAttribute("data-placeholder", /./);
      await expect(nextHint).toHaveAttribute(
        "data-placeholder",
        "Quem são e o que mudou para eles.",
      );
      await page.keyboard.press("ControlOrMeta+z");
      await expect(quote).toHaveAttribute(
        "data-placeholder",
        /Uma frase nas próprias palavras/,
      );
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds: ids });
    }
  });

  test("an old dashboard saves in the editor and accepts the three-argument save", async ({
    page,
    e2eWorkerDb,
  }) => {
    const admin = createSupabaseAdminClient();
    const ids: string[] = [];
    try {
      const workspaceId = await getWorkspaceIdBySlug({
        supabaseAdminClient: admin,
        slug: e2eWorkerDb.workspaceSlug,
      });
      const document = DataPageDocument.makeEmpty();
      document.header.title = "Old dashboard";
      const id = await seedDataPageWithDraft({
        admin,
        workspaceId,
        ownerEmail: e2eWorkerDb.primaryUser.email,
        document,
      });
      ids.push(id);
      await signInToDataPageWorkspace({
        page,
        options: {
          ...e2eWorkerDb.primaryUser,
          workspaceSlug: e2eWorkerDb.workspaceSlug,
        },
      });
      await page.goto(`/${e2eWorkerDb.workspaceSlug}/dashboards/edit/${id}`);
      await page.getByLabel("Page content").click();
      await page.keyboard.type("Saved today");
      await expect
        .poll(
          async () => {
            return JSON.stringify(await readDraft({ admin, dataPageId: id }));
          },
          { timeout: LONG_WAIT },
        )
        .toContain("Saved today");
      await saved(page);
      const row = await admin
        .from("data_pages")
        .select("page_type")
        .eq("id", id)
        .single()
        .throwOnError();
      expect(row.data.page_type).toBe("dashboard");
      const draft = await admin
        .from("data_pages__drafts")
        .select("document,revision")
        .eq("data_page_id", id)
        .single()
        .throwOnError();
      const client = await createE2ESupabaseViewerClient(
        e2eWorkerDb.primaryUser,
      );
      const storedDocument = DataPageDocument.fromJson(draft.data.document);
      expect(storedDocument.status).toBe("ready");
      if (storedDocument.status !== "ready") {
        throw new Error("Expected an editable draft");
      }
      const legacyDocument = DataPageDocument.toJson({
        ...storedDocument.document,
        header: {
          ...storedDocument.document.header,
          title: "Saved by the earlier app",
        },
      });
      const result = await client.rpc("rpc_data_pages__save_draft", {
        p_data_page_id: id,
        p_expected_revision: draft.data.revision,
        p_document: legacyDocument,
      });
      expect(result.error).toBeNull();
      expect(result.data).toBe(draft.data.revision + 1);
      const after = await admin
        .from("data_pages__drafts")
        .select("document,revision")
        .eq("data_page_id", id)
        .single()
        .throwOnError();
      expect(after.data.document).toMatchObject({
        header: { title: "Saved by the earlier app" },
      });
      expect(after.data.revision).toBe(draft.data.revision + 1);
      const afterPage = await admin
        .from("data_pages")
        .select("page_type")
        .eq("id", id)
        .single()
        .throwOnError();
      expect(afterPage.data.page_type).toBe("dashboard");
    } finally {
      await deleteDataPagesByIds({ admin, dataPageIds: ids });
    }
  });

  (["mouse", "keyboard"] as const).forEach((method) => {
    test(`${method} writes a paragraph on the page below the last dashboard row`, async ({
      page,
      e2eWorkerDb,
    }) => {
      const admin = createSupabaseAdminClient();
      const ids: string[] = [];
      try {
        await signInToDataPageWorkspace({
          page,
          options: {
            ...e2eWorkerDb.primaryUser,
            workspaceSlug: e2eWorkerDb.workspaceSlug,
          },
        });
        const id = await createPage({ page, ids });
        await page.getByLabel("Page title").fill("Dashboard");
        await page.getByRole("button", { name: /^Dashboard/ }).click();
        const content = page.getByLabel("Page content");
        await expect(content.locator(":scope > [data-page-row]")).toHaveCount(
          3,
        );
        await expect(content.locator(":scope > :last-child")).toHaveAttribute(
          "data-page-row",
          "",
        );
        await expect(content.locator(":scope > p")).toHaveCount(0);
        await _openWritingLine({ page, content, method });
        await _expectWritingLine({ page, content, admin, id });
      } finally {
        await deleteDataPagesByIds({ admin, dataPageIds: ids });
      }
    });
  });
});
