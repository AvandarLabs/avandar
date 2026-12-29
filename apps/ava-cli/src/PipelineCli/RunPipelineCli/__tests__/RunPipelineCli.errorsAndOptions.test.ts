/** Error-handling and validation tests for `runPipelineCommand`. */

import { runPipelineLocal } from "@ava-cli/PipelineCli/runPipelineLocal";
import { Acclimate } from "@avandar/acclimate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FAILED_REPORT,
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

describe("runPipelineCommand (errors and failures)", () => {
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

  it("throws when AVA_PIPELINE_SERVER_URL is missing", async () => {
    delete process.env.AVA_PIPELINE_SERVER_URL;

    const { runPipelineCommand } = await import("../RunPipelineCli");

    await expect(
      runPipelineCommand({ name: "world-bank__wdi", local: false }),
    ).rejects.toThrow("AVA_PIPELINE_SERVER_URL is not set in .env.development");
  });

  it("throws on non-2xx responses", async () => {
    mockPipelineFetch(async () => {
      return new Response(
        JSON.stringify({ ok: false, error: "Unauthorized." }),
        { status: 401, statusText: "Unauthorized" },
      );
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");

    await expect(
      runPipelineCommand({ name: "world-bank__wdi", local: false }),
    ).rejects.toThrow("401 Unauthorized");
    expect(getCombinedLogs()).toContain(
      "Failed to run pipeline: world-bank__wdi",
    );
  });

  it("rejects incremental with since before sending anything", async () => {
    const fetchMock = mockPipelineFetch(async () => {
      return new Response(JSON.stringify(REPORT), { status: 200 });
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");

    await expect(
      runPipelineCommand({
        name: "socrata",
        local: false,
        incremental: true,
        since: "2026-10-01T00:00:00Z",
      }),
    ).rejects.toThrow("not both");
    expect([
      fetchMock.mock.calls.length,
      vi.mocked(runPipelineLocal).mock.calls.length,
    ]).toEqual([0, 0]);
  });

  it("rejects incremental with since before a local run too", async () => {
    const { runPipelineCommand } = await import("../RunPipelineCli");

    await expect(
      runPipelineCommand({
        name: "socrata",
        local: true,
        incremental: true,
        since: "2026-10-01T00:00:00Z",
      }),
    ).rejects.toThrow("not both");
    expect(vi.mocked(runPipelineLocal)).not.toHaveBeenCalled();
  });

  it("shows a 400 body that is not JSON", async () => {
    mockPipelineFetch(async () => {
      return new Response("Bad options text", {
        status: 400,
        statusText: "Bad Request",
      });
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");

    await expect(
      runPipelineCommand({ name: "socrata", local: false, limit: 1 }),
    ).rejects.toThrow(/^Bad options text$/);
  });

  it("keeps the status line for a 500 with a JSON error", async () => {
    mockPipelineFetch(async () => {
      return new Response(JSON.stringify({ ok: false, error: "Boom." }), {
        status: 500,
        statusText: "Internal Server Error",
      });
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");

    await expect(
      runPipelineCommand({ name: "socrata", local: false }),
    ).rejects.toThrow(/^500 Internal Server Error: Boom\.$/);
  });

  it("shows the server's own message when it answers 400", async () => {
    mockPipelineFetch(async () => {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "--since must be earlier than --until.",
        }),
        { status: 400, statusText: "Bad Request" },
      );
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");

    await expect(
      runPipelineCommand({ name: "socrata", local: false, until: "x" }),
    ).rejects.toThrow(/^--since must be earlier than --until\.$/);
    expect(getCombinedLogs()).toContain(
      "--since must be earlier than --until.",
    );
  });

  it("prints the report and exits 1 without throwing when the server says every drive failed", async () => {
    mockPipelineFetch(async () => {
      return new Response(
        JSON.stringify({
          ok: false,
          error: "Every drive failed.",
          report: FAILED_REPORT,
        }),
        { status: 500, statusText: "Internal Server Error" },
      );
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({ name: "socrata", local: false });

    expect(process.exitCode).toBe(1);
    expect(getCombinedLogs()).toContain(
      "error: HTTP GET request failed with status 429.",
    );
    expect(getCombinedLogs()).toContain(
      "500 Internal Server Error: Every drive failed.",
    );
  });

  it("prints the report and exits 1 without throwing when a local run says every drive failed", async () => {
    vi.mocked(runPipelineLocal).mockResolvedValueOnce({
      ok: false,
      reportJson: JSON.stringify(FAILED_REPORT),
      errorText: "Every drive failed.",
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({ name: "socrata", local: true });

    expect(process.exitCode).toBe(1);
    expect(getCombinedLogs()).toContain(
      "error: HTTP GET request failed with status 429.",
    );
    expect(getCombinedLogs()).toContain("Every drive failed.");
  });

  it("names the runner's last line when a local run prints no report", async () => {
    vi.mocked(runPipelineLocal).mockResolvedValueOnce({
      ok: true,
      reportJson: "done",
      errorText: "",
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");

    await expect(
      runPipelineCommand({ name: "socrata", local: true }),
    ).rejects.toThrow(/^The local runner did not print a report: done$/);
  });

  it("prints a report it cannot read as raw JSON instead of failing", async () => {
    mockPipelineFetch(async () => {
      return new Response('{"pipelineRunId":5}', { status: 200 });
    });

    const { runPipelineCommand } = await import("../RunPipelineCli");
    await runPipelineCommand({ name: "socrata", local: false });

    expect(getCombinedLogs()).toContain('{"pipelineRunId":5}');
  });
});
