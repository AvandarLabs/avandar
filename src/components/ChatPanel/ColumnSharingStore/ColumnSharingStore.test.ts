// @vitest-environment jsdom
/** Behavioral tests for the record of shared and refused columns. */
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ColumnSharingStore,
  useSharedDatasets,
} from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";
import { act, renderHook } from "@/test-utils";

const IDENTITY = { workspaceId: "ws-1", userId: "user-1" };
const ESTADO = { datasetId: "requests", columnName: "Estado" };
const TIPO = { datasetId: "requests", columnName: "Tipo" };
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

function _share({
  columnNames,
  datasetId = "requests",
}: {
  columnNames: string[];
  datasetId?: string;
}): void {
  ColumnSharingStore.share(IDENTITY, {
    datasetId,
    datasetName: "Requests",
    columnNames,
  });
}

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe("ColumnSharingStore agreements", () => {
  it("shares nothing until the person agrees", () => {
    expect(ColumnSharingStore.isShared(IDENTITY, ESTADO)).toBe(false);
  });

  it("adds to a dataset's earlier agreement", () => {
    _share({ columnNames: ["Estado"] });
    _share({ columnNames: ["Tipo", "Estado"] });

    expect(ColumnSharingStore.listSharedDatasets(IDENTITY)).toEqual([
      {
        datasetId: "requests",
        datasetName: "Requests",
        columnNames: ["Estado", "Tipo"],
      },
    ]);
  });

  it("stores only dataset metadata and agreed column names", () => {
    const shared = {
      datasetId: "requests",
      datasetName: "Requests",
      columnNames: ["Estado"],
      labels: ["In progress"],
    };

    ColumnSharingStore.share(IDENTITY, shared);

    expect(
      JSON.parse(
        window.localStorage.getItem("ava.chat.sharedColumns.ws-1.user-1") ??
          "[]",
      ),
    ).toEqual([
      {
        datasetId: "requests",
        datasetName: "Requests",
        columnNames: ["Estado"],
      },
    ]);
  });

  it.each([
    ["another person", { ...IDENTITY, userId: "user-2" }],
    ["another workspace", { ...IDENTITY, workspaceId: "ws-2" }],
  ])("does not count for %s", (_who, identity) => {
    _share({ columnNames: ["Estado"] });

    expect(ColumnSharingStore.isShared(identity, ESTADO)).toBe(false);
  });

  it("does not count for a column of the same name elsewhere", () => {
    _share({ columnNames: ["Estado"] });

    expect(
      ColumnSharingStore.isShared(IDENTITY, {
        datasetId: "other",
        columnName: "Estado",
      }),
    ).toBe(false);
  });

  it.each([["not JSON"], ['{"requests":true}'], ['[{"datasetId":1}]']])(
    "reads damaged storage as nothing shared: %s",
    (raw) => {
      window.localStorage.setItem("ava.chat.sharedColumns.ws-1.user-1", raw);

      expect(ColumnSharingStore.listSharedDatasets(IDENTITY)).toEqual([]);
    },
  );

  it("keeps an agreement for the open page when storage is full", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Quota exceeded");
    });
    _share({ columnNames: ["Estado"] });

    expect(ColumnSharingStore.isShared(IDENTITY, ESTADO)).toBe(true);

    vi.restoreAllMocks();
    ColumnSharingStore.stopSharing({
      identity: IDENTITY,
      datasetId: "requests",
      conversationId: undefined,
    });
  });

  it("tells the header when sharing changes", () => {
    const { result } = renderHook(() => {
      return useSharedDatasets(IDENTITY);
    });
    expect(result.current).toEqual([]);

    act(() => {
      _share({ columnNames: ["Estado"] });
    });

    expect(result.current).toHaveLength(1);
  });
});

describe("ColumnSharingStore refusals", () => {
  it("keeps a refusal to its own conversation", () => {
    ColumnSharingStore.refuse(IDENTITY, "chat-1");

    expect(ColumnSharingStore.getRefusal(IDENTITY, "chat-1").hasRefused).toBe(
      true,
    );
    expect(ColumnSharingStore.getRefusal(IDENTITY, "chat-2").hasRefused).toBe(
      false,
    );
  });

  it("leaves earlier agreements in place after a refusal", () => {
    _share({ columnNames: ["Estado"] });
    ColumnSharingStore.refuse(IDENTITY, "chat-1");

    expect(ColumnSharingStore.isShared(IDENTITY, ESTADO)).toBe(true);
  });

  it("collects the columns left out of each request", () => {
    const heldBack = {
      identity: IDENTITY,
      conversationId: "chat-1",
      datasetId: "requests",
    };
    ColumnSharingStore.holdBack({ ...heldBack, columnNames: ["Tipo"] });
    ColumnSharingStore.holdBack({ ...heldBack, columnNames: ["Zona"] });

    expect(ColumnSharingStore.getRefusal(IDENTITY, "chat-1")).toMatchObject({
      hasRefused: false,
      heldBackColumns: { requests: ["Tipo", "Zona"] },
    });
  });

  it("keeps the 50 most recent conversations", () => {
    Array.from({ length: 51 }, (_item, index) => {
      ColumnSharingStore.refuse(IDENTITY, `chat-${index}`);
    });

    expect(ColumnSharingStore.getRefusal(IDENTITY, "chat-0").hasRefused).toBe(
      false,
    );
    expect(ColumnSharingStore.getRefusal(IDENTITY, "chat-1").hasRefused).toBe(
      true,
    );
  });

  it("forgets a closed conversation and keeps the agreements", () => {
    _share({ columnNames: ["Estado"] });
    ColumnSharingStore.refuse(IDENTITY, "chat-1");

    ColumnSharingStore.clearConversation(IDENTITY, "chat-1");

    expect(ColumnSharingStore.getRefusal(IDENTITY, "chat-1").hasRefused).toBe(
      false,
    );
    expect(ColumnSharingStore.isShared(IDENTITY, ESTADO)).toBe(true);
  });
});

describe("ColumnSharingStore.stopSharing", () => {
  it("withdraws one dataset and holds its columns back in the open chat", () => {
    _share({ columnNames: ["Estado", "Tipo"] });
    _share({ columnNames: ["Zona"], datasetId: "visits" });

    ColumnSharingStore.stopSharing({
      identity: IDENTITY,
      datasetId: "requests",
      conversationId: "chat-1",
    });

    expect(ColumnSharingStore.isShared(IDENTITY, ESTADO)).toBe(false);
    expect(ColumnSharingStore.isShared(IDENTITY, TIPO)).toBe(false);
    expect(
      ColumnSharingStore.isShared(IDENTITY, {
        datasetId: "visits",
        columnName: "Zona",
      }),
    ).toBe(true);
    expect(
      ColumnSharingStore.getRefusal(IDENTITY, "chat-1").heldBackColumns,
    ).toEqual({ requests: ["Estado", "Tipo"] });
  });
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
    _share({ columnNames: ["Estado"] });
    _share({ columnNames: ["Zona"], datasetId: "visits" });
    _limitAgreementStorage();
    _share({ columnNames: [LONG_COLUMN_NAME], datasetId: "oversized" });

    ColumnSharingStore.stopSharing({
      identity: IDENTITY,
      datasetId: "requests",
      conversationId: "chat-quota",
    });

    expect(JSON.parse(window.localStorage.getItem(AGREEMENTS_KEY) ?? "[]"))
      .toEqual([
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
    _share({ columnNames: ["Estado"] });
    _limitAgreementStorage();
    _share({ columnNames: [LONG_COLUMN_NAME], datasetId: "oversized" });

    _share({ columnNames: ["Zona"], datasetId: "visits" });

    expect(JSON.parse(window.localStorage.getItem(AGREEMENTS_KEY) ?? "[]"))
      .toEqual([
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
    _share({ columnNames: ["Estado"] });
    _share({ columnNames: ["Zona"], datasetId: "visits" });
    _limitAgreementStorage();
    _share({ columnNames: [LONG_COLUMN_NAME], datasetId: "oversized" });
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

    expect(JSON.parse(window.localStorage.getItem(AGREEMENTS_KEY) ?? "[]"))
      .toEqual([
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
  ])("does not retain withdrawn stored columns after sharing $request", ({ columnNames }) => {
    _share({ columnNames: ["Estado"] });
    _limitAgreementStorage();
    _share({ columnNames });
    window.localStorage.removeItem(AGREEMENTS_KEY);

    expect(ColumnSharingStore.listSharedDatasets(IDENTITY)).toEqual([
      {
        datasetId: "requests",
        datasetName: "Requests",
        columnNames: [LONG_COLUMN_NAME],
      },
    ]);
  });

  it("withdraws for the open page when every storage mutation is denied", () => {
    _share({ columnNames: ["Estado"] });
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
    expect(JSON.parse(window.localStorage.getItem(AGREEMENTS_KEY) ?? "[]"))
      .toEqual([
        {
          datasetId: "requests",
          datasetName: "Requests",
          columnNames: ["Estado"],
        },
      ]);
  });

  it("saves pending new columns after a denied withdrawal when storage recovers", () => {
    _share({ columnNames: ["Estado"] });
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
    _share({ columnNames: ["Tipo"] });

    vi.restoreAllMocks();
    _share({ columnNames: ["Zona"] });

    expect(JSON.parse(window.localStorage.getItem(AGREEMENTS_KEY) ?? "[]"))
      .toEqual([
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
      _share({ columnNames: [LONG_COLUMN_NAME], datasetId: "oversized" });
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
