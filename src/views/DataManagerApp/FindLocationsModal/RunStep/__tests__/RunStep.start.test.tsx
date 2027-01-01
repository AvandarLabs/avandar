/** What the run page sends, and the checks before it sends. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import {
  AVENIDA_CHAIN,
  CALLE_FALSA_CHAIN,
  DISTRICT_COLUMN,
  TEST_CHAINS,
  TEST_COLUMNS,
  TEST_DATASET_ID,
  TEST_JOB_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import {
  resetFindLocationsTestState,
  TEST_QUERY_CLIENT,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import { makeAgreedRunSummary } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import {
  makeHeldStart,
  openRun,
  press,
  waitForSentStart,
} from "@/views/DataManagerApp/FindLocationsModal/RunStep/__tests__/RunStep.fixtures";

beforeEach(() => {
  vi.spyOn(Logger, "warn").mockImplementation(() => {});
});

afterEach(() => {
  resetFindLocationsTestState();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("starting the run", () => {
  it("sends exactly what was agreed, reports the run, and closes", async () => {
    const { expectedBinding } = makeAgreedRunSummary();
    const { onClose, onRunStarted, services } = openRun({
      agreed: { expectedBinding },
    });
    expect(
      screen.getByText("This run looks up 3 addresses. It uses 3 lookups."),
    ).toBeInTheDocument();
    expect(services.startRun).not.toHaveBeenCalled();

    press("Find locations");

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
    expect(vi.mocked(services.startRun).mock.calls).toStrictEqual([
      [{ datasetId: TEST_DATASET_ID, chains: TEST_CHAINS, expectedBinding }],
    ]);
    expect(onRunStarted.mock.calls).toStrictEqual([[TEST_JOB_ID]]);
  });

  it("starts and reports one run on a double click", async () => {
    const { onClose, onRunStarted, services } = openRun();
    const button = screen.getByRole("button", { name: "Find locations" });

    act(() => {
      button.click();
      button.click();
    });

    await waitFor(() => {
      expect(onClose).toHaveBeenCalled();
    });
    expect(services.getDatasetColumns).toHaveBeenCalledTimes(1);
    expect(services.startRun).toHaveBeenCalledTimes(1);
    expect(onRunStarted).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("cannot go back or press again while the start is pending", async () => {
    const { startRun, accept } = makeHeldStart();
    const { services } = openRun({ services: { startRun } });

    press("Find locations");
    await waitForSentStart(services);

    expect(screen.getByRole("button", { name: "Back" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Find locations" }),
    ).toBeDisabled();
    await accept();
  });

  it("keeps no address in the query or mutation cache", async () => {
    const { startRun, accept } = makeHeldStart();
    const { services } = openRun({ services: { startRun } });

    press("Find locations");
    await waitForSentStart(services);

    expect(TEST_QUERY_CLIENT.getQueryCache().getAll()).toEqual([]);
    expect(TEST_QUERY_CLIENT.getMutationCache().getAll()).toEqual([]);
    await accept();
  });
});

describe("limits on the run", () => {
  it("sends the addresses shared by the most rows when lookups run short", async () => {
    const { services } = openRun({ agreed: { remainingLookups: 2 } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your workspace has 2 lookups left",
    );

    press("Find 2 locations");

    await waitForSentStart(services);
    expect(services.startRun).toHaveBeenCalledWith(
      expect.objectContaining({ chains: [CALLE_FALSA_CHAIN, AVENIDA_CHAIN] }),
    );
  });

  it("cannot start when no lookups are left", () => {
    openRun({ agreed: { remainingLookups: 0 } });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "No lookups left this month",
    );
    expect(
      screen.getByRole("button", { name: "Find locations" }),
    ).toBeDisabled();
    expect(screen.queryByText(/^This run looks up/)).not.toBeInTheDocument();
  });

  it("says another run finds the rest when one run cannot take them all", () => {
    openRun({ agreed: { addressesToFindCount: 10_001 } });

    expect(
      screen.getByText(
        "One run looks up at most 10,000 addresses. Start another run after this one to find the rest.",
      ),
    ).toBeInTheDocument();
  });

  it("sends nothing for a selection that cannot be sent", () => {
    openRun({ agreed: { chainsRefusal: "chains_invalid" } });

    expect(
      screen.getByRole("button", { name: "Find locations" }),
    ).toBeDisabled();
  });
});

describe("the columns check before the start", () => {
  it("sends nothing once an agreed column is gone", async () => {
    const { services } = openRun({
      services: {
        getDatasetColumns: vi.fn(async () => {
          return TEST_COLUMNS.filter((column) => {
            return column.id !== DISTRICT_COLUMN.id;
          });
        }),
      },
    });

    press("Find locations");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The dataset changed",
    );
    expect(services.startRun).not.toHaveBeenCalled();
    expect(services.refreshLocatedDataset).toHaveBeenCalledTimes(1);
  });

  it("sends nothing when the columns cannot be read", async () => {
    const { services } = openRun({
      services: {
        getDatasetColumns: vi.fn(async () => {
          throw new Error("offline");
        }),
      },
    });

    press("Find locations");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The run did not start",
    );
    expect(services.startRun).not.toHaveBeenCalled();
  });

  it("gives up on a read that never answers", async () => {
    vi.useFakeTimers();
    const { services } = openRun({
      services: {
        getDatasetColumns: vi.fn(() => {
          return new Promise<never>(() => {});
        }),
      },
    });

    press("Find locations");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The run did not start",
    );
    expect(services.startRun).not.toHaveBeenCalled();
  });
});
