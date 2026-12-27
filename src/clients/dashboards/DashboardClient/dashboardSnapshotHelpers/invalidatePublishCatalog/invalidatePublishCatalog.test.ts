/** Publish catalog invalidation targets workspace lists and conversions. */
import { where } from "@avandar/utils";
import { afterEach, expect, it, vi } from "vitest";
import { uuid } from "$/lib/uuid";
import { DataDictionaryCodeListClient } from "@/clients/dataDictionaries/DataDictionaryCodeListClient";
import { DictionaryBindingClient } from "@/clients/dataDictionaries/DictionaryBindingClient";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { VirtualDatasetClient } from "@/clients/datasets/source-datasets/VirtualDatasetClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { invalidatePublishCatalog } from "./invalidatePublishCatalog";
import type { Workspace } from "$/models/Workspace/Workspace";

const { online } = vi.hoisted(() => {
  return {
    online: vi.fn(() => {
      return true;
    }),
  };
});
vi.mock("@avandar/browser-utils", async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import("@avandar/browser-utils")>()),
    getIsOnline: online,
  };
});
afterEach(() => {
  AvaQueryClient.clear();
  vi.restoreAllMocks();
});

it.each([true, false])(
  "invalidates publish catalog queries with online=%s",
  async (isOnline) => {
    online.mockReturnValue(isOnline);
    const workspaceId = uuid<Workspace.Id>();
    const otherId = uuid<Workspace.Id>();
    const targetKeys = [
      DatasetClient.QueryKeys.getAll(where("workspace_id", "eq", workspaceId)),
      ConceptClient.QueryKeys.getAll(where("workspace_id", "eq", workspaceId)),
      [DatasetColumnClient.getClientName(), "getAll"],
      [DictionaryBindingClient.getClientName(), "getAll"],
      [DataDictionaryCodeListClient.getClientName(), "getAll"],
    ];
    const retainedKeys = [
      DatasetClient.QueryKeys.getAll(where("workspace_id", "eq", otherId)),
      ConceptClient.QueryKeys.getAll(where("workspace_id", "eq", otherId)),
      [VirtualDatasetClient.getClientName(), "getAll"],
    ];
    [...targetKeys, ...retainedKeys].forEach((key) => {
      return AvaQueryClient.setQueryData(key, []);
    });
    const invalidate = vi.spyOn(AvaQueryClient, "invalidateQueries");
    await invalidatePublishCatalog(workspaceId);
    targetKeys.forEach((key) => {
      expect(AvaQueryClient.getQueryState(key)?.isInvalidated).toBe(isOnline);
    });
    retainedKeys.forEach((key) => {
      expect(AvaQueryClient.getQueryState(key)?.isInvalidated).toBe(false);
    });
    expect(invalidate).toHaveBeenCalledTimes(isOnline ? 5 : 0);
    invalidate.mock.calls.forEach(([filters]) => {
      expect(filters?.refetchType).toBe("none");
    });
  },
);
