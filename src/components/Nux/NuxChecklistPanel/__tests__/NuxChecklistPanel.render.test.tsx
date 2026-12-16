// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NuxProgressClient } from "@/clients/NuxProgressClient/NuxProgressClient";
import {
  mountChatAside,
  renderNuxChecklistPanel,
} from "@/components/Nux/NuxChecklistPanel/__tests__/NuxChecklistPanel.fixtures";
import classes from "@/components/Nux/NuxChecklistPanel/NuxChecklistMilestoneRow/NuxChecklistMilestoneRow.module.css";
import { NUX_CHECKLIST_Z_INDEX } from "@/config/Theme";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { fireEvent, screen, waitFor } from "@/test-utils";
import type { NuxWorkspaceArtifacts } from "@/clients/NuxProgressClient/NuxProgressClient";

const WORKSPACE_ID = "00000000-0000-4000-8000-000000000001";
const TUTORIAL_DASHBOARD_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

let currentArtifacts: NuxWorkspaceArtifacts = {
  hasDataset: false,
  hasDashboard: false,
  hasPublishedDashboard: false,
  latestDashboardId: undefined,
};

vi.mock("@/clients/NuxProgressClient/NuxProgressClient", () => {
  return {
    NuxProgressClient: {
      useGetWorkspaceArtifacts: vi.fn(() => {
        return [currentArtifacts];
      }),
    },
  };
});

vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return { useCurrentWorkspace: vi.fn() };
});

describe("NuxChecklistPanel", () => {
  beforeEach(() => {
    currentArtifacts = {
      hasDataset: false,
      hasDashboard: false,
      hasPublishedDashboard: false,
      latestDashboardId: undefined,
    };
    vi.mocked(useCurrentWorkspace).mockReturnValue({
      id: WORKSPACE_ID,
      slug: "test-workspace",
    } as ReturnType<typeof useCurrentWorkspace>);
    vi.mocked(NuxProgressClient.useGetWorkspaceArtifacts).mockClear();
  });

  it("lists all four milestones when expanded", () => {
    renderNuxChecklistPanel({});
    expect(screen.getByText("Add your first dataset")).toBeInTheDocument();
    expect(
      screen.getByText("Share it with your workspace"),
    ).toBeInTheDocument();
    expect(screen.getByText("0 / 4")).toBeInTheDocument();
  });

  it("shows progress as milestones complete", () => {
    renderNuxChecklistPanel({
      completedMilestones: ["add_dataset", "run_query"],
    });
    expect(screen.getByText("2 / 4")).toBeInTheDocument();
  });

  it("collapses to a pill", () => {
    renderNuxChecklistPanel({ isPanelExpanded: false });
    expect(
      screen.queryByText("Add your first dataset"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Get started/ }),
    ).toBeInTheDocument();
  });

  it("sits above the tour overlay so the checklist is never dimmed", () => {
    const { container } = renderNuxChecklistPanel({});
    const panel = screen.getByTestId("nux-checklist");
    expect(getComputedStyle(panel).zIndex).toBe(String(NUX_CHECKLIST_Z_INDEX));
    // Portaled to document.body so a parent stacking context cannot trap it
    // under Joyride's overlay (which also portals to body).
    expect(container.contains(panel)).toBe(false);
    expect(document.body.contains(panel)).toBe(true);
  });

  it("slides left when the chat aside is visible", async () => {
    const aside = mountChatAside();
    try {
      renderNuxChecklistPanel({});
      await waitFor(() => {
        expect(screen.getByTestId("nux-checklist").style.right).toBe("396px");
      });
    } finally {
      aside.remove();
    }
  });

  it("docks to the corner when a product modal is open, even if chat is visible", async () => {
    const aside = mountChatAside();
    try {
      renderNuxChecklistPanel({}, vi.fn(), { withOpenProductModal: true });
      await waitFor(() => {
        expect(screen.getByTestId("nux-checklist").style.right).toBe("16px");
      });
    } finally {
      aside.remove();
    }
  });

  it("steps aside while a drawer is open, since drawers dock to its corner", async () => {
    renderNuxChecklistPanel({}, vi.fn(), { isDrawerOpen: true });
    await waitFor(() => {
      expect(screen.queryByTestId("nux-checklist")).not.toBeInTheDocument();
    });
  });

  it("hides its collapsed pill while a drawer is open", async () => {
    renderNuxChecklistPanel({ isPanelExpanded: false }, vi.fn(), {
      isDrawerOpen: true,
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: /Get started/ }),
      ).not.toBeInTheDocument();
    });
  });

  it("stays visible while a drawer is mounted but closed", () => {
    renderNuxChecklistPanel({}, vi.fn(), { isDrawerOpen: false });
    expect(screen.getByTestId("nux-checklist")).toBeInTheDocument();
  });

  it("renders nothing once every milestone is done", () => {
    renderNuxChecklistPanel({
      status: "completed",
      completedMilestones: [
        "add_dataset",
        "run_query",
        "build_dashboard",
        "share_dashboard",
      ],
    });
    expect(screen.queryByText(/Get started/)).not.toBeInTheDocument();
  });

  it("renders nothing once dismissed", () => {
    renderNuxChecklistPanel({ status: "dismissed" });
    expect(screen.queryByText(/Get started/)).not.toBeInTheDocument();
  });

  describe("milestone prerequisites", () => {
    it("opens the first milestone, which has no prerequisites", () => {
      const onOpenMilestone = vi.fn();
      renderNuxChecklistPanel({}, onOpenMilestone);
      fireEvent.click(
        screen.getByRole("button", { name: /Add your first dataset/ }),
      );
      expect(onOpenMilestone).toHaveBeenCalledWith("add_dataset");
    });

    it("does not open Ask your first question before a dataset is saved", () => {
      const onOpenMilestone = vi.fn();
      renderNuxChecklistPanel({}, onOpenMilestone);
      const row = screen.getByRole("button", {
        name: /Ask your first question/,
      });
      fireEvent.click(row);
      expect(onOpenMilestone).not.toHaveBeenCalled();
      expect(row).toHaveAttribute("aria-disabled", "true");
      expect(row).toHaveClass(classes.nuxChecklistMilestoneRowLocked!);
    });

    it("opens Ask your first question once add_dataset is complete", () => {
      const onOpenMilestone = vi.fn();
      renderNuxChecklistPanel(
        { completedMilestones: ["add_dataset"] },
        onOpenMilestone,
      );
      const row = screen.getByRole("button", {
        name: /Ask your first question/,
      });
      fireEvent.click(row);
      expect(onOpenMilestone).toHaveBeenCalledWith("run_query");
      expect(row).not.toHaveAttribute("aria-disabled", "true");
      expect(row).not.toHaveClass(classes.nuxChecklistMilestoneRowLocked!);
    });

    it("does not open Build dashboard before a query has succeeded", () => {
      const onOpenMilestone = vi.fn();
      renderNuxChecklistPanel({}, onOpenMilestone);
      const row = screen.getByRole("button", {
        name: /Build your first dashboard/,
      });
      fireEvent.click(row);
      expect(onOpenMilestone).not.toHaveBeenCalled();
      expect(row).toHaveAttribute("aria-disabled", "true");
      expect(row).toHaveClass(classes.nuxChecklistMilestoneRowLocked!);
    });

    it("opens Build dashboard once a query has succeeded", () => {
      const onOpenMilestone = vi.fn();
      renderNuxChecklistPanel(
        { completedMilestones: ["add_dataset", "run_query"] },
        onOpenMilestone,
      );
      const row = screen.getByRole("button", {
        name: /Build your first dashboard/,
      });
      fireEvent.click(row);
      expect(onOpenMilestone).toHaveBeenCalledWith("build_dashboard");
      expect(row).not.toHaveAttribute("aria-disabled", "true");
      expect(row).not.toHaveClass(classes.nuxChecklistMilestoneRowLocked!);
    });

    it("does not open Share until a dashboard has been saved", () => {
      const onOpenMilestone = vi.fn();
      renderNuxChecklistPanel(
        { completedMilestones: ["add_dataset", "run_query"] },
        onOpenMilestone,
      );
      fireEvent.click(
        screen.getByRole("button", { name: /Share it with your workspace/ }),
      );
      expect(onOpenMilestone).not.toHaveBeenCalled();
    });

    it("does not open Share when no dashboard exists", async () => {
      const onOpenMilestone = vi.fn();
      renderNuxChecklistPanel(
        {
          completedMilestones: ["add_dataset", "run_query", "build_dashboard"],
        },
        onOpenMilestone,
      );
      const row = screen.getByRole("button", {
        name: /Share it with your workspace/,
      });
      fireEvent.click(row);
      expect(onOpenMilestone).not.toHaveBeenCalled();
      expect(row).toHaveAttribute("aria-disabled", "true");
      expect(row).toHaveClass(classes.nuxChecklistMilestoneRowLocked!);
      fireEvent.focus(row);
      await waitFor(() => {
        expect(screen.getByRole("tooltip")).toHaveTextContent(
          "You can't go to this step until you create a new dashboard.",
        );
      });
    });

    it("opens Share once a dashboard exists again", () => {
      currentArtifacts = {
        ...currentArtifacts,
        hasDashboard: true,
        latestDashboardId: TUTORIAL_DASHBOARD_ID,
      };
      const onOpenMilestone = vi.fn();
      renderNuxChecklistPanel(
        {
          completedMilestones: ["add_dataset", "run_query", "build_dashboard"],
        },
        onOpenMilestone,
      );
      const row = screen.getByRole("button", {
        name: /Share it with your workspace/,
      });
      fireEvent.click(row);
      expect(onOpenMilestone).toHaveBeenCalledWith("share_dashboard");
      expect(row).not.toHaveAttribute("aria-disabled", "true");
      expect(row).not.toHaveClass(classes.nuxChecklistMilestoneRowLocked!);
    });
  });
});
