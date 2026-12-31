import {
  isPlainObject,
  isString,
  prop,
  propEq,
  propIsDefined,
  sortObjList,
} from "@avandar/utils";
import {
  MAX_DASHBOARD_INVENTORY_ITEMS,
  type DashboardInventory,
  type DashboardInventoryBlockKind,
  type DashboardInventoryBlockLabel,
  type DashboardInventoryItem,
  type DashboardInventoryMatch,
} from "$/agent/dashboardBlocks/DashboardInventory";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

/** Private mapping entry from a turn-local token to a stable Puck block ID. */
export type DashboardAnchor = {
  readonly anchorId: string;
  readonly ordinal: number;
};

/**
 * Per-turn dashboard snapshot pairing a public structural inventory with a
 * device-local map from short tokens to stable Puck block IDs.
 */
export type DashboardSnapshot = {
  readonly dashboardId: string;
  readonly turnId: string;
  readonly inventory: DashboardInventory;
  readonly anchors: ReadonlyMap<string, DashboardAnchor>;
};

type ContentItem = AvaPageData["content"][number];
type BlockMeta = {
  readonly kind: DashboardInventoryBlockKind;
  readonly label: DashboardInventoryBlockLabel;
};
type NormalizedChar = {
  char: string;
  start: number;
  end: number;
};
type NormalizedText = {
  text: string;
  chars: NormalizedChar[];
};
type NormalizeState = {
  cursor: number;
  chars: NormalizedChar[];
  inSpace: boolean;
};
type CandidateEntry = {
  anchorId: string;
  ordinal: number;
  kind: DashboardInventoryBlockKind;
  label: DashboardInventoryBlockLabel;
  normalizedName?: string;
  match?: DashboardInventoryMatch;
};

const COMBINING_MARK_PATTERN = /^\p{Mn}+$/u;
const WHITESPACE_PATTERN = /^\s+$/u;
const WORD_CHAR_PATTERN = /[\p{L}\p{N}]/u;

const STATIC_BLOCK_META: Readonly<Record<string, BlockMeta>> = {
  HeadingBlock: { kind: "heading", label: "heading" },
  ParagraphBlock: { kind: "paragraph", label: "paragraph" },
  QuoteBlock: { kind: "quote", label: "quote" },
  DividerBlock: { kind: "divider", label: "divider" },
  FigureBlock: { kind: "figure", label: "figure" },
  CalloutBlock: { kind: "callout", label: "callout" },
  ListBlock: { kind: "list", label: "list" },
  CodeBlock: { kind: "code", label: "code" },
  EmbedBlock: { kind: "embed", label: "embed" },
  TableBlock: { kind: "table", label: "table" },
  Filter: { kind: "filter", label: "filter" },
  Map: { kind: "map", label: "map" },
  Section: { kind: "layout", label: "section" },
  Grid: { kind: "layout", label: "grid" },
  Columns: { kind: "layout", label: "columns" },
  SidebarLayout: { kind: "layout", label: "sidebar layout" },
  Card: { kind: "card", label: "card" },
};

const DATAVIZ_LABELS: Readonly<Record<string, BlockMeta>> = {
  table: { kind: "table", label: "table" },
  bar: { kind: "chart", label: "bar chart" },
  line: { kind: "chart", label: "line chart" },
  area: { kind: "chart", label: "area chart" },
  scatter: { kind: "chart", label: "scatter chart" },
  pie: { kind: "chart", label: "pie chart" },
};

function _getBlockMeta(item: ContentItem): BlockMeta {
  if (item.type === "DataViz") {
    const vizType = isString(item.props.vizType) ? item.props.vizType : "";
    return DATAVIZ_LABELS[vizType] ?? { kind: "chart", label: "chart" };
  }
  return STATIC_BLOCK_META[item.type] ?? { kind: "other", label: "block" };
}

function _getLocalMatchName(item: ContentItem): string | undefined {
  const props = item.props as Record<string, unknown>;
  if (item.type === "HeadingBlock" && isString(props["text"])) {
    return props["text"];
  }
  if (
    (item.type === "CalloutBlock" ||
      item.type === "Card" ||
      item.type === "EmbedBlock") &&
    isString(props["title"])
  ) {
    return props["title"];
  }
  if (item.type === "DataViz" && isPlainObject(props["nlQuery"])) {
    const prompt = props["nlQuery"]["prompt"];
    return isString(prompt) ? prompt : undefined;
  }
  return undefined;
}

function _appendNormalizedCodePoint(options: {
  normalizeState: NormalizeState;
  codePoint: string;
}): NormalizeState {
  const { normalizeState, codePoint } = options;
  const start = normalizeState.cursor;
  const end = start + codePoint.length;
  if (COMBINING_MARK_PATTERN.test(codePoint)) {
    const last = normalizeState.chars[normalizeState.chars.length - 1];
    if (last && !normalizeState.inSpace) {
      normalizeState.chars[normalizeState.chars.length - 1] = { ...last, end };
    }
    return { ...normalizeState, cursor: end };
  }
  if (WHITESPACE_PATTERN.test(codePoint)) {
    if (normalizeState.chars.length === 0) {
      return { cursor: end, chars: normalizeState.chars, inSpace: true };
    }
    if (normalizeState.inSpace) {
      const last = normalizeState.chars[normalizeState.chars.length - 1];
      if (last) {
        normalizeState.chars[normalizeState.chars.length - 1] = {
          ...last,
          end,
        };
      }
    } else {
      normalizeState.chars.push({ char: " ", start, end });
    }
    return { cursor: end, chars: normalizeState.chars, inSpace: true };
  }
  const folded = codePoint
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .toLowerCase();
  Array.from({ length: folded.length }, (_, unitIndex) => {
    return folded.charAt(unitIndex);
  }).forEach((char) => {
    normalizeState.chars.push({ char, start, end });
  });
  return { cursor: end, chars: normalizeState.chars, inSpace: false };
}

function _normalizeWithOffsets(input: string): NormalizedText {
  const state = Array.from(input).reduce<NormalizeState>(
    (normalizeState, codePoint) => {
      return _appendNormalizedCodePoint({ normalizeState, codePoint });
    },
    { cursor: 0, chars: [], inSpace: false },
  );
  const chars =
    state.chars[state.chars.length - 1]?.char === " "
      ? state.chars.slice(0, -1)
      : state.chars;
  return {
    text: chars.map(prop("char")).join(""),
    chars,
  };
}

function _isBoundedMatch(options: {
  text: string;
  start: number;
  end: number;
}): boolean {
  const before = options.start > 0 ? options.text[options.start - 1] : "";
  const after =
    options.end < options.text.length ? options.text[options.end] : "";
  return (
    (!before || !WORD_CHAR_PATTERN.test(before)) &&
    (!after || !WORD_CHAR_PATTERN.test(after))
  );
}

function _findBoundedMatch(options: {
  haystack: NormalizedText;
  needle: string;
  fromIndex?: number;
}): DashboardInventoryMatch | undefined {
  const { haystack, needle, fromIndex = 0 } = options;
  if (needle === "" || haystack.text === "") {
    return undefined;
  }
  const foundAt = haystack.text.indexOf(needle, fromIndex);
  if (foundAt === -1) {
    return undefined;
  }
  const endIndex = foundAt + needle.length;
  if (_isBoundedMatch({ text: haystack.text, start: foundAt, end: endIndex })) {
    const startChar = haystack.chars[foundAt];
    const endChar = haystack.chars[endIndex - 1];
    if (startChar && endChar) {
      return { start: startChar.start, end: endChar.end };
    }
  }
  return _findBoundedMatch({ haystack, needle, fromIndex: foundAt + 1 });
}

function _suppressSubsumedMatches(
  entries: readonly CandidateEntry[],
): CandidateEntry[] {
  const matches = entries.flatMap((entry) => {
    return entry.match ? [entry.match] : [];
  });
  return entries.map((entry) => {
    const match = entry.match;
    if (!match) {
      return entry;
    }
    const isSubsumed = matches.some((other) => {
      return (
        other.start <= match.start &&
        match.end <= other.end &&
        other.end - other.start > match.end - match.start
      );
    });
    return isSubsumed ? { ...entry, match: undefined } : entry;
  });
}

function _selectBudgetedEntries(
  entries: readonly CandidateEntry[],
): CandidateEntry[] {
  const matched = entries.filter(propIsDefined("match"));
  const unmatched = entries.filter(propEq("match", undefined));
  const kept = matched.slice(0, MAX_DASHBOARD_INVENTORY_ITEMS);
  const left = Math.max(0, MAX_DASHBOARD_INVENTORY_ITEMS - kept.length);
  return sortObjList([...kept, ...unmatched.slice(0, left)], {
    sortBy: prop("ordinal"),
  });
}

function _countMatchesByName(
  entries: readonly CandidateEntry[],
): Map<string, number> {
  return entries.reduce((counts, entry) => {
    const key = entry.normalizedName;
    if (entry.match && key) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }, new Map<string, number>());
}

function _buildCandidates(options: {
  content: AvaPageData["content"];
  question: string;
}): CandidateEntry[] {
  const { content, question } = options;
  const idCounts = content.reduce((counts, item) => {
    const id = isString(item.props?.id) ? item.props.id.trim() : "";
    if (id !== "") {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, new Map<string, number>());
  const haystack = _normalizeWithOffsets(question);
  return content.flatMap((item, index) => {
    const rawId = isString(item.props?.id) ? item.props.id.trim() : "";
    if (rawId === "" || idCounts.get(rawId) !== 1) {
      return [];
    }
    const { kind, label } = _getBlockMeta(item);
    const localName = _getLocalMatchName(item);
    const normalizedName = localName
      ? _normalizeWithOffsets(localName).text
      : undefined;
    const match =
      normalizedName && normalizedName !== ""
        ? _findBoundedMatch({ haystack, needle: normalizedName })
        : undefined;
    return [
      {
        anchorId: rawId,
        ordinal: index + 1,
        kind,
        label,
        ...(normalizedName ? { normalizedName } : {}),
        ...(match ? { match } : {}),
      },
    ];
  });
}

/** Creates a conversation-local monotonic allocator for `bN` block tokens. */
export function createDashboardTokenAllocator(): () => string {
  let nextNumber = 1;
  return () => {
    const token = `b${nextNumber}`;
    nextNumber += 1;
    return token;
  };
}

type DashboardSnapshotOptions = {
  dashboardId: string;
  turnId: string;
  data: AvaPageData;
  question: string;
  allocateToken?: () => string;
};

/**
 * Builds a bounded structural inventory and private anchor map for one
 * outgoing dashboard chat turn.
 *
 * Use in the chat runtime before sending a turn to hosted chat or the Data
 * Agent so saved text and stable block IDs stay on the device.
 */
export function makeDashboardSnapshotFromAvaPageData(
  options: Readonly<DashboardSnapshotOptions>,
): DashboardSnapshot {
  const {
    dashboardId,
    turnId,
    data,
    question,
    allocateToken = createDashboardTokenAllocator(),
  } = options;
  const candidates = _suppressSubsumedMatches(
    _buildCandidates({ content: data.content, question }),
  );
  const totalNameMatches = _countMatchesByName(candidates);
  const kept = _selectBudgetedEntries(candidates);
  const keptNameMatches = _countMatchesByName(kept);
  const anchors = new Map<string, DashboardAnchor>();
  const items: DashboardInventoryItem[] = kept.map((entry) => {
    const token = allocateToken();
    anchors.set(token, { anchorId: entry.anchorId, ordinal: entry.ordinal });
    const hasObscuredTie =
      entry.match !== undefined &&
      entry.normalizedName !== undefined &&
      (totalNameMatches.get(entry.normalizedName) ?? 0) >
        (keptNameMatches.get(entry.normalizedName) ?? 0);
    return {
      id: token,
      ordinal: entry.ordinal,
      kind: entry.kind,
      label: entry.label,
      ...(entry.match ? { match: entry.match } : {}),
      ...(hasObscuredTie ? { ambiguous: true } : {}),
    };
  });
  return {
    dashboardId,
    turnId,
    inventory: {
      items,
      omitted: Math.max(0, data.content.length - items.length),
    },
    anchors,
  };
}

export { getPlacementFromPosition } from "./getPlacementFromPosition";
