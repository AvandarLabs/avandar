/**
 * Checks that a caller hears when the consent modal opens and closes, and
 * hears nothing for a send that needs no question.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { decideIfDataCanCrossBoundary } from "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary";
import type { User } from "$/models/User/User";
import type { Workspace } from "$/models/Workspace/Workspace";

const { openConsentModalMock } = vi.hoisted(() => {
  return { openConsentModalMock: vi.fn() };
});

vi.mock("@/components/privacy/privacy-helpers/openConsentModal", () => {
  return { openConsentModal: openConsentModalMock };
});

vi.mock(
  "@/clients/privacy/ConsentAuditEntryClient/ConsentAuditEntryClient",
  () => {
    return { ConsentAuditEntryClient: { recordConsentDecision: vi.fn() } };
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

vi.mock("@/components/privacy/privacy-helpers/PendingAcks", () => {
  return { PendingAcks: { registerAck: vi.fn() } };
});

const REQUEST = {
  text: "How many rows?",
  context: "user_message_text",
  workspaceId: "workspace-1" as Workspace.Id,
  userId: "user-1" as User.Id,
} as const;

describe("consent modal open changes", () => {
  beforeEach(() => {
    openConsentModalMock.mockReset().mockResolvedValue({ action: "cancel" });
  });

  it("says when the question opens and when it closes", async () => {
    const onModalOpenChange = vi.fn();
    openConsentModalMock.mockImplementation(async () => {
      expect(onModalOpenChange.mock.calls).toEqual([[true]]);
      return { action: "cancel" };
    });

    await decideIfDataCanCrossBoundary({
      ...REQUEST,
      explicitConsentRequired: true,
      onModalOpenChange,
    });

    expect(onModalOpenChange.mock.calls).toEqual([[true], [false]]);
  });

  it("says nothing when the send needs no question", async () => {
    const onModalOpenChange = vi.fn();

    await decideIfDataCanCrossBoundary({ ...REQUEST, onModalOpenChange });

    expect(openConsentModalMock).not.toHaveBeenCalled();
    expect(onModalOpenChange).not.toHaveBeenCalled();
  });

  it("still says the question closed when the modal rejects", async () => {
    const onModalOpenChange = vi.fn();
    openConsentModalMock.mockRejectedValue(new Error("modal failed"));

    await expect(
      decideIfDataCanCrossBoundary({
        ...REQUEST,
        explicitConsentRequired: true,
        onModalOpenChange,
      }),
    ).rejects.toThrow("modal failed");

    expect(onModalOpenChange.mock.calls).toEqual([[true], [false]]);
  });
});
