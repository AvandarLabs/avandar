import { Model } from "@avandar/models";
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

const { LoadColumnReplacements } = await import("../LoadColumnReplacements");
const { refreshWorkbookColumnCache } =
  await import("../refreshWorkbookColumnCache");
const OTHER_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as Dataset.Id;
const OTHER = Model.make("DatasetColumn", {
  ...GENDER,
  datasetId: OTHER_ID,
  name: "Other",
});
const OLD = Model.make("DatasetColumn", { ...GENDER, name: "Old" });
const CURRENT = Model.make("DatasetColumn", { ...GENDER, name: "New" });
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

const COPY = Model.make("DatasetColumn", {
  ...GENDER,
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" as DatasetColumn.Id,
  name: "GENDER_original",
  dictionaryBindingId: makeBinding().id,
});
const NEWER = Model.make("DatasetColumn", {
  ...GENDER,
  updatedAt: "2026-12-21T12:00:00Z",
});

it.each([true, false])(
  "honors delayed complete membership and the next joined projection (add=%s)",
  async (add) => {
    const prior = add ? [GENDER] : [GENDER, COPY];
    const nextColumns = add
      ? [
          NEWER,
          Model.make("DatasetColumn", { ...COPY, updatedAt: NEWER.updatedAt }),
        ]
      : [NEWER];
    const first = Promise.withResolvers<DatasetColumn.T[]>();
    const second = Promise.withResolvers<DatasetColumn.T[]>();
    const observer = new QueryObserver(AvaQueryClient, {
      queryKey: MIXED,
      queryFn: vi
        .fn()
        .mockReturnValueOnce(first.promise)
        .mockReturnValueOnce(second.promise),
    });
    const stop = observer.subscribe(() => {});
    try {
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: prior,
      });
      first.resolve([...prior, OTHER]);
      second.resolve([...nextColumns, OTHER]);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().fetchStatus).toBe("idle");
      });
      physicalBulkGetMock.mockResolvedValue([
        {
          xlsxPhysicalColumns: [
            { column_name: "GENDER", column_type: "BIGINT" },
          ],
        },
        undefined,
      ]);
      bindingsGetAllMock.mockResolvedValue(
        add ? [makeBinding({ keepsOriginal: true })] : [],
      );
      codeListsGetAllMock.mockResolvedValue([makeCodeList(SEX_PAIRS)]);
      const projection = await LoadColumnReplacements.loadColumnReplacements([
        DATASET_ID,
        OTHER_ID,
      ]);
      expect(projection.replacementsByDatasetId[DATASET_ID]).toEqual(
        add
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
      expect(columnsGetAllMock).not.toHaveBeenCalled();
    } finally {
      stop();
    }
  },
);

it.each([true, false])(
  "uses newer complete workspace membership at refresh and after a delayed response (add=%s)",
  async (add) => {
    const prior = add ? [GENDER] : [GENDER, COPY];
    const nextColumns = add
      ? [
          NEWER,
          Model.make("DatasetColumn", { ...COPY, updatedAt: NEWER.updatedAt }),
        ]
      : [NEWER];
    const original = Promise.withResolvers<DatasetColumn.T[]>();
    const restarted = Promise.withResolvers<DatasetColumn.T[]>();
    const observer = new QueryObserver(AvaQueryClient, {
      queryKey: MIXED,
      queryFn: vi
        .fn()
        .mockReturnValueOnce(original.promise)
        .mockReturnValueOnce(restarted.promise),
    });
    const stop = observer.subscribe(() => {});
    try {
      AvaQueryClient.setQueryData(COLUMNS_QUERY_KEY, prior);
      AvaQueryClient.setQueryData(WORKSPACE, [...nextColumns, OTHER]);
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: prior,
      });
      expect(AvaQueryClient.getQueryData(COLUMNS_QUERY_KEY)).toEqual(
        nextColumns,
      );
      original.resolve([...prior, OTHER]);
      restarted.resolve([...prior, OTHER]);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toEqual([
          OTHER,
          ...nextColumns,
        ]);
      });
    } finally {
      stop();
    }
  },
);

it("patches cached workspace rows immediately and restarts its pending read for unrelated aliases", async () => {
  AvaQueryClient.setQueryData(WORKSPACE, [OLD, OTHER]);
  const first = Promise.withResolvers<DatasetColumn.T[]>();
  const second = Promise.withResolvers<DatasetColumn.T[]>();
  const queryFn = vi
    .fn()
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise);
  const observer = new QueryObserver(AvaQueryClient, {
    queryKey: WORKSPACE,
    queryFn,
  });
  const stop = observer.subscribe(() => {});
  const newerOther = Model.make("DatasetColumn", {
    ...OTHER,
    name: "New other",
    updatedAt: NEWER.updatedAt,
  });
  try {
    void AvaQueryClient.invalidateQueries({
      queryKey: WORKSPACE,
      exact: true,
    });
    await refreshWorkbookColumnCache({
      datasetId: DATASET_ID,
      columns: [CURRENT],
    });
    expect(observer.getCurrentResult().data).toEqual([OTHER, CURRENT]);
    expect(queryFn).toHaveBeenCalledTimes(2);
    first.resolve([OLD, newerOther]);
    second.resolve([OLD, newerOther]);
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().data).toEqual([newerOther, CURRENT]);
    });
  } finally {
    stop();
  }
});

it.each([
  ["2026-12-21T12:00:00+02:00", "2026-12-21T11:00:00Z"],
  ["2026-12-21T13:00:00Z", "2026-12-21T12:00:00-05:00"],
  ["2026-12-21T12:00:00Z", "2026-12-21T12:00:00.999+00:00"],
  ["2026-12-21T12:00:00.100Z", "2026-12-21T12:00:00.1005+00:00"],
  ["2026-12-21T12:00:00.10050+00:00", "2026-12-21T12:00:00.1005001Z"],
  ["2026-12-21T12:00:00.10Z", "2026-12-21T13:00:00.100+01:00"],
])(
  "keeps the chronologically newer row version across offsets and fractional seconds (%s, %s)",
  async (older, newer) => {
    const old = Model.make("DatasetColumn", { ...OLD, updatedAt: older });
    const current = Model.make("DatasetColumn", {
      ...CURRENT,
      updatedAt: newer,
    });
    const original = Promise.withResolvers<DatasetColumn.T[]>();
    const restarted = Promise.withResolvers<DatasetColumn.T[]>();
    const observer = new QueryObserver(AvaQueryClient, {
      queryKey: MIXED,
      queryFn: vi
        .fn()
        .mockReturnValueOnce(original.promise)
        .mockReturnValueOnce(restarted.promise),
    });
    const stop = observer.subscribe(() => {});
    try {
      AvaQueryClient.setQueryData(WORKSPACE, [old, OTHER]);
      AvaQueryClient.setQueryData(COLUMNS_QUERY_KEY, [old]);
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: [current],
      });
      expect(AvaQueryClient.getQueryData(WORKSPACE)).toEqual([OTHER, current]);
      expect(AvaQueryClient.getQueryData(COLUMNS_QUERY_KEY)).toEqual([current]);
      original.resolve([old, OTHER]);
      restarted.resolve([old, OTHER]);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toEqual([OTHER, current]);
      });
    } finally {
      stop();
    }
  },
);

it.each([true, false])(
  "takes complete workspace membership delivered after the resync (add=%s)",
  async (add) => {
    const prior = add ? [GENDER] : [GENDER, COPY];
    const nextColumns = add
      ? [
          NEWER,
          Model.make("DatasetColumn", { ...COPY, updatedAt: NEWER.updatedAt }),
        ]
      : [NEWER];
    const original = Promise.withResolvers<DatasetColumn.T[]>();
    const restarted = Promise.withResolvers<DatasetColumn.T[]>();
    const observer = new QueryObserver(AvaQueryClient, {
      queryKey: WORKSPACE,
      queryFn: vi
        .fn()
        .mockReturnValueOnce(original.promise)
        .mockReturnValueOnce(restarted.promise),
    });
    const stop = observer.subscribe(() => {});
    try {
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: prior,
      });
      original.resolve([...prior, OTHER]);
      restarted.resolve([...nextColumns, OTHER]);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toEqual([
          OTHER,
          ...nextColumns,
        ]);
      });
      expect(AvaQueryClient.getQueryState(WORKSPACE)?.isInvalidated).toBe(
        false,
      );
    } finally {
      stop();
    }
  },
);

it.each([true, false])(
  "preserves a complete later edit in a separate catalog against a delayed response (add=%s)",
  async (add) => {
    const prior = add ? [GENDER] : [GENDER, COPY];
    const nextColumns = add
      ? [
          NEWER,
          Model.make("DatasetColumn", { ...COPY, updatedAt: NEWER.updatedAt }),
        ]
      : [NEWER];
    const original = Promise.withResolvers<DatasetColumn.T[]>();
    const restarted = Promise.withResolvers<DatasetColumn.T[]>();
    const observer = new QueryObserver(AvaQueryClient, {
      queryKey: MIXED,
      queryFn: vi
        .fn()
        .mockReturnValueOnce(original.promise)
        .mockReturnValueOnce(restarted.promise),
    });
    const stop = observer.subscribe(() => {});
    try {
      await refreshWorkbookColumnCache({
        datasetId: DATASET_ID,
        columns: prior,
      });
      AvaQueryClient.setQueryData(WORKSPACE, [...nextColumns, OTHER]);
      original.resolve([...prior, OTHER]);
      restarted.resolve([...prior, OTHER]);
      await vi.waitFor(() => {
        expect(observer.getCurrentResult().data).toEqual([
          OTHER,
          ...nextColumns,
        ]);
      });
      expect(AvaQueryClient.getQueryData(WORKSPACE)).toEqual([
        ...nextColumns,
        OTHER,
      ]);
      expect(AvaQueryClient.getQueryState(MIXED)?.isInvalidated).toBe(false);
    } finally {
      stop();
    }
  },
);

it("invalidates ambiguous membership when no surviving row establishes its freshness", async () => {
  const original = Promise.withResolvers<DatasetColumn.T[]>();
  const restarted = Promise.withResolvers<DatasetColumn.T[]>();
  const observer = new QueryObserver(AvaQueryClient, {
    queryKey: MIXED,
    queryFn: vi
      .fn()
      .mockReturnValueOnce(original.promise)
      .mockReturnValueOnce(restarted.promise),
  });
  const stop = observer.subscribe(() => {});
  const copy = Model.make("DatasetColumn", {
    ...COPY,
    updatedAt: NEWER.updatedAt,
  });
  try {
    await refreshWorkbookColumnCache({
      datasetId: DATASET_ID,
      columns: [GENDER, copy],
    });
    // A later complete manual write deletes the copy. Its removal alone
    // cannot advance the timestamp of a surviving row.
    AvaQueryClient.setQueryData(MIXED, [GENDER, OTHER]);
    original.resolve([GENDER, copy, OTHER]);
    restarted.resolve([GENDER, copy, OTHER]);
    await vi.waitFor(() => {
      expect(observer.getCurrentResult().fetchStatus).toBe("idle");
    });
    expect(observer.getCurrentResult().data).toEqual([OTHER, GENDER]);
    expect(AvaQueryClient.getQueryState(MIXED)?.isInvalidated).toBe(true);
    columnsGetAllMock.mockResolvedValue([GENDER, OTHER]);
    physicalBulkGetMock.mockResolvedValue([
      {
        xlsxPhysicalColumns: [{ column_name: "GENDER", column_type: "BIGINT" }],
      },
      undefined,
    ]);
    const loaded = await LoadColumnReplacements.loadColumnReplacements([
      DATASET_ID,
      OTHER_ID,
    ]);
    expect(loaded.replacementsByDatasetId[DATASET_ID]).toEqual([
      { originalName: "GENDER", alias: undefined, dataType: "VARCHAR" },
    ]);
    expect(columnsGetAllMock).toHaveBeenCalledTimes(1);
  } finally {
    stop();
  }
});
