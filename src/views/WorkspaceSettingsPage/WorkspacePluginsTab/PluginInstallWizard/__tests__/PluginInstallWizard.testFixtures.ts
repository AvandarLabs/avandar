import { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen } from "@/test-utils";
import type { PluginDataSlotBinding } from "$/models/PluginDataSlotBinding/PluginDataSlotBinding";
import type { PluginManifestModule } from "@/lib/plugins/PluginIndex.types";

/** Default installed plugin record fixture for install wizard tests. */
export const WIZARD_INSTALLATION = {
  /** ID used by the plugin install wizard test assertions. */
  id: "installation-id",
  /** Plugin ID used by the plugin install wizard test assertions. */
  pluginId: "avandar.epidemiology",
};

/** Sample data slot definitions used in install wizard tests. */
export const WIZARD_DATA_SLOTS = {
  /** Cases used by the plugin install wizard test assertions. */
  cases: {
    title: "%slot.cases.title%",
    description: "%slot.cases.description%",
    required: false,
    attributes: {
      onsetDate: { type: "date", title: "%onset%", required: true },
    },
  },
  /** Deaths used by the plugin install wizard test assertions. */
  deaths: {
    title: "%slot.deaths.title%",
    required: true,
    attributes: {
      deathDate: { type: "date", title: "%death%", required: true },
    },
  },
};

/** Sample bundled content items used in install wizard tests. */
export const WIZARD_CONTENT = [
  {
    id: "provinces",
    kind: "dataset",
    title: "%content.provinces.title%",
    description: "%content.provinces.description%",
    file: "content/mz-adm1.csv",
  },
  {
    id: "districts",
    kind: "dataset",
    title: "%content.districts.title%",
    description: "%content.districts.description%",
    file: "content/mz-adm2.csv",
  },
];

/** Builds a test draft binding for a slot id. */
export function makeWizardDraft(slotId: string): PluginDataSlotBinding.Draft {
  return {
    slotId,
    sourceType: "concept",
    conceptId: `concept-${slotId}` as PluginDataSlotBinding.Draft["conceptId"],
    datasetId: undefined,
    attributeMap: { date: `attribute-${slotId}` },
  };
}

/** Builds a test plugin manifest module with optional overrides. */
export function makeWizardManifestModule(
  manifestOverrides: Record<string, unknown> = {},
): PluginManifestModule {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The fixture carries only the manifest fields the install wizard reads,
     and TypeScript cannot relate that partial object to the full
     PluginManifestModule its callers take */
  return {
    manifest: {
      id: "avandar.epidemiology",
      name: "%name%",
      description: "%description%",
      version: "1.2.0",
      license: "MIT",
      icon: "chart-dots",
      permissions: ["data:context"],
      dataSlots: {},
      contributes: {
        commands: [{ id: "run", title: "%run.title%", icon: "chart-dots" }],
        menus: { "dataExplorer.toolbar": [{ command: "run" }] },
        vizTypes: [],
        aiTools: [],
        content: [],
      },
      ...manifestOverrides,
    },
    strings: {
      en: {
        name: "Epidemiology",
        description: "Charts disease spread.",
        "run.title": "Linear regression",
        "slot.cases.title": "Cases",
        "slot.cases.description": "The case records the epicurve counts.",
        "slot.deaths.title": "Deaths",
        "content.provinces.title": "Mozambique provinces",
        "content.provinces.description": "Province boundaries.",
        "content.districts.title": "Mozambique districts",
        "content.districts.description": "District boundaries.",
      },
    },
    icons: {},
  } as unknown as PluginManifestModule;
}

/** Creates a non-retrying QueryClient for install wizard tests. */
export function createWizardQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

/** Clicks a button by its accessible name. */
export function clickWizardButton(name: string): void {
  fireEvent.click(screen.getByRole("button", { name }));
}
