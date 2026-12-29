import { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile";
import type { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";

function _toNameKeys(proposal: DictionaryProposal.T): Map<string, string> {
  return new Map(
    proposal.entries.map((entry) => {
      return [entry.key, ColumnProfile.normalizeValue(entry.name)];
    }),
  );
}

/** The normalized names of the entry kept apart and of those split from it. */
export function buildKeptApartGroup({
  before,
  after,
  entryKey,
}: {
  before: DictionaryProposal.T;
  after: DictionaryProposal.T;
  entryKey: string;
}): string[] {
  const nameKeysBefore = _toNameKeys(before);
  return [..._toNameKeys(after)].flatMap(([key, nameKey]) => {
    return key === entryKey || !nameKeysBefore.has(key) ? [nameKey] : [];
  });
}

/** Drops matches that would rejoin two names Keep apart has separated. */
export function dropKeptApartMatches({
  matches,
  groups,
}: {
  matches: readonly DictionaryProposal.MeaningMatch[];
  groups: readonly string[][];
}): DictionaryProposal.MeaningMatch[] {
  return matches.filter((match) => {
    const nameKey = ColumnProfile.normalizeValue(match.name);
    const sameAsKey = ColumnProfile.normalizeValue(match.sameAs);
    return !groups.some((group) => {
      return group.includes(nameKey) && group.includes(sameAsKey);
    });
  });
}
