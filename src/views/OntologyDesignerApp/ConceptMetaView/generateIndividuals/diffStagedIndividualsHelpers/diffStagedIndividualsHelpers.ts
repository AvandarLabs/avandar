import { isDefined } from "@avandar/utils";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { IndividualId } from "$/models/ontology/Individual/Individual.types";
import type { Workspace } from "$/models/Workspace/Workspace";

/** One row of the narrowed `generateIndividuals` staging table. */
export type StagedIndividualRow = {
  external_id: string;
  name: string;
};

/** The fields the sync diff reads, plus the row's identity for the caller. */
export type ExistingIndividual = {
  id: IndividualId;
  name: string;
  missingFromSourceAt: string | undefined;
};

/** A DB-shaped row ready for `IndividualClient.crudFunctions.bulkInsert`. */
export type IndividualUpsertRow = {
  workspace_id: Workspace.Id;
  concept_id: Concept.Id;
  external_id: string;
  name: string;
  missing_from_source_at: string | null;
};

/**
 * Types sync rows for `IndividualClient.crudFunctions.bulkInsert`. The
 * generated insert type requires `status_id`, but sync sends none on purpose:
 * a database trigger starts each new record in its case type's default
 * status, and an upsert that omits the column leaves existing statuses alone.
 *
 * A single `as` is rejected by the compiler: the row type lacks the required
 * `status_id` and makes `missing_from_source_at` required, so neither type is
 * assignable to the other.
 */
export function makeBulkInsertRowsFromUpsertRows(
  rows: readonly IndividualUpsertRow[],
): ReadonlyArray<Individual.T<"DBInsert">> {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The generated `individuals` insert type requires `status_id`, which sync
     omits on purpose, so TS cannot prove these rows are `DBInsert` rows. */
  return rows as unknown as ReadonlyArray<Individual.T<"DBInsert">>;
}

/** The identity and sync fields of one individual upsert row. */
type BuildUpsertRowOptions = {
  workspaceId: Workspace.Id;
  conceptId: Concept.Id;
  externalId: string;
  name: string;
  missingFromSourceAt: string | null;
};

/** Builds an `IndividualUpsertRow` for the given identity and sync fields. */
function _buildUpsertRow(options: BuildUpsertRowOptions): IndividualUpsertRow {
  const { workspaceId, conceptId, externalId, name, missingFromSourceAt } =
    options;
  return {
    workspace_id: workspaceId,
    concept_id: conceptId,
    external_id: externalId,
    name,
    missing_from_source_at: missingFromSourceAt,
  };
}

/**
 * Diffs one page of staged individuals against the concept's existing
 * individuals, returning only the rows that need a write.
 *
 * A row is skipped (produces no write) when its name is unchanged and it is
 * not currently flagged missing. Every other case (new, renamed, or
 * reappeared after being flagged missing) produces a row.
 */
export function diffStagedIndividualsPage(options: {
  stagedRows: readonly StagedIndividualRow[];
  existingByExternalId: ReadonlyMap<string, ExistingIndividual>;
  workspaceId: Workspace.Id;
  conceptId: Concept.Id;
}): { rowsToWrite: IndividualUpsertRow[]; matchedExternalIds: string[] } {
  const { stagedRows, existingByExternalId, workspaceId, conceptId } = options;

  const matchedExternalIds = stagedRows
    .filter((row) => {
      return existingByExternalId.has(row.external_id);
    })
    .map((row) => {
      return row.external_id;
    });

  const rowsToWrite = stagedRows
    .map((row) => {
      const existing = existingByExternalId.get(row.external_id);
      const isUnchanged =
        existing !== undefined &&
        existing.name === row.name &&
        existing.missingFromSourceAt === undefined;
      if (isUnchanged) {
        return undefined;
      }
      return _buildUpsertRow({
        workspaceId,
        conceptId,
        externalId: row.external_id,
        name: row.name,
        missingFromSourceAt: null,
      });
    })
    .filter(isDefined);

  return { rowsToWrite, matchedExternalIds };
}

/** The inputs for the final sweep that flags individuals gone from source. */
type GetNewlyStaleIndividualsOptions = {
  existingByExternalId: ReadonlyMap<string, ExistingIndividual>;
  externalIdsSeenInSync: ReadonlySet<string>;
  workspaceId: Workspace.Id;
  conceptId: Concept.Id;
  nowIso: string;
};

/**
 * Builds the final-sweep rows for individuals whose `external_id` was not
 * seen in any staged page of the current sync and are not already flagged.
 *
 * `externalIdsSeenInSync` is the union of every page's staged `external_id`s
 * across the whole sync run (accumulated by the caller across all calls to
 * `diffStagedIndividualsPage`), not just the ids matched on one page.
 */
export function getNewlyStaleIndividuals(
  options: GetNewlyStaleIndividualsOptions,
): IndividualUpsertRow[] {
  const {
    existingByExternalId,
    externalIdsSeenInSync,
    workspaceId,
    conceptId,
    nowIso,
  } = options;

  const staleRows = [...existingByExternalId.entries()]
    .filter(([externalId, existing]) => {
      const isAlreadyFlagged = existing.missingFromSourceAt !== undefined;
      return !externalIdsSeenInSync.has(externalId) && !isAlreadyFlagged;
    })
    .map(([externalId, existing]) => {
      return _buildUpsertRow({
        workspaceId,
        conceptId,
        externalId,
        name: existing.name,
        missingFromSourceAt: nowIso,
      });
    });

  return staleRows;
}
