/** Server and local execution tests for `runPipelineCommand`. */

import { buildCliInvocation } from "@ava-cli/PipelineCli/buildCliInvocation/buildCliInvocation";
import { runPipelineLocal } from "@ava-cli/PipelineCli/runPipelineLocal";
import { Acclimate } from "@avandar/acclimate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getCombinedLogs,
  mockPipelineFetch,
  REPORT,
} from "./RunPipelineCli.fixtures";

const { INVOCATION, HOISTED_REPORT } = vi.hoisted(() => {
  return {
    HOISTED_REPORT: {
      pipelineRunId: "00000000-0000-4000-8000-000000000001",
      mode: "full",
      crawls: [
        {
          driveKey: "https://data.cityofnewyork.us",
          scopeKey: "all",
          window: {},
          connectionsFetched: 2,
          relationsWritten: 2,
          relationsUnchanged: 0,
          newestTimestamp: "2026-10-20T12:00:00.000Z",
          status: "ok",
        },
      ],
    },
    INVOCATION: {
      cliArgv: ["pipeline", "run", "hdx"],
      actor: "pablo@laptop",
      host: "laptop",
      codeVersion: "abc123",
    },
  };
});

vi.mock("@ava-cli/PipelineCli/runPipelineLocal", () => {
  return {
    findAvandarRepoRoot: vi.fn(() => {
      return "/repo";
    }),
    runPipelineLocal: vi.fn(async () => {
      return {
        ok: true,
        reportJson: JSON.stringify(HOISTED_REPORT),
        errorText: "",
      };
    }),
  };
});

vi.mock("@ava-cli/PipelineCli/buildCliInvocation/buildCliInvocation", () => {
  return {
    buildCliInvocation: vi.fn(() => {
      return INVOCATION;
    }),
  };
});

describe("runPipelineCommand (execution and options)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    process.env.AVA_PIPELINE_SERVER_URL = "https://pipeline.example/";
    process.env.AVA_PIPELINE_SERVER_SECRET = "secret";
    process.env.VITE_SUPABASE_API_URL = "https://abcd.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role-key";
    vi.spyOn(Acclimate, "log").mockImplementation(() => {});
  });

  afterEach(() => {
    process.exitCode = undefined;
  });

  it("runs a pipeline", async () => {
    const fetchMock = mockPipelineFetch(async () => {
      return new Response(JSON.stringify(REPORT), { status: 200 });
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({ name: "world-bank__wdi", local: false });

    expect(fetchMock.mock.calls.length).toBe(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://pipeline.example/world-bank__wdi/run");
    expect(init?.method).toBe("POST");
    expect(init?.headers?.authorization).toBe("Bearer secret");

    const logs = getCombinedLogs();
    expect(logs).toContain("Running pipeline: world-bank__wdi");
    expect(logs).toContain("00000000-0000-4000-8000-000000000001");
    expect(logs).toContain("https://data.cityofnewyork.us");
  });

  it("prints the local runner's progress while the run is going", async () => {
    vi.mocked(runPipelineLocal).mockImplementationOnce(async (options) => {
      options.onProgress?.({
        stage: "crawl_started",
        driveKey: "https://data.humdata.org",
        scopeKey: "format:csv",
        crawlNumber: 1,
        crawlCount: 2,
        limit: 10,
        connectionsFetched: 0,
        relationsTransformed: 0,
        columnsFound: 0,
      });
      return { ok: true, reportJson: JSON.stringify(REPORT), errorText: "" };
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({ name: "hdx", local: true, limit: 10 });

    expect(getCombinedLogs()).toContain(
      "[1/2] Crawling https://data.humdata.org [format:csv] · 0% of the 10-dataset limit",
    );
  });

  it("sends the limit to the pipeline server as a JSON body", async () => {
    const fetchMock = mockPipelineFetch(async () => {
      return new Response(JSON.stringify(REPORT), { status: 200 });
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({ name: "socrata", local: false, limit: 5 });

    const [, init] = fetchMock.mock.calls[0]!;
    expect([init?.headers?.["content-type"], init?.body]).toEqual([
      "application/json",
      '{"limit":5}',
    ]);
  });

  it("sends no body when no option is given", async () => {
    const fetchMock = mockPipelineFetch(async () => {
      return new Response(JSON.stringify(REPORT), { status: 200 });
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({ name: "socrata", local: false });

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(undefined);
  });

  it("passes the limit to a local run", async () => {
    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({ name: "hdx", local: true, limit: 3 });

    expect(vi.mocked(runPipelineLocal)).toHaveBeenCalledWith({
      onProgress: expect.any(Function),
      pipelineName: "hdx",
      repoRoot: "/repo",
      invocation: INVOCATION,
      runOptions: { limit: 3 },
    });
  });

  it("sends incremental and until to the pipeline server", async () => {
    const fetchMock = mockPipelineFetch(async () => {
      return new Response(JSON.stringify(REPORT), { status: 200 });
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({
      name: "socrata",
      local: false,
      incremental: true,
      until: "2026-10-15T00:00:00Z",
    });

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      '{"incremental":true,"until":"2026-10-15T00:00:00Z"}',
    );
  });

  it("sends only the keys the server accepts", async () => {
    const fetchMock = mockPipelineFetch(async () => {
      return new Response(JSON.stringify(REPORT), { status: 200 });
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({
      name: "socrata",
      local: false,
      incremental: false,
      since: "2026-10-01T00:00:00Z",
      limit: 2,
    });

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      '{"since":"2026-10-01T00:00:00Z","limit":2}',
    );
  });

  it("sends the CLI's argv and actor to the server", async () => {
    const fetchMock = mockPipelineFetch(async () => {
      return new Response(JSON.stringify(REPORT), { status: 200 });
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({ name: "hdx", local: false });

    expect(
      JSON.parse(
        fetchMock.mock.calls[0]?.[1]?.headers?.["x-ava-invocation"] ?? "",
      ),
    ).toEqual({ cliArgv: ["pipeline", "run", "hdx"], actor: "pablo@laptop" });
  });

  it("reads the commit for a local run only, since a server run never sends it", async () => {
    mockPipelineFetch(async () => {
      return new Response(JSON.stringify(REPORT), { status: 200 });
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({ name: "hdx", local: false });
    await runPipelineCommand({ name: "hdx", local: true });

    expect(vi.mocked(buildCliInvocation).mock.calls).toEqual([
      [{ shouldReadCodeVersion: false }],
      [{ shouldReadCodeVersion: true }],
    ]);
  });

  it("passes since to a local run", async () => {
    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({
      name: "socrata",
      local: true,
      since: "2026-10-01T00:00:00Z",
    });

    expect(vi.mocked(runPipelineLocal)).toHaveBeenCalledWith({
      onProgress: expect.any(Function),
      pipelineName: "socrata",
      repoRoot: "/repo",
      invocation: INVOCATION,
      runOptions: { since: "2026-10-01T00:00:00Z" },
    });
  });

  it("sends scopes to the pipeline server as a list", async () => {
    const fetchMock = mockPipelineFetch(async () => {
      return new Response(JSON.stringify(REPORT), { status: 200 });
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({
      name: "hdx",
      local: false,
      scope: "format:csv,format:parquet",
    });

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(
      '{"scopes":["format:csv","format:parquet"]}',
    );
  });

  it("passes scopes to a local run", async () => {
    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({ name: "hdx", local: true, scope: "format:csv" });

    expect(vi.mocked(runPipelineLocal)).toHaveBeenCalledWith({
      onProgress: expect.any(Function),
      pipelineName: "hdx",
      repoRoot: "/repo",
      invocation: INVOCATION,
      runOptions: { scopes: ["format:csv"] },
    });
  });
});
