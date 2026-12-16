/** Execution-record tests for `pruneRetiredScopesCommand`. */

import { AvaEnv } from "@ava-cli/AvaEnv/AvaEnv";
import { fetchLivePipelineScopes } from "@ava-cli/PipelineCli/fetchLivePipelineScopes/fetchLivePipelineScopes";
import { pruneRetiredScopesCommand } from "@ava-cli/PipelineCli/PruneRetiredScopesCli/PruneRetiredScopesCli";
import { promptToConfirmReset } from "@ava-cli/PipelineCli/ResetPipelineCli/resetPipelinePrompts";
import { Acclimate } from "@avandar/acclimate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_URL,
  getExecutionBodies,
  LIST_RPC,
  LIVE,
  mockScopeRpcs,
  OTHER_RETIRED,
  PRUNE_RPC,
  RETIRED,
} from "./PruneRetiredScopesCli.fixtures";

vi.mock("@ava-cli/PipelineCli/ResetPipelineCli/resetPipelinePrompts", () => {
  return {
    promptToConfirmReset: vi.fn(async () => {
      return true;
    }),
    promptForInUseListingsChoice: vi.fn(),
  };
});

vi.mock(
  "@ava-cli/PipelineCli/fetchLivePipelineScopes/fetchLivePipelineScopes",
  () => {
    return {
      fetchLivePipelineScopes: vi.fn(async () => {
        return [
          { driveKey: "https://data.humdata.org", scopeKeys: ["format:csv"] },
        ];
      }),
    };
  },
);

describe("pruneRetiredScopesCommand (executions)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.VITE_SUPABASE_API_URL = API_URL;
    process.env.SUPABASE_SERVICE_ROLE_KEY = "sb_secret_test";
    vi.spyOn(Acclimate, "log").mockImplementation(() => {});
    vi.spyOn(AvaEnv, "getLoadedEnvName").mockReturnValue("development");
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("records a dry run, with each retired scope's counts", async () => {
    const posts = mockScopeRpcs([LIVE, RETIRED]);

    await pruneRetiredScopesCommand({
      name: "hdx",
      isDryRun: true,
      local: false,
    });

    expect([
      getExecutionBodies(posts, "start")[0]?.p_execution,
      getExecutionBodies(posts, "record_scope").map((body) => {
        return body.p_scope;
      }),
      getExecutionBodies(posts, "finish")[0]?.p_outcome,
    ]).toEqual([
      expect.objectContaining({
        command: "prune_retired_scopes",
        is_dry_run: true,
        is_scoped: false,
        arguments: { dryRun: true },
      }),
      [
        expect.objectContaining({
          drive_key: RETIRED.drive_key,
          scope_key: RETIRED.scope_key,
          status: "succeeded",
          listings_deleted: 2,
          listings_detached: 1,
          checkpoints_deleted: 1,
        }),
      ],
      expect.objectContaining({ status: "succeeded" }),
    ]);
  });

  it("records each scope it pruned, after pruning it", async () => {
    const posts = mockScopeRpcs([LIVE, RETIRED, OTHER_RETIRED]);

    await pruneRetiredScopesCommand({
      name: "hdx",
      isDryRun: false,
      local: false,
    });

    expect([
      posts
        .map((post) => {
          return post.table;
        })
        .filter((table) => {
          return table !== LIST_RPC;
        })
        .slice(-5),
      getExecutionBodies(posts, "finish")[0]?.p_outcome,
    ]).toEqual([
      [
        PRUNE_RPC,
        "rpc/rpc_pipeline_executions__record_scope",
        PRUNE_RPC,
        "rpc/rpc_pipeline_executions__record_scope",
        "rpc/rpc_pipeline_executions__finish",
      ],
      expect.objectContaining({ status: "succeeded" }),
    ]);
  });

  it("records a declined prune as cancelled, its retired scopes as skipped", async () => {
    vi.mocked(promptToConfirmReset).mockResolvedValueOnce(false);
    const posts = mockScopeRpcs([LIVE, RETIRED]);

    await pruneRetiredScopesCommand({
      name: "hdx",
      isDryRun: false,
      local: false,
    });

    const outcome = getExecutionBodies(posts, "finish")[0]?.p_outcome;
    expect([
      getExecutionBodies(posts, "record_scope").map((body) => {
        return body.p_scope;
      }),
      outcome,
    ]).toEqual([
      [
        expect.objectContaining({
          status: "skipped",
          listings_deleted: 2,
          listings_detached: 1,
          checkpoints_deleted: 1,
        }),
      ],
      expect.objectContaining({ status: "cancelled" }),
    ]);
    expect(outcome).not.toHaveProperty("listings_deleted");
  });

  it("records the scope it pruned, and the later one that failed, and fails", async () => {
    const posts = mockScopeRpcs([LIVE, RETIRED, OTHER_RETIRED]);
    const recordingFetch = vi.mocked(fetch);
    let realPruneCount = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init?: { body?: string }) => {
        const body = JSON.parse(init?.body ?? "null") as {
          p_is_dry_run?: boolean;
        } | null;
        const isRealPrune =
          input.includes(PRUNE_RPC) && body?.p_is_dry_run === false;
        realPruneCount += isRealPrune ? 1 : 0;
        if (isRealPrune && realPruneCount === 2) {
          posts.push({ table: PRUNE_RPC, body });
          return new Response("boom", { status: 500 });
        }
        return recordingFetch(input, init);
      }),
    );

    await expect(
      pruneRetiredScopesCommand({ name: "hdx", isDryRun: false, local: false }),
    ).rejects.toThrow();

    expect([
      getExecutionBodies(posts, "record_scope").map((body) => {
        return body.p_scope;
      }),
      getExecutionBodies(posts, "finish")[0]?.p_outcome,
    ]).toEqual([
      [
        expect.objectContaining({
          drive_key: RETIRED.drive_key,
          scope_key: RETIRED.scope_key,
          status: "succeeded",
        }),
        expect.objectContaining({
          drive_key: OTHER_RETIRED.drive_key,
          scope_key: OTHER_RETIRED.scope_key,
          status: "failed",
          error: expect.stringContaining("boom"),
          started_at: expect.any(String),
          finished_at: expect.any(String),
          listings_deleted: 0,
          listings_kept_in_use: 0,
          listings_detached: 0,
          checkpoints_deleted: 0,
        }),
      ],
      expect.objectContaining({ status: "failed" }),
    ]);
  });

  it("records a scoped prune with its scope argument", async () => {
    const posts = mockScopeRpcs([LIVE, RETIRED, OTHER_RETIRED]);

    await pruneRetiredScopesCommand({
      name: "hdx",
      scope: "all",
      isDryRun: true,
      local: false,
    });

    expect(getExecutionBodies(posts, "start")[0]?.p_execution).toMatchObject({
      is_scoped: true,
      arguments: { scope: "all", dryRun: true },
    });
  });

  it("records a succeeded execution with no scopes when nothing is retired", async () => {
    const posts = mockScopeRpcs([LIVE]);

    await pruneRetiredScopesCommand({
      name: "hdx",
      isDryRun: false,
      local: false,
    });

    expect([
      getExecutionBodies(posts, "start").length,
      getExecutionBodies(posts, "record_scope").length,
      getExecutionBodies(posts, "finish")[0]?.p_outcome,
    ]).toEqual([1, 0, expect.objectContaining({ status: "succeeded" })]);
  });

  it("records a failed prune with its error", async () => {
    vi.mocked(fetchLivePipelineScopes).mockRejectedValueOnce(
      new Error("server down"),
    );
    const posts = mockScopeRpcs([LIVE, RETIRED]);

    await expect(
      pruneRetiredScopesCommand({ name: "hdx", isDryRun: false, local: false }),
    ).rejects.toThrow("server down");

    expect(getExecutionBodies(posts, "finish")[0]?.p_outcome).toMatchObject({
      status: "failed",
      error: "server down",
    });
  });
});
