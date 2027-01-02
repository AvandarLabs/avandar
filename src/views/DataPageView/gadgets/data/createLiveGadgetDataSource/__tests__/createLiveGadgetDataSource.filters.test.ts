import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeGadgetDataRequestFromBlock } from "../../makeGadgetDataRequestFromBlock";
import {
  mocks,
  A,
  B,
  source,
  makeChart,
} from "./createLiveGadgetDataSource.testFixtures";

const KERN = {
  filterId: "county",
  label: "County",
  target: { datasetId: A, columnName: "county" },
  test: { in: ["Kern"] },
};

const COUNTY_COLUMN = {
  datasetId: A,
  name: "county",
  dataType: "varchar",
  detectedDataType: "VARCHAR",
};

describe("live gadget data with filters", () => {
  beforeEach(() => {
    mocks.datasets.mockResolvedValue([{ id: A }, { id: B }]);
    mocks.query.mockResolvedValue({
      result: { id: "result", columns: [], data: [{ n: 1 }], numRows: 1 },
    });
  });

  it("passes a county-filtered CTE and the original query to the query runner", async () => {
    mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
    const sql = `SELECT count(*) AS n FROM "${A}"`;
    const loaded = await source.load(
      makeGadgetDataRequestFromBlock(makeChart(sql)),
      [KERN],
    );
    expect(loaded.status).toBe("ready");
    const { rawSql } = mocks.query.mock.calls[0]![0];
    expect(rawSql).toContain(`WITH "${A}" AS (SELECT * FROM "${A}" WHERE`);
    expect(rawSql).toContain("'Kern'");
    expect(rawSql.endsWith(sql)).toBe(true);
  });

  it("filters the result of a query whose rows cannot be filtered", async () => {
    mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
    const sql = `SELECT "county", count(*) AS n FROM "${A}" GROUP BY ALL`;
    await source.load(makeGadgetDataRequestFromBlock(makeChart(sql)), [KERN]);
    expect(mocks.query.mock.calls[0]![0].rawSql).toContain(
      `SELECT * FROM (${sql}) AS "_page_result" WHERE`,
    );
  });

  it("fails and logs when a filter cannot be followed", async () => {
    mocks.columns.mockResolvedValue([]);
    const loaded = await source.load(
      makeGadgetDataRequestFromBlock(makeChart(`SELECT count(*) FROM "${A}"`)),
      [KERN],
    );
    expect(loaded).toEqual({ status: "unavailable", reason: "failed" });
    expect(mocks.logError).toHaveBeenCalledOnce();
    expect(mocks.query).not.toHaveBeenCalled();
  });

  const countyColumns = [COUNTY_COLUMN, { ...COUNTY_COLUMN, datasetId: B }];
  const countyTargets = [A, B].map((datasetId) => {
    return { datasetId, columnName: "county" };
  });
  it("lists the values of every target once, most common first", async () => {
    mocks.columns.mockResolvedValue(countyColumns);
    mocks.distinct
      .mockResolvedValueOnce({
        values: [
          { value: "Kern", count: 2 },
          { value: "", count: 1 },
        ],
        hasMore: false,
      })
      .mockResolvedValueOnce({
        values: [
          { value: "Kern", count: 1 },
          { value: "Alpine", count: 50 },
        ],
        hasMore: true,
      });
    const listed = await source.getFieldValues({
      targets: countyTargets,
      search: "e",
      limit: 100,
    });
    expect(listed).toEqual({ values: ["Alpine", "Kern"], hasMore: true });
    expect(mocks.distinct).toHaveBeenCalledWith(
      expect.objectContaining({
        dataSource: { id: B },
        search: "e",
        limit: 100,
        column: expect.objectContaining({
          baseColumn: expect.objectContaining({ datasetId: B }),
        }),
      }),
    );
  });

  it("sums counts and breaks ties by name before cutting the list", async () => {
    mocks.columns.mockResolvedValue(countyColumns);
    mocks.distinct
      .mockResolvedValueOnce({
        values: [
          { value: "Yolo", count: 3 },
          { value: "Kern", count: 2 },
        ],
        hasMore: false,
      })
      .mockResolvedValueOnce({
        values: [
          { value: "Kern", count: 2 },
          { value: "Butte", count: 3 },
        ],
        hasMore: false,
      });
    const request = { targets: countyTargets, limit: 2 };
    const listed = await source.getFieldValues(request);
    expect(listed).toEqual({ values: ["Kern", "Butte"], hasMore: true });
  });

  it("says there are more when the joined values pass the limit", async () => {
    mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
    mocks.distinct.mockResolvedValue({
      values: [
        { value: "Kern", count: 2 },
        { value: "Alpine", count: 1 },
      ],
      hasMore: false,
    });
    expect(
      await source.getFieldValues({
        targets: [{ datasetId: A, columnName: "county" }],
        limit: 1,
      }),
    ).toEqual({ values: ["Kern"], hasMore: true });
  });

  it("lists nothing for a field that cannot be read", async () => {
    mocks.datasets.mockResolvedValue([]);
    mocks.columns.mockResolvedValue([COUNTY_COLUMN]);
    expect(
      await source.getFieldValues({
        targets: [{ datasetId: A, columnName: "county" }],
        limit: 10,
      }),
    ).toEqual({ values: [], hasMore: false });
    expect(mocks.distinct).not.toHaveBeenCalled();
  });
});

await vi.hoisted(async () => {
  await import("./createLiveGadgetDataSource.testFixtures");
});
