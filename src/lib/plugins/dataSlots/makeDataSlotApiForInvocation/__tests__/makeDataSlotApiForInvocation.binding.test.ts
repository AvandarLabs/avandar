import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DataSlotInvocationApi } from "@/lib/plugins/dataSlots/makeDataSlotApiForInvocation/makeDataSlotApiForInvocation";

const {
  getBindingsMock,
  getInstallationMock,
  loadSourceMock,
  openModalMock,
  runQueryMock,
  statusMock,
} = vi.hoisted(() => {
  return {
    getBindingsMock: vi.fn(),
    getInstallationMock: vi.fn(),
    loadSourceMock: vi.fn(),
    openModalMock: vi.fn(),
    runQueryMock: vi.fn(),
    statusMock: vi.fn(),
  };
});

vi.mock(
  "@/lib/pluginDataSlots/getDataSlotBindingStatus/getDataSlotBindingStatus",
  () => {
    return { getDataSlotBindingStatus: statusMock };
  },
);

vi.mock(
  "@/clients/plugins/PluginInstallationClient/PluginInstallationClient",
  () => {
    return { PluginInstallationClient: { getById: getInstallationMock } };
  },
);

vi.mock(
  "@/clients/plugins/PluginDataSlotBindingClient/PluginDataSlotBindingClient",
  () => {
    return { PluginDataSlotBindingClient: { getAll: getBindingsMock } };
  },
);

vi.mock("@/lib/pluginDataSlots/loadDataSlotSource/loadDataSlotSource", () => {
  return { loadDataSlotSource: loadSourceMock };
});

vi.mock("@/lib/pluginDataSlots/runDataSlotQuery/runDataSlotQuery", () => {
  return { runDataSlotQuery: runQueryMock };
});

vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/DataSlotBinding/openDataSlotBindingModal",
  () => {
    return { openDataSlotBindingModal: openModalMock };
  },
);

const { getDataSlotBindingStatus: actualGetStatus } = await vi.importActual<
  typeof import("@/lib/pluginDataSlots/getDataSlotBindingStatus/getDataSlotBindingStatus")
>("@/lib/pluginDataSlots/getDataSlotBindingStatus/getDataSlotBindingStatus");

const { makeDataSlotApiForInvocation } =
  await import("@/lib/plugins/dataSlots/makeDataSlotApiForInvocation/makeDataSlotApiForInvocation");

import {
  INSTALLED_ROW,
  INSTALLATION,
  makeTestSlotBinding,
  makeTestSlotRows,
  MANIFEST_MODULE,
  PLUGIN,
  SOURCE,
} from "@/lib/plugins/dataSlots/makeDataSlotApiForInvocation/__tests__/makeDataSlotApiForInvocation.fixtures";

function _makeApi(): DataSlotInvocationApi {
  return makeDataSlotApiForInvocation({
    plugin: PLUGIN,
    pluginName: "Epidemiology",
  });
}

describe("makeDataSlotApiForInvocation: openDataSlotBinding", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {
      return undefined;
    });
    statusMock.mockImplementation(actualGetStatus);
    getInstallationMock.mockResolvedValue(INSTALLED_ROW);
    getBindingsMock.mockResolvedValue([makeTestSlotBinding()]);
    loadSourceMock.mockResolvedValue(SOURCE);
    runQueryMock.mockResolvedValue({ data: makeTestSlotRows(2) });
    openModalMock.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });


  describe("openDataSlotBinding", () => {
    it("opens the slot's binding modal, which decides what the user may do there", async () => {
      await _makeApi().openDataSlotBinding("cases");

      expect(openModalMock).toHaveBeenCalledWith({
        pluginName: "Epidemiology",
        manifestModule: MANIFEST_MODULE,
        installation: INSTALLATION,
        slotId: "cases",
      });
    });

    it("resolves only once the binding modal closes", async () => {
      const modalClosed = Promise.withResolvers<void>();
      openModalMock.mockReturnValue(modalClosed.promise);
      const onResolved = vi.fn();

      const opening = _makeApi().openDataSlotBinding("cases").then(onResolved);
      await vi.waitFor(() => {
        expect(openModalMock).toHaveBeenCalled();
      });
      expect(onResolved).not.toHaveBeenCalled();
      modalClosed.resolve();
      await opening;

      expect(onResolved).toHaveBeenCalledTimes(1);
    });

    it("rejects a slot id the manifest does not declare with InvalidSlot", async () => {
      await expect(
        _makeApi().openDataSlotBinding("deaths"),
      ).rejects.toMatchObject({ code: "InvalidSlot" });
    });

    it("opens no binding modal for a slot id the manifest does not declare", async () => {
      await _makeApi()
        .openDataSlotBinding("deaths")
        .catch(() => {
          return undefined;
        });

      expect(openModalMock).not.toHaveBeenCalled();
    });
  });
});
