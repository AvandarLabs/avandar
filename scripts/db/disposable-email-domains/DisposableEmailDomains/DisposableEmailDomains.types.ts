/** The domains a refresh adds to and removes from the database, each sorted. */
export type DomainDelta = {
  addedDomains: string[];
  removedDomains: string[];
};

/**
 * Names one list a refresh reads, so a block can say which list it concerns.
 * `previousEffective` is the effective list the last refresh wrote.
 */
export type ListKey =
  | "upstream"
  | "extraBlocked"
  | "exempt"
  | "previousEffective";

/**
 * The text of each list a refresh reads. `undefined` means the file does not
 * exist. The previous effective list may be absent only before the first sync
 * migration exists. After that its absence would hide which domains to remove,
 * so `syncMigrationExists` makes it a stop.
 */
export type RefreshListContents = {
  upstreamContents: string | undefined;
  extraBlockedContents: string | undefined;
  exemptContents: string | undefined;
  previousEffectiveContents: string | undefined;
  syncMigrationExists: boolean;
};

/**
 * Why a refresh stops before writing anything. The refresh command reports each
 * reason as a failure, and each reason carries the values its guard compared.
 */
export type RefreshBlock =
  // A required list file does not exist.
  | { reason: "missingList"; list: ListKey }
  // A list has a line that is not a plain domain. `line` is that line.
  | { reason: "invalidListLine"; list: ListKey; line: string }
  // The upstream list is shorter than the minimum, which points to a failed
  // download.
  | {
      reason: "upstreamTooSmall";
      domainCount: number;
      minimumDomainCount: number;
    }
  // The change removes more than the allowed share of the previous list.
  | {
      reason: "tooManyRemoved";
      removedCount: number;
      previousCount: number;
      maximumRemovedPercent: number;
    };

/**
 * What a refresh writes once every guard has passed: the new effective.txt
 * content, and the sync migration when the database has something to change.
 */
export type RefreshPlan = {
  domainDelta: DomainDelta;
  effectiveFileContents: string;
  migrationSql: string | undefined;
};

/**
 * Whether a refresh may proceed. A ready outcome carries the plan to apply, and
 * a blocked outcome carries the reason to stop.
 */
export type RefreshOutcome =
  | { status: "ready"; plan: RefreshPlan }
  | { status: "blocked"; block: RefreshBlock };
