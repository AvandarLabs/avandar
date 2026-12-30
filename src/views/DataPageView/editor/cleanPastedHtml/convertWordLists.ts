/** Word's own note of how deep a list entry is, such as `level2`. */
const WORD_LEVEL_PATTERN = /mso-list:[^;]*\blevel(\d+)/i;
const WORD_LIST_PATTERN = /mso-list:\s*(l\d+)\s+level\d+\s+(lfo\d+)\b/i;

/** A typed-out list marker that counts, such as `1.`, `a)`, or `iv.`. */
const COUNTED_MARKER_PATTERN = /^\s*\(?(?:\d+|[a-z]{1,4})[.)]/i;
/** A decimal marker for a single list level. */
const DECIMAL_MARKER_PATTERN = /^\s*\(?(\d+)[.)](?=\s|$)/;

type WordEntry = {
  element: Element;
  level: number;
  isOrdered: boolean;
  start?: number;
};

type WordListBlock = {
  element: Element;
  entries: WordEntry[];
  listKey: string | undefined;
};

function _getLevel(element: Element): number | undefined {
  const [, level] =
    WORD_LEVEL_PATTERN.exec(element.getAttribute("style") ?? "") ?? [];
  return level === undefined ? undefined : Number(level);
}

function _getListKey(element: Element): string | undefined {
  const match = WORD_LIST_PATTERN.exec(element.getAttribute("style") ?? "");
  return match ? `${match[1]} ${match[2]}`.toLowerCase() : undefined;
}

/** The spans in which Word types out the bullet or number of an entry. */
function _getMarkers(element: Element): Element[] {
  return [...element.querySelectorAll("span")].filter((span) => {
    return /mso-list:\s*ignore/i.test(span.getAttribute("style") ?? "");
  });
}

function _readEntry(options: { element: Element; level: number }): WordEntry {
  const { element, level } = options;
  const markerText = _getMarkers(element)[0]?.textContent ?? "";
  return { element, level, isOrdered: COUNTED_MARKER_PATTERN.test(markerText) };
}

/** Gets the first number of a list rebuilt from a loose Word paragraph. */
function _readStartMarker(element: Element): number | undefined {
  const marker = _getMarkers(element)[0]?.textContent ?? "";
  const [, digits] = DECIMAL_MARKER_PATTERN.exec(marker) ?? [];
  const start = Number(digits);
  return Number.isSafeInteger(start) && start !== 1 ? start : undefined;
}

function _isIgnorableSibling(node: ChildNode): boolean {
  if (node instanceof HTMLSpanElement) {
    return [...node.childNodes].every(_isIgnorableSibling);
  }
  if (node instanceof HTMLImageElement) {
    return node.alt.trim() === "";
  }
  return (
    node.nodeType === Node.COMMENT_NODE ||
    (node.nodeType === Node.TEXT_NODE &&
      /^[\t\n\f\r ]*$/.test(node.textContent ?? ""))
  );
}

/** Finds the next sibling that contributes text or structure to the paste. */
function _nextContentSibling(element: Element): ChildNode | null {
  let sibling = element.nextSibling;
  while (sibling && _isIgnorableSibling(sibling)) {
    sibling = sibling.nextSibling;
  }
  return sibling;
}

/**
 * Fits adjacent Word item paragraphs into the single paragraph a page can
 * store.
 */
function _joinWordItemParagraphs(item: Element): void {
  const paragraphs = [...item.children].filter(({ tagName }) => {
    return tagName === "P";
  });
  const [first, ...continuations] = paragraphs;
  if (
    !first ||
    continuations.length === 0 ||
    (_getLevel(item) === undefined && _getLevel(first) === undefined)
  ) {
    return;
  }
  let target = first;
  continuations.forEach((paragraph) => {
    if (_nextContentSibling(target) !== paragraph) {
      target = paragraph;
      return;
    }
    target.append(
      item.ownerDocument.createElement("br"),
      ...paragraph.childNodes,
    );
    paragraph.remove();
  });
}

/** A flat list whose entries carry the same Word list metadata. */
function _readHtmlList(element: Element): WordListBlock | undefined {
  const items = [...element.children];
  const listKey = items[0] && _getListKey(items[0]);
  if (
    !listKey ||
    items.some((item) => {
      return (
        item.tagName !== "LI" ||
        _getListKey(item) !== listKey ||
        item.querySelector("ol, ul") !== null
      );
    })
  ) {
    return undefined;
  }
  const isOrdered = element.tagName === "OL";
  const start = Number(element.getAttribute("start") ?? Number.NaN);
  return {
    element,
    listKey,
    entries: items.map((item, index) => {
      return {
        element: item,
        level: _getLevel(item)!,
        isOrdered,
        start:
          isOrdered && index === 0 && Number.isSafeInteger(start)
            ? start
            : undefined,
      };
    }),
  };
}

/** Entries that follow each other without anything else between them. */
function _groupNeighbors(blocks: readonly WordListBlock[]): WordListBlock[][] {
  return blocks.reduce<WordListBlock[][]>((groups, block) => {
    const group = groups.at(-1);
    const previous = group?.at(-1);
    if (
      group &&
      previous &&
      _nextContentSibling(previous.element) === block.element &&
      (!previous.listKey ||
        !block.listKey ||
        previous.listKey === block.listKey)
    ) {
      group.push(block);
    } else {
      groups.push([block]);
    }
    return groups;
  }, []);
}

function _createListItem(options: {
  entry: WordEntry;
  deeper: readonly WordEntry[];
  ownerDocument: Document;
}): HTMLElement {
  const { entry, deeper, ownerDocument } = options;
  const item =
    entry.element.tagName === "LI"
      ? (entry.element as HTMLElement)
      : ownerDocument.createElement("li");
  if (item !== entry.element) {
    _getMarkers(entry.element).forEach((marker) => {
      marker.remove();
    });
    const line = ownerDocument.createElement("p");
    line.append(...entry.element.childNodes);
    item.append(line);
  }
  if (deeper.length > 0) {
    item.append(..._buildLists(deeper));
  }
  return item;
}

/** Builds lists, handing each run of deeper entries to the entry above. */
function _buildLists(entries: readonly WordEntry[]): HTMLElement[] {
  const [first] = entries;
  const { ownerDocument } = first!.element;
  const lists: HTMLElement[] = [];
  const level = Math.min(
    ...entries.map((entry) => {
      return entry.level;
    }),
  );
  const starts = entries.flatMap((entry, index) => {
    return entry.level === level || index === 0 ? [index] : [];
  });
  starts.forEach((start, index) => {
    const entry = entries[start]!;
    let list = lists.at(-1);
    const tag = entry.isOrdered ? "OL" : "UL";
    const nextNumber = list
      ? Number(list.getAttribute("start") ?? 1) + list.childElementCount
      : 1;
    if (
      !list ||
      list.tagName !== tag ||
      (entry.start !== undefined && entry.start !== nextNumber)
    ) {
      list = ownerDocument.createElement(entry.isOrdered ? "ol" : "ul");
      if (entry.start !== undefined) {
        list.setAttribute("start", String(entry.start));
      }
      lists.push(list);
    }
    const deeper = entries.slice(start + 1, starts[index + 1]);
    list.append(_createListItem({ entry, deeper, ownerDocument }));
  });
  return lists;
}

function _collectWordListBlocks(body: HTMLElement): WordListBlock[] {
  return [
    ...body.querySelectorAll("p, h1, h2, h3, h4, h5, h6, ol, ul"),
  ].flatMap<WordListBlock>((element) => {
    if (element.matches("ol, ul")) {
      if (element.getAttribute("start")?.trim() === "") {
        element.removeAttribute("start");
      }
      const block = _readHtmlList(element);
      return block ? [block] : [];
    }
    // A paragraph inside a list item is already part of that item's content.
    if (element.parentElement?.tagName === "LI") {
      return [];
    }
    const level = _getLevel(element);
    return level === undefined
      ? []
      : [
          {
            element,
            entries: [_readEntry({ element, level })],
            listKey: _getListKey(element),
          },
        ];
  });
}

/**
 * Combines Word's list paragraphs and flat HTML lists using the depth and
 * list identity in their styles.
 */
export function convertWordLists(body: HTMLElement): void {
  body.querySelectorAll("li").forEach(_joinWordItemParagraphs);
  const blocks = _collectWordListBlocks(body);
  // Native list items already get a marker from their list.
  _getMarkers(body).forEach((marker) => {
    if (marker.closest("li")?.parentElement?.matches("ol, ul")) {
      marker.remove();
    }
  });
  // Neighbors are found before any entry moves.
  _groupNeighbors(blocks).forEach((group) => {
    if (
      group.every(({ element }) => {
        return element.matches("ol, ul");
      })
    ) {
      return;
    }
    const [first, ...others] = group;
    const placeholder = first!.element.ownerDocument.createComment("");
    first!.element.replaceWith(placeholder);
    const entries = group.flatMap((block) => {
      return block.entries;
    });
    const [firstEntry] = entries;
    // A loose paragraph can start a new list after intervening prose.
    if (firstEntry && firstEntry.element.tagName !== "LI") {
      firstEntry.start = _readStartMarker(firstEntry.element);
    }
    const lists = _buildLists(entries);
    others.forEach(({ element }) => {
      element.remove();
    });
    placeholder.replaceWith(...lists);
  });
}
