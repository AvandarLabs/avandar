/** Execution-record tests for `resetPipelineCommand`. */

import { AvaEnv } from "@ava-cli/AvaEnv/AvaEnv";
import { resetPipelineCommand } from "@ava-cli/PipelineCli/ResetPipelineCli/ResetPipelineCli";
import {
  promptForInUseListingsChoice,
  promptToConfirmReset,
} from "@ava-cli/PipelineCli/ResetPipelineCli/resetPipelinePrompts";
import { Acclimate } from "@avandar/acclimate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  API_URL,
  getCombinedLogs,
  getDeletes,
  getExecutionBody,
  IN_USE_ROW,
  mockPostgrest,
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

describe("resetPipelineCommand (execution records)", () => {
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

  it("records a confirmed reset with what it deleted", async () => {
    const requests = mockPostgrest({
      listingCount: 3,
      checkpointCount: 2,
      inUseRows: [IN_USE_ROW],
    });

    await resetPipelineCommand({ name: "socrata" });

    expect([
      getExecutionBody(requests, "start")?.p_execution,
      getExecutionBody(requests, "finish")?.p_outcome,
    ]).toEqual([
      expect.objectContaining({
        pipeline_name: "socrata",
        command: "reset",
        is_dry_run: false,
        is_scoped: false,
        arguments: {},
        invoked_via: "cli_local",
      }),
      expect.objectContaining({
        status: "succeeded",
        listings_deleted: 3,
        listings_kept_in_use: 1,
        listings_detached: 0,
        checkpoints_deleted: 2,
        workspace_datasets_deleted: 0,
      }),
    ]);
  });

  it("records a declined reset as cancelled, with no deletions", async () => {
    vi.mocked(promptToConfirmReset).mockResolvedValueOnce(false);
    const requests = mockPostgrest({ listingCount: 3 });

    await resetPipelineCommand({ name: "socrata" });

    expect(getExecutionBody(requests, "finish")?.p_outcome).toEqual({
      status: "cancelled",
      error: null,
      finished_at: expect.any(String),
      setup_ms: 0,
    });
  });

  it("records a reset with nothing to delete as succeeded", async () => {
    const requests = mockPostgrest({ listingCount: 0 });

    await resetPipelineCommand({ name: "socrata" });

    expect(getExecutionBody(requests, "finish")?.p_outcome).toMatchObject({
      status: "succeeded",
    });
  });

  it("records a failed reset with its error", async () => {
    const requests = mockPostgrest({
      listingCount: 3,
      inUseRows: Array.from({ length: 1000 }, (_, index) => {
        return { ...IN_USE_ROW, dataset_id: `dataset-${index}` };
      }),
    });

    await expect(resetPipelineCommand({ name: "socrata" })).rejects.toThrow();

    expect(getExecutionBody(requests, "finish")?.p_outcome).toMatchObject({
      status: "failed",
      error: expect.stringContaining("1000-row limit"),
    });
  });

  it("records the workspace datasets a reset deleted when asked to delete all", async () => {
    vi.mocked(promptForInUseListingsChoice).mockResolvedValueOnce("delete");
    const requests = mockPostgrest({
      listingCount: 3,
      inUseRows: [IN_USE_ROW, { ...IN_USE_ROW, dataset_id: "dataset-2" }],
    });

    await resetPipelineCommand({ name: "socrata" });

    expect(getExecutionBody(requests, "finish")?.p_outcome).toMatchObject({
      status: "succeeded",
      listings_kept_in_use: 0,
      workspace_datasets_deleted: 2,
    });
  });

  it("records the deletions a failed reset made before it failed", async () => {
    vi.mocked(promptForInUseListingsChoice).mockResolvedValueOnce("delete");
    const requests = mockPostgrest({
      listingCount: 3,
      checkpointCount: 2,
      inUseRows: [IN_USE_ROW, { ...IN_USE_ROW, dataset_id: "dataset-2" }],
      isFailing: (request) => {
        return (
          request.method === "DELETE" &&
          request.table === "data_catalog_listings"
        );
      },
    });

    await expect(resetPipelineCommand({ name: "socrata" })).rejects.toThrow(
      "500",
    );

    expect(getExecutionBody(requests, "finish")?.p_outcome).toMatchObject({
      status: "failed",
      listings_deleted: 0,
      listings_kept_in_use: 0,
      checkpoints_deleted: 2,
      workspace_datasets_deleted: 2,
    });
  });

  it("still deletes everything when recording the reset fails", async () => {
    const requests = mockPostgrest({
      listingCount: 3,
      executionRpcStatus: 404,
    });

    await expect(
      resetPipelineCommand({ name: "socrata" }),
    ).resolves.toBeUndefined();

    expect([
      getDeletes(requests).map((request) => {
        return request.table;
      }),
      getCombinedLogs(),
    ]).toEqual([
      ["pipeline_scope_checkpoints", "data_catalog_listings"],
      expect.stringContaining("Could not record the start"),
    ]);
  });
});
