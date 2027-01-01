/*
 * Unit tests for JobHttp unfinished-job pagination, advancing (created_at, id)
 * cursor traversal, ownership/status validation, staleness, and page bounds.
 */

import { describe, expect, it, vi } from "vitest";
import {
  DATASET_1_ID,
  EXPECTED_SELECT_COLUMNS,
  JOB_1_ID,
  JOB_2_ID,
  JOB_3_ID,
  makeJobDbRow,
  makeSendOptions,
  USER_A_ID,
  USER_B_ID,
  WORKSPACE_A_ID,
  WORKSPACE_B_ID,
} from "$/ServerApiClient/jobs/JobHttp/__tests__/JobHttp.fixtures.ts";
import { JobHttp } from "$/ServerApiClient/jobs/JobHttp/JobHttp.ts";
import { JobHttpTransportHelpers } from "$/ServerApiClient/jobs/JobHttp/JobHttpTransportHelpers.ts";

describe("JobHttp unfinished pagination", () => {
  it("traverses unfinished pages across workspaces with an advancing cursor", async () => {
    const row1 = makeJobDbRow({
      id: JOB_1_ID,
      workspace_id: WORKSPACE_A_ID,
      dataset_id: DATASET_1_ID,
      created_at: "2026-12-20T10:00:00.100000+00:00",
      status: "queued",
    });
    const row2 = makeJobDbRow({
      id: JOB_2_ID,
      workspace_id: WORKSPACE_B_ID,
      dataset_id: null,
      created_at: "2026-12-20T10:00:00.100000+00:00",
      status: "running",
    });
    const row3 = makeJobDbRow({
      id: JOB_3_ID,
      workspace_id: WORKSPACE_A_ID,
      created_at: "2026-12-20T10:00:01.000000+00:00",
      status: "queued",
    });
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json([row1, row2]))
      .mockResolvedValueOnce(Response.json([row3]))
      .mockResolvedValueOnce(Response.json([]));

    const reply = await JobHttp.send(
      makeSendOptions({ op: { kind: "unfinished" }, fetchImpl }),
    );

    expect(reply).toEqual({ kind: "rows", rows: [row1, row2, row3] });
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    const firstParams = new URL(String(fetchImpl.mock.calls[0]![0]))
      .searchParams;
    expect(firstParams.get("select")).toBe(EXPECTED_SELECT_COLUMNS);
    expect(firstParams.get("created_by")).toBe(`eq.${USER_A_ID}`);
    expect(firstParams.get("status")).toBe("in.(queued,running)");
    expect(firstParams.get("order")).toBe("created_at.asc,id.asc");
    expect(firstParams.has("workspace_id")).toBe(false);
    expect(firstParams.has("or")).toBe(false);

    const secondParams = new URL(String(fetchImpl.mock.calls[1]![0]))
      .searchParams;
    expect(secondParams.get("or")).toBe(
      `(created_at.gt.${row2.created_at},and(created_at.eq.${row2.created_at},id.gt.${row2.id}))`,
    );
  });

  it.each([
    {
      label: "non-advancing cursor",
      page2: [
        makeJobDbRow({
          id: JOB_2_ID,
          created_at: "2026-12-20T10:00:05.000000+00:00",
        }),
      ],
    },
    {
      label: "mixed owner",
      page2: [
        makeJobDbRow({
          id: JOB_3_ID,
          created_by: USER_B_ID,
          created_at: "2026-12-20T10:00:06.000000+00:00",
        }),
      ],
    },
    {
      label: "terminal status row",
      page2: [
        makeJobDbRow({
          id: JOB_3_ID,
          status: "succeeded",
          finished_at: "2026-12-20T10:00:07.000000+00:00",
          created_at: "2026-12-20T10:00:06.000000+00:00",
        }),
      ],
    },
  ])(
    "rejects unfinished page 2 with $label without partial success",
    async ({ page2 }) => {
      const row1 = makeJobDbRow({
        id: JOB_2_ID,
        created_at: "2026-12-20T10:00:05.000000+00:00",
      });
      const fetchImpl = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(Response.json([row1]))
        .mockResolvedValueOnce(Response.json(page2));
      const reply = await JobHttp.send(
        makeSendOptions({ op: { kind: "unfinished" }, fetchImpl }),
      );
      expect(reply).toEqual({
        kind: "failure",
        reason: "invalid",
        status: 200,
        data: null,
      });
    },
  );

  it("propagates a page-2 HTTP 401 failure instead of returning partial rows", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json([makeJobDbRow({ id: JOB_1_ID })]))
      .mockResolvedValueOnce(new Response(null, { status: 401 }));

    const reply = await JobHttp.send(
      makeSendOptions({ op: { kind: "unfinished" }, fetchImpl }),
    );

    expect(reply).toEqual({
      kind: "failure",
      reason: "http",
      status: 401,
      data: null,
    });
  });

  it("stops unfinished traversal before the next page when isCurrent turns false", async () => {
    let current = true;
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => {
      current = false;
      return Response.json([makeJobDbRow()]);
    });

    const reply = await JobHttp.send(
      makeSendOptions({
        op: { kind: "unfinished" },
        fetchImpl,
        isCurrent: () => {
          return current;
        },
      }),
    );

    expect(reply).toEqual({
      kind: "failure",
      reason: "stale",
      status: 0,
      data: null,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("rejects unfinished traversal when page bound is exceeded", async () => {
    let seq = 0;
    const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => {
      seq += 1;
      const seconds = String(seq).padStart(2, "0");
      return Response.json([
        makeJobDbRow({
          id: `33333333-3333-4333-8333-0000000000${seconds}`,
          created_at: `2026-12-20T10:00:${seconds}.000000+00:00`,
        }),
      ]);
    });

    const reply = await JobHttp.send(
      makeSendOptions({ op: { kind: "unfinished" }, fetchImpl }),
    );

    expect(reply).toEqual({
      kind: "failure",
      reason: "invalid",
      status: 200,
      data: null,
    });
    expect(fetchImpl.mock.calls.length).toBeLessThanOrEqual(25);
  });

  it("orders cursors correctly across short Postgres timezone offsets", () => {
    expect(
      JobHttpTransportHelpers.isStrictlyAfterCursor({
        previousCursor: { createdAt: "2026-12-20T10:00:00+00", id: JOB_1_ID },
        nextCursor: {
          createdAt: "2026-12-20T10:00:00.000001+0000",
          id: JOB_1_ID,
        },
      }),
    ).toBe(true);
    expect(
      JobHttpTransportHelpers.isStrictlyAfterCursor({
        previousCursor: { createdAt: "2026-12-20T10:00:00z", id: JOB_1_ID },
        nextCursor: { createdAt: "2026-12-20T05:00:00-05", id: JOB_2_ID },
      }),
    ).toBe(true);
    expect(
      JobHttpTransportHelpers.isStrictlyAfterCursor({
        previousCursor: { createdAt: "2026-12-20T10:00:00+00", id: JOB_2_ID },
        nextCursor: { createdAt: "2026-12-20T05:00:00-05", id: JOB_1_ID },
      }),
    ).toBe(false);
  });
});
