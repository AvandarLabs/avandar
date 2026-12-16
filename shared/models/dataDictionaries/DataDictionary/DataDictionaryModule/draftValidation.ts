import { prop } from "@avandar/utils";
import type {
  DataDictionaryCodeListDraft,
  DataDictionaryDraft,
  DataDictionaryDraftIssue,
  DataDictionaryDraftWarning,
  DataDictionaryEntryDraft,
} from "$/models/dataDictionaries/DataDictionary/DataDictionary.types.ts";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList.ts";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry.ts";

/** Trims and lowercases a name, code, or label for comparison. */
export function normalizeKey(value: string): string {
  return value.trim().toLowerCase();
}

/** Whether entries of this kind translate codes to labels. */
export function isCodedKind(kind: DataDictionaryEntry.Kind): boolean {
  return kind === "categorical" || kind === "ordered";
}

function _countByKey(values: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  values.forEach((value) => {
    const key = normalizeKey(value);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });
  return counts;
}

function _findEntryIssues(
  entries: readonly DataDictionaryEntryDraft[],
): DataDictionaryDraftIssue[] {
  const nameCounts = _countByKey(entries.map(prop("name")));
  return entries.flatMap((entry): DataDictionaryDraftIssue[] => {
    const issues: DataDictionaryDraftIssue[] = [];
    const nameKey = normalizeKey(entry.name);
    if (nameKey === "") {
      issues.push({ type: "entry_name_required", entryId: entry.id });
    } else if ((nameCounts.get(nameKey) ?? 0) > 1) {
      issues.push({ type: "entry_name_not_unique", entryId: entry.id });
    }
    if (
      entry.kind === "number" &&
      entry.validMin !== undefined &&
      entry.validMax !== undefined &&
      entry.validMin > entry.validMax
    ) {
      issues.push({ type: "entry_range_invalid", entryId: entry.id });
    }
    const primaryCount = entry.codings.filter(prop("isPrimary")).length;
    if (
      isCodedKind(entry.kind) &&
      entry.codings.length > 0 &&
      primaryCount !== 1
    ) {
      issues.push({ type: "entry_primary_required", entryId: entry.id });
    }
    return issues;
  });
}

function _pairSpellings(pair: DataDictionaryCodeList.Pair): string[] {
  return [pair.label, ...pair.acceptedSpellings]
    .map(normalizeKey)
    .filter((spelling) => {
      return spelling !== "";
    });
}

function _findPairIssues(
  codeList: DataDictionaryCodeListDraft,
): DataDictionaryDraftIssue[] {
  const codeCounts = _countByKey(codeList.pairs.map(prop("code")));
  const pairsBySpelling = new Map<string, Set<number>>();
  codeList.pairs.forEach((pair, pairIndex) => {
    _pairSpellings(pair).forEach((spelling) => {
      pairsBySpelling.set(
        spelling,
        (pairsBySpelling.get(spelling) ?? new Set()).add(pairIndex),
      );
    });
  });
  return codeList.pairs.flatMap(
    (pair, pairIndex): DataDictionaryDraftIssue[] => {
      const at = { codeListId: codeList.id, pairIndex };
      // A blank label is not an issue: `findDraftWarnings` marks it instead.
      if (normalizeKey(pair.code) === "") {
        return [{ type: "code_pair_incomplete", ...at }];
      }
      if ((codeCounts.get(normalizeKey(pair.code)) ?? 0) > 1) {
        return [{ type: "code_not_unique", ...at }];
      }
      const sharesSpelling = _pairSpellings(pair).some((spelling) => {
        return (pairsBySpelling.get(spelling)?.size ?? 0) > 1;
      });
      return sharesSpelling ? [{ type: "label_not_unique", ...at }] : [];
    },
  );
}

/**
 * Every reason the draft cannot be saved yet: entry issues first, then
 * code list issues, each in display order. Empty when it can be saved.
 */
export function findDraftIssues(
  draft: DataDictionaryDraft,
): DataDictionaryDraftIssue[] {
  return [
    ..._findEntryIssues(draft.entries),
    ...draft.codeLists.flatMap((codeList): DataDictionaryDraftIssue[] => {
      return [
        ...(normalizeKey(codeList.name) === ""
          ? [
              {
                type: "code_list_name_required",
                codeListId: codeList.id,
              } as const,
            ]
          : []),
        ..._findPairIssues(codeList),
      ];
    }),
  ];
}

/**
 * Every value that has a code but no label yet, in display order. A draft
 * with these still saves; the editor marks each one as needing a label.
 */
export function findDraftWarnings(
  draft: DataDictionaryDraft,
): DataDictionaryDraftWarning[] {
  return draft.codeLists.flatMap((codeList) => {
    return codeList.pairs.flatMap(
      (pair, pairIndex): DataDictionaryDraftWarning[] => {
        const isUnlabeled =
          normalizeKey(pair.code) !== "" && normalizeKey(pair.label) === "";
        return isUnlabeled
          ? [{ type: "label_missing", codeListId: codeList.id, pairIndex }]
          : [];
      },
    );
  });
}
