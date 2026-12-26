import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DictionarySuggestionsRequest } from "$/agent/dictionarySuggestions/dictionarySuggestionsPrompt.ts";

const {
  sendOpenRouterRequestMock,
  assertMeetsMinAppRoleMock,
  verifyAckTokenMock,
} = vi.hoisted(() => {
  return {
    sendOpenRouterRequestMock: vi.fn(),
    assertMeetsMinAppRoleMock: vi.fn(),
    verifyAckTokenMock: vi.fn(),
  };
});

vi.mock("@sbfn/_shared/MiniServer/MiniServer.ts", () => {
  return {
    POST: () => {
      const handler = {
        action: (action: unknown) => {
          return { state: { action } };
        },
        bodySchema: () => {
          return handler;
        },
      };
      return handler;
    },
  };
});

vi.mock(
  "@sbfn/chat/PostChatMessages/openRouter/sendOpenRouterRequest.ts",
  () => {
    return { sendOpenRouterRequest: sendOpenRouterRequestMock };
  },
);

vi.mock("@sbfn/_shared/assertMeetsMinAppRole.ts", () => {
  return { assertMeetsMinAppRole: assertMeetsMinAppRoleMock };
});

vi.mock("@sbfn/_shared/privacy/verifyAckToken.ts", () => {
  return { verifyAckToken: verifyAckTokenMock };
});

vi.stubGlobal("Deno", {
  env: {
    get: () => {
      return "test-openrouter-key";
    },
  },
});

const { PostDictionarySuggestions } =
  await import("@sbfn/chat/PostDictionarySuggestions/PostDictionarySuggestions.ts");
const {
  getDictionarySuggestionsJsonSchema,
  stringifyDictionarySuggestionsRequest,
} =
  await import("$/agent/dictionarySuggestions/dictionarySuggestionsPrompt.ts");
const { OpenRouterApiError } =
  await import("@sbfn/chat/PostChatMessages/openRouter/OpenRouterApiError.ts");
const { hashTextPayload } =
  await import("$/utils/privacy/sessionSecretUtils.ts");

const REQUEST: DictionarySuggestionsRequest = {
  task: "labels",
  locale: "en",
  column: {
    name: "GENDER",
    otherNames: [],
    kind: "categorical",
    values: ["1", "2"],
  },
};

async function _callRoute({
  promptId,
  request = REQUEST,
}: {
  promptId: string;
  request?: unknown;
}): Promise<unknown> {
  return await PostDictionarySuggestions.state.action({
    body: { request, ackToken: "ack-token" },
    pathParams: { workspaceId: "workspace-id", promptId },
    supabaseClient: {},
    user: { id: "user-id" },
  } as never);
}

describe("PostDictionarySuggestions", () => {
  beforeEach(() => {
    sendOpenRouterRequestMock.mockReset();
    assertMeetsMinAppRoleMock.mockReset();
    sendOpenRouterRequestMock.mockResolvedValue({ text: '{"labels":[]}' });
    assertMeetsMinAppRoleMock.mockResolvedValue(undefined);
    verifyAckTokenMock.mockReset();
    verifyAckTokenMock.mockResolvedValue({ valid: true });
  });

  it("returns the model's reply to a Data Sources editor", async () => {
    await expect(
      _callRoute({ promptId: "dictionary-suggestions-v1" }),
    ).resolves.toEqual({
      reply: '{"labels":[]}',
    });
    expect(assertMeetsMinAppRoleMock).toHaveBeenCalledWith(
      expect.objectContaining({ app: "data_sources", minRole: "editor" }),
    );
  });

  it("checks the consent covers exactly the request it got", async () => {
    await _callRoute({ promptId: "dictionary-suggestions-v1" });
    expect(verifyAckTokenMock).toHaveBeenCalledWith({
      token: "ack-token",
      expectedWorkspaceId: "workspace-id",
      expectedUserId: "user-id",
      expectedPayloadHash: await hashTextPayload(
        stringifyDictionarySuggestionsRequest(REQUEST),
      ),
    });
  });

  it("refuses a request the user did not consent to, before calling the model", async () => {
    verifyAckTokenMock.mockResolvedValue({
      valid: false,
      reason: "payload_hash_mismatch",
    });
    await expect(
      _callRoute({ promptId: "dictionary-suggestions-v1" }),
    ).rejects.toMatchObject({
      httpCode: 400,
    });
    expect(sendOpenRouterRequestMock).not.toHaveBeenCalled();
  });

  describe("describe requests", () => {
    const DESCRIBE_REQUEST: DictionarySuggestionsRequest = {
      task: "describe",
      locale: "en",
      column: {
        name: "clinic_notes",
        otherNames: [],
        kind: "text",
        values: [],
      },
      datasetNames: ["Kings"],
      description: "Free text from intake",
    };

    it("answers a description request under v2, holding the model to the description schema", async () => {
      sendOpenRouterRequestMock.mockResolvedValue({
        text: '{"description":"Nurse notes."}',
      });
      await expect(
        _callRoute({
          promptId: "dictionary-suggestions-v2",
          request: DESCRIBE_REQUEST,
        }),
      ).resolves.toEqual({ reply: '{"description":"Nurse notes."}' });
      expect(sendOpenRouterRequestMock).toHaveBeenCalledWith(
        expect.objectContaining({
          requestBody: expect.objectContaining({
            response_format: expect.objectContaining({
              json_schema: expect.objectContaining({
                name: "dictionary_describe",
                schema: getDictionarySuggestionsJsonSchema("describe"),
              }),
            }),
          }),
        }),
      );
    });

    it("refuses a description request under the frozen v1 prompt before calling the model", async () => {
      await expect(
        _callRoute({
          promptId: "dictionary-suggestions-v1",
          request: DESCRIBE_REQUEST,
        }),
      ).rejects.toMatchObject({ httpCode: 400 });
      expect(sendOpenRouterRequestMock).not.toHaveBeenCalled();
      expect(verifyAckTokenMock).not.toHaveBeenCalled();
    });
  });

  it("refuses an unknown prompt version before calling the model", async () => {
    await expect(
      _callRoute({ promptId: "dictionary-suggestions-v0" }),
    ).rejects.toMatchObject({
      httpCode: 400,
    });
    expect(sendOpenRouterRequestMock).not.toHaveBeenCalled();
  });

  it("refuses someone who cannot edit Data Sources before calling the model", async () => {
    assertMeetsMinAppRoleMock.mockRejectedValue(
      Object.assign(new Error("Forbidden"), { httpCode: 403 }),
    );
    await expect(
      _callRoute({ promptId: "dictionary-suggestions-v1" }),
    ).rejects.toMatchObject({
      httpCode: 403,
    });
    expect(sendOpenRouterRequestMock).not.toHaveBeenCalled();
  });

  it("asks the model for a reply in the task's JSON schema", async () => {
    await _callRoute({ promptId: "dictionary-suggestions-v1" });
    expect(sendOpenRouterRequestMock).toHaveBeenCalledWith(
      expect.objectContaining({
        requestBody: expect.objectContaining({
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "dictionary_labels",
              schema: getDictionarySuggestionsJsonSchema("labels"),
              strict: true,
            },
          },
        }),
      }),
    );
  });

  it("refuses an invalid request with a 400 before calling the model", async () => {
    const request = { ...REQUEST, column: { ...REQUEST.column, kind: "text" } };
    await expect(
      _callRoute({ promptId: "dictionary-suggestions-v1", request }),
    ).rejects.toMatchObject({
      httpCode: 400,
      message: expect.stringMatching(/^INVALID_SUGGESTIONS_REQUEST: /),
    });
    expect(verifyAckTokenMock).not.toHaveBeenCalled();
    expect(sendOpenRouterRequestMock).not.toHaveBeenCalled();
  });

  it("refuses a request too long to consent to with a 413", async () => {
    const otherNames = Array.from({ length: 50 }, (_item, index) => {
      return `a_long_other_column_label_number_${index}`;
    });
    const columns = Array.from({ length: 100 }, (_item, index) => {
      return { ...REQUEST.column, name: `column_${index}`, otherNames };
    });
    await expect(
      _callRoute({
        promptId: "dictionary-suggestions-v1",
        request: {
          task: "matches",
          locale: "en",
          columns,
        },
      }),
    ).rejects.toMatchObject({
      httpCode: 413,
      message: expect.stringMatching(/^SUGGESTIONS_REQUEST_TOO_LARGE: /),
    });
    expect(sendOpenRouterRequestMock).not.toHaveBeenCalled();
  });

  it("answers a provider failure with its status only, never its error text", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    sendOpenRouterRequestMock.mockRejectedValue(
      new OpenRouterApiError(429, "bad request echoing the code 1 of GENDER"),
    );
    const failure = await _callRoute({
      promptId: "dictionary-suggestions-v1",
    }).catch((error: unknown) => {
      return error;
    });
    expect(failure).toMatchObject({
      httpCode: 502,
      message: expect.stringContaining("429"),
    });
    expect(String((failure as Error).message)).not.toContain("GENDER");
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain("GENDER");
    expect(JSON.stringify(errorSpy.mock.calls)).toContain("429");
    errorSpy.mockRestore();
  });
});
