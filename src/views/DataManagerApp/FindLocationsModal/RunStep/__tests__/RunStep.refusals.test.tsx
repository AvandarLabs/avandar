/** What the run page does when a run is refused. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { JobWakeError } from "$/ServerApiClient";
import { GeocodeStartRefusedError } from "@/clients/jobs/BackgroundJobClient/GeocodeStartRefusedError";
import { screen, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import {
  CALLE_FALSA_CHAIN,
  TEST_JOB_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { resetFindLocationsTestState } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import {
  agreeAndGoToRun,
  openRun,
  press,
  refuseWith,
} from "@/views/DataManagerApp/FindLocationsModal/RunStep/__tests__/RunStep.fixtures";
import type { FindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

beforeEach(() => {
  vi.spyOn(Logger, "warn").mockImplementation(() => {});
});

afterEach(() => {
  resetFindLocationsTestState();
  vi.restoreAllMocks();
});

describe("when the run is refused", () => {
  it("says why and stays open", async () => {
    const { onClose, onRunStarted, services } = openRun({
      services: { startRun: refuseWith({ kind: "already_running" }) },
    });

    press("Find locations");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Already finding locations",
    );
    expect(services.startRun).toHaveBeenCalledTimes(1);
    expect(onRunStarted).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("starts on a second press after the session was renewed", async () => {
    const { onClose, services } = openRun({
      services: { startRun: refuseWith({ kind: "session_refreshed" }) },
    });
    press("Find locations");
    await screen.findByText("The run did not start");

    press("Find locations");

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
    expect(services.startRun).toHaveBeenCalledTimes(2);
  });

  it("offers what other runs left over, and sends only that", async () => {
    const { services } = openRun({
      services: {
        startRun: refuseWith({
          kind: "allowance_exceeded",
          remainingLookups: 1,
        }),
      },
    });
    press("Find locations");
    await screen.findByText("Not enough lookups left");
    expect(screen.getAllByRole("alert")).toHaveLength(1);

    press("Find 1 location");

    await waitFor(() => {
      expect(services.startRun).toHaveBeenCalledTimes(2);
    });
    expect(services.startRun).toHaveBeenLastCalledWith(
      expect.objectContaining({ chains: [CALLE_FALSA_CHAIN] }),
    );
  });

  it("cannot start when other runs left no lookups", async () => {
    openRun({
      services: {
        startRun: refuseWith({
          kind: "allowance_exceeded",
          remainingLookups: 0,
        }),
      },
    });

    press("Find locations");

    expect(
      await screen.findByText(/^Your workspace has no lookups left/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Find locations" }),
    ).toBeDisabled();
  });

  it("keeps the smaller offer after the next press fails for another reason", async () => {
    openRun({
      services: {
        startRun: vi
          .fn<FindLocationsServices["startRun"]>()
          .mockRejectedValueOnce(
            new GeocodeStartRefusedError({
              kind: "allowance_exceeded",
              remainingLookups: 1,
            }),
          )
          .mockRejectedValueOnce(
            new GeocodeStartRefusedError({ kind: "already_running" }),
          ),
      },
    });
    press("Find locations");
    await screen.findByText("Not enough lookups left");

    press("Find 1 location");

    expect(
      await screen.findByText("Already finding locations"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Find 1 location" }),
    ).toBeEnabled();
  });

  it.each(["geocoding_settings_changed", "no_binding"] as const)(
    "reads the dataset again after %s, so going back shows what is saved",
    async (kind) => {
      const { services } = openRun({
        services: { startRun: refuseWith({ kind }) },
      });

      press("Find locations");

      await screen.findByRole("alert");
      expect(services.refreshLocatedDataset).toHaveBeenCalledTimes(1);
    },
  );

  it("says when the server has no way to find locations", async () => {
    const { onClose, services } = openRun({
      services: {
        wake: vi.fn(async () => {
          throw new JobWakeError(503);
        }),
      },
    });

    press("Find locations");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Finding locations is not set up on this server",
    );
    expect(services.cancelRun).toHaveBeenCalledWith({ jobId: TEST_JOB_ID });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("starts without the old message under a new agreement", async () => {
    openRun({
      services: {
        startRun: refuseWith({ kind: "geocoding_settings_changed" }),
      },
    });
    press("Find locations");
    await screen.findByRole("alert");

    press("Back");
    press("Choose again");
    agreeAndGoToRun();

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
