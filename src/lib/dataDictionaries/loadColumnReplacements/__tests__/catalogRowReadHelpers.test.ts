/** Offline dictionary row coverage, freshness, and account isolation. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import { readWorkspaceDictionaryRows } from "@/lib/dataDictionaries/loadColumnReplacements/catalogRowReadHelpers";
import type { UserId } from "$/models/User/User.types";
import type { Workspace } from "$/models/Workspace/Workspace";

const account = vi.hoisted(() => {
  return { getSession: vi.fn(), subscribe: vi.fn() };
});

vi.mock("@/clients/AuthClient/AuthClient", () => {
  return {
    AuthClient: {
      getCurrentSession: account.getSession,
      onAuthStateChange: account.subscribe,
    },
  };
});

const workspaceId = "11111111-1111-4111-8111-111111111111" as Workspace.Id;
const userId = "22222222-2222-4222-8222-222222222222" as UserId;
const row = { id: "A", workspaceId, label: "Current" };
const read = vi.fn<() => Promise<Array<typeof row>>>();
const queryPrefix = ["dictionary", "getAll"];

const options = {
  scope: { workspaceId, userId },
  ids: ["A", "B"],
  getQueryKey: (ids: readonly string[]) => {
    return [...queryPrefix, { ids }];
  },
  getId: (record: typeof row) => {
    return record.id;
  },
  read,
  emptySubsetIsComplete: true,
};

beforeEach(() => {
  AvaQueryClient.clear();
  vi.resetAllMocks();
  vi.stubGlobal("navigator", { onLine: true });
  account.getSession.mockResolvedValue({ user: { id: userId } });
  account.subscribe.mockReturnValue({ unsubscribe: vi.fn() });
});

afterEach(() => {
  AvaQueryClient.clear();
  vi.unstubAllGlobals();
});

it("serves a confirmed empty binding subset without reading the server", async () => {
  read.mockResolvedValueOnce([row]);
  await readWorkspaceDictionaryRows(options);
  vi.stubGlobal("navigator", { onLine: false });
  read.mockRejectedValue(new Error("Network unavailable"));

  await expect(
    readWorkspaceDictionaryRows({ ...options, ids: ["B"] }),
  ).resolves.toEqual([]);
  expect(read).toHaveBeenCalledOnce();
});

it("serves the exact offline rows when scoped rows differ", async () => {
  read.mockResolvedValueOnce([row]);
  await readWorkspaceDictionaryRows(options);
  vi.stubGlobal("navigator", { onLine: false });
  const exact = [{ ...row, label: "Exact" }];
  AvaQueryClient.setQueryData(options.getQueryKey(["A"]), exact);

  await expect(
    readWorkspaceDictionaryRows({ ...options, ids: ["A"] }),
  ).resolves.toEqual(exact);
  expect(read).toHaveBeenCalledOnce();
});

it("discards a previously cached code list when a successful read omits it", async () => {
  const codeListOptions = { ...options, emptySubsetIsComplete: false };
  read.mockResolvedValueOnce([row]);
  await readWorkspaceDictionaryRows(codeListOptions);
  await AvaQueryClient.invalidateQueries({
    queryKey: options.getQueryKey(options.ids),
    exact: true,
  });
  read.mockResolvedValueOnce([]);
  await readWorkspaceDictionaryRows(codeListOptions);
  vi.stubGlobal("navigator", { onLine: false });
  read.mockRejectedValue(new Error("Network unavailable"));

  await expect(
    readWorkspaceDictionaryRows({ ...codeListOptions, ids: ["A"] }),
  ).rejects.toThrow("Network unavailable");
});

it("does not use a scoped subset after dictionary invalidation", async () => {
  read.mockResolvedValueOnce([row]);
  await readWorkspaceDictionaryRows(options);
  await AvaQueryClient.invalidateQueries({ queryKey: queryPrefix });
  vi.stubGlobal("navigator", { onLine: false });
  read.mockRejectedValue(new Error("Network unavailable"));

  await expect(
    readWorkspaceDictionaryRows({ ...options, ids: ["A"] }),
  ).rejects.toThrow("Network unavailable");
});

it("serves a refreshed subset offline after one dictionary invalidation", async () => {
  read.mockResolvedValueOnce([row]);
  await readWorkspaceDictionaryRows(options);
  await AvaQueryClient.invalidateQueries({ queryKey: queryPrefix });
  const refreshed = { ...row, label: "Refreshed" };
  read.mockResolvedValueOnce([refreshed]);
  await readWorkspaceDictionaryRows(options);

  vi.stubGlobal("navigator", { onLine: false });
  read.mockRejectedValue(new Error("Network unavailable"));

  await expect(
    readWorkspaceDictionaryRows({ ...options, ids: ["A"] }),
  ).resolves.toEqual([refreshed]);
});

it("keeps a freshly confirmed subset available during an invalidated overlapping reload", async () => {
  read.mockResolvedValueOnce([row]);
  await readWorkspaceDictionaryRows(options);
  await AvaQueryClient.invalidateQueries({ queryKey: queryPrefix });
  const refreshed = { ...row, label: "Refreshed" };
  read.mockResolvedValueOnce([refreshed]);
  await readWorkspaceDictionaryRows({ ...options, ids: ["A", "C"] });

  const started = Promise.withResolvers<void>();
  const response = Promise.withResolvers<Array<typeof row>>();
  read.mockImplementationOnce(() => {
    started.resolve();
    return response.promise;
  });
  const reload = readWorkspaceDictionaryRows(options);
  await started.promise;
  vi.stubGlobal("navigator", { onLine: false });
  read.mockRejectedValue(new Error("Network unavailable"));

  try {
    await expect(
      readWorkspaceDictionaryRows({ ...options, ids: ["A"] }),
    ).resolves.toEqual([refreshed]);
  } finally {
    response.resolve([refreshed]);
    await reload;
  }
});

it("does not publish a subset invalidated during its read", async () => {
  const started = Promise.withResolvers<void>();
  const response = Promise.withResolvers<Array<typeof row>>();
  read.mockImplementationOnce(() => {
    started.resolve();
    return response.promise;
  });
  const load = readWorkspaceDictionaryRows(options);
  await started.promise;
  await AvaQueryClient.invalidateQueries({ queryKey: queryPrefix });
  response.resolve([row]);
  await expect(load).resolves.toEqual([row]);
  vi.stubGlobal("navigator", { onLine: false });
  read.mockRejectedValue(new Error("Network unavailable"));

  await expect(
    readWorkspaceDictionaryRows({ ...options, ids: ["A"] }),
  ).rejects.toThrow("Network unavailable");
});

it.each([true, false])(
  "does not publish a subset after two invalidations when missing rows are complete: %s",
  async (emptySubsetIsComplete) => {
    const scopedOptions = { ...options, emptySubsetIsComplete };
    AvaQueryClient.setQueryData(options.getQueryKey(options.ids), [row]);
    await AvaQueryClient.invalidateQueries({ queryKey: queryPrefix });
    const started = Promise.withResolvers<void>();
    const response = Promise.withResolvers<Array<typeof row>>();
    read.mockImplementationOnce(() => {
      started.resolve();
      return response.promise;
    });
    const load = readWorkspaceDictionaryRows(scopedOptions);
    await started.promise;
    await AvaQueryClient.invalidateQueries({ queryKey: queryPrefix });
    response.resolve([row]);
    await expect(load).resolves.toEqual([row]);

    vi.stubGlobal("navigator", { onLine: false });
    read.mockRejectedValue(new Error("Network unavailable"));
    await expect(
      readWorkspaceDictionaryRows({ ...scopedOptions, ids: ["A"] }),
    ).rejects.toThrow("Network unavailable");
  },
);

it("does not promote the exact fallback after a live read fails", async () => {
  AvaQueryClient.setQueryData(options.getQueryKey(options.ids), [row]);
  await AvaQueryClient.invalidateQueries({ queryKey: queryPrefix });
  read.mockRejectedValue(new Error("Network unavailable"));
  await expect(readWorkspaceDictionaryRows(options)).resolves.toEqual([row]);
  vi.stubGlobal("navigator", { onLine: false });

  await expect(
    readWorkspaceDictionaryRows({ ...options, ids: ["A"] }),
  ).rejects.toThrow("Network unavailable");
});

it.each(["account", "workspace"] as const)(
  "does not reuse a subset in another %s",
  async (changed) => {
    read.mockResolvedValueOnce([row]);
    await readWorkspaceDictionaryRows(options);
    const scope = {
      userId:
        changed === "account"
          ? ("33333333-3333-4333-8333-333333333333" as UserId)
          : userId,
      workspaceId:
        changed === "workspace"
          ? ("44444444-4444-4444-8444-444444444444" as Workspace.Id)
          : workspaceId,
    };
    account.getSession.mockResolvedValue({ user: { id: scope.userId } });
    vi.stubGlobal("navigator", { onLine: false });
    read.mockRejectedValue(new Error("Network unavailable"));

    await expect(
      readWorkspaceDictionaryRows({ ...options, ids: ["A"], scope }),
    ).rejects.toThrow("Network unavailable");
  },
);

it("does not publish a subset after the account changes during its read", async () => {
  const started = Promise.withResolvers<void>();
  const response = Promise.withResolvers<Array<typeof row>>();
  read.mockImplementationOnce(() => {
    started.resolve();
    return response.promise;
  });
  const load = readWorkspaceDictionaryRows(options);
  await started.promise;
  const onAuthChange = account.subscribe.mock.calls[0]![0];
  onAuthChange("SIGNED_OUT", null);
  onAuthChange("SIGNED_IN", { user: { id: userId } });
  response.resolve([row]);
  await expect(load).resolves.toEqual([row]);
  vi.stubGlobal("navigator", { onLine: false });
  read.mockRejectedValue(new Error("Network unavailable"));

  await expect(
    readWorkspaceDictionaryRows({ ...options, ids: ["A"] }),
  ).rejects.toThrow("Network unavailable");
});
