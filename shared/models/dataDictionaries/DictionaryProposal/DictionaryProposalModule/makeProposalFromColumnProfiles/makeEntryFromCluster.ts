import { ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfile.ts";
import type { DataDictionaryEntry } from "$/models/dataDictionaries/DataDictionaryEntry/DataDictionaryEntry.ts";
import type {
  DictionaryProposalEntry,
  DictionaryProposalSuggestionReason,
} from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal.types.ts";
import { prop } from "@avandar/utils";

/** A profile with what scoring reads from it worked out once. */
export type Member = {
  /** Where the profile came in the input, which orders the entries. */
  index: number;
  match: ColumnProfile.MatchProfile;
  nameId: number;
};

/** A grouped set of matched and suggested column members. */
export type Cluster = {
  columns: [Member, ...Member[]];
  suggested: Member[];
  /** Every dataset a column or a guess in this cluster comes from. */
  datasetIds: Set<string>;
  /** The columns again, by name id, so a hopeless name is skipped once. */
  columnsByNameId: Map<number, Member[]>;
  suggestionReason: DictionaryProposalSuggestionReason | undefined;
};

/** Breaks a tie between kinds: coded kinds first, plain text last. */
const KIND_PRIORITY: readonly DataDictionaryEntry.Kind[] = [
  "ordered",
  "categorical",
  "identifier",
  "date",
  "number",
  "text",
];

/** The entry name most of the columns would get, the first read on a tie. */
function _getMostCommonName(columns: readonly Member[]): string {
  const counts = new Map<string, number>();
  columns.forEach((column) => {
    const name = ColumnProfile.getEntryNameFromColumnName(
      column.match.profile.columnName,
    );
    counts.set(name, (counts.get(name) ?? 0) + 1);
  });
  return [...counts.entries()].reduce(
    (bestName, [name, count]) => {
      return count > (counts.get(bestName) ?? 0) ? name : bestName;
    },
    ColumnProfile.getEntryNameFromColumnName(
      columns[0]?.match.profile.columnName ?? "",
    ),
  );
}

/**
 * `name`, or `name_2`, `name_3`, and so on: the first one no taken name
 * uses, ignoring case.
 */
export function getFirstFreeName(
  name: string,
  takenNames: ReadonlySet<string>,
): string {
  // One more candidate than there are taken names, so one is always free.
  const candidates = Array.from(
    { length: takenNames.size + 1 },
    (_item, index) => {
      return index === 0 ? name : `${name}_${index + 1}`;
    },
  );
  return (
    candidates.find((candidate) => {
      return !takenNames.has(candidate.toLowerCase());
    }) ?? name
  );
}

function _getMostCommonKind(
  columns: readonly ColumnProfile.T[],
): DataDictionaryEntry.Kind {
  const counts = new Map<DataDictionaryEntry.Kind, number>();
  columns.forEach((column) => {
    const kind = ColumnProfile.getEntryKind(column);
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  });
  // `sort` is stable, so a tie keeps the order of KIND_PRIORITY.
  const [mostCommon] = [...KIND_PRIORITY].sort((kindA, kindB) => {
    return (counts.get(kindB) ?? 0) - (counts.get(kindA) ?? 0);
  });
  return mostCommon ?? "text";
}

function _sortByInputOrder(members: readonly Member[]): Member[] {
  return [...members].sort((memberA, memberB) => {
    return memberA.index - memberB.index;
  });
}

/** Where the cluster's first column or guess came in the input. */
export function getFirstIndex(cluster: Readonly<Cluster>): number {
  return Math.min(
    ...[...cluster.columns, ...cluster.suggested].map(prop("index")),
  );
}

/**
 * The entry for one cluster. Its `key` is built from the first member in
 * input order, so the same profiles in a different order key their entries
 * differently, while a proposal's edits only ever use the keys it holds.
 */
export function makeEntryFromCluster(
  cluster: Readonly<Cluster>,
): DictionaryProposalEntry {
  // Clustering reads columns in a fixed order, but the entry lists them, and
  // breaks a name tie, in the order they came in.
  const orderedColumns = _sortByInputOrder(cluster.columns);
  const first = orderedColumns[0] ?? cluster.columns[0];
  const columns = orderedColumns.map((member) => {
    return member.match.profile;
  });
  const suggestedColumns = _sortByInputOrder(cluster.suggested).map(
    (member) => {
      return member.match.profile;
    },
  );
  return {
    key: `${first.match.profile.datasetId}:${first.match.profile.columnName}`,
    name: _getMostCommonName(orderedColumns),
    columns,
    suggestedColumns,
    suggestionReason: cluster.suggestionReason,
    kind: _getMostCommonKind([...columns, ...suggestedColumns]),
    isIncluded: true,
    description: "",
    isDescriptionSuggested: false,
  };
}
