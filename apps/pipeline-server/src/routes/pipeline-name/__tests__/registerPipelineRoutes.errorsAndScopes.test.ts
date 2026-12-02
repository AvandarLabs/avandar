/** Error handling and scopes route tests for `registerPipelineRoutes`. */

import {
  EtlRunFailedError,
  EtlRunOptionsError,
  NO_CRAWL_METRICS,
} from "@avandar/etl";
import { listScopes } from "@pipeline-server/routes/pipeline-name/listScopes/listScopes";
import { run } from "@pipeline-server/routes/pipeline-name/run/run";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPipelineRoutesTestServer,
  REPORT,
  RUN_HEADERS,
  SECRET,
} from "./registerPipelineRoutes.fixtures";
import type { EtlRunReport } from "@avandar/etl";
import type { FastifyInstance } from "fastify";

vi.mock("@pipeline-server/routes/pipeline-name/run/run", () => {
  return {
    run: vi.fn(),
  };
});

vi.mock("@pipeline-server/routes/pipeline-name/listScopes/listScopes", () => {
  return {
    listScopes: vi.fn(),
  };
});

describe("registerRunPipelineRoutes (errors and scopes)", () => {
  let server: FastifyInstance | undefined = undefined;

  beforeEach(() => {
    process.env.AVA_PIPELINE_SERVER_SECRET = SECRET;
    vi.mocked(run).mockResolvedValue(REPORT);
  });

  afterEach(async () => {
    delete process.env.AVA_PIPELINE_SERVER_SECRET;
    vi.clearAllMocks();

    if (server) {
      await server.close();
      server = undefined;
    }
  });

  it("returns 400 with the message when the engine rejects the options", async () => {
    vi.mocked(run).mockRejectedValue(
      new EtlRunOptionsError(
        "The wdi pipeline does not support incremental runs.",
      ),
    );
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
      payload: { incremental: true },
    });

    expect([res.statusCode, res.json()]).toEqual([
      400,
      {
        ok: false,
        error: "The wdi pipeline does not support incremental runs.",
      },
    ]);
  });

  it("returns 500 with the message when the run fails for another reason", async () => {
    vi.mocked(run).mockRejectedValue(new Error("Source is down."));
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
    });

    expect([res.statusCode, res.json()]).toEqual([
      500,
      { ok: false, error: "Source is down." },
    ]);
  });

  it("returns 500 with the report when every drive failed", async () => {
    const failedReport: EtlRunReport = {
      ...REPORT,
      crawls: [
        {
          driveKey: "https://data.cityofnewyork.us",
          scopeKey: "all",
          window: {
            since: new Date("2026-10-01T00:00:00Z"),
            until: undefined,
          },
          connectionsFetched: 0,
          relationsWritten: 0,
          relationsUnchanged: 0,
          newestTimestamp: undefined,
          status: "failed",
          error: "HTTP GET request failed with status 429.",
          startedAt: new Date("2026-10-22T10:00:00.000Z"),
          finishedAt: new Date("2026-10-22T10:00:01.000Z"),
          checkpointBefore: undefined,
          checkpointAfter: undefined,
          metrics: NO_CRAWL_METRICS,
        },
      ],
    };
    const error = new EtlRunFailedError({
      report: failedReport,
      errors: [new Error("HTTP GET request failed with status 429.")],
    });
    vi.mocked(run).mockRejectedValue(error);
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
    });

    expect([res.statusCode, res.json()]).toEqual([
      500,
      {
        ok: false,
        error: error.message,
        report: JSON.parse(JSON.stringify(failedReport)),
      },
    ]);
  });

  it("returns 400 for a pipeline name that is not a folder name", async () => {
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/..%2Fhdx/run",
      headers: RUN_HEADERS,
    });

    expect([
      res.statusCode,
      res.json().ok,
      vi.mocked(run).mock.calls.length,
    ]).toEqual([400, false, 0]);
  });

  describe("GET /:pipelineName/scopes", () => {
    it("returns 400 for a pipeline name that is not a folder name", async () => {
      server = await createPipelineRoutesTestServer();

      const res = await server.inject({
        method: "GET",
        url: "/HDX/scopes",
        headers: RUN_HEADERS,
      });

      expect([
        res.statusCode,
        res.json(),
        vi.mocked(listScopes).mock.calls,
      ]).toEqual([
        400,
        {
          ok: false,
          error:
            'Pipeline name "HDX" may only hold lowercase letters, digits, "_" and "-".',
        },
        [],
      ]);
    });

    it("returns 401 when auth is missing", async () => {
      server = await createPipelineRoutesTestServer();

      const res = await server.inject({ method: "GET", url: "/hdx/scopes" });

      expect([res.statusCode, vi.mocked(listScopes).mock.calls.length]).toEqual(
        [401, 0],
      );
    });

    it("answers with each drive's live scopes", async () => {
      vi.mocked(listScopes).mockResolvedValue([
        {
          driveKey: "https://data.humdata.org",
          scopeKeys: ["format:csv", "format:parquet"],
        },
      ]);
      server = await createPipelineRoutesTestServer();

      const res = await server.inject({
        method: "GET",
        url: "/hdx/scopes",
        headers: RUN_HEADERS,
      });

      expect([
        res.statusCode,
        res.json(),
        vi.mocked(listScopes).mock.calls,
      ]).toEqual([
        200,
        {
          drives: [
            {
              driveKey: "https://data.humdata.org",
              scopeKeys: ["format:csv", "format:parquet"],
            },
          ],
        },
        [["hdx"]],
      ]);
    });

    it("returns 500 with the message when the scopes cannot be listed", async () => {
      vi.mocked(listScopes).mockRejectedValue(
        new Error("could not list the scopes of drive a"),
      );
      server = await createPipelineRoutesTestServer();

      const res = await server.inject({
        method: "GET",
        url: "/hdx/scopes",
        headers: RUN_HEADERS,
      });

      expect([res.statusCode, res.json()]).toEqual([
        500,
        { ok: false, error: "could not list the scopes of drive a" },
      ]);
    });
  });
});
