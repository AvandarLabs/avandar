import { QueryObserver } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import {
  DATASET_ID,
  GENDER,
  COLUMNS_QUERY_KEY,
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

const { loadColumnReplacements } =
  await import("../loadColumnReplacements");
const { refreshWorkbookColumnCache } =
  await import("../refreshWorkbookColumnCache");
const OTHER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
const OTHER = { ...GENDER, datasetId: OTHER_ID, name: "Other" };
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

const COPY = {
  ...GENDER,
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" as DatasetColumn.Id,
  name: "GENDER_original",
  dictionaryBindingId: makeBinding().id,
};
const NEWER = { ...GENDER, updatedAt: "2026-12-21T12:00:00Z" };

it.each([
  { add: false, stale: false, overlap: false, later: false },
  { add: false, stale: true, overlap: false, later: false },
  { add: false, stale: true, overlap: true, later: false },
  { add: true, stale: true, overlap: true, later: false },
  { add: true, stale: false, overlap: false, later: false },
  { add: false, stale: false, overlap: true, later: true },
])(
  "retains the uncached membership through restart (%j)",
  async ({ add, stale, overlap, later }) => {
    const copy = { ...COPY, updatedAt: NEWER.updatedAt };
    const previous = add ? [GENDER] : [GENDER, copy];
    const saved = add ? [GENDER, copy] : [GENDER];
    AvaQueryClient.setQueryData(WORKSPACE, [...previous, OTHER]);
    const first = Promise.withResolvers<DatasetColumn.T[]>();
    const second = Promise.withResolvers<DatasetColumn.T[]>();
    const third = Promise.withResolvers<DatasetColumn.T[]>();
    const observer = new QueryObserver(AvaQueryClient, {
      queryKey: MIXED,
      queryFn: vi
        .fn()
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise)
        .mockReturnValueOnce(third.promise),
    });
    const stop = observer.subscribe(() => {});
    try {
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: saved,
      });
      expect(AvaQueryClient.getQueryData(COLUMNS_QUERY_KEY)).toEqual(saved);
      expect(AvaQueryClient.getQueryData(WORKSPACE)).toEqual([
        OTHER,
        ...saved,
      ]);
      if (overlap) {
        await refreshWorkbookColumnCache({
          datasetId: OTHER_ID,
          columns: [OTHER],
        });
      }
      const finalColumns = later ? [NEWER, copy] : saved;
      const reply = [...(stale ? previous : finalColumns), OTHER];
      first.resolve([...previous, OTHER]);
      second.resolve(reply);
      third.resolve(reply);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().fetchStatus).toBe("idle");
      });
      expect(observer.getCurrentResult().data).toEqual(
        overlap ? [...finalColumns, OTHER] : [OTHER, ...finalColumns],
      );
      expect(AvaQueryClient.getQueryState(MIXED)?.isInvalidated).toBe(
        stale,
      );
      columnsGetAllMock.mockResolvedValue([...finalColumns, OTHER]);
      bindingsGetAllMock.mockResolvedValue(
        add || later ? [makeBinding({ keepsOriginal: true })] : [],
      );
      codeListsGetAllMock.mockResolvedValue([makeCodeList(SEX_PAIRS)]);
      physicalBulkGetMock.mockResolvedValue([
        {
          xlsxPhysicalColumns: [
            { column_name: "GENDER", column_type: "BIGINT" },
          ],
        },
        undefined,
      ]);
      const projection = await loadColumnReplacements([
        DATASET_ID,
        OTHER_ID,
      ]);
      expect(projection.replacementsByDatasetId[DATASET_ID]).toEqual(
        add || later
          ? expect.arrayContaining([
              expect.objectContaining({
                valueMapping: expect.objectContaining({
                  keepsOriginalAs: COPY.name,
                }),
              }),
            ])
          : [
              {
                originalName: "GENDER",
                alias: undefined,
                dataType: "VARCHAR",
              },
            ],
      );
      expect(columnsGetAllMock).toHaveBeenCalledTimes(stale ? 1 : 0);
    } finally {
      stop();
    }
  },
);

it.each([
  { overlap: false, later: false, baselineCopy: false },
  { overlap: true, later: false, baselineCopy: false },
  { overlap: false, later: true, baselineCopy: false },
  { overlap: false, later: false, baselineCopy: true },
  { overlap: true, later: true, baselineCopy: true },
])(
  "keeps pre-cancel unrelated row versions (%j)",
  async ({ overlap, later, baselineCopy }) => {
    AvaQueryClient.setQueryData(WORKSPACE, [GENDER, OTHER]);
    const first = Promise.withResolvers<DatasetColumn.T[]>();
    const second = Promise.withResolvers<DatasetColumn.T[]>();
    const third = Promise.withResolvers<DatasetColumn.T[]>();
    const observer = new QueryObserver(AvaQueryClient, {
      queryKey: WORKSPACE,
      queryFn: vi
        .fn()
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise)
        .mockReturnValueOnce(third.promise),
    });
    const stop = observer.subscribe(() => {});
    const editedOther = {
      ...OTHER,
      name: "Edited B",
      updatedAt: "2026-12-21T13:00:00Z",
    };
    const newOther = {
      ...OTHER,
      name: "Later B",
      updatedAt: "2026-12-21T14:00:00Z",
    };
    const addedOther = { ...OTHER, id: COPY.id, name: "Added B" };
    try {
      void AvaQueryClient.invalidateQueries({
        queryKey: WORKSPACE,
        exact: true,
      });
      const preCancel = baselineCopy
        ? [editedOther, addedOther]
        : [editedOther];
      AvaQueryClient.setQueryData(WORKSPACE, [GENDER, ...preCancel]);
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: [NEWER],
      });
      expect(observer.getCurrentResult().data).toEqual([
        ...preCancel,
        NEWER,
      ]);
      if (overlap) {
        await refreshWorkbookColumnCache({
          datasetId: DATASET_ID,
          columns: [NEWER],
        });
      }
      const laterColumns = baselineCopy
        ? [newOther]
        : [newOther, addedOther];
      const reply = later ? [GENDER, ...laterColumns] : [GENDER, OTHER];
      first.resolve(reply);
      second.resolve(reply);
      third.resolve(reply);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().fetchStatus).toBe("idle");
      });
      expect(observer.getCurrentResult().data).toEqual(
        later ? [...laterColumns, NEWER] : [...preCancel, NEWER],
      );
    } finally {
      stop();
    }
  },
);

it("groups a large edited workspace response in bounded passes", async () => {
  const datasetCount = 200;
  const columnsPerDataset = 10;
  const large = Array.from({ length: datasetCount }, (_, datasetIdx) => {
    return Array.from(
      { length: columnsPerDataset },
      (_unused, columnIdx) => {
        return {
          ...OTHER,
          datasetId: String(datasetIdx) as Dataset.Id,
          id: String(columnIdx) as DatasetColumn.Id,
        };
      },
    );
  }).flat();
  const first = Promise.withResolvers<DatasetColumn.T[]>();
  const second = Promise.withResolvers<DatasetColumn.T[]>();
  const observer = new QueryObserver(AvaQueryClient, {
    queryKey: WORKSPACE,
    queryFn: vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise),
  });
  const stop = observer.subscribe(() => {});
  const sourceFilter = Array.prototype.filter;
  let visits = 0;
  try {
    await refreshWorkbookColumnCache({
      datasetId: DATASET_ID,
      columns: [NEWER],
    });
    const edited = {
      ...large[0]!,
      name: "Edited",
      updatedAt: NEWER.updatedAt,
    };
    AvaQueryClient.setQueryData(WORKSPACE, [
      NEWER,
      edited,
      ...large.slice(1),
    ]);
    const filterSpy = vi
      .spyOn(Array.prototype, "filter")
      .mockImplementation(function (
        this: unknown[],
        ...args: Parameters<typeof sourceFilter>
      ) {
        if (
          this.length >= large.length &&
          typeof this[0] === "object" &&
          this[0] !== null &&
          Reflect.get(this[0], "__type") === "DatasetColumn"
        ) {
          visits += this.length;
        }
        return Reflect.apply(sourceFilter, this, args);
      });
    try {
      first.resolve([GENDER, ...large]);
      second.resolve([GENDER, ...large]);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().fetchStatus).toBe("idle");
      });
    } finally {
      filterSpy.mockRestore();
    }
    expect(observer.getCurrentResult().data).toEqual([
      edited,
      ...large.slice(1),
      NEWER,
    ]);
    expect(visits).toBeLessThan(large.length * 10);
  } finally {
    stop();
  }
});

it("indexes related catalogs once across overlapping dataset refreshes", async () => {
  const rows = Array.from({ length: 25 }, (_, index) => {
    return { ...GENDER, datasetId: String(index) as Dataset.Id };
  });
  const relatedKey = [
    "DatasetColumnClient",
    "getAll",
    { where: { workspace_id: { in: [GENDER.workspaceId] } } },
  ];
  AvaQueryClient.setQueryData(relatedKey, rows);
  const pending = Promise.withResolvers<DatasetColumn.T[]>();
  const observer = new QueryObserver(AvaQueryClient, {
    queryKey: WORKSPACE,
    queryFn: vi.fn().mockReturnValue(pending.promise),
  });
  const stop = observer.subscribe(() => {});
  try {
    // Each refresh supersedes the same pending generation while adding a
    // distinct dataset to its protected membership map.
    const changed = rows.map((row) => {
      return { ...row, name: "Updated", updatedAt: NEWER.updatedAt };
    });
    await changed.reduce(async (prior, row) => {
      await prior;
      await refreshWorkbookColumnCache({
        datasetId: row.datasetId,
        columns: [row],
      });
    }, Promise.resolve());
    const findAll = vi.spyOn(AvaQueryClient.getQueryCache(), "findAll");
    try {
      pending.resolve(rows);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toEqual(changed);
      });
      expect(findAll.mock.calls.length).toBeLessThanOrEqual(2);
    } finally {
      findAll.mockRestore();
    }
  } finally {
    stop();
  }
});

it("keeps unrelated manual edits during a restart across another refresh", async () => {
  AvaQueryClient.setQueryData(WORKSPACE, [GENDER, OTHER]);
  const pending = Promise.withResolvers<DatasetColumn.T[]>();
  const observer = new QueryObserver(AvaQueryClient, {
    queryKey: WORKSPACE,
    queryFn: vi.fn().mockReturnValue(pending.promise),
  });
  const stop = observer.subscribe(() => {});
  const editedOther = {
    ...OTHER,
    name: "Edited B",
    updatedAt: NEWER.updatedAt,
  };
  const extra = { ...editedOther, id: COPY.id, name: "Added B" };
  try {
    void AvaQueryClient.invalidateQueries({
      queryKey: WORKSPACE,
      exact: true,
    });
    await refreshWorkbookColumnCache({
      datasetId: DATASET_ID,
      columns: [NEWER],
    });
    AvaQueryClient.setQueryData(WORKSPACE, [NEWER, editedOther, extra]);
    await refreshWorkbookColumnCache({
      datasetId: DATASET_ID,
      columns: [NEWER],
    });
    pending.resolve([GENDER, OTHER]);
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().fetchStatus).toBe("idle");
      expect(observer.getCurrentResult().data).toEqual([
        editedOther,
        extra,
        NEWER,
      ]);
    });
    expect(AvaQueryClient.getQueryState(WORKSPACE)?.isInvalidated).toBe(
      false,
    );
  } finally {
    stop();
  }
});
