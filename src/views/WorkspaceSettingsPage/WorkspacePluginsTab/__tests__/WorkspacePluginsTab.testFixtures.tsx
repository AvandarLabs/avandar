import { ModalsProvider } from "@mantine/modals";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { DEFAULT_MODAL_PROPS } from "@/config/Theme";
import { render, within } from "@/test-utils";
import { WorkspacePluginsTab } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/WorkspacePluginsTab";
import type { PluginInstallation } from "$/models/PluginInstallation/PluginInstallation";
import type { PluginManifestModule } from "@/lib/plugins/PluginIndex.types";
import type { ReactNode } from "react";

/** Primary bundled plugin ID used in `WorkspacePluginsTab` tests. */
export const PLUGIN_ID = "avandar.epidemiology";

/** Unbundled/removed plugin ID used to test orphaned installations. */
export const REMOVED_PLUGIN_ID = "avandar.removed";

/** Manifest overrides providing both data slots and bundled content items. */
export const DATA_SLOTS_AND_CONTENT_OVERRIDES = {
  /** Permissions used by the workspace plugins tab test assertions. */
  permissions: ["data:slots"],
  /** Data slots used by the workspace plugins tab test assertions. */
  dataSlots: {
    cases: {
      title: "%slot.cases.title%",
      required: false,
      attributes: {
        onsetDate: { type: "date", title: "%onset%", required: true },
      },
    },
  },
  /** Contributes used by the workspace plugins tab test assertions. */
  contributes: {
    commands: [],
    menus: {},
    vizTypes: [],
    aiTools: [],
    content: [
      {
        id: "cases",
        kind: "dataset",
        title: "%content.cases.title%",
        description: "%content.cases.title%",
        file: "content/cases.csv",
      },
    ],
  },
};

let nextEntryNumber = 0;

/** Builds a test manifest module for WorkspacePluginsTab tests. */
export function makePluginManifestModule(
  pluginId: string,
  icons: Record<string, unknown>,
  manifestOverrides: Record<string, unknown> = {},
): PluginManifestModule {
  /* oxlint-disable-next-line avandar/no-double-assertion --
     The fixture carries only the manifest fields the tab reads, so it is a
     partial module that TypeScript cannot relate to PluginManifestModule */
  return {
    manifest: {
      id: pluginId,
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
        "content.cases.title": "Sample cases",
      },
    },
    icons,
  } as unknown as PluginManifestModule;
}

/** Appends a uniquely id'd bundled plugin entry to the given array. */
export function pushBundledPluginEntry(
  entries: unknown[],
  options: {
    icons?: Record<string, unknown>;
    manifestOverrides?: Record<string, unknown>;
  } = {},
): string {
  nextEntryNumber += 1;
  // A new id each test, because the plugin module cache lives for the session.
  const id = `${PLUGIN_ID}-${nextEntryNumber}`;
  entries.push({
    id,
    loadManifest: () => {
      return Promise.resolve(
        makePluginManifestModule(
          id,
          options.icons ?? {},
          options.manifestOverrides,
        ),
      );
    },
  });
  return id;
}

/** Appends a stub installation record to the given array. */
export function pushInstallationStub(
  installations: unknown[],
  overrides: Partial<PluginInstallation.T>,
): void {
  installations.push({
    id: "installation-id",
    pluginId: PLUGIN_ID,
    isEnabled: true,
    grantedPermissions: ["data:context"],
    installedVersion: "1.2.0",
    ...overrides,
  });
}

/** Creates a non-retrying QueryClient for plugins tab tests. */
export function createPluginsTabQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

/** Renders WorkspacePluginsTab with QueryClient and Modals providers. */
export function renderWorkspacePluginsTab(
  queryClient: QueryClient,
): ReturnType<typeof render> {
  // The modals provider sits inside the query client, as in the app, so a
  // modal a card opens can read queries too.
  return render(<WorkspacePluginsTab />, {
    wrapper: ({ children }: { children: ReactNode }) => {
      return (
        <QueryClientProvider client={queryClient}>
          <ModalsProvider modalProps={DEFAULT_MODAL_PROPS}>
            {children}
          </ModalsProvider>
        </QueryClientProvider>
      );
    },
  });
}

/** Returns button text labels inside a card region. */
export function getButtonLabelsIn(card: HTMLElement): string[] {
  return within(card)
    .getAllByRole("button")
    .map((button) => {
      return button.textContent ?? "";
    });
}
