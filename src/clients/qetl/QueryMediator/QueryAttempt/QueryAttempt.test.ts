/** Tests how a nested query's work joins the attempt it ran for. */

import { expect, it } from "vitest";
import { LocationSnapshotObsoleteError } from "@/clients/qetl/QueryMediator/locationSnapshotObsolete";
import { QueryAttempt } from "@/clients/qetl/QueryMediator/QueryAttempt/QueryAttempt";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualLocationSource } from "$/models/relations/RelationCachePort/RelationCachePort.types";
import type { AcquiredRelationBytes } from "@/clients/qetl/QueryMediator/QueryMediator.types";

const UPLOAD_ID = "66666666-6666-4666-8666-666666666666" as Dataset.Id;
const QUERY_ID = "77777777-7777-4777-8777-777777777777" as Dataset.Id;
const UNBOUND: VirtualLocationSource = {
  datasetId: UPLOAD_ID,
  state: "unbound",
};
const READY: VirtualLocationSource = {
  datasetId: UPLOAD_ID,
  state: "ready",
  bindingRevision: "settings-1",
  stamp: "matches-1",
  joinState: "joined",
};

function _makeWrite(columns: readonly string[]): AcquiredRelationBytes {
  return {
    datasetId: UPLOAD_ID,
    columns,
    parquetBlob: new Blob(["rows"]),
    staleAt: undefined,
  };
}

function _mergeUploadRead(
  options: Readonly<{ isVerified: boolean; parent: QueryAttempt }>,
): void {
  const attempt = QueryAttempt.create(options.parent);
  QueryAttempt.recordSources({ attempt, sources: [UNBOUND] });
  attempt.pendingWrites.push(_makeWrite(["city"]));
  attempt.provisionalDatasetIds.add(UPLOAD_ID);
  QueryAttempt.mergeIntoParent({
    attempt,
    materializedDatasetId: QUERY_ID,
    ownRead: {},
    parent: options.parent,
    sources: { isVerified: options.isVerified, sources: [UNBOUND] },
  });
}

it("hands over a nested query's writes, views and sources", () => {
  const parent = QueryAttempt.create(undefined);
  _mergeUploadRead({ isVerified: true, parent });
  expect(parent.pendingWrites).toHaveLength(1);
  expect(parent.nestedReads).toHaveLength(1);
  expect([...parent.provisionalDatasetIds]).toEqual([UPLOAD_ID]);
  expect(parent.sourcesByVirtualDatasetId.get(QUERY_ID)).toEqual([UNBOUND]);
});

it("names no sources for rows that could not be verified", () => {
  const parent = QueryAttempt.create(undefined);
  _mergeUploadRead({ isVerified: false, parent });
  expect(parent.sourcesByVirtualDatasetId.has(QUERY_ID)).toBe(false);
});

it("takes nothing from a nested query that read other locations", () => {
  const parent = QueryAttempt.create(undefined);
  QueryAttempt.recordSources({ attempt: parent, sources: [READY] });
  expect(() => {
    _mergeUploadRead({ isVerified: true, parent });
  }).toThrow(LocationSnapshotObsoleteError);
  expect(parent.pendingWrites).toEqual([]);
  expect(parent.nestedReads).toEqual([]);
  expect(parent.sourceByDatasetId.get(UPLOAD_ID)).toEqual(READY);
});

it("keeps the columns every enclosing attempt acquired or reads", () => {
  const outermost = QueryAttempt.create(undefined);
  QueryAttempt.recordServedColumns({
    attempt: outermost,
    datasetIds: [UPLOAD_ID],
    neededByDatasetId: { [UPLOAD_ID]: ["country"], [QUERY_ID]: ["total"] },
  });
  const parent = QueryAttempt.create(outermost);
  parent.pendingWrites.push(_makeWrite(["city"]));
  const attempt = QueryAttempt.create(parent);
  attempt.pendingWrites.push(_makeWrite(["street"]));
  expect(
    QueryAttempt.getColumnsToKeep({ attempt, datasetId: UPLOAD_ID }),
  ).toEqual(["city", "country", "street"]);
  expect(
    QueryAttempt.getColumnsToKeep({ attempt, datasetId: QUERY_ID }),
  ).toEqual([]);
});

it("keeps every column of a dataset whose needed columns are unknown", () => {
  const attempt = QueryAttempt.create(undefined);
  QueryAttempt.recordServedColumns({
    attempt,
    datasetIds: [UPLOAD_ID],
    neededByDatasetId: {},
  });
  expect(QueryAttempt.getColumnsToKeep({ attempt, datasetId: UPLOAD_ID })).toBe(
    "all",
  );
});
