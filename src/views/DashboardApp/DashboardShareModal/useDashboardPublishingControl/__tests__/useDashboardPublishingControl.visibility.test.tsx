import {
  act,
} from "@testing-library/react";
import {
  describe,
  expect,
  it,
  vi,
} from "vitest";
import {
  createTestDashboard,
} from "./useDashboardPublishingControl.testFixtures";

import {
  controlState,
  publish,
  unpublish,
  notifyError,
  onShareableLimitReached,
  renderControl,
} from "./useDashboardPublishingControlMocks";

describe("useDashboardPublishingControl", () => {
  it("starts with the target equal to the persisted visibility", () => {
    const { result } = renderControl({ visibility: "public" });
    expect(result.current.targetVisibility).toBe("public");
    expect(result.current.actionKind).toBe("republish");
  });

  // New dashboards are `visibility: draft` with `is_restricted` defaulting
  // false, so General access already shows "Anyone in Dashboards". The publish
  // target has to match that on open: otherwise Publish stays disabled until
  // the user re-selects the option that is already selected.
  it("opens a workspace-shared draft ready to publish to the workspace", () => {
    const { result } = renderControl({
      visibility: "draft",
      isRestricted: false,
    });
    expect(result.current.targetVisibility).toBe("workspace");
    expect(result.current.actionKind).toBe("publish_workspace");
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({ visibility: "workspace" }),
    );
  });

  it("publishes to the workspace when the target is workspace", () => {
    const { result } = renderControl({ visibility: "draft" });
    act(() => {
      result.current.onGeneralAccessChange("workspace");
    });
    expect(result.current.actionKind).toBe("publish_workspace");
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).toHaveBeenCalledWith(
      expect.objectContaining({ visibility: "workspace" }),
    );
    expect(unpublish).not.toHaveBeenCalled();
  });

  it("unpublishes when the target is draft and the dashboard is published", () => {
    const { result } = renderControl({ visibility: "workspace" });
    act(() => {
      result.current.onGeneralAccessChange("private");
    });
    expect(result.current.actionKind).toBe("unpublish");
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(unpublish).toHaveBeenCalledWith(
      expect.objectContaining({
        dashboardId: createTestDashboard("workspace").id,
      }),
    );
    expect(publish).not.toHaveBeenCalled();
  });

  it("does nothing when there is no audience to publish to", () => {
    const { result } = renderControl({
      visibility: "draft",
      isRestricted: true,
    });
    act(() => {
      result.current.onPrimaryAction();
    });
    expect(publish).not.toHaveBeenCalled();
    expect(unpublish).not.toHaveBeenCalled();
  });

  // The UI gate is optimistic while its permission query is in flight, and the
  // count it caches is workspace-wide while the exemption is per dashboard, so
  // a publish elsewhere can leave it stale. These two pin what happens when the
  // database is therefore the thing that says no.
  it("reports the plan limit to its caller instead of a generic failure", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    renderControl({ visibility: "draft" });
    act(() => {
      controlState.publishOnError?.(
        Object.assign(
          new Error(
            "This workspace's plan allows 1 shared or public dashboard(s)",
          ),
          {
            name: "PostgrestError",
            code: "42501",
            details: null,
            hint: "shareable_dashboard_limit",
          },
        ),
      );
    });
    expect(onShareableLimitReached).toHaveBeenCalledTimes(1);
    // "Please try again" would be false: no retry succeeds on this plan.
    expect(notifyError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("shows the generic failure for a publish error on a draft", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    renderControl({ visibility: "draft" });
    act(() => {
      controlState.publishOnError?.(new Error("network unreachable"));
    });
    expect(onShareableLimitReached).not.toHaveBeenCalled();
    expect(notifyError).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });
});

await vi.hoisted(async () => {
  await import("./useDashboardPublishingControlMocks");
});
