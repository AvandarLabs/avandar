import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPartialDoubleForTest } from "$/test-utils/createPartialDoubleForTest";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { WorkspaceGeneralTab } from "@/views/WorkspaceSettingsPage/WorkspaceGeneralTab/WorkspaceGeneralTab";
import type { Workspace } from "$/models/Workspace/Workspace";

const mocks = vi.hoisted(() => {
  return { updateWorkspace: vi.fn() };
});

vi.mock("@/clients/WorkspaceClient", () => {
  return {
    WorkspaceClient: {
      useUpdate: () => {
        return [mocks.updateWorkspace, false];
      },
      QueryKeys: {
        getWorkspacesOfCurrentUser: () => {
          return ["workspaces"];
        },
      },
    },
  };
});

vi.mock("@/views/WorkspaceSettingsPage/WorkspaceDangerZone", () => {
  return {
    WorkspaceDangerZone: () => {
      return null;
    },
  };
});

const WORKSPACE = createPartialDoubleForTest<Workspace.WithSubscription>({
  id: "workspace-1" as Workspace.Id,
  name: "County health",
  updatedAt: "2026-11-01T00:00:00.000Z",
});

function _tab(workspace: Workspace.WithSubscription): JSX.Element {
  return <WorkspaceGeneralTab workspace={workspace} isWorkspaceOwner={false} />;
}

function _rename(name: string): void {
  fireEvent.change(screen.getByRole("textbox", { name: /Workspace Name/ }), {
    target: { value: name },
  });
  fireEvent.click(screen.getByRole("button"));
}

describe("WorkspaceGeneralTab", () => {
  beforeEach(() => {
    mocks.updateWorkspace.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renames the workspace that the form began with when it refreshes", async () => {
    const { rerender } = render(_tab(WORKSPACE));
    rerender(
      _tab({
        ...WORKSPACE,
        name: "Renamed by a colleague",
        updatedAt: "2026-11-02T00:00:00.000Z",
      }),
    );
    _rename("State health");
    await waitFor(() => {
      expect(mocks.updateWorkspace).toHaveBeenCalledTimes(1);
    });
    expect(mocks.updateWorkspace.mock.calls[0]?.[0]).toEqual({
      from: WORKSPACE,
      data: { name: "State health" },
    });
  });

  it("renames again from the workspace that the last save returned", async () => {
    const saved = { ...WORKSPACE, name: "State health" };
    render(_tab(WORKSPACE));
    _rename("State health");
    await waitFor(() => {
      expect(mocks.updateWorkspace).toHaveBeenCalledTimes(1);
    });
    act(() => {
      mocks.updateWorkspace.mock.calls[0]?.[1]?.onSuccess(saved);
    });
    _rename("State health department");
    await waitFor(() => {
      expect(mocks.updateWorkspace).toHaveBeenCalledTimes(2);
    });
    expect(mocks.updateWorkspace.mock.calls[1]?.[0].from).toEqual(saved);
  });

  it("shows the name of another workspace that is opened", () => {
    const { rerender } = render(_tab(WORKSPACE));
    rerender(
      _tab({
        ...WORKSPACE,
        id: "workspace-2" as Workspace.Id,
        name: "City health",
      }),
    );
    expect(screen.getByRole("textbox", { name: /Workspace Name/ })).toHaveValue(
      "City health",
    );
  });
});
