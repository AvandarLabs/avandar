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

export const WORKSPACE_ID = "workspace_1" as Workspace.Id;
export const CONCEPT_ID = "concept_cases" as Concept.Id;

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

export const DATA_SLOTS: PluginManifest["dataSlots"] = { cases: CASES_SLOT };

export const INSTALLATION = {
  id: "installation_1",
  workspaceId: WORKSPACE_ID,
} as PluginInstallation.T;

export const MANIFEST_MODULE = {
  manifest: { dataSlots: DATA_SLOTS, permissions: ["data:slots"] },
} as PluginManifestModule;

export const INSTALLED_ROW = {
  isEnabled: true,
  grantedPermissions: ["data:slots"],
} as PluginInstallation.T;

export const PLUGIN = {
  installation: INSTALLATION,
  manifestModule: MANIFEST_MODULE,
} as ActivePlugin;

export const ONSET_FIELD = {
  id: "attr_onset",
  columnName: "Onset date",
  label: "Onset date",
  dataType: "timestamp",
} as const;

export const DISTRICT_FIELD = {
  id: "attr_district",
  columnName: "District name",
  label: "District name",
  dataType: "varchar",
} as const;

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
  const error = await api
    .querySlot(slotId)
    .catch((rejection: unknown) => {
      return rejection;
    });
  expect(error).toBeInstanceOf(PluginError);
  return error as PluginError;
}
