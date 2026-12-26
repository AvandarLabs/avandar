/** Word's own note of how deep a list entry is, such as `level2`. */
const WORD_LEVEL_PATTERN = /mso-list:[^;]*\blevel(\d+)/i;

/** A typed-out list marker that counts, such as `1.`, `a)`, or `iv.`. */
const COUNTED_MARKER_PATTERN = /^\s*\(?(?:\d+|[a-z]{1,4})[.)]/i;

type WordEntry = { element: Element; level: number; isOrdered: boolean };

function _getLevel(element: Element): number | undefined {
  const [, level] =
    WORD_LEVEL_PATTERN.exec(element.getAttribute("style") ?? "") ?? [];
  return level === undefined ? undefined : Number(level);
}

/** The spans in which Word types out the bullet or number of an entry. */
function _getMarkers(element: Element): Element[] {
  return [...element.querySelectorAll("span")].filter((span) => {
    return /mso-list:\s*ignore/i.test(span.getAttribute("style") ?? "");
  });
}

function _readEntry(options: { element: Element; level: number }): WordEntry {
  const { element, level } = options;
  const markers = _getMarkers(element);
  const markerText = markers[0]?.textContent ?? "";
  markers.forEach((marker) => {
    marker.remove();
  });
  return { element, level, isOrdered: COUNTED_MARKER_PATTERN.test(markerText) };
}

/** Entries that follow each other without anything else between them. */
function _groupNeighbors(entries: readonly WordEntry[]): WordEntry[][] {
  return entries.reduce<WordEntry[][]>((groups, entry) => {
    const group = groups.at(-1);
    return group?.at(-1)?.element.nextElementSibling === entry.element
      ? [...groups.slice(0, -1), [...group, entry]]
      : [...groups, [entry]];
  }, []);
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
    if (!list || list.tagName !== tag) {
      list = ownerDocument.createElement(entry.isOrdered ? "ol" : "ul");
      lists.push(list);
    }
    const deeper = entries.slice(start + 1, starts[index + 1]);
    const item = ownerDocument.createElement("li");
    const line = ownerDocument.createElement("p");
    line.append(...entry.element.childNodes);
    item.append(line, ...(deeper.length > 0 ? _buildLists(deeper) : []));
    list.append(item);
  });
  return lists;
}

/**
 * Turns the list entries of a pasted Word document into real lists. Word
 * writes each one as a paragraph with its bullet typed out and its depth in a
 * style only Word knows.
 */
export function convertWordLists(body: HTMLElement): void {
  const entries = [
    ...body.querySelectorAll("p, h1, h2, h3, h4, h5, h6"),
  ].flatMap((element) => {
    const level = _getLevel(element);
    return level === undefined ? [] : [{ element, level }];
  });
  // Neighbors are found before any entry moves.
  _groupNeighbors(entries.map(_readEntry)).forEach((group) => {
    const [first, ...others] = group;
    const placeholder = first!.element.ownerDocument.createComment("");
    first!.element.replaceWith(placeholder);
    const lists = _buildLists(group);
    others.forEach(({ element }) => {
      element.remove();
    });
    placeholder.replaceWith(...lists);
  });
}
