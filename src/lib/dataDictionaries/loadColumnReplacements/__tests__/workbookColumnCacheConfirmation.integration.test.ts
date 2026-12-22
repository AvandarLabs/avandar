import { Model } from "@avandar/models";
import { isDefined } from "@avandar/utils";
import { QueryObserver } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import {
  DATASET_ID,
  GENDER,
  bindingsGetAllMock,
  codeListsGetAllMock,
  columnsGetAllMock,
  physicalBulkGetMock,
  makeBinding,
  makeCodeList,
  SEX_PAIRS,
} from "./loadColumnReplacements.fixtures";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";

const { LoadColumnReplacements } = await import("../LoadColumnReplacements");
const { refreshWorkbookColumnCache } =
  await import("../refreshWorkbookColumnCache");

const OTHER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
const OTHER = Model.make("DatasetColumn", {
  ...GENDER,
  datasetId: OTHER_ID,
  id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" as DatasetColumn.Id,
  name: "Other",
});
const WORKSPACE = [
  "DatasetColumnClient",
  "getAll",
  { where: { workspace_id: { eq: GENDER.workspaceId } } },
];
const MIXED = [
  "DatasetColumnClient",
  "getAll",
  { where: { dataset_id: { in: [DATASET_ID, OTHER_ID] } } },
];
const SOURCE = Model.make("DatasetColumn", {
  ...GENDER,
  updatedAt: "2026-12-21T12:00:00Z",
});
const COPY = Model.make("DatasetColumn", {
  ...SOURCE,
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" as DatasetColumn.Id,
  name: "GENDER_original",
  dictionaryBindingId: makeBinding().id,
  updatedAt: "2026-12-21T13:00:00Z",
});
const PHYSICAL = {
  xlsxPhysicalColumns: [{ column_name: "GENDER", column_type: "BIGINT" }],
};

it.each([
  { overlap: "none", confirmation: "stale" },
  { overlap: "other", confirmation: "stale" },
  { overlap: "same", confirmation: "stale" },
  { overlap: "same", confirmation: "stale-copy" },
  { overlap: "none", confirmation: "fresh" },
  { overlap: "same", confirmation: "fresh" },
  { overlap: "other", confirmation: "fresh" },
])(
  "requires raw non-regressing confirmation of ambiguous copy membership (%j)",
  async ({ overlap, confirmation }) => {
    const pending = Promise.withResolvers<DatasetColumn.T[]>();
    const observer = new QueryObserver(AvaQueryClient, {
      queryKey: MIXED,
      queryFn: vi.fn().mockReturnValue(pending.promise),
    });
    const stop = observer.subscribe(() => {});
    try {
      // The uncached refresh saw SOURCE at T1, before a copy at T2 was
      // published in the workspace catalog without changing the source.
      AvaQueryClient.setQueryData(WORKSPACE, [SOURCE, COPY, OTHER]);
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: [SOURCE],
      });
      if (overlap === "same") {
        await refreshWorkbookColumnCache({
          datasetId: DATASET_ID,
          columns: [SOURCE],
        });
      } else if (overlap === "other") {
        await refreshWorkbookColumnCache({
          datasetId: OTHER_ID,
          columns: [OTHER],
        });
      }
      const fresh = confirmation === "fresh";
      const reply: DatasetColumn.T[] = [
        fresh ? SOURCE : GENDER,
        confirmation === "stale-copy"
          ? Model.make("DatasetColumn", {
              ...COPY,
              updatedAt: GENDER.updatedAt,
            })
          : undefined,
      ].filter(isDefined);
      pending.resolve([...reply, OTHER]);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().fetchStatus).toBe("idle");
      });
      expect(observer.getCurrentResult().data).toEqual(
        overlap === "other" ? [SOURCE, OTHER] : [OTHER, SOURCE],
      );
      expect(AvaQueryClient.getQueryState(MIXED)?.isInvalidated).toBe(!fresh);

      // The next joined projection reads the actual keep-original copy if
      // the restart did not confirm the refresh's membership.
      columnsGetAllMock.mockResolvedValue(
        fresh ? [SOURCE, OTHER] : [SOURCE, COPY, OTHER],
      );
      bindingsGetAllMock.mockResolvedValue(
        fresh ? [] : [makeBinding({ keepsOriginal: true })],
      );
      codeListsGetAllMock.mockResolvedValue([makeCodeList(SEX_PAIRS)]);
      physicalBulkGetMock.mockResolvedValue([PHYSICAL, undefined]);
      const projection = await LoadColumnReplacements.loadColumnReplacements([
        DATASET_ID,
        OTHER_ID,
      ]);
      expect(columnsGetAllMock).toHaveBeenCalledTimes(fresh ? 0 : 1);
      expect(projection.replacementsByDatasetId[DATASET_ID]).toEqual(
        fresh
          ? [{ originalName: "GENDER", alias: undefined, dataType: "VARCHAR" }]
          : expect.arrayContaining([
              expect.objectContaining({
                valueMapping: expect.objectContaining({
                  keepsOriginalAs: COPY.name,
                }),
              }),
            ]),
      );
    } finally {
      stop();
    }
  },
);

it.each(
  [MIXED, WORKSPACE].flatMap((queryKey) => {
    return [true, false].flatMap((add) => {
      return [true, false].map((overlap) => {
        return { queryKey, add, overlap };
      });
    });
  }),
)(
  "invalidates unproven whole-dataset changes during an unrelated alias edit (%j)",
  async ({ queryKey, add, overlap }) => {
    const original = add ? [GENDER] : [GENDER, OTHER];
    const baseline = add ? [GENDER, OTHER] : [GENDER];
    AvaQueryClient.setQueryData(queryKey, original);
    const pending = Promise.withResolvers<DatasetColumn.T[]>();
    const observer = new QueryObserver(AvaQueryClient, {
      queryKey,
      queryFn: vi.fn().mockReturnValue(pending.promise),
    });
    const stop = observer.subscribe(() => {});
    const alias = Model.make("DatasetColumn", { ...SOURCE, name: "Edited A" });
    try {
      void AvaQueryClient.invalidateQueries({ queryKey, exact: true });
      AvaQueryClient.setQueryData(queryKey, baseline);
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: [SOURCE],
      });
      AvaQueryClient.setQueryData(queryKey, [...(add ? [OTHER] : []), alias]);
      if (overlap) {
        await refreshWorkbookColumnCache({
          datasetId: DATASET_ID,
          columns: [alias],
        });
      }
      pending.resolve(original);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().fetchStatus).toBe("idle");
      });
      expect(observer.getCurrentResult().data).toContainEqual(alias);
      expect(AvaQueryClient.getQueryState(queryKey)?.isInvalidated).toBe(true);

      const authoritative = [alias, ...(add ? [OTHER] : [])];
      columnsGetAllMock.mockResolvedValue(authoritative);
      if (queryKey === WORKSPACE) {
        const workspaceRows = await AvaQueryClient.fetchQuery({
          queryKey,
          queryFn: ({ queryKey: key }) => {
            return columnsGetAllMock(key[2]);
          },
        });
        expect(workspaceRows).toEqual(authoritative);
        expect(columnsGetAllMock).toHaveBeenCalledTimes(1);
        columnsGetAllMock.mockClear();
      }
      physicalBulkGetMock.mockResolvedValue([PHYSICAL, PHYSICAL]);
      const projection = LoadColumnReplacements.loadColumnReplacements([
        DATASET_ID,
        OTHER_ID,
      ]);
      if (add) {
        await expect(projection).resolves.toMatchObject({
          replacementsByDatasetId: {
            [OTHER_ID]: [
              { originalName: "GENDER", alias: "Other", dataType: "VARCHAR" },
            ],
          },
        });
      } else {
        await expect(projection).rejects.toThrow(
          "Could not read saved workbook columns",
        );
      }
      expect(columnsGetAllMock).toHaveBeenCalledTimes(1);
      expect(AvaQueryClient.getQueryData(MIXED)).toEqual(authoritative);
    } finally {
      stop();
    }
  },
);

it.each([{ queryKey: MIXED }, { queryKey: WORKSPACE }])(
  "accepts the unrelated rows on an ordinary first catalog fetch (%j)",
  async ({ queryKey }) => {
    const pending = Promise.withResolvers<DatasetColumn.T[]>();
    const observer = new QueryObserver(AvaQueryClient, {
      queryKey,
      queryFn: vi.fn().mockReturnValue(pending.promise),
    });
    const stop = observer.subscribe(() => {});
    try {
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: [SOURCE],
      });
      pending.resolve([SOURCE, OTHER]);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toEqual([OTHER, SOURCE]);
      });
      expect(AvaQueryClient.getQueryState(queryKey)?.isInvalidated).toBe(false);
    } finally {
      stop();
    }
  },
);
