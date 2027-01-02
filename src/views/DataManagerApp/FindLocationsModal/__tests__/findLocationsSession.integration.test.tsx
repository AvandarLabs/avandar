import { noop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { JobSession } from "$/ServerApiClient/jobs/JobSession/JobSession";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import {
  makeSavedSettings,
  TEST_JOB_ID,
  TEST_USER_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { TEST_QUERY_CLIENT } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import {
  collectFromTestRows,
  createFakeServices,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.services.fixtures";
import {
  createServicesWithSavedSettings,
  goToStartPage,
  makeLiveRunOwner,
  openTestWindow,
  resetTestWindow,
  SHOWN_ADDRESS,
  signInAgain,
  signInTestPerson,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.window.fixtures";
import { switchTestWorkspace } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.workspace.fixtures";
import { getJobTicket } from "@/views/DataManagerApp/FindLocationsModal/__tests__/locatedDatasetRefresh.fixtures";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { createFindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/createFindLocationsServices";
import type {
  FindLocationsServices,
  SavedAddressSettings,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

const createServices = vi.hoisted(() => {
  return vi.fn<typeof createFindLocationsServices>();
});

vi.mock(
  "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/createFindLocationsServices",
  () => {
    return { createFindLocationsServices: createServices };
  },
);

vi.mock(
  "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMap",
  () => {
    return {
      PreviewMap: () => {
        return null;
      },
    };
  },
);

vi.mock("@/hooks/workspaces/useCurrentWorkspace", async () => {
  const { useTestWorkspace } =
    await import("@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.workspace.fixtures");
  return { useCurrentWorkspace: useTestWorkspace };
});

/** What the newest services were created with. */
function _getLastContext() {
  const call = createServices.mock.lastCall;
  if (call === undefined) {
    throw new Error("Expected services to be created");
  }
  return call[0];
}

/** Hands the window `services` whenever it asks for some. */
function _provideServices(services: FindLocationsServices): void {
  createServices.mockReturnValue(services);
}

async function _waitForEnding(): Promise<void> {
  await screen.findByRole("heading", { name: "Find locations stopped" });
}

beforeEach(async () => {
  createServices.mockReset();
  await signInTestPerson();
});

afterEach(resetTestWindow);

describe("when the session of an open window ends", () => {
  it("clears the agreement when the same person signs in again", async () => {
    _provideServices(createServicesWithSavedSettings());
    openTestWindow();
    await goToStartPage();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findAllByText(SHOWN_ADDRESS)).not.toHaveLength(0);
    const creationCount = createServices.mock.calls.length;

    signInAgain();

    await _waitForEnding();
    expect(screen.queryByText(SHOWN_ADDRESS)).not.toBeInTheDocument();
    expect(createServices).toHaveBeenCalledTimes(creationCount);
    expect(_getLastContext().signal.aborted).toBe(true);
  });

  it("saves nothing when it ends before the saved settings are checked", async () => {
    const read = Promise.withResolvers<SavedAddressSettings | undefined>();
    const services = createServicesWithSavedSettings({
      readSavedSettings: vi.fn(() => {
        return read.promise;
      }),
    });
    _provideServices(services);
    openTestWindow();
    await screen.findByRole("row", { name: "Rows 4" });
    fireEvent.click(screen.getByRole("button", { name: "Agree and preview" }));
    expect(services.readSavedSettings).toHaveBeenCalledTimes(1);

    signInAgain();
    await _waitForEnding();
    await act(async () => {
      read.resolve(makeSavedSettings());
    });

    expect(services.saveSettings).not.toHaveBeenCalled();
  });

  it("shows no earlier address while the count after starting over never answers", async () => {
    const collectAddressChains = vi
      .fn<FindLocationsServices["collectAddressChains"]>()
      .mockImplementationOnce(async (options) => {
        return collectFromTestRows(options);
      })
      .mockReturnValue(new Promise(noop));
    _provideServices(createServicesWithSavedSettings({ collectAddressChains }));
    openTestWindow();
    await screen.findAllByText(SHOWN_ADDRESS);
    // A count that never answers keeps its query, and what it read before.
    act(() => {
      void TEST_QUERY_CLIENT.invalidateQueries({ queryKey: ["findLocations"] });
    });
    expect(collectAddressChains).toHaveBeenCalledTimes(2);
    const ticketBefore = _getLastContext().ticket;
    signInAgain();
    await _waitForEnding();
    expect(screen.queryByText(SHOWN_ADDRESS)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Start over" }));

    await screen.findByRole("heading", { name: "Check what will be sent" });
    expect(screen.getByLabelText("Counting addresses")).toBeInTheDocument();
    expect(screen.queryByText(SHOWN_ADDRESS)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Agree and preview" }),
    ).toBeDisabled();
    expect(_getLastContext().ticket).toStrictEqual(ticketBefore);
  });

  it("ends when the background job session is replaced", async () => {
    _provideServices(createServicesWithSavedSettings());
    openTestWindow();
    await screen.findAllByText(SHOWN_ADDRESS);

    await act(async () => {
      JobSession.observe("SIGNED_IN", uuid());
      await JobSession.recheck();
    });

    await _waitForEnding();
    expect(screen.queryByText(SHOWN_ADDRESS)).not.toBeInTheDocument();
  });

  it("reports a late run without closing the window that started over", async () => {
    const lateStart = Promise.withResolvers<typeof TEST_JOB_ID>();
    _provideServices(
      createServicesWithSavedSettings({
        startRun: () => {
          return lateStart.promise;
        },
      }),
    );
    const { onRunStarted } = openTestWindow();
    const firstOwner = makeLiveRunOwner();
    await goToStartPage();
    fireEvent.click(screen.getByRole("button", { name: "Find locations" }));
    signInAgain();
    await _waitForEnding();
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    await screen.findByRole("heading", { name: "Check what will be sent" });

    await act(async () => {
      lateStart.resolve(TEST_JOB_ID);
      await lateStart.promise;
    });

    await waitFor(() => {
      expect(onRunStarted).toHaveBeenCalledExactlyOnceWith(
        TEST_JOB_ID,
        firstOwner,
      );
    });
    expect(
      screen.getByRole("heading", { name: "Check what will be sent" }),
    ).toBeInTheDocument();
  });
});

describe("the session a window opens in", () => {
  it("records the run for the person whose session is ready", async () => {
    const services = createServicesWithSavedSettings();
    _provideServices(services);
    openTestWindow();
    await goToStartPage();

    fireEvent.click(screen.getByRole("button", { name: "Find locations" }));

    await waitFor(() => {
      expect(services.recordConsent).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ userId: TEST_USER_ID }),
      );
    });
  });

  it("opens by itself once the session is ready", async () => {
    _provideServices(createFakeServices());
    act(() => {
      JobSession.beginTransition();
    });
    openTestWindow({ initialStep: "setup" });
    expect(screen.getByLabelText("Loading")).toBeInTheDocument();
    expect(createServices).not.toHaveBeenCalled();

    await act(async () => {
      JobSession.observe("SIGNED_IN", TEST_USER_ID);
      await JobSession.recheck();
    });

    expect(
      await screen.findByRole("button", { name: "Next" }),
    ).toBeInTheDocument();
  });

  it("waits for a lost connection and then opens by itself", async () => {
    _provideServices(createFakeServices());
    act(() => {
      JobSession.suspend(getJobTicket());
    });
    openTestWindow({ initialStep: "setup" });
    expect(
      screen.getByRole("heading", { name: "Waiting for a connection" }),
    ).toBeInTheDocument();
    expect(createServices).not.toHaveBeenCalled();

    await act(async () => {
      await JobSession.recheck();
    });

    expect(
      await screen.findByRole("heading", {
        name: "Which columns hold the address?",
      }),
    ).toBeInTheDocument();
  });

  it("closes when the person moves to another workspace", async () => {
    _provideServices(createServicesWithSavedSettings());
    openTestWindow();
    await screen.findAllByText(SHOWN_ADDRESS);

    switchTestWorkspace(uuid<Workspace.Id>());

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(_getLastContext().signal.aborted).toBe(true);
  });
});
