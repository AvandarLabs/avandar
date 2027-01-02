import { getSafeLinkHrefFromInput } from "@/components/RichText/SafeLink/SafeLink";
import { convertWordLists } from "@/views/DataPageView/editor/cleanPastedHtml/convertWordLists";

/** What ProseMirror adds to copied content. */
const SLICE_ATTRIBUTE = "data-pm-slice";

/** Holds blocks. Around copied text it only says where the text was. */
const LAYOUT_SELECTOR =
  "[data-page-column], [data-page-box], [data-page-canvas-item]";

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

function _unwrapOpenLevels(options: {
  body: HTMLElement;
  remaining: number;
}): void {
  const { body, remaining } = options;
  if (remaining <= 0) {
    return;
  }
  const only =
    body.children.length === 1
      ? (body.firstElementChild ?? undefined)
      : undefined;
  if (!only?.matches(LAYOUT_SELECTOR)) {
    return;
  }
  _unwrap(only);
  _unwrapOpenLevels({ body, remaining: remaining - 1 });
}

/**
 * Removes opened column, box or canvas item wrappers around copied text for
 * `cleanPastedHtml`. What is copied whole keeps its wrapper.
 */
function _unwrapOpenLayout(options: {
  body: HTMLElement;
  marker: string | undefined;
}): void {
  const [openStart = 0, openEnd = 0] = (options.marker ?? "")
    .split(" ")
    .map(Number);
  const remaining = Math.min(openStart, openEnd);
  if (Number.isFinite(remaining) && remaining > 0) {
    _unwrapOpenLevels({ body: options.body, remaining });
  }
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
  table.querySelectorAll("br").forEach((br) => {
    br.replaceWith(" ");
  });
  table
    .querySelectorAll(
      ":is(td, th, caption) :is(p, div, li, h1, h2, h3, h4, blockquote, pre)",
    )
    .forEach((block) => {
      block.before(" ");
      block.after(" ");
    });
  const caption = table
    .querySelector("caption")
    ?.textContent?.replaceAll(/\s+/g, " ")
    .trim();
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
  if (caption) {
    const line = table.ownerDocument.createElement("p");
    line.textContent = caption;
    lines.unshift(line);
  }
  table.replaceWith(...lines);
}

function _splitQuote(quote: Element): void {
  quote.querySelectorAll("p").forEach((paragraph) => {
    const list = paragraph.closest("ul, ol");
    if (list && quote.contains(list)) {
      return;
    }
    const replacement = quote.ownerDocument.createElement("blockquote");
    replacement.append(...paragraph.childNodes);
    paragraph.replaceWith(replacement);
  });
  if (quote.querySelector("blockquote, ul, ol, h1, h2, h3, h4, pre, hr")) {
    _unwrap(quote);
  }
}

function _makeParagraph(block: Element): void {
  const paragraph = block.ownerDocument.createElement("p");
  paragraph.append(...block.childNodes);
  block.replaceWith(paragraph);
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

function _restoreSliceWrapper(options: {
  body: HTMLElement;
  hadSlice: boolean;
  isClosedCandidate: boolean;
}): void {
  const { body, hadSlice, isClosedCandidate } = options;
  if (
    isClosedCandidate &&
    body.firstElementChild &&
    body.firstChild === body.firstElementChild
  ) {
    body.firstElementChild.setAttribute(SLICE_ATTRIBUTE, "0 0 []");
  } else if (hadSlice) {
    const wrapper = body.ownerDocument.createElement("div");
    wrapper.style.whiteSpace = "pre-wrap";
    wrapper.append(...body.childNodes);
    body.append(wrapper);
  }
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
  const slices = [...body.querySelectorAll(`[${SLICE_ATTRIBUTE}]`)];
  const hadSlice = slices.length > 0;
  if (hadSlice) {
    [...body.childNodes].forEach((node) => {
      if (
        node.nodeType === Node.COMMENT_NODE ||
        (node.nodeType === Node.TEXT_NODE && node.textContent?.trim() === "")
      ) {
        node.remove();
      }
    });
  }
  const isClosedCandidate =
    slices[0]?.getAttribute(SLICE_ATTRIBUTE) === "0 0 []" &&
    body.querySelector(
      "[data-page-locked], table, blockquote p, [style*='mso-list']",
    ) === null;
  _unwrapOpenLayout({
    body,
    marker: body.firstElementChild?.getAttribute(SLICE_ATTRIBUTE) ?? undefined,
  });
  slices.forEach((element) => {
    element.removeAttribute(SLICE_ATTRIBUTE);
  });
  body.querySelectorAll(DROPPED_SELECTOR).forEach((element) => {
    element.remove();
  });
  // Read Word's list markers before picture descriptions become text.
  convertWordLists(body);
  body.querySelectorAll("img").forEach(_convertImage);
  [...body.querySelectorAll("b")].filter(_isFalseBold).forEach(_unwrap);
  [...body.querySelectorAll("a")].filter(_isDeadLink).forEach(_unwrap);
  body.querySelectorAll('h5:not([data-heading="4"]), h6').forEach(_makeLevel4);
  // The innermost table goes first, so its text is in the cell around it.
  [...body.querySelectorAll("table")].reverse().forEach(_convertTable);
  [...body.querySelectorAll("blockquote")].reverse().forEach(_splitQuote);
  body
    .querySelectorAll("li > :is(h1, h2, h3, h4, blockquote):first-child")
    .forEach(_makeParagraph);
  _restoreSliceWrapper({ body, hadSlice, isClosedCandidate });
  return body.innerHTML;
}
