import { beforeEach, expect, it, vi } from "vitest";
import { decideIfDataCanCrossBoundary } from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import { approveValuesForHostedModel } from "./approveValuesForHostedModel";
import type { Workspace } from "$/models/Workspace/Workspace";

vi.mock("@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary");

const WORKSPACE_ID = "workspace-1" as Workspace.Id;

beforeEach(() => {
  vi.mocked(decideIfDataCanCrossBoundary).mockReset();
});

it.each([
  { values: [], userId: "user-1", approved: true },
  { values: [], userId: undefined, approved: true },
  { values: ["Ohio"], userId: undefined, approved: false },
])(
  "returns $approved without requesting consent for $values and $userId",
  async ({ values, userId, approved }) => {
    await expect(
      approveValuesForHostedModel({
        request: { values, reason: "query_filter" },
        workspaceId: WORKSPACE_ID,
        userId,
      }),
    ).resolves.toBe(approved);
    expect(decideIfDataCanCrossBoundary).not.toHaveBeenCalled();
  },
);

it("asks for consent with the exact values, audit context, and cancellation signal", async () => {
  vi.mocked(decideIfDataCanCrossBoundary).mockResolvedValue({
    approved: false,
    reason: "cancelled",
  });
  const { signal } = new AbortController();

  await expect(
    approveValuesForHostedModel({
      request: { values: ["Ohio", "Utah"], reason: "query_filter", signal },
      workspaceId: WORKSPACE_ID,
      userId: "user-1",
    }),
  ).resolves.toBe(false);
  expect(decideIfDataCanCrossBoundary).toHaveBeenCalledExactlyOnceWith({
    values: ["Ohio", "Utah"],
    text: "data_agent:query_filter:Ohio\u001fUtah",
    context: "discovery_clarification",
    workspaceId: WORKSPACE_ID,
    userId: "user-1",
    signal,
  });
});
