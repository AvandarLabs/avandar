import { describe, expect, it } from "vitest";
import { INITIAL_NUX_STATE } from "@/components/Nux/NuxStateManager/initialNuxState";
import { nuxActions } from "@/components/Nux/NuxStateManager/nuxActions/nuxActions";
import type { NuxProgress } from "$/models/NuxProgress/NuxProgress";
import type { NuxAppState } from "@/components/Nux/NuxStateManager/NuxAppState.types";

const HYDRATED: NuxAppState = {
  ...INITIAL_NUX_STATE,
  progressId: "11111111-1111-4111-8111-111111111111" as NuxProgress.Id,
  status: "not_started",
  isHydrated: true,
  isCatchUpSuppressed: false,
};

describe("nuxActions.startTour", () => {
  it("marks the tutorial offered and opens the first unfinished milestone", () => {
    const nextState = nuxActions.startTour(HYDRATED);
    expect(nextState.status).toBe("in_progress");
    expect(nextState.activeMilestoneKey).toBe("add_dataset");
    expect(nextState.activeStepIndex).toBe(0);
    expect(nextState.isPanelExpanded).toBe(true);
  });

  it("opens the first unfinished milestone, not always the first", () => {
    const nextState = nuxActions.startTour({
      ...HYDRATED,
      completedMilestones: ["add_dataset"],
    });
    expect(nextState.activeMilestoneKey).toBe("run_query");
  });
});

describe("nuxActions.declineInvite", () => {
  it("marks the tutorial offered without opening anything", () => {
    const nextState = nuxActions.declineInvite(HYDRATED);
    expect(nextState.status).toBe("in_progress");
    expect(nextState.activeMilestoneKey).toBeUndefined();
    expect(nextState.isPanelExpanded).toBe(false);
  });
});

describe("nuxActions.restart", () => {
  it("clears progress and reopens the first milestone", () => {
    const nextState = nuxActions.restart({
      ...HYDRATED,
      status: "completed",
      completedMilestones: [
        "add_dataset",
        "run_query",
        "build_dashboard",
        "share_dashboard",
      ],
    });
    expect(nextState.status).toBe("in_progress");
    expect(nextState.completedMilestones).toEqual([]);
    expect(nextState.activeMilestoneKey).toBe("add_dataset");
  });

  it("suppresses artifact catch-up so replay is not immediately re-ticked", () => {
    const nextState = nuxActions.restart({
      ...HYDRATED,
      status: "completed",
      completedMilestones: [
        "add_dataset",
        "run_query",
        "build_dashboard",
        "share_dashboard",
      ],
    });
    expect(nextState.isCatchUpSuppressed).toBe(true);
    expect(nextState.completedMilestones).toEqual([]);
  });

  it("clears userUnmarkedMilestones", () => {
    const nextState = nuxActions.restart({
      ...HYDRATED,
      userUnmarkedMilestones: ["add_dataset"],
    });
    expect(nextState.userUnmarkedMilestones).toEqual([]);
  });
});

describe("nuxActions.hydrate", () => {
  it("seeds isCatchUpSuppressed from the persisted row", () => {
    const nextState = nuxActions.hydrate(INITIAL_NUX_STATE, {
      progressId: HYDRATED.progressId!,
      status: "in_progress",
      completedMilestones: [],
      isCatchUpSuppressed: true,
    });
    expect(nextState.isCatchUpSuppressed).toBe(true);
  });
});

describe("nuxActions.dismiss", () => {
  it("hides everything", () => {
    const nextState = nuxActions.dismiss({
      ...HYDRATED,
      activeMilestoneKey: "run_query",
    });
    expect(nextState.status).toBe("dismissed");
    expect(nextState.activeMilestoneKey).toBeUndefined();
    expect(nextState.isPanelExpanded).toBe(false);
  });
});
