import { getSafeLinkHrefFromInput } from "@/components/RichText/SafeLink/SafeLink";
import { convertWordLists } from "@/views/DataPageView/editor/cleanPastedHtml/convertWordLists";

/** What ProseMirror adds to copied content. */
const SLICE_ATTRIBUTE = "data-pm-slice";

/** Parts of a pasted document that are not its text. */
const DROPPED_SELECTOR = [
  "script",
  "style",
  "template",
  "title",
  "del",
  "[style*='mso-element:comment']",
  "[style*='mso-element:footnote']",
  "a[href^='#_ftn']",
  "a[name^='_ftn'][href*='#_ftn']",
  "a[style*='mso-footnote-id']",
  "a[href^='#_msocom']",
].join(",");

function _unwrap(element: Element): void {
  element.replaceWith(...element.childNodes);
}

/** The editor has four levels of heading. */
function _makeLevel4(heading: Element): void {
  const smallest = heading.ownerDocument.createElement("h4");
  smallest.append(...heading.childNodes);
  heading.replaceWith(smallest);
}

/**
 * Makes one line of each table row, with a tab between cells, which is how a
 * table reads once its grid is gone.
 */
function _convertTable(table: Element): void {
  const lines = [...table.querySelectorAll("tr")].map((row) => {
    const line = table.ownerDocument.createElement("p");
    // Without this, the editor reads a tab as a space.
    line.style.whiteSpace = "pre-wrap";
    line.textContent = [...row.children]
      .map((cell) => {
        return (cell.textContent ?? "").replaceAll(/\s+/g, " ").trim();
      })
      .join("\t");
    return line;
  });
  table.replaceWith(...lines);
}

function _convertImage(image: Element): void {
  image.replaceWith((image.getAttribute("alt") ?? "").trim());
}

/**
 * Google Docs wraps everything it copies in a `b` that is not bold. Word's
 * bold text has a style of a similar name, `mso-bidi-font-weight:normal`.
 */
function _isFalseBold(element: Element): boolean {
  return /(?:^|;)\s*font-weight:\s*(?:normal|400)/i.test(
    element.getAttribute("style") ?? "",
  );
}

/** A link that cannot be stored, or that only works inside its original. */
function _isDeadLink(link: Element): boolean {
  const href = link.getAttribute("href") ?? "";
  return getSafeLinkHrefFromInput(href) === undefined;
}

/**
 * Prepares HTML from Word, Google Docs, or a web page for the editor, which
 * then keeps what the page format can hold. It covers what those sources
 * write in ways of their own: Word's lists, the wrapper of Google Docs,
 * tables, pictures, and links that only work inside the original. Content
 * copied from a data page comes back as it was.
 */
export function cleanPastedHtml(html: string): string {
  const { body } = new DOMParser().parseFromString(html, "text/html");
  const copied = body.querySelector(`[${SLICE_ATTRIBUTE}]`);
  if (copied) {
    // The editor notes here how the copied part was cut. The note is wrong
    // once a locked block is left out, and then pasting fails.
    copied.removeAttribute(SLICE_ATTRIBUTE);
  }
  body.querySelectorAll(DROPPED_SELECTOR).forEach((element) => {
    element.remove();
  });
  // Word list adjacency depends on whether a picture leaves text behind.
  body.querySelectorAll("img").forEach(_convertImage);
  convertWordLists(body);
  [...body.querySelectorAll("b")].filter(_isFalseBold).forEach(_unwrap);
  [...body.querySelectorAll("a")].filter(_isDeadLink).forEach(_unwrap);
  body.querySelectorAll("h5, h6").forEach(_makeLevel4);
  // The innermost table goes first, so its text is in the cell around it.
  [...body.querySelectorAll("table")].reverse().forEach(_convertTable);
  return body.innerHTML;
}
