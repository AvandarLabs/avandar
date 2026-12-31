import type {
  ColumnCodePair,
  ColumnCodesContext,
  ColumnCodesRows,
  ColumnCodesT,
} from "$/models/dataDictionaries/ColumnCodes/ColumnCodes.types.ts";

/** The most pairs one column lists in a prompt before "and n more". */
const MAX_PROMPT_PAIRS = 30;

/** The longest description one column carries into a prompt. */
const MAX_PROMPT_DESCRIPTION_CHARS = 120;

/** The longest code or label one pair carries into a prompt. */
const MAX_PROMPT_VALUE_CHARS = 60;

/**
 * The most characters of code lists one prompt carries, across all its
 * columns. Columns past it are named without their codes.
 */
const MAX_PROMPT_CODES_CHARS = 4000;

/** Trims and collapses each run of whitespace, newlines too, to one space. */
function _toOneLine(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/** Cuts text to `maxChars`, ending in "...", when it is longer. */
function _truncate({
  text,
  maxChars,
}: {
  text: string;
  maxChars: number;
}): string {
  return text.length > maxChars
    ? `${text.slice(0, maxChars - 3).trimEnd()}...`
    : text;
}

/** A code or label on one line, cut to 60 characters. */
function _toPromptValue(text: string): string {
  return _truncate({
    text: _toOneLine(text),
    maxChars: MAX_PROMPT_VALUE_CHARS,
  });
}

/**
 * A code or label as text to put inside double quotes in a prompt: on one
 * line, cut to 60 characters, with backslashes and quotes escaped. Used
 * wherever a prompt quotes a code or label, for example the offline data
 * agent's code lists.
 */
function toPromptText(text: string): string {
  return _toPromptValue(text).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/** Trims, lowercases, and collapses inner spaces, for comparing labels. */
function _toComparable(text: string): string {
  return _toOneLine(text).toLowerCase();
}

function _byId<Row extends { id: string }>(
  rows: readonly Row[],
): Map<string, Row> {
  return new Map(
    rows.map((row) => {
      return [row.id, row] as const;
    }),
  );
}

type ColumnCodesBindingRow = ColumnCodesRows["bindings"][number];

/**
 * The side of the pairs a column holds as Avandar reads it. A converted
 * column holds the other side: decoding turns codes into labels.
 */
function _toHeldSide(
  binding: Readonly<ColumnCodesBindingRow>,
): ColumnCodesT["direction"] {
  if (binding.mode !== "convert") {
    return binding.direction;
  }
  return binding.direction === "decode" ? "encode" : "decode";
}

function _toColumnCodes({
  binding,
  found,
}: {
  binding: Readonly<ColumnCodesBindingRow>;
  found: Readonly<{
    dictionary: ColumnCodesRows["dictionaries"][number] | undefined;
    entry: ColumnCodesRows["entries"][number] | undefined;
    codeList: ColumnCodesRows["codeLists"][number] | undefined;
  }>;
}): ColumnCodesT | undefined {
  const isPinned = binding.pinnedPairs !== undefined;
  const isSourceDeleted = !found.dictionary || !found.entry;
  if (isSourceDeleted && !isPinned) {
    return undefined;
  }
  return {
    datasetColumnId: binding.datasetColumnId,
    dictionaryId: found.dictionary?.id ?? "",
    dictionaryName: found.dictionary?.name ?? "",
    entryName: found.entry?.name ?? "",
    description: found.entry?.description,
    codeListName: found.codeList?.name,
    isOrdered: binding.pinnedIsOrdered ?? found.codeList?.isOrdered ?? false,
    pairs: binding.pinnedPairs ?? found.codeList?.pairs ?? [],
    mode: binding.mode,
    direction: _toHeldSide(binding),
    keepsOriginal: binding.keepsOriginal,
    isPinned,
    appliedDictionaryVersion: binding.appliedDictionaryVersion,
    currentDictionaryVersion: found.dictionary?.version,
    isSourceDeleted,
  };
}

/**
 * Joins bindings to the dictionary rows they name, one result per bound
 * column. A pinned binding's own pairs win over its live list's. A converted
 * column's `direction` is the side it holds once converted. A binding whose
 * dictionary or entry is gone, or not visible to the reader, is left out,
 * unless it is pinned: a pinned binding still converts, so it is kept with
 * blank names and `isSourceDeleted`.
 */
function fromRows(rows: Readonly<ColumnCodesRows>): Map<string, ColumnCodesT> {
  const dictionaries = _byId(rows.dictionaries);
  const entries = _byId(rows.entries);
  const codeLists = _byId(rows.codeLists);
  const result = new Map<string, ColumnCodesT>();
  rows.bindings.forEach((binding) => {
    const codes = _toColumnCodes({
      binding,
      found: {
        dictionary: dictionaries.get(binding.dictionaryId ?? ""),
        entry: entries.get(binding.entryId ?? ""),
        codeList: codeLists.get(binding.codeListId ?? ""),
      },
    });
    if (codes) {
      result.set(binding.datasetColumnId, codes);
    }
  });
  return result;
}

function _uniqueDefined<Value>(
  values: ReadonlyArray<Value | undefined>,
): Value[] {
  return [
    ...new Set(
      values.filter((value): value is Value => {
        return value !== undefined;
      }),
    ),
  ];
}

/**
 * The ids of the dictionaries, entries, and code lists a set of bindings
 * names, each listed once. Use it to read the rows `fromRows` joins.
 */
function getRowIdsFromBindings<Binding extends ColumnCodesBindingRow>(
  bindings: readonly Binding[],
): {
  dictionaryIds: Array<NonNullable<Binding["dictionaryId"]>>;
  entryIds: Array<NonNullable<Binding["entryId"]>>;
  codeListIds: Array<NonNullable<Binding["codeListId"]>>;
} {
  return {
    dictionaryIds: _uniqueDefined(
      /* oxlint-disable-next-line avandar/property-helper-callbacks --
         `prop` loses the type of a generic item's key. */
      bindings.map((binding) => {
        return binding.dictionaryId;
      }),
    ),
    entryIds: _uniqueDefined(
      /* oxlint-disable-next-line avandar/property-helper-callbacks --
         `prop` loses the type of a generic item's key. */
      bindings.map((binding) => {
        return binding.entryId;
      }),
    ),
    codeListIds: _uniqueDefined(
      /* oxlint-disable-next-line avandar/property-helper-callbacks --
         `prop` loses the type of a generic item's key. */
      bindings.map((binding) => {
        return binding.codeListId;
      }),
    ),
  };
}

/** The part of a column's codes a model reads. */
function toContext(codes: Readonly<ColumnCodesContext>): ColumnCodesContext {
  return {
    direction: codes.direction,
    pairs: codes.pairs,
    ...(codes.description ? { description: codes.description } : {}),
  };
}

function _isStoredPair(value: unknown): value is {
  code: string;
  label: string;
  accepted_spellings?: unknown;
  is_missing?: unknown;
} {
  const pair = value as { code?: unknown; label?: unknown } | null;
  return typeof pair?.code === "string" && typeof pair.label === "string";
}

/**
 * Reads `data_dictionaries__code_lists.pairs` as stored (snake_case JSON).
 * A malformed pair is skipped rather than failing the whole list.
 */
function fromStoredPairs(value: unknown): ColumnCodePair[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(_isStoredPair).map((pair) => {
    const spellings = Array.isArray(pair.accepted_spellings)
      ? pair.accepted_spellings.filter((spelling): spelling is string => {
          return typeof spelling === "string";
        })
      : [];
    return {
      code: pair.code,
      label: pair.label,
      acceptedSpellings: spellings,
      isMissing: pair.is_missing === true,
    };
  });
}

/**
 * A code or label as prompt text, cut to 60 characters: quoted, with inner
 * quotes escaped, only when a comma, `=`, or bracket would otherwise blur
 * where the pair or the list ends.
 */
function _formatValue(text: string): string {
  const value = _toPromptValue(text);
  return /[,=[\]]/.test(value) ? `"${toPromptText(value)}"` : value;
}

function _formatPair({
  pair,
  direction,
}: {
  pair: Readonly<ColumnCodePair>;
  direction: ColumnCodesContext["direction"];
}): string {
  const label =
    _toOneLine(pair.label) === "" ? "(no label)" : _formatValue(pair.label);
  const code = _formatValue(pair.code);
  const missing = pair.isMissing ? " (missing)" : "";
  return direction === "decode"
    ? `${code}=${label}${missing}`
    : `${label}${missing}`;
}

/**
 * A column's pairs as one line of prompt text, such as `1=Male, 2=Female,
 * 9=Unknown (missing)`. A column holding labels lists just the labels.
 * Past 30 pairs it ends with "and 12 more".
 */
function formatPairs(codes: Readonly<ColumnCodesContext>): string {
  const pairs =
    codes.direction === "encode"
      ? codes.pairs.filter((pair) => {
          return pair.label.trim() !== "";
        })
      : codes.pairs;
  const shown = pairs.slice(0, MAX_PROMPT_PAIRS).map((pair) => {
    return _formatPair({ pair, direction: codes.direction });
  });
  const hiddenCount = pairs.length - shown.length;
  return hiddenCount > 0
    ? `${shown.join(", ")}, and ${hiddenCount} more`
    : shown.join(", ");
}

/** A description cut to 120 characters for a prompt, or undefined. */
function formatDescription(
  description: string | undefined,
): string | undefined {
  const text = description === undefined ? "" : _toOneLine(description);
  if (text === "") {
    return undefined;
  }
  return _truncate({ text, maxChars: MAX_PROMPT_DESCRIPTION_CHARS });
}

/**
 * Which of one prompt's code-list texts fit in its budget of 4,000
 * characters, in prompt order. Texts are kept until one would pass the
 * budget, and every text after it is left out too, so a prompt never lists
 * a later column's codes but not an earlier one's. An empty text, for a
 * column without codes, costs nothing and is never counted as hidden.
 */
function fitToPromptBudget(texts: readonly string[]): {
  isKept: boolean[];
  hiddenCount: number;
} {
  const isKept: boolean[] = [];
  let usedChars = 0;
  let hiddenCount = 0;
  texts.forEach((text) => {
    usedChars += text.length;
    const fits =
      text === "" || (hiddenCount === 0 && usedChars <= MAX_PROMPT_CODES_CHARS);
    isKept.push(fits);
    hiddenCount += fits ? 0 : 1;
  });
  return { isKept, hiddenCount };
}

/**
 * The note a prompt ends its datasets with when its code-list budget left
 * columns out, such as `and 3 more columns with code lists`, or undefined
 * when nothing was left out.
 */
function formatHiddenCodesNote(hiddenCount: number): string | undefined {
  if (hiddenCount <= 0) {
    return undefined;
  }
  return hiddenCount === 1
    ? "and 1 more column with a code list"
    : `and ${hiddenCount} more columns with code lists`;
}

/**
 * The pair whose label or accepted spelling is `text`, ignoring case and
 * spaces, or undefined. A blank label never matches.
 */
function findPairByLabel(
  codes: Readonly<ColumnCodesContext>,
  text: string,
): ColumnCodePair | undefined {
  const wanted = _toComparable(text);
  if (wanted === "") {
    return undefined;
  }
  return codes.pairs.find((pair) => {
    return [pair.label, ...pair.acceptedSpellings].some((spelling) => {
      return _toComparable(spelling) === wanted;
    });
  });
}

/**
 * Pure helpers for what a dictionary says about a bound column: joining a
 * binding to its dictionary rows, reading stored pairs, and writing the
 * pairs into a model's prompt. Used wherever a bound column is shown or
 * described, for example a code-list popover or the data agent's schema.
 */
export const ColumnCodesModule = {
  /** Max prompt pairs exposed by `ColumnCodesModule`. */
  MAX_PROMPT_PAIRS,
  /** Max prompt description chars exposed by `ColumnCodesModule`. */
  MAX_PROMPT_DESCRIPTION_CHARS,
  /** Max prompt value chars exposed by `ColumnCodesModule`. */
  MAX_PROMPT_VALUE_CHARS,
  /** Max prompt codes chars exposed by `ColumnCodesModule`. */
  MAX_PROMPT_CODES_CHARS,
  /** From rows exposed by `ColumnCodesModule`. */
  fromRows,
  /** Returns row ids from bindings. */
  getRowIdsFromBindings,
  /** Converts the input to context. */
  toContext,
  /** From stored pairs exposed by `ColumnCodesModule`. */
  fromStoredPairs,
  /** Formats pairs. */
  formatPairs,
  /** Formats description. */
  formatDescription,
  /** Converts the input to prompt text. */
  toPromptText,
  /** Fit to prompt budget exposed by `ColumnCodesModule`. */
  fitToPromptBudget,
  /** Formats hidden codes note. */
  formatHiddenCodesNote,
  /** Finds pair by label. */
  findPairByLabel,
};
