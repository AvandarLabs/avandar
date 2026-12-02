import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceRelationsDeniedError } from "@/clients/qetl/assertWorkspaceRelations/WorkspaceRelationsDeniedError";
import { ConceptRelationDeniedError } from "@/clients/qetl/QueryMediator/conceptRelation/ConceptRelationDeniedError";
import { QUERY_SLOT_MAX_ROWS } from "@/lib/pluginDataSlots/makeDataSlotSqlFromBinding/makeDataSlotSqlFromBinding";
import { PluginDrawerStore } from "@/lib/plugins/PluginDrawerHost/PluginDrawerStore";
import { MAX_LIVE_QUERY_HANDLES } from "@/lib/plugins/QueryHandleRegistry/QueryHandleRegistry";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { PluginDataSlotBinding } from "$/models/PluginDataSlotBinding/PluginDataSlotBinding";
import type { PluginInstallation } from "$/models/PluginInstallation/PluginInstallation";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { DataSlotSource } from "@/lib/pluginDataSlots/DataSlotSource.types";
import type { DataSlotInvocationApi } from "@/lib/plugins/dataSlots/makeDataSlotApiForInvocation/makeDataSlotApiForInvocation";
import type { ActivePlugin } from "@/lib/plugins/getActivePluginsFromLoadablePlugins/getActivePluginsFromLoadablePlugins";
import type { PluginManifestModule } from "@/lib/plugins/PluginIndex.types";
import type {
  PluginDataSlot,
  PluginManifest,
} from "@avandar/plugin-manifest/runtime";
import type { PluginError, QueryHandle } from "@avandar/plugin-sdk";
import type { MockInstance } from "vitest";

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
  CONCEPT_ID,
  DISTRICT_FIELD,
  getQuerySlotError,
  INSTALLED_ROW,
  INSTALLATION,
  makeTestSlotBinding,
  makeTestSlotRows,
  MANIFEST_MODULE,
  ONSET_FIELD,
  PLUGIN,
  SOURCE,
  WORKSPACE_ID,
} from "@/lib/plugins/dataSlots/makeDataSlotApiForInvocation/__tests__/makeDataSlotApiForInvocation.fixtures";

function _makeApi(): DataSlotInvocationApi {
  return makeDataSlotApiForInvocation({
    plugin: PLUGIN,
    pluginName: "Epidemiology",
  });
}

function _getQuerySlotError(slotId: string): Promise<PluginError> {
  return getQuerySlotError(_makeApi(), slotId);
}

let consoleErrorSpy: MockInstance;

describe("makeDataSlotApiForInvocation: lifecycle", () => {
  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {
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


  describe("when the plugin is no longer installed", () => {
    it.each([
      ["disabled mid-invocation", { ...INSTALLED_ROW, isEnabled: false }],
      [
        "needing review",
        { ...INSTALLED_ROW, grantedPermissions: [] as string[] },
      ],
      ["uninstalled", undefined],
    ])(
      "rejects querySlot with PermissionDenied when %s",
      async (_state, row) => {
        getInstallationMock.mockResolvedValue(row);

        const error = await _getQuerySlotError("cases");

        expect(error.code).toBe("PermissionDenied");
        expect(error.message).toBe(
          "This plugin is not available in this workspace right now.",
        );
        expect(getBindingsMock).not.toHaveBeenCalled();
        expect(runQueryMock).not.toHaveBeenCalled();
      },
    );

    it("rereads the installation on every call", async () => {
      const api = _makeApi();
      await api.querySlot("cases");
      getInstallationMock.mockResolvedValue({
        ...INSTALLED_ROW,
        isEnabled: false,
      });

      await expect(api.querySlot("cases")).rejects.toMatchObject({
        code: "PermissionDenied",
      });
      expect(getInstallationMock).toHaveBeenCalledTimes(2);
      expect(getInstallationMock).toHaveBeenCalledWith({
        id: INSTALLATION.id,
      });
    });

    it("reports a failed installation read generically", async () => {
      getInstallationMock.mockRejectedValue(
        new Error('relation "plugin_installations" policy secret_policy'),
      );

      const error = await _getQuerySlotError("cases");

      expect(error.code).toBe("CommandFailed");
      expect(error.message).toBe("The data slot could not be read.");
    });

    it("rejects openDataSlotBinding with PermissionDenied and opens no modal", async () => {
      getInstallationMock.mockResolvedValue({
        ...INSTALLED_ROW,
        isEnabled: false,
      });

      await expect(
        _makeApi().openDataSlotBinding("cases"),
      ).rejects.toMatchObject({ code: "PermissionDenied" });
      expect(openModalMock).not.toHaveBeenCalled();
    });

    it("reports a failed installation read from openDataSlotBinding generically", async () => {
      getInstallationMock.mockRejectedValue(new Error("secret_policy"));

      await expect(
        _makeApi().openDataSlotBinding("cases"),
      ).rejects.toMatchObject({
        code: "CommandFailed",
        message: "The data slot could not be read.",
      });
      expect(openModalMock).not.toHaveBeenCalled();
    });
  });

  describe("parallel querySlot calls", () => {
    it("runs one call after the other", async () => {
      const events: string[] = [];
      const firstQuery = Promise.withResolvers<{ data: unknown[] }>();
      runQueryMock
        .mockImplementationOnce(async () => {
          events.push("first start");
          const result = await firstQuery.promise;
          events.push("first end");
          return result;
        })
        .mockImplementationOnce(async () => {
          events.push("second start");
          return { data: makeTestSlotRows(1) };
        });
      const api = _makeApi();

      const calls = Promise.all([
        api.querySlot("cases"),
        api.querySlot("cases"),
      ]);
      await vi.waitFor(() => {
        expect(events).toEqual(["first start"]);
      });
      firstQuery.resolve({ data: makeTestSlotRows(2) });
      await calls;

      expect(events).toEqual(["first start", "first end", "second start"]);
    });

    it("runs the next call after one failed", async () => {
      runQueryMock.mockRejectedValueOnce(new Error("DuckDB is not ready"));
      const api = _makeApi();

      const results = await Promise.allSettled([
        api.querySlot("cases"),
        api.querySlot("cases"),
      ]);

      expect(
        results.map((result) => {
          return result.status;
        }),
      ).toEqual(["rejected", "fulfilled"]);
    });
  });

  describe("after the host the command started in is gone", () => {
    it("rejects openDataSlotBinding when the host goes while the modal code loads", async () => {
      openModalMock.mockImplementation(() => {
        throw new Error("must not open");
      });
      const api = _makeApi();
      getInstallationMock.mockImplementation(async () => {
        PluginDrawerStore.clear();
        return INSTALLED_ROW;
      });

      await expect(api.openDataSlotBinding("cases")).rejects.toMatchObject({
        code: "InvalidHandle",
      });
      expect(openModalMock).not.toHaveBeenCalled();
    });

    it("rejects querySlot with InvalidHandle and reads nothing", async () => {
      const api = _makeApi();
      PluginDrawerStore.clear();

      await expect(api.querySlot("cases")).rejects.toMatchObject({
        code: "InvalidHandle",
      });
      expect(getBindingsMock).not.toHaveBeenCalled();
      expect(runQueryMock).not.toHaveBeenCalled();
    });

    it("rejects openDataSlotBinding with InvalidHandle and opens no modal", async () => {
      const api = _makeApi();
      PluginDrawerStore.clear();

      await expect(api.openDataSlotBinding("cases")).rejects.toMatchObject({
        code: "InvalidHandle",
      });
      expect(openModalMock).not.toHaveBeenCalled();
    });

    it("aborts the running query and rejects with InvalidHandle", async () => {
      const queryStarted = Promise.withResolvers<AbortSignal>();
      runQueryMock.mockImplementation((options: { signal: AbortSignal }) => {
        queryStarted.resolve(options.signal);
        return new Promise((_resolve, reject) => {
          options.signal.addEventListener("abort", () => {
            reject(new Error("The operation was aborted"));
          });
        });
      });
      const querying = _makeApi()
        .querySlot("cases")
        .catch((rejection: unknown) => {
          return rejection;
        });
      const signal = await queryStarted.promise;

      PluginDrawerStore.clear();

      expect(signal.aborted).toBe(true);
      expect(await querying).toMatchObject({ code: "InvalidHandle" });
    });

    it("hands no rows to a query that finished after the host went", async () => {
      runQueryMock.mockImplementation(async () => {
        PluginDrawerStore.clear();
        return { data: makeTestSlotRows(2) };
      });

      const error = await _getQuerySlotError("cases");

      expect(error.code).toBe("InvalidHandle");
    });

    it("passes a signal that is not aborted while the host lasts", async () => {
      await _makeApi().querySlot("cases");

      expect(runQueryMock.mock.calls[0]![0].signal.aborted).toBe(false);
    });
  });

  describe("getSlotRows", () => {
    it("keeps only the newest handles readable and still knows the evicted ones", async () => {
      runQueryMock.mockImplementation(async () => {
        return { data: makeTestSlotRows(2) };
      });
      const api = _makeApi();
      const results = await Promise.all(
        Array.from({ length: MAX_LIVE_QUERY_HANDLES + 1 }, () => {
          return api.querySlot("cases");
        }),
      );
      const handles = results.map((result) => {
        return result.queryHandle;
      });

      const [oldestHandle, newestHandle] = [handles[0]!, handles.at(-1)!];

      expect(api.getSlotRows(oldestHandle)).toBeUndefined();
      expect(api.wasSlotHandleIssued(oldestHandle)).toBe(true);
      expect(api.getSlotRows(newestHandle)).toHaveLength(2);
    });

    it("does not know a handle querySlot never issued", () => {
      expect(
        _makeApi().wasSlotHandleIssued("handle-never-issued" as QueryHandle),
      ).toBe(false);
    });

    it("returns the rows of a handle querySlot issued in the invocation", async () => {
      const api = _makeApi();

      const { queryHandle } = await api.querySlot("cases");

      expect(api.getSlotRows(queryHandle)).toEqual(makeTestSlotRows(2));
    });

    it("returns nothing for a handle another invocation's querySlot issued", async () => {
      const { queryHandle } = await _makeApi().querySlot("cases");

      expect(_makeApi().getSlotRows(queryHandle)).toBeUndefined();
    });

    it("returns nothing for a handle querySlot never issued", () => {
      expect(
        _makeApi().getSlotRows("handle-never-issued" as QueryHandle),
      ).toBeUndefined();
    });
  });

});
