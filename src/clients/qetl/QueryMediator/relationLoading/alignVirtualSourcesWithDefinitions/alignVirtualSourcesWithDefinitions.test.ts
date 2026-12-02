import { describe, expect, it } from "vitest";
import { alignVirtualSourcesWithDefinitions } from "@/clients/qetl/QueryMediator/relationLoading/alignVirtualSourcesWithDefinitions/alignVirtualSourcesWithDefinitions";
import { makeVirtualRelationDefinition } from "@/clients/qetl/QueryMediator/relationLoading/getVirtualRelationDefinitions/getVirtualRelationDefinitions";
import type { CsvFileDataset } from "$/models/datasets/CsvFileDataset/CsvFileDataset";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { VirtualDataset } from "$/models/datasets/VirtualDataset/VirtualDataset";
import type { RelationSource } from "@/clients/qetl/QueryMediator/QueryMediator.types";

const VIRTUAL_ID = "55555555-5555-4555-8555-555555555555" as Dataset.Id;
const CSV_ID = "66666666-6666-4666-8666-666666666666" as Dataset.Id;
const CACHED_SQL = "SELECT 1 AS edition";
const DEFINED_SQL = "SELECT 2 AS edition";

function _makeVirtualSource(rawSql: string): RelationSource {
  return {
    sourceType: "virtual",
    dataset: {
      id: VIRTUAL_ID,
      name: "virtual",
      sourceType: "virtual",
      workspaceId: "workspace-1",
    } as Dataset.T,
    sourceDataset: { datasetId: VIRTUAL_ID, rawSql } as VirtualDataset.T,
  };
}

function _makeCsvSource(): RelationSource {
  return {
    sourceType: "csv_file",
    dataset: {
      id: CSV_ID,
      name: "csv",
      sourceType: "csv_file",
      workspaceId: "workspace-1",
    } as Dataset.T,
    sourceDataset: { datasetId: CSV_ID } as CsvFileDataset.T,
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
