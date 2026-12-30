import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getDictionarySuggestionsMaxTokens,
  stringifyDictionarySuggestionsRequest,
} from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt";
import { uuid } from "$/lib/uuid";
import { LocalChatModel } from "$/models/chat/LocalChatModel/LocalChatModel";
import { SAMPLE_LABELS_REQUEST } from "@/lib/dataDictionaries/DictionarySuggestions/__tests__/DictionarySuggestions.fixtures";
import { DictionarySuggestions } from "@/lib/dataDictionaries/DictionarySuggestions/DictionarySuggestions";
import type { Workspace } from "$/models/Workspace/Workspace";

const { decideMock, consumeAckMock } = vi.hoisted(() => {
  return { decideMock: vi.fn(), consumeAckMock: vi.fn() };
});

vi.mock(
  "@/components/privacy/privacy-helpers/decideIfDataCanCrossBoundary",
  () => {
    return { decideIfDataCanCrossBoundary: decideMock };
  },
);

vi.mock("@/components/privacy/privacy-helpers/PendingAcks", () => {
  return { PendingAcks: { consumeAckForText: consumeAckMock } };
});

describe("DictionarySuggestions.getModelFromRuntimeState", () => {
  it.each([
    [
      {
        navigatorOnLine: true,
        isOfflineModeOn: true,
        isBundleDownloaded: true,
      },
      "on_device",
    ],
    [
      {
        navigatorOnLine: false,
        isOfflineModeOn: false,
        isBundleDownloaded: true,
      },
      "on_device",
    ],
    [
      {
        navigatorOnLine: false,
        isOfflineModeOn: false,
        isBundleDownloaded: false,
      },
      "unavailable",
    ],
    [
      {
        navigatorOnLine: true,
        isOfflineModeOn: false,
        isBundleDownloaded: false,
      },
      "online",
    ],
  ] as const)("runs suggestions %j on %s", (state, model) => {
    expect(DictionarySuggestions.getModelFromRuntimeState(state)).toBe(model);
  });
});

describe("DictionarySuggestions.requestReply", () => {
  it("asks the offline model, constrained to the labels JSON schema", async () => {
    const completeOnDevice = vi
      .fn()
      .mockResolvedValue({ text: '{"labels":[]}' });
    const post = vi.fn();
    const reply = await DictionarySuggestions.requestReply({
      model: "on_device",
      workspaceId: "workspace-id",
      request: SAMPLE_LABELS_REQUEST,
      post,
      completeOnDevice,
    });
    expect(reply).toBe('{"labels":[]}');
    expect(post).not.toHaveBeenCalled();
    expect(completeOnDevice).toHaveBeenCalledWith(
      expect.objectContaining({
        modelId: LocalChatModel.OFFLINE_BUNDLE.answer,
        jsonSchema: expect.objectContaining({
          required: ["labels", "description"],
        }),
      }),
    );
  });

  it("gives the offline model a labels budget that grows with the codes", async () => {
    const completeOnDevice = vi
      .fn()
      .mockResolvedValue({ text: '{"labels":[]}' });
    const codes = Array.from({ length: 50 }, (_item, index) => {
      return String(index);
    });
    await DictionarySuggestions.requestReply({
      model: "on_device",
      workspaceId: "workspace-id",
      request: {
        ...SAMPLE_LABELS_REQUEST,
        column: { ...SAMPLE_LABELS_REQUEST.column, values: codes },
      },
      post: vi.fn(),
      completeOnDevice,
    });
    expect(completeOnDevice).toHaveBeenCalledWith(
      expect.objectContaining({
        maxTokens: getDictionarySuggestionsMaxTokens({
          ...SAMPLE_LABELS_REQUEST,
          column: { ...SAMPLE_LABELS_REQUEST.column, values: codes },
        }),
      }),
    );
  });

  it("posts to the suggestions route online", async () => {
    const post = vi.fn().mockResolvedValue({ reply: '{"matches":[]}' });
    const reply = await DictionarySuggestions.requestReply({
      model: "online",
      ackToken: "ack-1",
      workspaceId: "workspace-id",
      request: SAMPLE_LABELS_REQUEST,
      post,
      completeOnDevice: vi.fn(),
    });
    expect(reply).toBe('{"matches":[]}');
    expect(post).toHaveBeenCalledWith({
      route: "chat/:workspaceId/dictionary-suggestions/:promptId",
      pathParams: {
        workspaceId: "workspace-id",
        promptId: "dictionary-suggestions-v2",
      },
      body: { request: SAMPLE_LABELS_REQUEST, ackToken: "ack-1" },
    });
  });
});

describe("DictionarySuggestions.approveRequest", () => {
  const WORKSPACE_ID = uuid<Workspace.Id>();
  const TEXT = stringifyDictionarySuggestionsRequest(SAMPLE_LABELS_REQUEST);

  beforeEach(() => {
    decideMock.mockReset();
    consumeAckMock.mockReset();
  });

  it("always asks on the first send and returns the consent's ack token", async () => {
    decideMock.mockResolvedValue({
      approved: true,
      payload: { text: TEXT, ackToken: "ack-1" },
    });
    consumeAckMock.mockResolvedValue("ack-1");
    const approval = await DictionarySuggestions.approveRequest({
      request: SAMPLE_LABELS_REQUEST,
      workspaceId: WORKSPACE_ID,
      userId: "user-id",
      isConsentConfirmed: false,
    });
    expect(approval).toEqual({ type: "approved", ackToken: "ack-1" });
    expect(decideMock).toHaveBeenCalledWith({
      text: TEXT,
      values: ["1"],
      sourceColumn: "GENDER",
      context: "dictionary_suggestions",
      workspaceId: WORKSPACE_ID,
      userId: "user-id",
      explicitConsentRequired: true,
    });
    expect(consumeAckMock).toHaveBeenCalledWith({
      workspaceId: WORKSPACE_ID,
      userId: "user-id",
      text: TEXT,
      ackToken: "ack-1",
    });
  });

  it("only asks again when something looks personal once the user agreed", async () => {
    decideMock.mockResolvedValue({
      approved: true,
      payload: { text: TEXT, ackToken: "ack-2" },
    });
    consumeAckMock.mockResolvedValue("ack-2");
    await DictionarySuggestions.approveRequest({
      request: SAMPLE_LABELS_REQUEST,
      workspaceId: WORKSPACE_ID,
      userId: "user-id",
      isConsentConfirmed: true,
    });
    expect(decideMock).toHaveBeenCalledWith(
      expect.objectContaining({ explicitConsentRequired: false }),
    );
  });

  it("tells a rewritten request from a decline and drops its ack", async () => {
    const rewritten = `${TEXT} `;
    decideMock.mockResolvedValue({
      approved: true,
      payload: { text: rewritten, ackToken: "ack-for-rewrite" },
    });
    consumeAckMock.mockResolvedValue("ack-for-rewrite");
    const approval = await DictionarySuggestions.approveRequest({
      request: SAMPLE_LABELS_REQUEST,
      workspaceId: WORKSPACE_ID,
      userId: "user-id",
      isConsentConfirmed: false,
    });
    expect(approval).toEqual({ type: "edited" });
    expect(consumeAckMock).toHaveBeenCalledWith({
      workspaceId: WORKSPACE_ID,
      userId: "user-id",
      text: rewritten,
      ackToken: "ack-for-rewrite",
    });
  });

  it("says declined when the user declines", async () => {
    decideMock.mockResolvedValue({ approved: false, reason: "cancelled" });
    const approval = await DictionarySuggestions.approveRequest({
      request: SAMPLE_LABELS_REQUEST,
      workspaceId: WORKSPACE_ID,
      userId: "user-id",
      isConsentConfirmed: false,
    });
    expect(approval).toEqual({ type: "declined" });
    expect(consumeAckMock).not.toHaveBeenCalled();
  });

  it("tells an approval that left no ack token from a decline", async () => {
    decideMock.mockResolvedValue({
      approved: true,
      payload: { text: TEXT, ackToken: "ack-3" },
    });
    consumeAckMock.mockResolvedValue(undefined);
    const approval = await DictionarySuggestions.approveRequest({
      request: SAMPLE_LABELS_REQUEST,
      workspaceId: WORKSPACE_ID,
      userId: "user-id",
      isConsentConfirmed: false,
    });
    expect(approval).toEqual({ type: "ack_missing" });
  });
});
