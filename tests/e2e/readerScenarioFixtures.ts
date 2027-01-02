import { CASE_ROWS } from "./helpers/pageFilters/pageFilterRowsHelpers";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Page } from "@playwright/test";

/** The county rows used across reader scenarios. */
export const ROWS = [
  ...CASE_ROWS,
  { county: "Alpine", date: "2020-01-01", cases: 13 },
];

/** Builds the full reader fixture using the runtime modules. */
export async function makeFullReaderDocument(
  page: Page,
  gadget: DataPageDocument.GadgetBlock,
): Promise<DataPageDocument.T> {
  return await page.evaluate(async (gadgetJson) => {
    const fixturePath =
      "/shared/models/DataPage/DataPageDocument/fixtures/makeFullDataPage.ts";
    const readerPath =
      "/shared/models/DataPage/reader/makeReaderDocument/makeReaderDocument.ts";
    const { makeFullDataPage } = await import(/* @vite-ignore */ fixturePath);
    const { makeReaderDocument } = await import(/* @vite-ignore */ readerPath);
    const liveGadget: DataPageDocument.GadgetBlock = JSON.parse(gadgetJson);
    return makeReaderDocument(makeFullDataPage({ gadget: liveGadget }));
  }, JSON.stringify(gadget));
}

/** Creates a private draft fixture with a short introduction. */
export function makeEmptyDraftDocument(): DataPageDocument.T {
  return {
    version: 1,
    header: { title: "Private draft" },
    style: { width: "standard", theme: "default", typography: "system" },
    filters: [],
    fieldLinks: [],
    blocks: [
      {
        type: "paragraph",
        id: "intro",
        content: [{ type: "text", text: "Private introduction" }],
      },
    ],
  };
}

/** Switches the page editor to the named view. */
export async function choosePageView(
  page: Page,
  value: "reader" | "phone",
): Promise<void> {
  const id = await page.locator(`input[value="${value}"]`).getAttribute("id");
  if (!id) {
    throw new Error(`Missing ${value} view control`);
  }
  await page.locator(`label[for="${id}"]`).click();
}
