import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createExpectedGeocodeBinding } from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import { act, screen } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import { makeSavedSettings } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { resetFindLocationsTestState } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import {
  agreeAndGoToRun,
  loseReplyOnce,
  makeHeldStart,
  openRun,
  press,
  refuseWith,
  waitForSentStart,
} from "@/views/DataManagerApp/FindLocationsModal/RunStep/__tests__/RunStep.fixtures";

const NEWER = "2026-12-20T11:00:00.000001+00:00";
const OLDER = "2026-12-20T09:00:00+00:00";

beforeEach(() => {
  vi.spyOn(Logger, "warn").mockImplementation(() => {});
});

afterEach(() => {
  resetFindLocationsTestState();
  vi.restoreAllMocks();
});

function _startButton(): HTMLElement {
  return screen.getByRole("button", { name: "Find locations" });
}

/** Presses the disabled start button and lets anything it sent settle. */
async function _pressStart(): Promise<void> {
  press("Find locations");
  await act(async () => {});
}

describe("when the agreement ends on the run page", () => {
  it.each(["geocoding_settings_changed", "no_binding"] as const)(
    "sends one start after a %s refusal, until the person agrees again",
    async (kind) => {
      const { services } = openRun({
        services: { startRun: refuseWith({ kind }) },
      });
      press("Find locations");
      await screen.findByRole("alert");

      expect(_startButton()).toBeDisabled();
      await _pressStart();
      expect(services.startRun).toHaveBeenCalledTimes(1);
      expect(screen.getAllByRole("alert")).toHaveLength(1);

      press("Back");
      press("Choose again");
      agreeAndGoToRun();
      expect(_startButton()).toBeEnabled();
      await _pressStart();
      expect(services.startRun).toHaveBeenCalledTimes(2);
    },
  );

  it.each([
    { change: "newer settings are read", settings: [NEWER] },
    { change: "older settings follow newer ones", settings: [NEWER, OLDER] },
  ])("sends nothing once $change", async ({ settings }) => {
    const { changeContext, services } = openRun();

    settings.forEach((updatedAt) => {
      changeContext({ saved: makeSavedSettings({ updatedAt }) });
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The address settings changed",
    );
    expect(_startButton()).toBeDisabled();
    await _pressStart();
    expect(services.startRun).not.toHaveBeenCalled();
  });

  it("sends nothing once the shown settings are removed", async () => {
    const own = makeSavedSettings();
    const { changeContext, services } = openRun({
      agreed: { expectedBinding: createExpectedGeocodeBinding(own) },
    });

    changeContext({ saved: own });
    expect(_startButton()).toBeEnabled();
    changeContext({ saved: undefined });

    expect(_startButton()).toBeDisabled();
    await _pressStart();
    expect(services.startRun).not.toHaveBeenCalled();
  });

  it("goes on while older settings, then none, are shown", () => {
    const { changeContext } = openRun();

    changeContext({ saved: makeSavedSettings({ updatedAt: OLDER }) });
    changeContext({ saved: undefined });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(_startButton()).toBeEnabled();
  });

  it("does not hide a start already under way", async () => {
    const { accept, startRun } = makeHeldStart();
    const { changeContext, onClose, services } = openRun({
      services: { startRun },
    });
    press("Find locations");
    await waitForSentStart(services);

    changeContext({ saved: makeSavedSettings({ updatedAt: NEWER }) });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(_startButton()).toHaveAttribute("data-loading", "true");
    await accept();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps an unanswered start unknown, and still checks for it", async () => {
    const { changeContext, services } = openRun({
      services: {
        startRun: loseReplyOnce(),
        refreshRunningJobs: vi
          .fn()
          .mockRejectedValueOnce(new Error("offline"))
          .mockResolvedValue(undefined),
      },
    });
    press("Find locations");
    await screen.findByRole("alert");

    changeContext({ saved: makeSavedSettings({ updatedAt: NEWER }) });

    const messages = screen.getAllByRole("alert");
    expect(messages).toHaveLength(2);
    press("Check again");
    await act(async () => {});
    expect(services.refreshRunningJobs).toHaveBeenCalledTimes(2);
    expect(_startButton()).toBeDisabled();
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(services.startRun).toHaveBeenCalledTimes(1);
  });
});
