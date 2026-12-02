/** Auth and run-option validation tests for `registerPipelineRoutes`. */

import { run } from "@pipeline-server/routes/pipeline-name/run/run";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUTH_HEADER,
  createPipelineRoutesTestServer,
  REPORT,
  RUN_HEADERS,
  SECRET,
  SUPABASE_TARGET,
} from "./registerPipelineRoutes.fixtures";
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

describe("registerRunPipelineRoutes (auth and run options)", () => {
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

  it("returns 500 when the server secret is missing", async () => {
    delete process.env.AVA_PIPELINE_SERVER_SECRET;
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/daily-sync/run",
      headers: { authorization: AUTH_HEADER },
    });

    expect(res.statusCode).toBe(500);
    expect(res.json()).toEqual({
      ok: false,
      error: "Server is missing AVA_PIPELINE_SERVER_SECRET.",
    });
  });

  it("returns 401 when auth is missing", async () => {
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/daily-sync/run",
    });

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ ok: false, error: "Unauthorized." });
  });

  it("returns 401 when the bearer token is incorrect", async () => {
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/daily-sync/run",
      headers: { authorization: "Bearer wrong-secret" },
    });

    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ ok: false, error: "Unauthorized." });
  });

  it("answers with the run report as JSON when auth succeeds", async () => {
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
    });

    expect([res.statusCode, res.headers["content-type"], res.json()]).toEqual([
      200,
      expect.stringContaining("application/json"),
      JSON.parse(JSON.stringify(REPORT)),
    ]);
    expect(vi.mocked(run)).toHaveBeenCalledWith({
      pipelineName: "example-pipeline",
      supabase: SUPABASE_TARGET,
      invocation: expect.objectContaining({ invokedVia: "http" }),
      mode: "full",
    });
  });

  it("returns 400 and skips the run when no Supabase project is sent", async () => {
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: { authorization: AUTH_HEADER },
    });

    expect([
      res.statusCode,
      res.json().error,
      vi.mocked(run).mock.calls.length,
    ]).toEqual([400, expect.stringContaining("x-ava-supabase-url"), 0]);
  });

  it("never records the service role key with the run", async () => {
    server = await createPipelineRoutesTestServer();

    await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
      payload: { limit: 5 },
    });

    const { invocation } = vi.mocked(run).mock.calls[0]![0];
    expect(JSON.stringify(invocation)).not.toContain(
      SUPABASE_TARGET.serviceRoleKey,
    );
  });

  it("passes the CLI's invocation and the request body to the run", async () => {
    server = await createPipelineRoutesTestServer();

    await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: {
        ...RUN_HEADERS,
        "x-ava-invocation": JSON.stringify({
          cliArgv: ["pipeline", "run", "example-pipeline"],
          actor: "pablo@laptop",
        }),
      },
      payload: { limit: 5 },
    });

    expect(vi.mocked(run).mock.calls[0]?.[0].invocation).toMatchObject({
      invokedVia: "cli_server",
      cliArgv: ["pipeline", "run", "example-pipeline"],
      actor: "pablo@laptop",
      requestBody: { limit: 5 },
    });
  });

  it("passes the limit from a JSON body to the pipeline run", async () => {
    server = await createPipelineRoutesTestServer();

    await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
      payload: { limit: 5 },
    });

    expect(vi.mocked(run)).toHaveBeenCalledWith({
      pipelineName: "example-pipeline",
      supabase: SUPABASE_TARGET,
      invocation: expect.objectContaining({ invokedVia: "http" }),
      mode: "full",
      limit: 5,
    });
  });

  it("passes incremental, until, and limit from a JSON body to the run", async () => {
    server = await createPipelineRoutesTestServer();

    await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
      payload: { incremental: true, until: "2026-10-15T00:00:00Z", limit: 5 },
    });

    expect(vi.mocked(run)).toHaveBeenCalledWith({
      pipelineName: "example-pipeline",
      supabase: SUPABASE_TARGET,
      invocation: expect.objectContaining({ invokedVia: "http" }),
      mode: "incremental",
      until: new Date("2026-10-15T00:00:00Z"),
      limit: 5,
    });
  });

  it("returns 400 and skips the run when incremental and since are combined", async () => {
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
      payload: { incremental: true, since: "2026-10-01T00:00:00Z" },
    });

    expect([res.statusCode, vi.mocked(run).mock.calls.length]).toEqual([
      400, 0,
    ]);
  });

  it("returns 400 and skips the run when since has no timezone", async () => {
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
      payload: { since: "2026-10-01" },
    });

    expect([res.statusCode, vi.mocked(run).mock.calls.length]).toEqual([
      400, 0,
    ]);
  });

  it("returns 400 and skips the run when the limit is not a positive integer", async () => {
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
      payload: { limit: 0 },
    });

    expect(res.statusCode).toBe(400);
    expect(vi.mocked(run)).not.toHaveBeenCalled();
  });

  it("passes scopes from a JSON body to the run", async () => {
    server = await createPipelineRoutesTestServer();

    await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
      payload: { scopes: ["format:csv"] },
    });

    expect(vi.mocked(run)).toHaveBeenCalledWith({
      pipelineName: "example-pipeline",
      supabase: SUPABASE_TARGET,
      invocation: expect.objectContaining({ invokedVia: "http" }),
      mode: "full",
      scopes: ["format:csv"],
    });
  });

  it("returns 400 and skips the run for an invalid scope", async () => {
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
      payload: { scopes: ["Not Valid"] },
    });

    expect([res.statusCode, vi.mocked(run).mock.calls.length]).toEqual([
      400, 0,
    ]);
  });

  it("returns 400 and skips the run when the body has an unknown option", async () => {
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      headers: RUN_HEADERS,
      payload: { incremntal: true },
    });

    expect([
      res.statusCode,
      res.json().error,
      vi.mocked(run).mock.calls.length,
    ]).toEqual([
      400,
      expect.stringContaining(
        "accepts only incremental, since, until, limit, and scopes",
      ),
      0,
    ]);
  });

  it("returns 401 before checking the body when auth is missing", async () => {
    server = await createPipelineRoutesTestServer();

    const res = await server.inject({
      method: "POST",
      url: "/example-pipeline/run",
      payload: { incremntal: true },
    });

    expect(res.statusCode).toBe(401);
  });
});
