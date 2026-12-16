import { PluginError } from "@avandar/plugin-sdk";
import { expect } from "vitest";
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

/** Workspace ID available to make data slot API for invocation tests. */
export const WORKSPACE_ID = "workspace_1" as Workspace.Id;
/** Concept ID available to make data slot API for invocation tests. */
export const CONCEPT_ID = "concept_cases" as Concept.Id;

/** Cases slot available to make data slot API for invocation tests. */
export const CASES_SLOT: PluginDataSlot = {
  title: "%slot.cases.title%",
  required: false,
  attributes: {
    onsetDate: {
      type: "date",
      title: "%slot.cases.onsetDate%",
      required: true,
    },
    district: {
      type: "geo.admin2",
      title: "%slot.cases.district%",
      required: false,
    },
  },
};

/** Data slots available to make data slot API for invocation tests. */
export const DATA_SLOTS: PluginManifest["dataSlots"] = {
  /** Cases used by the make data slot API for invocation test assertions. */
  cases: CASES_SLOT,
};

/** Installation available to make data slot API for invocation tests. */
export const INSTALLATION = {
  id: "installation_1",
  workspaceId: WORKSPACE_ID,
} as PluginInstallation.T;

/** Manifest module available to make data slot API for invocation tests. */
export const MANIFEST_MODULE = {
  manifest: { dataSlots: DATA_SLOTS, permissions: ["data:slots"] },
} as PluginManifestModule;

/** Installed row available to make data slot API for invocation tests. */
export const INSTALLED_ROW = {
  isEnabled: true,
  grantedPermissions: ["data:slots"],
} as PluginInstallation.T;

/** Plugin available to make data slot API for invocation tests. */
export const PLUGIN = {
  installation: INSTALLATION,
  manifestModule: MANIFEST_MODULE,
} as ActivePlugin;

/** Onset field available to make data slot API for invocation tests. */
export const ONSET_FIELD = {
  /** ID used by the make data slot API for invocation test assertions. */
  id: "attr_onset",
  /**
   * Column name used by the make data slot API for invocation test assertions.
   */
  columnName: "Onset date",
  /** Label used by the make data slot API for invocation test assertions. */
  label: "Onset date",
  /**
   * Data type used by the make data slot API for invocation test assertions.
   */
  dataType: "timestamp",
} as const;

/** District field available to make data slot API for invocation tests. */
export const DISTRICT_FIELD = {
  /** ID used by the make data slot API for invocation test assertions. */
  id: "attr_district",
  /**
   * Column name used by the make data slot API for invocation test assertions.
   */
  columnName: "District name",
  /** Label used by the make data slot API for invocation test assertions. */
  label: "District name",
  /**
   * Data type used by the make data slot API for invocation test assertions.
   */
  dataType: "varchar",
} as const;

/** Source available to make data slot API for invocation tests. */
export const SOURCE: DataSlotSource = {
  kind: "concept",
  conceptId: CONCEPT_ID,
  name: "Measles cases",
  fields: [ONSET_FIELD, DISTRICT_FIELD],
};

/** Builds a test PluginDataSlotBinding fixture. */
export function makeTestSlotBinding(
  overrides: Partial<PluginDataSlotBinding.T> = {},
): PluginDataSlotBinding.T {
  return {
    sourceType: "concept",
    conceptId: CONCEPT_ID,
    datasetId: undefined,
    attributeMap: { onsetDate: ONSET_FIELD.id },
    ...overrides,
  } as PluginDataSlotBinding.T;
}

/** Builds N test rows with an onsetDate column. */
export function makeTestSlotRows(
  rowCount: number,
): Array<{ onsetDate: string }> {
  return Array.from({ length: rowCount }, () => {
    return { onsetDate: "2026-01-05" };
  });
}

/** Asserts that `querySlot(slotId)` rejects with a PluginError. */
export async function getQuerySlotError(
  api: DataSlotInvocationApi,
  slotId: string,
): Promise<PluginError> {
  const error = await api.querySlot(slotId).catch((rejection: unknown) => {
    return rejection;
  });
  expect(error).toBeInstanceOf(PluginError);
  return error as PluginError;
}
