import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, TestProviders } from "@/test-utils";
import { useDatasetDependents } from "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/PluginSettingsCard/UninstallPluginModal/useDatasetDependents/useDatasetDependents";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { PluginInstallation } from "$/models/PluginInstallation/PluginInstallation";

type QueryFlags = { isFetching: boolean; isError: boolean };

const mocks = vi.hoisted(() => {
  return {
    linkedDatasets: [] as Array<{ id: string; name: string }>,
    isFetchingLinked: false,
    hasFailedLinked: false,
    isLoadingManifests: false,
    manifestsHaveFailures: false,
    manifestsQueryFailed: false,
    bindings: [] as Array<{
      id: string;
      installationId: string;
      slotId: string;
    }>,
    installations: [] as Array<{ id: string; pluginId: string }>,
    bindingsFlags: { isFetching: false, isError: false } as QueryFlags,
    installationsFlags: { isFetching: false, isError: false } as QueryFlags,
  };
});

vi.mock("@/hooks/datasets/useLinkedDatasets/useLinkedDatasets", () => {
  return {
    useLinkedDatasets: () => {
      return {
        linkedDatasets: mocks.linkedDatasets,
        isFetching: mocks.isFetchingLinked,
        hasFailed: mocks.hasFailedLinked,
      };
    },
  };
});
vi.mock(
  "@/clients/plugins/PluginDataSlotBindingClient/PluginDataSlotBindingClient",
  () => {
    return {
      PluginDataSlotBindingClient: {
        useGetAll: () => {
          return [mocks.bindings, false, mocks.bindingsFlags];
        },
      },
    };
  },
);
vi.mock(
  "@/clients/plugins/PluginInstallationClient/PluginInstallationClient",
  () => {
    return {
      PluginInstallationClient: {
        useGetAll: () => {
          return [mocks.installations, false, mocks.installationsFlags];
        },
      },
    };
  },
);
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-id" };
    },
  };
});
vi.mock(
  "@/views/WorkspaceSettingsPage/WorkspacePluginsTab/useBundledPluginManifests",
  () => {
    return {
      useBundledPluginManifests: () => {
        return [
          {
            hasFailures: mocks.manifestsHaveFailures,
            manifestModules: [
              {
                manifest: {
                  id: "avandar.epidemiology",
                  name: "%plugin.name%",
                  dataSlots: { cases: { title: "%slot.cases.title%" } },
                },
                strings: {
                  en: {
                    "plugin.name": "Epidemiology",
                    "slot.cases.title": "Cases",
                  },
                },
              },
            ],
          },
          mocks.isLoadingManifests,
          { isError: mocks.manifestsQueryFailed },
        ];
      },
    };
  },
);

const UNINSTALLING = "installation-mozambique" as PluginInstallation.Id;

function _renderDependents(): ReturnType<
  typeof renderHook<ReturnType<typeof useDatasetDependents>, unknown>
> {
  return renderHook(
    () => {
      return useDatasetDependents({
        datasetId: "dataset-districts" as Dataset.Id,
        installationId: UNINSTALLING,
      });
    },
    { wrapper: TestProviders },
  );
}

describe("useDatasetDependents loading and error states", () => {
  beforeEach(() => {
    mocks.linkedDatasets = [];
    mocks.isFetchingLinked = false;
    mocks.hasFailedLinked = false;
    mocks.isLoadingManifests = false;
    mocks.manifestsHaveFailures = false;
    mocks.manifestsQueryFailed = false;
    mocks.bindings = [];
    mocks.installations = [
      { id: "installation-epi", pluginId: "avandar.epidemiology" },
      { id: "installation-other", pluginId: "acme.unbundled" },
      { id: UNINSTALLING, pluginId: "avandar.mozambique" },
    ];
    mocks.bindingsFlags = { isFetching: false, isError: false };
    mocks.installationsFlags = { isFetching: false, isError: false };
  });

  it("lists no data slot while the bindings refetch", () => {
    mocks.bindings = [
      { id: "binding-1", installationId: "installation-epi", slotId: "cases" },
    ];
    mocks.bindingsFlags = { isFetching: true, isError: false };

    const { result } = _renderDependents();

    expect(result.current.dependents).toEqual([]);
  });

  it("reports loading while the bindings refetch", () => {
    mocks.bindingsFlags = { isFetching: true, isError: false };

    const { result } = _renderDependents();

    expect(result.current.isLoading).toBe(true);
  });

  it("reports loading while the installs refetch", () => {
    mocks.installationsFlags = { isFetching: true, isError: false };

    const { result } = _renderDependents();

    expect(result.current.isLoading).toBe(true);
  });

  it("reports loading while the bundled manifests load", () => {
    mocks.isLoadingManifests = true;

    const { result } = _renderDependents();

    expect(result.current.isLoading).toBe(true);
  });

  it("reports a failure when a bundled manifest failed to load", () => {
    mocks.manifestsHaveFailures = true;

    const { result } = _renderDependents();

    expect(result.current.hasFailed).toBe(true);
  });

  it("reports a failure when the bundled manifests query failed", () => {
    mocks.manifestsQueryFailed = true;

    const { result } = _renderDependents();

    expect(result.current.hasFailed).toBe(true);
  });

  it("still lists the data slots it found when a bundled manifest failed to load", () => {
    mocks.manifestsHaveFailures = true;
    mocks.bindings = [
      { id: "binding-1", installationId: "installation-epi", slotId: "cases" },
    ];

    const { result } = _renderDependents();

    expect(result.current.dependents).toEqual([
      {
        key: "binding-1",
        kind: "dataSlot",
        label: "Cases in the Epidemiology plugin",
      },
    ]);
  });

  it("reports a failure when the bindings fail to load", () => {
    mocks.bindingsFlags = { isFetching: false, isError: true };

    const { result } = _renderDependents();

    expect(result.current.hasFailed).toBe(true);
  });

  it("lists no data slot when the bindings fail to load", () => {
    mocks.bindings = [
      { id: "binding-1", installationId: "installation-epi", slotId: "cases" },
    ];
    mocks.bindingsFlags = { isFetching: false, isError: true };

    const { result } = _renderDependents();

    expect(result.current.dependents).toEqual([]);
  });

  it("reports a failure when the installs fail to load", () => {
    mocks.installationsFlags = { isFetching: false, isError: true };

    const { result } = _renderDependents();

    expect(result.current.hasFailed).toBe(true);
  });

  it("lists no data slot when the installs fail to load", () => {
    mocks.bindings = [
      { id: "binding-1", installationId: "installation-epi", slotId: "cases" },
    ];
    mocks.installationsFlags = { isFetching: false, isError: true };

    const { result } = _renderDependents();

    expect(result.current.dependents).toEqual([]);
  });

  it("keeps the linked datasets when the data slot lookups fail", () => {
    mocks.linkedDatasets = [{ id: "linked-1", name: "Districts linked" }];
    mocks.bindingsFlags = { isFetching: false, isError: true };

    const { result } = _renderDependents();

    expect(result.current.dependents).toEqual([
      { key: "linked-1", kind: "linkedDataset", label: "Districts linked" },
    ]);
  });

  it("reports loading while the linked datasets refetch", () => {
    mocks.isFetchingLinked = true;

    const { result } = _renderDependents();

    expect(result.current.isLoading).toBe(true);
  });

  it("reports a failure when the linked datasets could not be loaded", () => {
    mocks.hasFailedLinked = true;

    const { result } = _renderDependents();

    expect(result.current.hasFailed).toBe(true);
  });

  it("still lists the data slots it found when the linked lookup failed", () => {
    mocks.hasFailedLinked = true;
    mocks.bindings = [
      { id: "binding-1", installationId: "installation-epi", slotId: "cases" },
    ];

    const { result } = _renderDependents();

    expect(result.current.dependents).toEqual([
      {
        key: "binding-1",
        kind: "dataSlot",
        label: "Cases in the Epidemiology plugin",
      },
    ]);
  });
});
