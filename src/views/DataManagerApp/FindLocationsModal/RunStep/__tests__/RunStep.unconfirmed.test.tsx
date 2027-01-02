/** Runs that may have started, and windows that change meanwhile. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, screen, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import {
  TEST_DATASET_ID,
  TEST_JOB_ID,
  TEST_USER_ID,
  TEST_WORKSPACE_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { resetFindLocationsTestState } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { createFakeServices } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import {
  agreeAndGoToRun,
  loseReplyOnce,
  makeHeldStart,
  openRun,
  press,
  waitForSentStart,
} from "@/views/DataManagerApp/FindLocationsModal/RunStep/__tests__/RunStep.fixtures";
import type {
  FindLocationsServices,
  LocationsRunOwner,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

/** The session and access of the window the person agrees in. */
const AGREEING_OWNER: LocationsRunOwner = {
  ticket: {
    scope: { platform: "web", userId: TEST_USER_ID, generation: 1 },
    revision: 1,
  },
  workspaceId: TEST_WORKSPACE_ID,
  datasetId: TEST_DATASET_ID,
  accessToken: "made-up access",
};

beforeEach(() => {
  vi.spyOn(Logger, "warn").mockImplementation(() => {});
});

afterEach(() => {
  resetFindLocationsTestState();
  vi.restoreAllMocks();
});

describe("when the run may have started", () => {
  /** Presses start, and loses both the reply and the running jobs. */
  async function _loseTrackOfRun() {
    const opened = openRun({
      services: {
        startRun: loseReplyOnce(),
        refreshRunningJobs: vi
          .fn<FindLocationsServices["refreshRunningJobs"]>()
          .mockRejectedValueOnce(new Error("offline"))
          .mockResolvedValue(undefined),
      },
    });
    press("Find locations");
    await screen.findByRole("button", { name: "Check again" });
    return opened;
  }

  function _getStartButton(): HTMLElement {
    return screen.getByRole("button", { name: "Find locations" });
  }

  it("lets the person start again once the running jobs were read", async () => {
    const { onRunStarted, services } = openRun({
      services: { startRun: loseReplyOnce() },
    });

    press("Find locations");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "We could not confirm that the run started",
    );
    expect(services.refreshRunningJobs).toHaveBeenCalledTimes(1);
    expect(_getStartButton()).toBeEnabled();
    expect(onRunStarted).not.toHaveBeenCalled();
  });

  it("cannot start again until the running jobs were read", async () => {
    const { services } = await _loseTrackOfRun();
    expect(_getStartButton()).toBeDisabled();

    press("Check again");

    await waitFor(() => {
      expect(_getStartButton()).toBeEnabled();
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "its progress shows at the bottom left of the page",
    );
    expect(services.startRun).toHaveBeenCalledTimes(1);
  });

  it("stays blocked when checking again fails", async () => {
    const { services } = await _loseTrackOfRun();
    vi.mocked(services.refreshRunningJobs).mockRejectedValueOnce(
      new Error("offline"),
    );

    press("Check again");

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Check again" })).toBeEnabled();
    });
    expect(services.refreshRunningJobs).toHaveBeenCalledTimes(2);
    expect(_getStartButton()).toBeDisabled();
  });

  it("stays blocked after going back and forward", async () => {
    await _loseTrackOfRun();

    press("Back");
    press("Next");

    expect(_getStartButton()).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Check again" }),
    ).toBeInTheDocument();
  });

  it("stays blocked under a new agreement until the running jobs were read", async () => {
    await _loseTrackOfRun();
    press("Back");
    press("Choose again");
    agreeAndGoToRun();
    expect(_getStartButton()).toBeDisabled();

    press("Check again");

    await waitFor(() => {
      expect(_getStartButton()).toBeEnabled();
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "We could not confirm that the run started",
    );
  });

  it("sends nothing by itself on focus or reconnecting", async () => {
    const { changeContext, services } = await _loseTrackOfRun();

    fireEvent.focus(window);
    fireEvent(window, new Event("online"));
    changeContext({});

    expect(services.startRun).toHaveBeenCalledTimes(1);
    expect(services.refreshRunningJobs).toHaveBeenCalledTimes(1);
  });

  it("shows nothing about it to another session", async () => {
    const { changeContext } = await _loseTrackOfRun();

    changeContext({ userId: "another person", services: createFakeServices() });
    press("Choose again");
    agreeAndGoToRun();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(_getStartButton()).toBeEnabled();
  });
});

describe("when the window changes while the start is pending", () => {
  it("still reports the run after the window closed", async () => {
    const { startRun, accept } = makeHeldStart();
    const { onRunStarted, services } = openRun({ services: { startRun } });
    press("Find locations");
    await waitForSentStart(services);

    cleanup();
    await accept();

    expect(onRunStarted.mock.calls).toStrictEqual([[TEST_JOB_ID]]);
  });

  it("reports the session the person agreed in, not the one the window has now", async () => {
    const { startRun, accept } = makeHeldStart();
    const { changeContext, onRunStarted, services } = openRun({
      services: { startRun },
    });
    changeContext({ runOwner: AGREEING_OWNER });
    press("Find locations");

    changeContext({
      runOwner: { ...AGREEING_OWNER, accessToken: "a later access" },
    });
    await waitForSentStart(services);
    await accept();

    expect(onRunStarted.mock.calls).toStrictEqual([
      [TEST_JOB_ID, AGREEING_OWNER],
    ]);
  });

  it("reports nothing and leaves the window open for another person", async () => {
    const { startRun, accept } = makeHeldStart();
    const { changeContext, onClose, onRunStarted, services } = openRun({
      services: { startRun },
    });
    press("Find locations");
    await waitForSentStart(services);

    vi.mocked(services.isOwnerCurrent).mockReturnValue(false);
    changeContext({ userId: "another person", services: createFakeServices() });
    await accept();

    expect(onRunStarted).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("reports the run and closes when the same person's access was renewed", async () => {
    const { startRun, accept } = makeHeldStart();
    const { changeContext, onClose, onRunStarted, services } = openRun({
      services: { startRun },
    });
    press("Find locations");
    await waitForSentStart(services);

    changeContext({ services: createFakeServices() });
    await accept();

    expect(onRunStarted).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
