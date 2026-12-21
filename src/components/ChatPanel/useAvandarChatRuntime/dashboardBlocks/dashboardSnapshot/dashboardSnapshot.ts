import { isPlainObject, isString } from "@avandar/utils";
import {
  MAX_DASHBOARD_INVENTORY_ITEMS,
  type DashboardInventory,
  type DashboardInventoryBlockKind,
  type DashboardInventoryBlockLabel,
  type DashboardInventoryItem,
  type DashboardInventoryMatch,
} from "$/agent/dashboardBlocks/DashboardInventory";
import type { ChatDashboardPosition } from "$/types/chat.types";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { Placement } from "@/views/DashboardApp/AvaPage/utils/applyDashboardEdit/applyDashboardEdit";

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
  readonly char: string;
  readonly start: number;
  readonly end: number;
};
type NormalizedText = {
  readonly text: string;
  readonly chars: readonly NormalizedChar[];
};
type NormalizeState = {
  cursor: number;
  chars: NormalizedChar[];
  inSpace: boolean;
};
type CandidateEntry = {
  readonly anchorId: string;
  readonly ordinal: number;
  readonly kind: DashboardInventoryBlockKind;
  readonly label: DashboardInventoryBlockLabel;
  readonly normalizedName?: string;
  readonly match?: DashboardInventoryMatch;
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
  acc: NormalizeState;
  codePoint: string;
}): NormalizeState {
  const { acc, codePoint } = options;
  const start = acc.cursor;
  const end = start + codePoint.length;
  if (COMBINING_MARK_PATTERN.test(codePoint)) {
    const last = acc.chars[acc.chars.length - 1];
    if (last && !acc.inSpace) {
      acc.chars[acc.chars.length - 1] = { ...last, end };
    }
    return { cursor: end, chars: acc.chars, inSpace: acc.inSpace };
  }
  if (WHITESPACE_PATTERN.test(codePoint)) {
    if (acc.chars.length === 0) {
      return { cursor: end, chars: acc.chars, inSpace: true };
    }
    if (acc.inSpace) {
      const last = acc.chars[acc.chars.length - 1];
      if (last) {
        acc.chars[acc.chars.length - 1] = { ...last, end };
      }
    } else {
      acc.chars.push({ char: " ", start, end });
    }
    return { cursor: end, chars: acc.chars, inSpace: true };
  }
  const folded = codePoint
    .normalize("NFD")
    .replace(/\p{Mn}/gu, "")
    .toLowerCase();
  Array.from({ length: folded.length }, (_, unitIndex) => {
    return folded.charAt(unitIndex);
  }).forEach((char) => {
    acc.chars.push({ char, start, end });
  });
  return { cursor: end, chars: acc.chars, inSpace: false };
}

function _normalizeWithOffsets(input: string): NormalizedText {
  const state = Array.from(input).reduce<NormalizeState>(
    (acc, codePoint) => {
      return _appendNormalizedCodePoint({ acc, codePoint });
    },
    { cursor: 0, chars: [], inSpace: false },
  );
  const chars =
    state.chars[state.chars.length - 1]?.char === " "
      ? state.chars.slice(0, -1)
      : state.chars;
  return { text: chars.map((entry) => { return entry.char; }).join(""), chars };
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
): readonly CandidateEntry[] {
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
): readonly CandidateEntry[] {
  const matched = entries.filter((entry) => {
    return entry.match !== undefined;
  });
  const unmatched = entries.filter((entry) => {
    return entry.match === undefined;
  });
  const kept = matched.slice(0, MAX_DASHBOARD_INVENTORY_ITEMS);
  const left = Math.max(0, MAX_DASHBOARD_INVENTORY_ITEMS - kept.length);
  return [...kept, ...unmatched.slice(0, left)].sort((a, b) => {
    return a.ordinal - b.ordinal;
  });
}

function _countMatchesByName(
  entries: readonly CandidateEntry[],
): ReadonlyMap<string, number> {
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
}): readonly CandidateEntry[] {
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

type MakeDashboardSnapshotOptions = {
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
export function makeDashboardSnapshot(
  options: MakeDashboardSnapshotOptions,
): DashboardSnapshot {
  const { dashboardId, turnId, data, question } = options;
  const allocateToken =
    options.allocateToken ?? createDashboardTokenAllocator();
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

/**
 * Translates a wire placement into a resolved `Placement`, or flags a missing
 * dashboard inventory (`"open_dashboard"`) or mismatched turn (`"stale"`).
 *
 * Use before queueing an editor edit or creating an agent confirmation card.
 */
export function getPlacementFromPosition(options: {
  dashboardId: string;
  turnId: string;
  snapshot?: DashboardSnapshot;
  position?: ChatDashboardPosition;
}): Placement | "open_dashboard" | "stale" {
  const { dashboardId, turnId, snapshot, position } = options;
  if (position === undefined) {
    return { edge: "bottom", fallback: false };
  }
  if (position === "top" || position === "bottom") {
    return { edge: position, fallback: false };
  }
  if (!snapshot || snapshot.dashboardId !== dashboardId) {
    return "open_dashboard";
  }
  if (snapshot.turnId !== turnId) {
    return "stale";
  }
  const side = "before" in position ? "before" : "after";
  const token = "before" in position ? position.before : position.after;
  const anchor = snapshot.anchors.get(token);
  if (!anchor) {
    return { edge: "bottom", fallback: true };
  }
  return { side, anchorId: anchor.anchorId, ordinal: anchor.ordinal };
}
