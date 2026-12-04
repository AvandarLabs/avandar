import { assembleWords } from "../assembleWords/assembleWords";
import { extractPageVectors } from "./extractPageVectors";
import type { PageGeometry, TextItem } from "../pdfSniff.types";
import type { PDFPageProxy } from "pdfjs-dist";

/**
 * Below this many text items, a page carrying a large image is almost
 * certainly a scan. Real pages have hundreds of items; a scanned page often
 * has a handful from a header stamp or an OCR-free watermark.
 */
const SCANNED_PAGE_MAX_TEXT_ITEMS = 10;

/** Codepoints in the Unicode private use area, plus the replacement char. */
const UNMAPPED_CHAR = /[\uE000-\uF8FF\uFFFD]/gu;

function _unmappedCharRatio(text: string): number {
  if (text.length === 0) {
    return 0;
  }
  const unmapped = text.match(UNMAPPED_CHAR)?.length ?? 0;
  return unmapped / text.length;
}

type PdfTextContentItem = Awaited<
  ReturnType<PDFPageProxy["getTextContent"]>
>["items"][number];

function _extractSortedTextItems(
  rawItems: readonly PdfTextContentItem[],
): TextItem[] {
  return rawItems
    .flatMap((rawItem) => {
      if (!("str" in rawItem) || typeof rawItem.str !== "string") {
        return [];
      }
      const text = rawItem.str;
      if (text.length === 0) {
        return [];
      }
      // transform is [a, b, c, d, e, f]; e and f are the translation.
      const x = rawItem.transform?.[4] ?? 0;
      const y = rawItem.transform?.[5] ?? 0;
      return [
        {
          text,
          x,
          y,
          width: rawItem.width ?? 0,
          height: rawItem.height ?? 0,
          fontName: rawItem.fontName ?? "",
          unmappedCharRatio: _unmappedCharRatio(text),
        },
      ];
    })
    .sort((a, b) => {
      // Top to bottom first. y grows upward in PDF space, so a larger y is
      // higher on the page and sorts first.
      const yDelta = b.y - a.y;
      if (Math.abs(yDelta) > 1) {
        return yDelta;
      }
      return a.x - b.x;
    });
}

/**
 * Normalises one page into geometry no downstream code has to understand
 * pdf.js to consume.
 *
 * Two responsibilities live here and nowhere else: applying the page's
 * rotation via the viewport, and sorting text items into visual reading
 * order. pdf.js hands back items in content-stream order, which for many
 * generators is unrelated to where the text appears.
 */
export async function extractPageGeometry(options: {
  page: PDFPageProxy;
  pageIndex: number;
}): Promise<PageGeometry> {
  const { page, pageIndex } = options;
  // Requesting the viewport at scale 1 with the page's own rotation gives us
  // dimensions and coordinates already corrected for landscape pages.
  const viewport = page.getViewport({ scale: 1, rotation: page.rotate });
  const textContent = await page.getTextContent();
  const textItems = _extractSortedTextItems(textContent.items);
  const vectors = await extractPageVectors(page);

  return {
    pageIndex,
    width: viewport.width,
    height: viewport.height,
    textItems: assembleWords(textItems),
    rules: vectors.rules,
    marks: vectors.marks,
    marksTruncated: vectors.marksTruncated,
    looksScanned: textItems.length <= SCANNED_PAGE_MAX_TEXT_ITEMS,
  };
}
