/** Scoped-reset tests for `resetPipelineCommand` with `--scope`. */

import { AvaEnv } from "@ava-cli/AvaEnv/AvaEnv";
import { resetPipelineCommand } from "@ava-cli/PipelineCli/ResetPipelineCli/ResetPipelineCli";
import {
  promptForInUseListingsChoice,
  promptToConfirmReset,
} from "@ava-cli/PipelineCli/ResetPipelineCli/resetPipelinePrompts";
import { Acclimate } from "@avandar/acclimate";
import { propEq } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_URL,
  getCatalogChanges,
  getDeletes,
  getExecutionBody,
  getPruneCalls,
  IN_USE_ROW,
  mockPostgrest,
  NO_PRUNE,
  PRUNE_RPC,
} from "./ResetPipelineCli.fixtures";

vi.mock("@ava-cli/PipelineCli/ResetPipelineCli/resetPipelinePrompts", () => {
  return {
    promptToConfirmReset: vi.fn(async () => {
      return true;
    }),
    promptForInUseListingsChoice: vi.fn(async () => {
      return "keep";
    }),
  };
});

describe("resetPipelineCommand (with --scope)", () => {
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

  it("rejects an invalid scope key before any request", async () => {
    const requests = mockPostgrest({ listingCount: 0 });

    await expect(
      resetPipelineCommand({ name: "hdx", scope: "Format CSV" }),
    ).rejects.toThrow("Invalid scope key: Format CSV");
    expect(requests).toEqual([]);
  });

  it("prunes the scope on every drive once confirmed", async () => {
    const requests = mockPostgrest({
      listingCount: 0,
      pruneCounts: {
        ...NO_PRUNE,
        listings_deleted: 3,
        checkpoints_deleted: 1,
      },
    });

    await resetPipelineCommand({ name: "hdx", scope: "format:parquet" });

    const calls = getPruneCalls(requests);
    expect(
      calls.map((request) => {
        return [request.table, request.body];
      }),
    ).toEqual([
      [
        "rpc/rpc_data_catalog_listings__prune_pipeline_scope",
        {
          p_pipeline_name: "hdx",
          p_scope_key: "format:parquet",
          p_drive_key: null,
          p_is_dry_run: true,
        },
      ],
      [
        "rpc/rpc_data_catalog_listings__prune_pipeline_scope",
        {
          p_pipeline_name: "hdx",
          p_scope_key: "format:parquet",
          p_drive_key: null,
          p_is_dry_run: false,
        },
      ],
    ]);
  });

  it("changes nothing when the scope has nothing to prune", async () => {
    const requests = mockPostgrest({ listingCount: 0 });

    await resetPipelineCommand({ name: "hdx", scope: "format:parquet" });

    expect([
      vi.mocked(promptToConfirmReset).mock.calls.length,
      getPruneCalls(requests).length,
    ]).toEqual([0, 1]);
  });

  it("keeps the workspace datasets of in-use listings when asked to", async () => {
    vi.mocked(promptForInUseListingsChoice).mockResolvedValueOnce("keep");
    const requests = mockPostgrest({
      listingCount: 0,
      inUseRows: [IN_USE_ROW],
      pruneCounts: { ...NO_PRUNE, listings_kept_in_use: 1 },
    });

    await resetPipelineCommand({ name: "hdx", scope: "format:parquet" });

    expect(
      getCatalogChanges(requests).map((request) => {
        return `${request.method} ${request.table}`;
      }),
    ).toEqual([
      "POST rpc/rpc_data_catalog_listings__prune_pipeline_scope",
      "POST rpc/rpc_data_catalog_listings__prune_pipeline_scope",
    ]);
  });

  it("changes nothing when the reset is declined", async () => {
    vi.mocked(promptToConfirmReset).mockResolvedValueOnce(false);
    const requests = mockPostgrest({
      listingCount: 0,
      pruneCounts: { ...NO_PRUNE, listings_deleted: 3 },
    });

    await resetPipelineCommand({ name: "hdx", scope: "format:parquet" });

    expect([
      getPruneCalls(requests).length,
      getDeletes(requests).length,
    ]).toEqual([1, 0]);
  });

  it("deletes the workspace datasets of in-use listings first when asked to", async () => {
    vi.mocked(promptForInUseListingsChoice).mockResolvedValueOnce("delete");
    const requests = mockPostgrest({
      listingCount: 0,
      inUseRows: [IN_USE_ROW],
      pruneCounts: { ...NO_PRUNE, listings_kept_in_use: 1 },
    });

    await resetPipelineCommand({ name: "hdx", scope: "format:parquet" });

    const inUseLookup = requests.find(propEq("table", "datasets__open_data"));
    expect([
      inUseLookup?.params.get("data_catalog_listings.pipeline_scope_keys"),
      getCatalogChanges(requests).map((request) => {
        return `${request.method} ${request.table}`;
      }),
    ]).toEqual([
      "eq.{format:parquet}",
      [
        "POST rpc/rpc_data_catalog_listings__prune_pipeline_scope",
        "DELETE datasets",
        "POST rpc/rpc_data_catalog_listings__prune_pipeline_scope",
      ],
    ]);
  });

  it("records a scope reset with the counts it applied", async () => {
    const requests = mockPostgrest({
      listingCount: 0,
      pruneCounts: {
        ...NO_PRUNE,
        listings_deleted: 3,
        checkpoints_deleted: 1,
      },
    });

    await resetPipelineCommand({ name: "hdx", scope: "format:parquet" });

    expect([
      getExecutionBody(requests, "start")?.p_execution,
      getExecutionBody(requests, "finish")?.p_outcome,
    ]).toEqual([
      expect.objectContaining({
        is_scoped: true,
        arguments: { scope: "format:parquet" },
      }),
      expect.objectContaining({
        status: "succeeded",
        listings_deleted: 3,
        checkpoints_deleted: 1,
        workspace_datasets_deleted: 0,
      }),
    ]);
  });

  it("records a declined scope reset as cancelled, with the counts it showed", async () => {
    vi.mocked(promptToConfirmReset).mockResolvedValueOnce(false);
    const requests = mockPostgrest({
      listingCount: 0,
      pruneCounts: { ...NO_PRUNE, listings_deleted: 3 },
    });

    await resetPipelineCommand({ name: "hdx", scope: "format:parquet" });

    expect(getExecutionBody(requests, "finish")?.p_outcome).toMatchObject({
      status: "cancelled",
      listings_deleted: 3,
    });
  });

  it("records the workspace datasets a failed scope reset deleted", async () => {
    vi.mocked(promptForInUseListingsChoice).mockResolvedValueOnce("delete");
    const requests = mockPostgrest({
      listingCount: 0,
      inUseRows: [IN_USE_ROW, { ...IN_USE_ROW, dataset_id: "dataset-2" }],
      pruneCounts: { ...NO_PRUNE, listings_kept_in_use: 1 },
      isFailing: (request) => {
        return (
          request.table === PRUNE_RPC &&
          (request.body as { p_is_dry_run: boolean }).p_is_dry_run === false
        );
      },
    });

    await expect(
      resetPipelineCommand({ name: "hdx", scope: "format:parquet" }),
    ).rejects.toThrow("500");

    expect(getExecutionBody(requests, "finish")?.p_outcome).toMatchObject({
      status: "failed",
      listings_deleted: 0,
      checkpoints_deleted: 0,
      workspace_datasets_deleted: 2,
    });
  });

  it("records the workspace datasets a scope reset deleted", async () => {
    vi.mocked(promptForInUseListingsChoice).mockResolvedValueOnce("delete");
    const requests = mockPostgrest({
      listingCount: 0,
      inUseRows: [IN_USE_ROW, { ...IN_USE_ROW, dataset_id: "dataset-2" }],
      pruneCounts: { ...NO_PRUNE, listings_kept_in_use: 1 },
    });

    await resetPipelineCommand({ name: "hdx", scope: "format:parquet" });

    expect(getExecutionBody(requests, "finish")?.p_outcome).toMatchObject({
      status: "succeeded",
      workspace_datasets_deleted: 2,
    });
  });
});
