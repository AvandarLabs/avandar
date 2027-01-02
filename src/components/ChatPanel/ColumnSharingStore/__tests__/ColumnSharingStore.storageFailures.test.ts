// @vitest-environment jsdom
/** Tests for sharing and withdrawing agreements when storage fails. */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ESTADO,
  IDENTITY,
  shareTestColumns,
} from "@/components/ChatPanel/ColumnSharingStore/__tests__/ColumnSharingStore.fixtures";
import { ColumnSharingStore } from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";
import { useSharedDatasets } from "@/components/ChatPanel/ColumnSharingStore/useSharedDatasets";
import { act, renderHook } from "@/test-utils";

const AGREEMENTS_KEY = "ava.chat.sharedColumns.ws-1.user-1";
const LONG_COLUMN_NAME = "Wide column ".repeat(100);

function _limitAgreementStorage(): void {
  const setItem = window.localStorage.setItem.bind(window.localStorage);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation((key, value) => {
    if (key === AGREEMENTS_KEY && value.length > 512) {
      throw new Error("Quota exceeded");
    }
    setItem(key, value);
  });
}

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("ColumnSharingStore storage failures", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    ["requests", "oversized", "visits"].forEach((datasetId) => {
      ColumnSharingStore.stopSharing({
        identity: IDENTITY,
        datasetId,
        conversationId: undefined,
      });
    });
    window.localStorage.clear();
  });

  it("persists a withdrawal while another agreement exceeds storage quota", () => {
    shareTestColumns({ columnNames: ["Estado"] });
    shareTestColumns({ columnNames: ["Zona"], datasetId: "visits" });
    _limitAgreementStorage();
    shareTestColumns({
      columnNames: [LONG_COLUMN_NAME],
      datasetId: "oversized",
    });

    ColumnSharingStore.stopSharing({
      identity: IDENTITY,
      datasetId: "requests",
      conversationId: "chat-quota",
    });

    expect(
      JSON.parse(window.localStorage.getItem(AGREEMENTS_KEY) ?? "[]"),
    ).toEqual([
      {
        datasetId: "visits",
        datasetName: "Requests",
        columnNames: ["Zona"],
      },
    ]);
    expect(ColumnSharingStore.isShared(IDENTITY, ESTADO)).toBe(false);
    expect(
      ColumnSharingStore.isShared(IDENTITY, {
        datasetId: "oversized",
        columnName: LONG_COLUMN_NAME,
      }),
    ).toBe(true);
    expect(
      ColumnSharingStore.getRefusal(IDENTITY, "chat-quota").heldBackColumns,
    ).toEqual({ requests: ["Estado"] });
  });

  it("persists an independent agreement while an earlier one exceeds quota", () => {
    shareTestColumns({ columnNames: ["Estado"] });
    _limitAgreementStorage();
    shareTestColumns({
      columnNames: [LONG_COLUMN_NAME],
      datasetId: "oversized",
    });

    shareTestColumns({ columnNames: ["Zona"], datasetId: "visits" });

    expect(
      JSON.parse(window.localStorage.getItem(AGREEMENTS_KEY) ?? "[]"),
    ).toEqual([
      {
        datasetId: "requests",
        datasetName: "Requests",
        columnNames: ["Estado"],
      },
      {
        datasetId: "visits",
        datasetName: "Requests",
        columnNames: ["Zona"],
      },
    ]);
    expect(
      ColumnSharingStore.isShared(IDENTITY, {
        datasetId: "oversized",
        columnName: LONG_COLUMN_NAME,
      }),
    ).toBe(true);
  });

  it("does not restore another tab's withdrawal from a failed-write snapshot", () => {
    shareTestColumns({ columnNames: ["Estado"] });
    shareTestColumns({ columnNames: ["Zona"], datasetId: "visits" });
    _limitAgreementStorage();
    shareTestColumns({
      columnNames: [LONG_COLUMN_NAME],
      datasetId: "oversized",
    });
    window.localStorage.setItem(
      AGREEMENTS_KEY,
      JSON.stringify([
        {
          datasetId: "visits",
          datasetName: "Requests",
          columnNames: ["Zona"],
        },
      ]),
    );

    ColumnSharingStore.stopSharing({
      identity: IDENTITY,
      datasetId: "oversized",
      conversationId: undefined,
    });

    expect(
      JSON.parse(window.localStorage.getItem(AGREEMENTS_KEY) ?? "[]"),
    ).toEqual([
      {
        datasetId: "visits",
        datasetName: "Requests",
        columnNames: ["Zona"],
      },
    ]);
    expect(ColumnSharingStore.isShared(IDENTITY, ESTADO)).toBe(false);
  });

  it.each([
    { request: "only new columns", columnNames: [LONG_COLUMN_NAME] },
    {
      request: "new and already agreed columns",
      columnNames: ["Estado", LONG_COLUMN_NAME],
    },
  ])(
    "does not retain withdrawn stored columns after sharing $request",
    ({ columnNames }) => {
      shareTestColumns({ columnNames: ["Estado"] });
      _limitAgreementStorage();
      shareTestColumns({ columnNames });
      window.localStorage.removeItem(AGREEMENTS_KEY);

      expect(ColumnSharingStore.listSharedDatasets(IDENTITY)).toEqual([
        {
          datasetId: "requests",
          datasetName: "Requests",
          columnNames: [LONG_COLUMN_NAME],
        },
      ]);
    },
  );

  it("withdraws for the open page when every storage mutation is denied", () => {
    shareTestColumns({ columnNames: ["Estado"] });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage denied");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("Storage denied");
    });

    ColumnSharingStore.stopSharing({
      identity: IDENTITY,
      datasetId: "requests",
      conversationId: undefined,
    });

    expect(ColumnSharingStore.isShared(IDENTITY, ESTADO)).toBe(false);
    expect(
      JSON.parse(window.localStorage.getItem(AGREEMENTS_KEY) ?? "[]"),
    ).toEqual([
      {
        datasetId: "requests",
        datasetName: "Requests",
        columnNames: ["Estado"],
      },
    ]);
  });

  it("saves pending new columns after a denied withdrawal when storage recovers", () => {
    shareTestColumns({ columnNames: ["Estado"] });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage denied");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("Storage denied");
    });
    ColumnSharingStore.stopSharing({
      identity: IDENTITY,
      datasetId: "requests",
      conversationId: undefined,
    });
    shareTestColumns({ columnNames: ["Tipo"] });

    vi.restoreAllMocks();
    shareTestColumns({ columnNames: ["Zona"] });

    expect(
      JSON.parse(window.localStorage.getItem(AGREEMENTS_KEY) ?? "[]"),
    ).toEqual([
      {
        datasetId: "requests",
        datasetName: "Requests",
        columnNames: ["Tipo", "Zona"],
      },
    ]);
  });

  it("updates the header for an agreement kept only in the open page", () => {
    _limitAgreementStorage();
    const { result, unmount } = renderHook(() => {
      return useSharedDatasets(IDENTITY);
    });

    act(() => {
      shareTestColumns({
        columnNames: [LONG_COLUMN_NAME],
        datasetId: "oversized",
      });
    });

    expect(result.current).toEqual([
      {
        datasetId: "oversized",
        datasetName: "Requests",
        columnNames: [LONG_COLUMN_NAME],
      },
    ]);

    act(() => {
      ColumnSharingStore.stopSharing({
        identity: IDENTITY,
        datasetId: "oversized",
        conversationId: undefined,
      });
    });

    expect(result.current).toEqual([]);
    unmount();
  });
});
