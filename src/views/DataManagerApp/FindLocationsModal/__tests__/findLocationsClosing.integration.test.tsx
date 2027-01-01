import { noop } from "@avandar/utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@/test-utils";
import {
  makeSavedSettings,
  TEST_JOB_ID,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.dataset.fixtures";
import { TEST_QUERY_CLIENT } from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.savedSettings.fixtures";
import {
  createServicesWithSavedSettings,
  goToStartPage,
  openTestWindow,
  resetTestWindow,
  SHOWN_ADDRESS,
  signInTestPerson,
} from "@/views/DataManagerApp/FindLocationsModal/__tests__/FindLocationsModal.window.fixtures";
import type { createFindLocationsServices } from "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/createFindLocationsServices";
import type {
  FindLocationsServices,
  SavedAddressSettings,
} from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

const mocks = vi.hoisted(() => {
  return {
    isDesktopHost: false,
    createServices: vi.fn<typeof createFindLocationsServices>(),
  };
});

vi.mock("$/platform/waitForPlatform/waitForPlatform", async (importActual) => {
  return {
    ...(await importActual<object>()),
    isDesktopHost: () => {
      return mocks.isDesktopHost;
    },
  };
});

vi.mock(
  "@/views/DataManagerApp/FindLocationsModal/createFindLocationsServices/createFindLocationsServices",
  () => {
    return { createFindLocationsServices: mocks.createServices };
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

function _provideServices(
  overrides: Partial<FindLocationsServices> = {},
): FindLocationsServices {
  const services = createServicesWithSavedSettings(overrides);
  mocks.createServices.mockReturnValue(services);
  return services;
}

/** The signal that stops the calls of the newest services. */
function _getWindowSignal(): AbortSignal | undefined {
  return mocks.createServices.mock.lastCall?.[0].signal;
}

function _pressEscape(): void {
  fireEvent.keyDown(window, { key: "Escape", code: "Escape" });
}

async function _waitUntilClosed(): Promise<void> {
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
}

/** Waits until the window offers no way to close it. */
async function _waitUntilLocked(): Promise<void> {
  await waitFor(() => {
    expect(
      screen.queryByRole("button", { name: "Close" }),
    ).not.toBeInTheDocument();
  });
}

beforeEach(async () => {
  mocks.isDesktopHost = false;
  mocks.createServices.mockReset();
  await signInTestPerson();
});

afterEach(resetTestWindow);

describe("closing the window", () => {
  it.each([
    {
      way: "the close button",
      close: () => {
        fireEvent.click(screen.getByRole("button", { name: "Close" }));
      },
    },
    { way: "Escape", close: _pressEscape },
  ])("stops its calls at once by $way", async ({ close }) => {
    _provideServices();
    openTestWindow();
    await screen.findAllByText(SHOWN_ADDRESS);

    close();

    expect(_getWindowSignal()?.aborted).toBe(true);
    await _waitUntilClosed();
    expect(
      TEST_QUERY_CLIENT.getQueryCache().findAll({
        queryKey: ["findLocations"],
      }),
    ).toHaveLength(0);
  });

  it("saves nothing when it closes before the saved settings are checked", async () => {
    const read = Promise.withResolvers<SavedAddressSettings | null>();
    const services = _provideServices({
      readSavedSettings: vi.fn(() => {
        return read.promise;
      }),
    });
    openTestWindow();
    await screen.findByRole("row", { name: "Rows 4" });
    fireEvent.click(screen.getByRole("button", { name: "Agree and preview" }));
    expect(services.readSavedSettings).toHaveBeenCalledTimes(1);

    _pressEscape();
    await _waitUntilClosed();
    await act(async () => {
      read.resolve(makeSavedSettings());
    });

    expect(services.saveSettings).not.toHaveBeenCalled();
  });

  it("waits until a run being started has an answer", async () => {
    const start = Promise.withResolvers<typeof TEST_JOB_ID>();
    _provideServices({
      startRun: () => {
        return start.promise;
      },
    });
    const { onRunStarted } = openTestWindow();
    await goToStartPage();
    fireEvent.click(screen.getByRole("button", { name: "Find locations" }));
    await _waitUntilLocked();

    _pressEscape();

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await act(async () => {
      start.resolve(TEST_JOB_ID);
      await start.promise;
    });
    await _waitUntilClosed();
    expect(onRunStarted).toHaveBeenCalledExactlyOnceWith(TEST_JOB_ID);
  });

  it("offers the close button again after a start that failed", async () => {
    const start = Promise.withResolvers<typeof TEST_JOB_ID>();
    _provideServices({
      startRun: () => {
        return start.promise;
      },
    });
    openTestWindow();
    await goToStartPage();
    fireEvent.click(screen.getByRole("button", { name: "Find locations" }));
    await _waitUntilLocked();

    await act(async () => {
      start.reject(new Error("Made-up start failure"));
      await start.promise.catch(noop);
    });

    expect(
      await screen.findByRole("button", { name: "Close" }),
    ).toBeInTheDocument();
  });
});

describe("the desktop app", () => {
  it("opens no window that could save, look up or start", () => {
    mocks.isDesktopHost = true;

    openTestWindow();

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mocks.createServices).not.toHaveBeenCalled();
  });
});
