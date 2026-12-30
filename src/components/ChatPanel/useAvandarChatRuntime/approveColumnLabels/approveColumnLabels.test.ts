// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ColumnSharingStore } from "@/components/ChatPanel/ColumnSharingStore/ColumnSharingStore";
import { approveColumnLabels } from "@/components/ChatPanel/useAvandarChatRuntime/approveColumnLabels/approveColumnLabels";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ApproveColumnLabelsRequest } from "@/lib/agent/dataAgent/DataAgentHost";

const IDENTITY = { workspaceId: "workspace-1", userId: "user-1" };

const STATUS = { columnName: "Estado", labels: ["Cerrada", "Recibida"] };
const TYPE = {
  columnName: "Tipo",
  labels: ["Consulta", "Queja", "Sugerencia"],
};

const { openPromptMock, recordDecisionMock, crossBoundaryMock } = vi.hoisted(
  () => {
    return {
      openPromptMock: vi.fn(),
      recordDecisionMock: vi.fn(),
      crossBoundaryMock: vi.fn(),
    };
  },
);

vi.mock(
  "@/components/privacy/privacy-helpers/openColumnSharingPrompt/openColumnSharingPrompt",
  () => {
    return { openColumnSharingPrompt: openPromptMock };
  },
);

vi.mock(
  "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary",
  () => {
    return { decideIfDataCanCrossBoundary: crossBoundaryMock };
  },
);

vi.mock(
  "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient",
  () => {
    return {
      ConsentAuditEntryClient: { recordConsentDecision: recordDecisionMock },
    };
  },
);

function _approve(
  overrides: Partial<{
    request: Partial<ApproveColumnLabelsRequest>;
    userId: string | undefined;
    conversationId: string;
  }> = {},
): Promise<string[]> {
  return approveColumnLabels({
    workspaceId: IDENTITY.workspaceId as Workspace.Id,
    userId: "userId" in overrides ? overrides.userId : IDENTITY.userId,
    conversationId: overrides.conversationId ?? "chat-1",
    request: {
      datasetId: "requests",
      datasetName: "Solicitudes",
      lists: [STATUS, TYPE],
      ...overrides.request,
    },
  });
}

beforeEach(() => {
  crossBoundaryMock.mockResolvedValue({ approved: true });
  recordDecisionMock.mockResolvedValue(undefined);
});

afterEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
});

describe("approveColumnLabels", () => {
  it("approves the ticked columns and remembers them", async () => {
    openPromptMock.mockResolvedValue({
      kind: "shared",
      columnNames: ["Estado"],
    });

    expect(await _approve()).toEqual(["Estado"]);
    expect(ColumnSharingStore.listSharedDatasets(IDENTITY)).toEqual([
      {
        datasetId: "requests",
        datasetName: "Solicitudes",
        columnNames: ["Estado"],
      },
    ]);
  });

  it("asks only once about the same columns, in any conversation", async () => {
    openPromptMock.mockResolvedValue({
      kind: "shared",
      columnNames: ["Estado", "Tipo"],
    });
    await _approve();

    expect(await _approve({ conversationId: "chat-2" })).toEqual([
      "Estado",
      "Tipo",
    ]);
    expect(openPromptMock).toHaveBeenCalledTimes(1);
  });

  it("asks about a new column without listing the agreed ones", async () => {
    ColumnSharingStore.share(IDENTITY, {
      datasetId: "requests",
      datasetName: "Solicitudes",
      columnNames: ["Estado"],
    });
    openPromptMock.mockResolvedValue({ kind: "shared", columnNames: ["Tipo"] });

    await _approve();

    expect(openPromptMock).toHaveBeenCalledWith(
      expect.objectContaining({ lists: [TYPE] }),
    );
  });

  it("does not ask again about an unticked column in the conversation", async () => {
    openPromptMock.mockResolvedValue({
      kind: "shared",
      columnNames: ["Estado"],
    });
    await _approve();

    expect(await _approve()).toEqual(["Estado"]);
    expect(openPromptMock).toHaveBeenCalledTimes(1);
  });

  it("asks nothing more in a conversation after a refusal", async () => {
    openPromptMock.mockResolvedValue({ kind: "refused" });

    expect(await _approve()).toEqual([]);
    expect(await _approve({ request: { datasetId: "beds" } })).toEqual([]);
    expect(openPromptMock).toHaveBeenCalledTimes(1);
  });

  it("asks again in another conversation after a refusal", async () => {
    openPromptMock.mockResolvedValue({ kind: "refused" });
    await _approve();

    await _approve({ conversationId: "chat-2" });

    expect(openPromptMock).toHaveBeenCalledTimes(2);
  });

  it("sends each approved list through the privacy check, without its text", async () => {
    openPromptMock.mockResolvedValue({
      kind: "shared",
      columnNames: ["Estado"],
    });

    await _approve();

    expect(crossBoundaryMock.mock.calls).toEqual([
      [
        {
          values: STATUS.labels,
          sourceColumn: "Estado",
          context: "column_labels",
          workspaceId: "workspace-1",
          userId: "user-1",
          signal: undefined,
        },
      ],
    ]);
  });

  it("leaves out a list the privacy check turns down", async () => {
    openPromptMock.mockResolvedValue({
      kind: "shared",
      columnNames: ["Estado", "Tipo"],
    });
    crossBoundaryMock
      .mockResolvedValueOnce({ approved: false })
      .mockResolvedValueOnce({ approved: true });

    expect(await _approve()).toEqual(["Tipo"]);
  });

  it("logs what was not shared as counts, never as values", async () => {
    openPromptMock.mockResolvedValue({ kind: "refused" });

    await _approve();

    expect(
      recordDecisionMock.mock.calls.map(([entry]) => {
        return [
          entry.context,
          entry.decision,
          entry.sourceColumn,
          entry.valueCount,
        ];
      }),
    ).toEqual([
      ["column_labels", "cancelled", "Estado", 2],
      ["column_labels", "cancelled", "Tipo", 3],
    ]);
    expect(JSON.stringify(recordDecisionMock.mock.calls)).not.toContain(
      "Recibida",
    );
  });

  it("records nothing when the run is stopped while the prompt is open", async () => {
    const controller = new AbortController();
    openPromptMock.mockImplementation(() => {
      controller.abort();
      return Promise.resolve({ kind: "stopped" });
    });

    await expect(
      _approve({ request: { signal: controller.signal } }),
    ).rejects.toThrow();

    expect(ColumnSharingStore.getRefusal(IDENTITY, "chat-1").hasRefused).toBe(
      false,
    );
    expect(recordDecisionMock).not.toHaveBeenCalled();
    expect(crossBoundaryMock).not.toHaveBeenCalled();
  });

  it("does not return approvals after the run stops during the privacy check", async () => {
    const controller = new AbortController();
    ColumnSharingStore.share(IDENTITY, {
      datasetId: "requests",
      datasetName: "Solicitudes",
      columnNames: ["Estado", "Tipo"],
    });
    crossBoundaryMock.mockImplementationOnce(() => {
      controller.abort();
      return Promise.resolve({ approved: true });
    });

    await expect(
      _approve({ request: { signal: controller.signal } }),
    ).rejects.toThrow();

    expect(openPromptMock).not.toHaveBeenCalled();
  });

  it("keeps an earlier agreement when a later prompt is refused", async () => {
    ColumnSharingStore.share(IDENTITY, {
      datasetId: "requests",
      datasetName: "Solicitudes",
      columnNames: ["Estado"],
    });
    openPromptMock.mockResolvedValue({ kind: "refused" });

    expect(await _approve()).toEqual(["Estado"]);
    expect(await _approve()).toEqual(["Estado"]);
    expect(openPromptMock).toHaveBeenCalledTimes(1);
    expect(recordDecisionMock).toHaveBeenCalledTimes(1);
    expect(recordDecisionMock).toHaveBeenCalledWith(
      expect.objectContaining({
        decision: "cancelled",
        sourceColumn: "Tipo",
        valueCount: 3,
      }),
    );
  });

  it("logs an unticked column without saving or logging its labels", async () => {
    openPromptMock.mockResolvedValue({
      kind: "shared",
      columnNames: ["Estado"],
    });

    await _approve();

    expect(recordDecisionMock).toHaveBeenCalledTimes(1);
    expect(recordDecisionMock).toHaveBeenCalledWith(
      expect.objectContaining({
        context: "column_labels",
        decision: "cancelled",
        sourceColumn: "Tipo",
        valueCount: 3,
      }),
    );
    const log = JSON.stringify(recordDecisionMock.mock.calls);
    const storage = Array.from(
      { length: window.localStorage.length },
      (_item, index) => {
        const key = window.localStorage.key(index);
        return key ? window.localStorage.getItem(key) : undefined;
      },
    ).join("\n");
    expect(storage).toContain("Solicitudes");
    [...STATUS.labels, ...TYPE.labels].forEach((label) => {
      expect(log).not.toContain(label);
      expect(storage).not.toContain(label);
    });
  });

  it("shares nothing and asks nothing with no signed-in user", async () => {
    expect(await _approve({ userId: undefined })).toEqual([]);
    expect(openPromptMock).not.toHaveBeenCalled();
  });
});
