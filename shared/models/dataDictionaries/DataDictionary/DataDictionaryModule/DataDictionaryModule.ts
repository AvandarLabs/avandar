import { prop } from "@avandar/utils";
import { uuid } from "$/lib/uuid.ts";
import {
  buildSavePayload,
  makeEmptyPair,
  parsePastedPairs,
  toDraft,
  toSaveErrorHint,
} from "$/models/dataDictionaries/DataDictionary/DataDictionaryModule/draftSerialization.ts";
import {
  findDraftIssues,
  findDraftWarnings,
  isCodedKind,
  normalizeKey,
} from "$/models/dataDictionaries/DataDictionary/DataDictionaryModule/draftValidation.ts";
import type {
  DataDictionaryCodeListDraft,
  DataDictionaryDraft,
  DataDictionaryEntryCodingDraft,
  DataDictionaryEntryDraft,
} from "$/models/dataDictionaries/DataDictionary/DataDictionary.types.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry.ts";

/** Every entry kind, in the order the Kind select lists them. */
const ENTRY_KINDS: readonly DataDictionaryEntry.Kind[] = [
  "categorical",
  "ordered",
  "number",
  "date",
  "text",
  "identifier",
];

function _uniqueName(options: {
  base: string;
  separator: string;
  existingNames: readonly string[];
}): string {
  const taken = new Set(options.existingNames.map(normalizeKey));
  // One more candidate than there are taken names guarantees a free slot.
  const candidates = Array.from({ length: taken.size + 1 }, (_item, index) => {
    return index === 0
      ? options.base
      : `${options.base}${options.separator}${index + 1}`;
  });
  return (
    candidates.find((candidate) => {
      return !taken.has(normalizeKey(candidate));
    }) ?? options.base
  );
}

/** A blank text entry whose name clashes with none of `existingNames`. */
function makeNewEntry(
  existingNames: readonly string[],
): DataDictionaryEntryDraft {
  return {
    id: uuid<DataDictionaryEntry.Id>(),
    name: _uniqueName({ base: "new_entry", separator: "_", existingNames }),
    columnNames: [],
    kind: "text",
    unit: "",
    validMin: undefined,
    validMax: undefined,
    description: "",
    codings: [],
  };
}

/** A code list with one empty pair, named so it clashes with none. */
function makeNewCodeList(
  existingNames: readonly string[],
  base = "New code list",
): DataDictionaryCodeListDraft {
  return {
    id: uuid<DataDictionaryCodeList.Id>(),
    name: _uniqueName({ base, separator: " ", existingNames }),
    isOrdered: false,
    pairs: [makeEmptyPair()],
  };
}

/** The draft with one entry replaced by id. */
function replaceEntry(
  draft: DataDictionaryDraft,
  entry: DataDictionaryEntryDraft,
): DataDictionaryDraft {
  return {
    ...draft,
    entries: draft.entries.map((current) => {
      return current.id === entry.id ? entry : current;
    }),
  };
}

/** The draft without one entry. */
function removeEntry(
  draft: DataDictionaryDraft,
  entryId: DataDictionaryEntry.Id,
): DataDictionaryDraft {
  return {
    ...draft,
    entries: draft.entries.filter((entry) => {
      return entry.id !== entryId;
    }),
  };
}

/** The draft with one code list replaced by id. */
function replaceCodeList(
  draft: DataDictionaryDraft,
  codeList: DataDictionaryCodeListDraft,
): DataDictionaryDraft {
  return {
    ...draft,
    codeLists: draft.codeLists.map((current) => {
      return current.id === codeList.id ? codeList : current;
    }),
  };
}

function _withPrimaryPromoted(
  codings: readonly DataDictionaryEntryCodingDraft[],
): DataDictionaryEntryCodingDraft[] {
  if (codings.length === 0 || codings.some(prop("isPrimary"))) {
    return [...codings];
  }
  return codings.map((coding, index) => {
    return { ...coding, isPrimary: index === 0 };
  });
}

/**
 * The draft without one code list, and without every coding that pointed
 * at it. An entry that lost its primary coding promotes its next one.
 */
function removeCodeList(
  draft: DataDictionaryDraft,
  codeListId: DataDictionaryCodeList.Id,
): DataDictionaryDraft {
  return {
    codeLists: draft.codeLists.filter((list) => {
      return list.id !== codeListId;
    }),
    entries: draft.entries.map((entry) => {
      const kept = entry.codings.filter((coding) => {
        return coding.codeListId !== codeListId;
      });
      return kept.length === entry.codings.length
        ? entry
        : { ...entry, codings: _withPrimaryPromoted(kept) };
    }),
  };
}

/**
 * The draft with one entry's primary code list set. Other codings stay as
 * non-primary. `undefined` removes every coding from the entry.
 */
function setPrimaryCodeList(
  draft: DataDictionaryDraft,
  options: {
    entryId: DataDictionaryEntry.Id;
    codeListId: DataDictionaryCodeList.Id | undefined;
  },
): DataDictionaryDraft {
  return {
    ...draft,
    entries: draft.entries.map((entry) => {
      if (entry.id !== options.entryId) {
        return entry;
      }
      if (options.codeListId === undefined) {
        return { ...entry, codings: [] };
      }
      const others = entry.codings
        .filter((coding) => {
          return coding.codeListId !== options.codeListId;
        })
        .map((coding) => {
          return { ...coding, isPrimary: false };
        });
      return {
        ...entry,
        codings: [
          { codeListId: options.codeListId, isPrimary: true },
          ...others,
        ],
      };
    }),
  };
}

/**
 * The draft with one entry's non-primary codings replaced by
 * `codeListIds`, keeping its primary coding first.
 */
function setOtherCodeLists(
  draft: DataDictionaryDraft,
  options: {
    entryId: DataDictionaryEntry.Id;
    codeListIds: readonly DataDictionaryCodeList.Id[];
  },
): DataDictionaryDraft {
  return {
    ...draft,
    entries: draft.entries.map((entry) => {
      if (entry.id !== options.entryId) {
        return entry;
      }
      const primary = entry.codings.filter(prop("isPrimary"));
      const primaryIds = new Set(primary.map(prop("codeListId")));
      const others = [...new Set(options.codeListIds)]
        .filter((codeListId) => {
          return !primaryIds.has(codeListId);
        })
        .map((codeListId) => {
          return { codeListId, isPrimary: false };
        });
      return {
        ...entry,
        codings: _withPrimaryPromoted([...primary, ...others]),
      };
    }),
  };
}

/**
 * Adds an empty code list named after an entry ("sex codes") and makes it
 * that entry's primary coding.
 */
function addCodeListForEntry(
  draft: DataDictionaryDraft,
  entryId: DataDictionaryEntry.Id,
): { draft: DataDictionaryDraft; codeListId: DataDictionaryCodeList.Id } {
  const entry = draft.entries.find((current) => {
    return current.id === entryId;
  });
  const codeList = makeNewCodeList(
    draft.codeLists.map(prop("name")),
    `${entry?.name.trim() || "New"} codes`,
  );
  const withList = { ...draft, codeLists: [...draft.codeLists, codeList] };
  return {
    draft: setPrimaryCodeList(withList, { entryId, codeListId: codeList.id }),
    codeListId: codeList.id,
  };
}

/** The entries that recognize a code list, in display order. */
function getEntriesUsingCodeList(
  draft: DataDictionaryDraft,
  codeListId: DataDictionaryCodeList.Id,
): DataDictionaryEntryDraft[] {
  return draft.entries.filter((entry) => {
    return entry.codings.some((coding) => {
      return coding.codeListId === codeListId;
    });
  });
}

/** An entry's primary code list, if it has one. */
function getPrimaryCodeListId(
  entry: DataDictionaryEntryDraft,
): DataDictionaryCodeList.Id | undefined {
  return entry.codings.find(prop("isPrimary"))?.codeListId;
}

/**
 * Pure helpers for editing a dictionary's contents: building and changing
 * a draft, validating it, and turning it into the save RPC's payload.
 */
export const DataDictionaryModule = {
  /** Entry kinds exposed by `DataDictionaryModule`. */
  ENTRY_KINDS,
  /** Normalizes key. */
  normalizeKey,
  /** Checks whether coded kind applies. */
  isCodedKind,
  /** Makes empty pair. */
  makeEmptyPair,
  /** Makes new entry. */
  makeNewEntry,
  /** Makes new code list. */
  makeNewCodeList,
  /** Converts the input to draft. */
  toDraft,
  /** Replaces entry. */
  replaceEntry,
  /** Removes entry. */
  removeEntry,
  /** Replaces code list. */
  replaceCodeList,
  /** Removes code list. */
  removeCodeList,
  /** Sets primary code list. */
  setPrimaryCodeList,
  /** Sets other code lists. */
  setOtherCodeLists,
  /** Adds code list for entry. */
  addCodeListForEntry,
  /** Returns entries using code list. */
  getEntriesUsingCodeList,
  /** Returns primary code list ID. */
  getPrimaryCodeListId,
  /** Finds draft issues. */
  findDraftIssues,
  /** Finds draft warnings. */
  findDraftWarnings,
  /** Builds save payload. */
  buildSavePayload,
  /** Parses pasted pairs. */
  parsePastedPairs,
  /** Converts the input to save error hint. */
  toSaveErrorHint,
};
