import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { alignVirtualSourcesWithDefinitions } from "@/clients/qetl/QueryMediator/relationLoading/alignVirtualSourcesWithDefinitions/alignVirtualSourcesWithDefinitions";
import { makeVirtualRelationDefinition } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import type { CsvFileDataset } from "$/models/datasets/CsvFileDataset/CsvFileDataset";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { User } from "$/models/User/User";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { RelationSource } from "@/clients/qetl/QueryMediator/QueryMediator.types";

const VIRTUAL_ID = "55555555-5555-4555-8555-555555555555" as Dataset.Id;
const VIRTUAL_SOURCE_ID =
  "55555555-5555-4555-8555-555555555556" as VirtualDataset.Id;
const CSV_ID = "66666666-6666-4666-8666-666666666666" as Dataset.Id;
const CSV_SOURCE_ID =
  "66666666-6666-4666-8666-666666666667" as CsvFileDataset.Id;
const WORKSPACE_ID = "11111111-1111-4111-8111-111111111111" as Workspace.Id;
const OWNER_ID = "22222222-2222-4222-8222-222222222222" as User.Id;
const OWNER_PROFILE_ID =
  "33333333-3333-4333-8333-333333333333" as UserProfile.Id;
const NOW = "2026-01-01T00:00:00.000Z";
const CACHED_SQL = "SELECT 1 AS edition";
const DEFINED_SQL = "SELECT 2 AS edition";

function _makeDataset(
  options: Readonly<{
    id: Dataset.Id;
    name: string;
    sourceType: Dataset.T["sourceType"];
  }>,
): Dataset.T {
  return Model.make("Dataset", {
    id: options.id,
    name: options.name,
    sourceType: options.sourceType,
    workspaceId: WORKSPACE_ID,
    ownerId: OWNER_ID,
    ownerProfileId: OWNER_PROFILE_ID,
    createdAt: NOW,
    updatedAt: NOW,
    dateOfLastSync: undefined,
    description: undefined,
    isRestricted: false,
  });
}

function _makeVirtualSource(rawSql: string): RelationSource {
  return {
    sourceType: "virtual",
    dataset: _makeDataset({
      id: VIRTUAL_ID,
      name: "virtual",
      sourceType: "virtual",
    }),
    sourceDataset: Model.make("VirtualDataset", {
      id: VIRTUAL_SOURCE_ID,
      datasetId: VIRTUAL_ID,
      workspaceId: WORKSPACE_ID,
      createdAt: NOW,
      updatedAt: NOW,
      rawSql,
      isPlaces: false,
      linkedSourceDatasetId: undefined,
    }),
  };
}

function _makeCsvSource(): RelationSource {
  return {
    sourceType: "csv_file",
    dataset: _makeDataset({
      id: CSV_ID,
      name: "csv",
      sourceType: "csv_file",
    }),
    sourceDataset: Model.make("CsvFileDataset", {
      id: CSV_SOURCE_ID,
      datasetId: CSV_ID,
      workspaceId: WORKSPACE_ID,
      createdAt: NOW,
      updatedAt: NOW,
      isInCloudStorage: true,
      sizeInBytes: 100,
      rowsToSkip: 0,
      quoteChar: undefined,
      escapeChar: undefined,
      delimiter: ",",
      newlineDelimiter: "\n",
      commentChar: undefined,
      hasHeader: true,
      dateFormat: undefined,
      timestampFormat: undefined,
    }),
  };
}

describe("alignVirtualSourcesWithDefinitions", () => {
  it("gives a virtual source the SQL of its dataset's definition", () => {
    const aligned = alignVirtualSourcesWithDefinitions({
      relationSources: [_makeVirtualSource(CACHED_SQL)],
      definitionByDatasetId: {
        [VIRTUAL_ID]: makeVirtualRelationDefinition(DEFINED_SQL),
      },
    });

    expect(aligned).toEqual([_makeVirtualSource(DEFINED_SQL)]);
  });

  it("leaves a virtual source unchanged when its dataset has no definition", () => {
    const aligned = alignVirtualSourcesWithDefinitions({
      relationSources: [_makeVirtualSource(CACHED_SQL)],
      definitionByDatasetId: {},
    });

    expect(aligned).toEqual([_makeVirtualSource(CACHED_SQL)]);
  });

  it("leaves a non-virtual source unchanged even when a definition names its dataset", () => {
    const aligned = alignVirtualSourcesWithDefinitions({
      relationSources: [_makeCsvSource()],
      definitionByDatasetId: {
        [CSV_ID]: makeVirtualRelationDefinition(DEFINED_SQL),
      },
    });

    expect(aligned).toEqual([_makeCsvSource()]);
  });

  it("leaves a virtual source unchanged when its definition is not virtual SQL", () => {
    const aligned = alignVirtualSourcesWithDefinitions({
      relationSources: [_makeVirtualSource(CACHED_SQL)],
      definitionByDatasetId: {
        [VIRTUAL_ID]: { kind: "other_kind", text: DEFINED_SQL },
      },
    });

    expect(aligned).toEqual([_makeVirtualSource(CACHED_SQL)]);
  });

  it("does not mutate the sources it is given", () => {
    const relationSources = [_makeVirtualSource(CACHED_SQL), _makeCsvSource()];

    alignVirtualSourcesWithDefinitions({
      relationSources,
      definitionByDatasetId: {
        [VIRTUAL_ID]: makeVirtualRelationDefinition(DEFINED_SQL),
      },
    });

    expect(relationSources).toEqual([
      _makeVirtualSource(CACHED_SQL),
      _makeCsvSource(),
    ]);
  });
});
