import { SyncBindError } from "@avandar/sync";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import {
  wrapper,
  storeDraft,
  readDraftText,
  getEditor,
  typeInBox,
  deleteFirstCharacter,
  waitUntilDraftIs,
  spyOnInsert,
  spyOnFeedRefresh,
  postAndSettle,
  COMPOSER,
  OTHER_CASE_COMPOSER,
  DELETED_COMMENT,
  REFUSAL,
} from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/__tests__/CaseActivityComposer.fixtures";
import { CaseActivityComposer } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityComposer";
import { buildCaseActivityFeedQueryKey } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/useCaseActivityFeed";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";

const NOT_POSTED_MESSAGE =
  "Your update was not posted. It is still in the box, so you can try again.";
const UNCONFIRMED_MESSAGE =
  "We could not confirm that your update was posted. It is still in the box. Check your internet connection, then post it again. If you do not change it, it is posted only once.";

const { isOnline, signedInUser } = vi.hoisted(() => {
  return {
    isOnline: { value: true },
    signedInUser: { id: "u1" as string | undefined },
  };
});

vi.mock("@/lib/hooks/browser/useIsOnline/useIsOnline", () => {
  return {
    useIsOnline: () => {
      return isOnline.value;
    },
  };
});

vi.mock("@/hooks/users/useCurrentUser", () => {
  return {
    useCurrentUser: () => {
      return signedInUser.id === undefined
        ? undefined
        : { id: signedInUser.id };
    },
  };
});

// A Mantine toast leaves a timer that can outlive this file.
vi.mock("@/utils/notifications/notify", () => {
  return { notifyError: vi.fn() };
});

afterEach(() => {
  isOnline.value = true;
  signedInUser.id = "u1";
  vi.restoreAllMocks();
  vi.mocked(notifyError).mockClear();
  window.localStorage.clear();
});

describe("CaseActivityComposer when an update is posted again", () => {
  it("sends the same IDs and values after a lost answer and a reload", async () => {
    const insert = spyOnInsert().mockRejectedValue(new Error("lost answer"));
    const { unmount } = render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");
    const firstAttempt = await postAndSettle(insert);
    unmount();

    render(COMPOSER, { wrapper: wrapper });
    expect(screen.getByRole("textbox")).toHaveTextContent("Called the clinic");

    expect(await postAndSettle(insert)).toEqual(firstAttempt);
    expect(firstAttempt.intention).toEqual({
      operationId: expect.any(String),
      recordId: expect.any(String),
    });
  });

  it("keeps the intention when a typed letter is removed again", async () => {
    const insert = spyOnInsert().mockRejectedValue(new Error("lost answer"));
    render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");
    const firstAttempt = await postAndSettle(insert);
    typeInBox("x");
    await waitUntilDraftIs("xCalled the clinic");
    deleteFirstCharacter();
    await waitUntilDraftIs("Called the clinic");

    expect(await postAndSettle(insert)).toEqual(firstAttempt);
  });

  it("posts once when the box is emptied and the deletion is undone", async () => {
    const insert = spyOnInsert().mockRejectedValueOnce(
      new Error("lost answer"),
    );
    storeDraft({ userId: "u1", text: "Called the clinic" });
    render(COMPOSER, { wrapper: wrapper });
    const firstAttempt = await postAndSettle(insert);
    act(() => {
      getEditor().chain().selectAll().deleteSelection().run();
    });
    await waitFor(() => {
      expect(readDraftText("u1") ?? "").toBe("");
    });
    act(() => {
      getEditor().commands.undo();
    });
    expect(screen.getByRole("textbox")).toHaveTextContent("Called the clinic");

    insert.mockResolvedValue({} as Comment.T);
    expect(await postAndSettle(insert)).toEqual(firstAttempt);
    expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    expect(readDraftText("u1")).toBeUndefined();
  });

  it("gives the same words a new intention when the box was emptied and opened again", async () => {
    const insert = spyOnInsert().mockRejectedValue(new Error("lost answer"));
    storeDraft({ userId: "u1", text: "Called the clinic" });
    const { unmount } = render(COMPOSER, { wrapper: wrapper });
    const firstAttempt = await postAndSettle(insert);
    act(() => {
      getEditor().chain().selectAll().deleteSelection().run();
    });
    unmount();

    render(COMPOSER, { wrapper: wrapper });
    expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
    typeInBox("Called the clinic");
    const secondAttempt = await postAndSettle(insert);
    expect(secondAttempt.data).toEqual(firstAttempt.data);
    expect(secondAttempt.intention!.recordId).not.toBe(
      firstAttempt.intention!.recordId,
    );
  });

  it.each([
    { what: "a divider line", content: { type: "horizontalRule" } },
    { what: "spaces", content: { type: "text", text: "   " } },
    { what: "a line break", content: { type: "hardBreak" } },
  ])(
    "posts an update of only $what once after a lost answer and a reload",
    async ({ content }) => {
      const insert = spyOnInsert().mockRejectedValueOnce(
        new Error("lost answer"),
      );
      const { unmount } = render(COMPOSER, { wrapper: wrapper });
      act(() => {
        getEditor().commands.insertContentAt(1, content);
      });
      const firstAttempt = await postAndSettle(insert);
      unmount();

      insert.mockResolvedValue({} as Comment.T);
      render(COMPOSER, { wrapper: wrapper });
      expect(await postAndSettle(insert)).toEqual(firstAttempt);
      expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
      expect(readDraftText("u1")).toBeUndefined();
    },
  );

  it.each([
    {
      reason: "deleted",
      answerRepeat: async () => {
        return DELETED_COMMENT;
      },
    },
    {
      reason: "refused",
      answerRepeat: () => {
        return Promise.reject(REFUSAL);
      },
    },
  ])(
    "posts one new comment when the one that an earlier send stored was $reason",
    async ({ answerRepeat }) => {
      const insert = spyOnInsert().mockRejectedValueOnce(
        new Error("lost answer"),
      );
      const { unmount } = render(COMPOSER, { wrapper: wrapper });
      typeInBox("Called the clinic");
      const firstAttempt = await postAndSettle(insert);
      unmount();
      vi.mocked(notifyError).mockClear();
      const logError = vi.spyOn(Logger, "error");
      insert
        .mockImplementationOnce(answerRepeat)
        .mockResolvedValue({} as Comment.T);
      render(COMPOSER, { wrapper: wrapper });
      fireEvent.click(screen.getByRole("button", { name: "Post" }));
      await waitFor(() => {
        expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
      });

      expect(insert).toHaveBeenCalledTimes(3);
      const [, repeated, newAttempt] = insert.mock.calls;
      expect(repeated![0]).toEqual(firstAttempt);
      expect(newAttempt![0].data).toEqual(firstAttempt.data);
      expect(newAttempt![0].intention!.recordId).not.toBe(
        firstAttempt.intention!.recordId,
      );
      expect(newAttempt![0].intention!.operationId).not.toBe(
        firstAttempt.intention!.operationId,
      );
      expect(readDraftText("u1")).toBeUndefined();
      expect(notifyError).not.toHaveBeenCalled();
      expect(logError).not.toHaveBeenCalled();
    },
  );

  it("tells the member once when the new comment is refused too, and keeps the text", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const logError = vi.spyOn(Logger, "error");
    const insert = spyOnInsert().mockRejectedValue(REFUSAL);
    render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    await waitFor(() => {
      expect(notifyError).toHaveBeenCalledExactlyOnceWith(NOT_POSTED_MESSAGE);
    });
    expect(insert).toHaveBeenCalledTimes(2);
    expect(logError).toHaveBeenCalledExactlyOnceWith(
      REFUSAL,
      expect.anything(),
    );
    expect(screen.getByRole("textbox")).toHaveTextContent("Called the clinic");
    expect(readDraftText("u1")).toBe("Called the clinic");
  });

  it("posts one comment when access comes back after both sends were refused", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const refusedOperationIds = new Set<string>();
    const postedOperationIds: string[] = [];
    let hasAccess = false;
    spyOnInsert().mockImplementation(async ({ intention }) => {
      const { operationId } = intention!;
      // The server repeats its refusal for an operation that it refused.
      if (!hasAccess || refusedOperationIds.has(operationId)) {
        refusedOperationIds.add(operationId);
        throw REFUSAL;
      }
      postedOperationIds.push(operationId);
      return {} as Comment.T;
    });
    render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(notifyError).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("button", { name: "Post" })).toBeEnabled();
    });

    hasAccess = true;
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    });
    expect(postedOperationIds).toHaveLength(1);
    expect(notifyError).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      what: "the connection dropped",
      error: new TypeError("Failed to fetch"),
      message: UNCONFIRMED_MESSAGE,
    },
    {
      what: "the answer did not hold the comment",
      error: new SyncBindError({
        code: "host_protocol_error",
        message: "No record",
      }),
      message: UNCONFIRMED_MESSAGE,
    },
    {
      what: "the database cancelled the save",
      error: Object.assign(new Error("Cancelled"), { code: "40001" }),
      message: NOT_POSTED_MESSAGE,
    },
    {
      what: "the same IDs were used for another text",
      error: new SyncBindError({ code: "invalid_input", message: "Reused" }),
      message: NOT_POSTED_MESSAGE,
    },
  ])(
    "says only what is known about the update when $what",
    async ({ error, message }) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const insert = spyOnInsert().mockRejectedValue(error);
      render(COMPOSER, { wrapper: wrapper });
      typeInBox("Called the clinic");
      await postAndSettle(insert);

      await waitFor(() => {
        expect(notifyError).toHaveBeenCalledExactlyOnceWith(message);
      });
      expect(screen.getByRole("textbox")).toHaveTextContent(
        "Called the clinic",
      );
    },
  );

  it("keeps the text and its new intention when the new comment gets no answer either", async () => {
    const insert = spyOnInsert()
      .mockResolvedValueOnce(DELETED_COMMENT)
      .mockRejectedValue(new Error("lost answer"));
    render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(notifyError).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("button", { name: "Post" })).toBeEnabled();
    });
    expect(screen.getByRole("textbox")).toHaveTextContent("Called the clinic");

    expect(await postAndSettle(insert)).toEqual(insert.mock.calls[1]![0]);
  });

  it("posts to the case where the update was written when the case changes at once", async () => {
    const insert = spyOnInsert().mockResolvedValue({} as Comment.T);
    const { rerender } = render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    rerender(OTHER_CASE_COMPOSER);

    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(1);
    });
    expect(insert.mock.calls[0]![0].data).toMatchObject({
      workspaceId: "w1",
      individualId: "i1",
    });
  });

  it("refreshes the feed of the case that was posted to when the case changes meanwhile", async () => {
    const post = Promise.withResolvers<Comment.T>();
    const insert = spyOnInsert().mockReturnValue(post.promise);
    const refreshFeed = spyOnFeedRefresh();
    const { rerender } = render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(1);
    });
    rerender(OTHER_CASE_COMPOSER);
    await act(async () => {
      post.resolve({} as Comment.T);
    });

    await waitFor(() => {
      expect(refreshFeed).toHaveBeenCalledTimes(1);
    });
    expect(refreshFeed).toHaveBeenCalledWith({
      queryKey: buildCaseActivityFeedQueryKey("i1" as Individual.Id),
    });
  });

  it("gives changed text a new intention", async () => {
    const insert = spyOnInsert().mockRejectedValue(new Error("lost answer"));
    render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");
    const firstAttempt = await postAndSettle(insert);
    typeInBox("Twice: ");

    const secondAttempt = await postAndSettle(insert);
    expect(secondAttempt.data.bodyText).toBe("Twice: Called the clinic");
    expect(secondAttempt.intention!.recordId).not.toBe(
      firstAttempt.intention!.recordId,
    );
    expect(secondAttempt.intention!.operationId).not.toBe(
      firstAttempt.intention!.operationId,
    );
  });

  it("gives the same words a new intention after a success", async () => {
    const insert = spyOnInsert().mockResolvedValue({} as Comment.T);
    render(COMPOSER, { wrapper: wrapper });
    typeInBox("No answer");
    const firstAttempt = await postAndSettle(insert);
    typeInBox("No answer");

    const secondAttempt = await postAndSettle(insert);
    expect(secondAttempt.data).toEqual(firstAttempt.data);
    expect(secondAttempt.intention).not.toEqual(firstAttempt.intention);
  });

  it("sends the first plain text again when a mentioned person was renamed", async () => {
    const userId = "11111111-1111-4111-8111-111111111111";
    const renderWithMemberName = (displayName: string) => {
      return render(
        <CaseActivityComposer
          workspaceId={"w1" as Workspace.Id}
          individualId={"i1" as Individual.Id}
          mentionCandidates={[
            { userId, displayName, email: "priya@example.org" },
          ]}
        />,
        { wrapper: wrapper },
      );
    };
    const insert = spyOnInsert().mockRejectedValue(new Error("lost answer"));
    const { unmount } = renderWithMemberName("Priya Natarajan");
    act(() => {
      getEditor().commands.insertContentAt(1, [
        { type: "text", text: "Ask " },
        { type: "userMention", attrs: { id: userId } },
      ]);
    });
    const firstAttempt = await postAndSettle(insert);
    expect(firstAttempt.data.bodyText).toBe("Ask @Priya Natarajan");
    unmount();

    renderWithMemberName("Priya Shah");
    expect(await postAndSettle(insert)).toEqual(firstAttempt);
  });

  it("posts when this device refuses to store the draft", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });
    const insert = spyOnInsert().mockResolvedValue({} as Comment.T);
    render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");

    const attempt = await postAndSettle(insert);
    expect(attempt.data.bodyText).toBe("Called the clinic");
    expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
  });
});
