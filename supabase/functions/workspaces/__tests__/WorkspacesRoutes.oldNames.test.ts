import {
  acceptInvite,
  getSentWrites,
} from "@sbfn/workspaces/__tests__/WorkspacesRoutes.fixtures.ts";
import { describe, expect, it, vi } from "vitest";

// These modules read the Deno runtime or reach other services when loaded.
vi.mock("@sbfn/_shared/MiniServer/MiniServer.ts", async () => {
  const { makeMiniServerStandIn } =
    await import("@sbfn/workspaces/__tests__/WorkspacesRoutes.fixtures.ts");
  return makeMiniServerStandIn();
});
vi.mock("@sbfn/workspaces/[workspaceId].delete.ts", () => {
  return { DeleteWorkspace: {} };
});
vi.mock("@sbfn/subscriptions/services/hasSubscriptionPermission.ts", () => {
  return { hasSubscriptionPermission: vi.fn() };
});
vi.mock("$/EmailClient/EmailClient.tsx", () => {
  return { EmailClient: {} };
});

const { WorkspacesRoutes } =
  await import("@sbfn/workspaces/WorkspacesRoutes.ts");

describe("WorkspacesRoutes /invites/:inviteId/accept", () => {
  it("saves nothing when an override names an old app name", async () => {
    const { result, sent } = await acceptInvite({
      routes: WorkspacesRoutes,
      roleOverrides: [{ app: "dashboards", role: "viewer" }],
    });

    await expect(result).rejects.toMatchObject({
      issues: [{ path: ["role_overrides", 0, "app"] }],
    });
    expect(getSentWrites(sent)).toEqual([]);
  });
});
