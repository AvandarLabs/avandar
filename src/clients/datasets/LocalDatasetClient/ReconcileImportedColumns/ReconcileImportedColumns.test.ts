import { Model } from "@avandar/models";
import { describe, expect, it } from "vitest";
import { ReconcileImportedColumns } from "./ReconcileImportedColumns";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { Workspace } from "$/models/Workspace/Workspace";

describe("ReconcileImportedColumns.getReconcilableColumnsFromImportedColumns", () => {
  function _makeColumn({
    name,
    dictionaryBindingId,
  }: {
    name: string;
    dictionaryBindingId: DictionaryBinding.Id | undefined;
  }): DatasetColumn.T {
    return Model.make("DatasetColumn", {
      id: `${name}-id` as DatasetColumn.Id,
      datasetId: "33333333-3333-4333-8333-333333333333" as Dataset.Id,
      workspaceId: "44444444-4444-4444-8444-444444444444" as Workspace.Id,
      createdAt: "2026-11-13T00:00:00.000Z",
      updatedAt: "2026-11-13T00:00:00.000Z",
      name,
      originalName: "GENDER",
      originalDataType: "BIGINT",
      detectedDataType: "BIGINT",
      dataType: "varchar",
      description: undefined,
      columnIdx: 0,
      dictionaryBindingId,
    });
  }

  it("keeps the converted column, not its keep-original copy", () => {
    const gender = _makeColumn({
      name: "GENDER",
      dictionaryBindingId: undefined,
    });
    const copy = _makeColumn({
      name: "GENDER_original",
      dictionaryBindingId:
        "55555555-5555-4555-8555-555555555555" as DictionaryBinding.Id,
    });

    const byName =
      ReconcileImportedColumns.getReconcilableColumnsFromImportedColumns([
        gender,
        copy,
      ]);

    expect(byName.get("GENDER")).toBe(gender);
    expect(byName.size).toBe(1);
  });
});
