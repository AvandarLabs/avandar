/**
 * Checks what the privacy log records when label lists cross to a hosted
 * model: the column and the number of values, and never a value.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { decideIfDataCanCrossBoundary } from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ConsentDecision } from "@/components/privacy/ConsentModal/ConsentModal";

type OpenedModal = {
  children: { props: { onClose: (decision: ConsentDecision) => void } };
};

const { openModalMock, recordConsentMock } = vi.hoisted(() => {
  return {
    openModalMock: vi.fn<(modal: OpenedModal) => string>(),
    recordConsentMock: vi.fn(),
  };
});

vi.mock("@mantine/modals", () => {
  return { modals: { open: openModalMock, close: vi.fn() } };
});
vi.mock("@/components/privacy/ConsentModal/ConsentModal", () => {
  return { ConsentModal: vi.fn() };
});
vi.mock(
  "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient",
  () => {
    return {
      ConsentAuditEntryClient: { recordConsentDecision: recordConsentMock },
    };
  },
);
vi.mock("@/components/privacy/privacy-helpers/SessionSecret", () => {
  return {
    SessionSecret: {
      hashTextPayload: vi.fn().mockResolvedValue("hash"),
      issueAckToken: vi.fn().mockResolvedValue("token"),
    },
  };
});

function _decide(
  overrides: Partial<Parameters<typeof decideIfDataCanCrossBoundary>[0]> = {},
): ReturnType<typeof decideIfDataCanCrossBoundary> {
  return decideIfDataCanCrossBoundary({
    values: ["Cerrada", "En revisión", "Recibida"],
    sourceColumn: "Estado",
    context: "column_labels",
    workspaceId: "workspace-1" as Workspace.Id,
    userId: "user-1",
    ...overrides,
  });
}

function _answerModalWith(action: ConsentDecision["action"]): void {
  openModalMock.mockImplementation((modal) => {
    queueMicrotask(() => {
      modal.children.props.onClose({ action });
    });
    return "modal-1";
  });
}

afterEach(() => {
  vi.clearAllMocks();
});

describe("the privacy log entry of a label list", () => {
  it("records the column and the number of labels of a clean list", async () => {
    await _decide();

    expect(openModalMock).not.toHaveBeenCalled();
    expect(recordConsentMock).toHaveBeenCalledWith(
      expect.objectContaining({
        context: "column_labels",
        decision: "approved",
        sourceColumn: "Estado",
        valueCount: 3,
      }),
    );
  });

  it("never records a label", async () => {
    await _decide();

    expect(JSON.stringify(recordConsentMock.mock.calls)).not.toContain(
      "Recibida",
    );
  });

  it.each([
    { action: "send", decision: "approved" },
    { action: "cancel", decision: "cancelled" },
  ] as const)(
    "records the number of values when a flagged list is $decision",
    async ({ action, decision }) => {
      _answerModalWith(action);

      await _decide({ values: ["ana@example.com", "Recibida"] });

      expect(recordConsentMock).toHaveBeenCalledWith(
        expect.objectContaining({ decision, valueCount: 2 }),
      );
      expect(JSON.stringify(recordConsentMock.mock.calls)).not.toContain(
        "ana@example.com",
      );
      expect(JSON.stringify(recordConsentMock.mock.calls)).not.toContain(
        "Recibida",
      );
    },
  );

  it.each([
    {
      action: undefined,
      values: ["Cerrada", "Recibida"],
      decision: "approved",
    },
    { action: "send", values: ["ana@example.com"], decision: "approved" },
    { action: "cancel", values: ["ana@example.com"], decision: "cancelled" },
  ] as const)(
    "records the value count for an existing context with $action",
    async ({ action, values, decision }) => {
      if (action) {
        _answerModalWith(action);
      }

      await _decide({ context: "discovery_clarification", values });

      expect(recordConsentMock).toHaveBeenCalledWith(
        expect.objectContaining({
          context: "discovery_clarification",
          decision,
          valueCount: values.length,
        }),
      );
    },
  );
});
