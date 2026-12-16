import { makeBucketMap, prop } from "@avandar/utils";
import {
  isCodedKind,
  normalizeKey,
} from "$/models/dataDictionaries/DataDictionary/DataDictionaryModule/draftValidation.ts";
import type {
  DataDictionaryCodeListDraft,
  DataDictionaryDraft,
  DataDictionaryEntryCodingDraft,
  DataDictionaryEntryDraft,
  DataDictionaryId,
  DataDictionarySaveErrorHint,
  DataDictionarySavePayload,
} from "$/models/dataDictionaries/DataDictionary/DataDictionary.types.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry.ts";
import type { DataDictionaryEntryCoding } from "$/models/dataDictionaries/DataDictionaryEntryCoding/DataDictionaryEntryCoding.ts";

const SAVE_ERROR_HINTS: readonly DataDictionarySaveErrorHint[] = [
  "dictionary_editor_required",
  "dictionary_payload_invalid",
  "item_not_in_dictionary",
  "code_list_name_required",
  "code_pair_incomplete",
  "codes_not_unique",
  "labels_not_unique",
  "entry_name_required",
  "entry_names_not_unique",
  "entry_range_invalid",
  "coding_kind_mismatch",
  "coding_list_not_in_dictionary",
  "coding_primary_required",
];

/** A line of pasted pairs: the code, a separator, then the label. */
const PASTED_PAIR_PATTERN = /^(.*?)\s*(?:=|:|\t|,)\s*(.*)$/;

/** An empty pair, for a new row in a code list. */
export function makeEmptyPair(): DataDictionaryCodeList.Pair {
  return { code: "", label: "", acceptedSpellings: [], isMissing: false };
}

/** Orders two ids by code unit, so the order never depends on locale. */
function _compareIds({ idA, idB }: { idA: string; idB: string }): number {
  if (idA < idB) {
    return -1;
  }
  return idA > idB ? 1 : 0;
}

function _toCodingDrafts(
  codings: readonly DataDictionaryEntryCoding.T[],
): DataDictionaryEntryCodingDraft[] {
  return [...codings]
    .sort((codingA, codingB) => {
      return (
        Number(codingB.isPrimary) - Number(codingA.isPrimary) ||
        _compareIds({ idA: codingA.codeListId, idB: codingB.codeListId })
      );
    })
    .map((coding) => {
      return { codeListId: coding.codeListId, isPrimary: coding.isPrimary };
    });
}

/**
 * Saved rows as an editable draft: entries by position, code lists by
 * name, and each entry's primary coding first.
 */
export function toDraft(options: {
  entries: readonly DataDictionaryEntry.T[];
  codeLists: readonly DataDictionaryCodeList.T[];
  codings: readonly DataDictionaryEntryCoding.T[];
}): DataDictionaryDraft {
  const codingsByEntryId = makeBucketMap(options.codings, {
    keyFn: prop("entryId"),
  });
  const entries = [...options.entries]
    .sort((entryA, entryB) => {
      return (
        entryA.position - entryB.position ||
        entryA.name.localeCompare(entryB.name)
      );
    })
    .map((entry): DataDictionaryEntryDraft => {
      return {
        id: entry.id,
        name: entry.name,
        columnNames: [...entry.columnNames],
        kind: entry.kind,
        unit: entry.unit ?? "",
        validMin: entry.validMin,
        validMax: entry.validMax,
        description: entry.description ?? "",
        codings: _toCodingDrafts(codingsByEntryId.get(entry.id) ?? []),
      };
    });
  const codeLists = [...options.codeLists]
    .sort((listA, listB) => {
      return listA.name.localeCompare(listB.name);
    })
    .map((list): DataDictionaryCodeListDraft => {
      return {
        id: list.id,
        name: list.name,
        isOrdered: list.isOrdered,
        pairs: list.pairs.map((pair) => {
          return { ...pair, acceptedSpellings: [...pair.acceptedSpellings] };
        }),
      };
    });
  return { entries, codeLists };
}

function _cleanList({
  values,
  exclude = [],
}: {
  values: readonly string[];
  exclude?: readonly string[];
}): string[] {
  const seen = new Set(exclude.map(normalizeKey));
  return values
    .map((value) => {
      return value.trim();
    })
    .filter((value) => {
      const key = normalizeKey(value);
      if (key === "" || seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    });
}

/**
 * The save RPC's payload for a draft: text trimmed, blanks dropped,
 * positions following the draft's order, and codings and number fields
 * kept only for the kinds they apply to.
 */
export function buildSavePayload(options: {
  dictionaryId: DataDictionaryId;
  draft: DataDictionaryDraft;
}): DataDictionarySavePayload {
  const { dictionaryId, draft } = options;
  return {
    dictionaryId,
    codeLists: draft.codeLists.map((list) => {
      return {
        id: list.id,
        name: list.name.trim(),
        isOrdered: list.isOrdered,
        pairs: list.pairs.map((pair) => {
          const label = pair.label.trim();
          return {
            code: pair.code.trim(),
            label,
            acceptedSpellings: _cleanList({
              values: pair.acceptedSpellings,
              exclude: [label],
            }),
            isMissing: pair.isMissing,
          };
        }),
      };
    }),
    entries: draft.entries.map((entry, index) => {
      const isNumber = entry.kind === "number";
      return {
        id: entry.id,
        name: entry.name.trim(),
        columnNames: _cleanList({ values: entry.columnNames }),
        kind: entry.kind,
        unit: isNumber ? entry.unit.trim() || undefined : undefined,
        validMin: isNumber ? entry.validMin : undefined,
        validMax: isNumber ? entry.validMax : undefined,
        description: entry.description.trim() || undefined,
        position: index,
        codings: isCodedKind(entry.kind) ? entry.codings : [],
      };
    }),
  };
}

/**
 * Pairs from pasted text, one per line. A line splits at its first `=`,
 * `:`, tab, or comma, so a label may itself contain commas. A line with no
 * separator becomes a code with an empty label. Blank lines are skipped.
 */
export function parsePastedPairs(text: string): DataDictionaryCodeList.Pair[] {
  return text
    .split(/\r?\n/)
    .map((line) => {
      return line.trim();
    })
    .filter((line) => {
      return line !== "";
    })
    .map((line) => {
      const match = PASTED_PAIR_PATTERN.exec(line);
      return {
        ...makeEmptyPair(),
        code: (match?.[1] ?? line).trim(),
        label: (match?.[2] ?? "").trim(),
      };
    });
}

/**
 * The save RPC's `hint` on a thrown database error, when it is one the
 * client knows how to explain.
 */
export function toSaveErrorHint(
  error: unknown,
): DataDictionarySaveErrorHint | undefined {
  if (typeof error !== "object" || error === null || !("hint" in error)) {
    return undefined;
  }
  const { hint } = error;
  return SAVE_ERROR_HINTS.find((knownHint) => {
    return knownHint === hint;
  });
}
