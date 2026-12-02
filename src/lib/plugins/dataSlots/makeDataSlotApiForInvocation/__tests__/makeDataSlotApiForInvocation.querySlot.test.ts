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

describe("makeDataSlotApiForInvocation: querySlot", () => {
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


  describe("querySlot", () => {
    it("rejects a slot id the manifest does not declare with InvalidSlot", async () => {
      const error = await _getQuerySlotError("deaths");

      expect(error.code).toBe("InvalidSlot");
    });

    it("rejects a slot id inherited from Object with InvalidSlot", async () => {
      const error = await _getQuerySlotError("constructor");

      expect(error.code).toBe("InvalidSlot");
    });

    it("reads only this install's binding for the slot", async () => {
      await _makeApi().querySlot("cases");

      expect(getBindingsMock).toHaveBeenCalledWith({
        where: {
          installation_id: { eq: INSTALLATION.id },
          slot_id: { eq: "cases" },
        },
      });
    });

    it("rejects a slot with no binding with SlotNotBound", async () => {
      getBindingsMock.mockResolvedValue([]);

      const error = await _getQuerySlotError("cases");

      expect(error.code).toBe("SlotNotBound");
    });

    it("rejects a binding whose source was deleted with SlotBroken", async () => {
      getBindingsMock.mockResolvedValue([
        makeTestSlotBinding({ conceptId: undefined }),
      ]);
      loadSourceMock.mockResolvedValue(undefined);

      const error = await _getQuerySlotError("cases");

      expect(error.code).toBe("SlotBroken");
    });

    it("names the attribute and the reason in a SlotBroken message", async () => {
      getBindingsMock.mockResolvedValue([
        makeTestSlotBinding({ attributeMap: {} }),
      ]);

      const error = await _getQuerySlotError("cases");

      expect(error.message).toBe(
        'The "cases" data slot cannot be read: "onsetDate" is required and has no field.',
      );
    });

    it("keeps workspace field names out of a SlotBroken message", async () => {
      getBindingsMock.mockResolvedValue([
        makeTestSlotBinding({
          attributeMap: {
            onsetDate: DISTRICT_FIELD.id,
            district: "attr_deleted",
          },
        }),
      ]);

      const error = await _getQuerySlotError("cases");

      expect(error.message).toBe(
        'The "cases" data slot cannot be read: "onsetDate" is bound to a field whose type no longer fits; "district" is bound to a field that no longer exists.',
      );
    });

    it("rejects a bound source the user cannot read with PermissionDenied", async () => {
      loadSourceMock.mockResolvedValue(undefined);

      const error = await _getQuerySlotError("cases");

      expect(error.code).toBe("PermissionDenied");
    });

    it("rejects a query outside the workspace's relations with PermissionDenied", async () => {
      runQueryMock.mockRejectedValue(
        new WorkspaceRelationsDeniedError({
          workspaceId: WORKSPACE_ID,
          deniedDatasetIds: ["dataset_other" as Dataset.Id],
        }),
      );

      const error = await _getQuerySlotError("cases");

      expect(error.code).toBe("PermissionDenied");
    });

    it("rejects a case type whose records the user cannot reach with PermissionDenied", async () => {
      runQueryMock.mockRejectedValue(
        new ConceptRelationDeniedError({
          conceptId: "concept_1" as Concept.Id,
          deniedDatasetIds: ["dataset_other" as Dataset.Id],
        }),
      );

      const error = await _getQuerySlotError("cases");

      expect(error.code).toBe("PermissionDenied");
    });

    it("reports any other query failure generically and keeps its text from the plugin", async () => {
      const queryError = new Error(
        'Binder Error: column "Onset date" of concept_0b6f4f0e has value "Maria Lopez"',
      );
      runQueryMock.mockRejectedValue(queryError);

      const error = await _getQuerySlotError("cases");

      expect(error.code).toBe("CommandFailed");
      expect(error.message).toBe("The data slot could not be read.");
      expect(error.message).not.toMatch(/concept_|Onset date|Maria/);
    });

    it("logs the original query failure on the host", async () => {
      const queryError = new Error("DuckDB is not ready");
      runQueryMock.mockRejectedValue(queryError);

      await _getQuerySlotError("cases");

      expect(consoleErrorSpy).toHaveBeenCalledWith(
        expect.any(String),
        queryError,
      );
    });

    it.each([
      [
        "loading the source",
        () => {
          return loadSourceMock;
        },
      ],
      [
        "fetching the bindings",
        () => {
          return getBindingsMock;
        },
      ],
      [
        "computing the binding status",
        () => {
          return statusMock;
        },
      ],
    ])("reports a failure %s generically", async (_step, getMock) => {
      getMock().mockImplementation(() => {
        throw new Error('relation "bindings" row 77');
      });

      const error = await _getQuerySlotError("cases");

      expect(error.code).toBe("CommandFailed");
      expect(error.message).toBe("The data slot could not be read.");
    });

    it("queries one row more than it keeps, in the install's workspace", async () => {
      await _makeApi().querySlot("cases");

      expect(runQueryMock).toHaveBeenCalledWith(
        expect.objectContaining({
          workspaceId: WORKSPACE_ID,
          sql: expect.stringContaining(`LIMIT ${QUERY_SLOT_MAX_ROWS + 1}`),
        }),
      );
    });

    it("names each column by its attribute key, typed by its bound field or its attribute", async () => {
      const result = await _makeApi().querySlot("cases");

      expect(result.columns).toEqual([
        { name: "onsetDate", dataType: "timestamp" },
        { name: "district", dataType: "varchar" },
      ]);
    });

    it("counts the rows it read when the slot fits under the limit", async () => {
      const result = await _makeApi().querySlot("cases");

      expect(result).toMatchObject({ rowCount: 2, isTruncated: false });
    });

    it("keeps the first rows up to the limit and reports truncation past it", async () => {
      runQueryMock.mockResolvedValue({
        data: makeTestSlotRows(QUERY_SLOT_MAX_ROWS + 1),
      });
      const api = _makeApi();

      const result = await api.querySlot("cases");

      expect(result).toMatchObject({
        rowCount: QUERY_SLOT_MAX_ROWS,
        isTruncated: true,
      });
      expect(api.getSlotRows(result.queryHandle)).toHaveLength(
        QUERY_SLOT_MAX_ROWS,
      );
    });
  });

});
