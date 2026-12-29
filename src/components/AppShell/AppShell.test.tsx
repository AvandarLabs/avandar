import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("$/db/supabase/AvaSupabase", () => {
  const fail = vi.fn(() => {
    throw new Error("Unexpected Supabase read");
  });
  return {
    AvaSupabase: {
      db: () => {
        return { from: fail, rpc: fail };
      },
    },
  };
});

import { AppShell } from "@/components/AppShell/AppShell";
import { render, screen } from "@/test-utils";
import type { Workspace } from "$/models/Workspace/Workspace";

vi.mock("@/components/AppShell/Navbar/Navbar", () => {
  return {
    Navbar: () => {
      return createElement("nav", { "data-testid": "navbar" });
    },
  };
});

vi.mock("@/components/JobProgressPanel/JobProgressPanel", () => {
  return {
    JobProgressPanel: () => {
      return createElement("div", { "data-testid": "job-progress-panel" });
    },
  };
});

vi.mock(
  "@/components/BackgroundJobsReattacher/BackgroundJobsReattacher",
  () => {
    return {
      BackgroundJobsReattacher: () => {
        return createElement("div", {
          "data-testid": "background-jobs-reattacher",
        });
      },
    };
  },
);

describe("AppShell", () => {
  it("mounts exactly one reattacher and one progress panel in the workspace-less shell", () => {
    render(
      <AppShell navbarLinks={[]} showChatPanel={false}>
        <p>workspace-less shell</p>
      </AppShell>,
    );

    expect(screen.getByText("workspace-less shell")).toBeInTheDocument();
    expect(
      screen.getAllByTestId("background-jobs-reattacher"),
    ).toHaveLength(1);
    expect(screen.getAllByTestId("job-progress-panel")).toHaveLength(1);
  });

  it("mounts exactly one reattacher when a workspace is active", () => {
    const workspace = {
      id: "44444444-4444-4444-8444-444444444444",
      name: "Test Workspace",
      slug: "test-workspace",
    } as Workspace.T;

    render(
      <AppShell
        navbarLinks={[]}
        showChatPanel={false}
        currentWorkspace={workspace}
      >
        <p>workspace shell</p>
      </AppShell>,
    );

    expect(screen.getByText("workspace shell")).toBeInTheDocument();
    expect(
      screen.getAllByTestId("background-jobs-reattacher"),
    ).toHaveLength(1);
    expect(screen.getAllByTestId("job-progress-panel")).toHaveLength(1);
  });
});
