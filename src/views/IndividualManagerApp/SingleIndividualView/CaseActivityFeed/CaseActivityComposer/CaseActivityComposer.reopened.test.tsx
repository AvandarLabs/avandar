import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@/test-utils";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import { CaseActivityComposer } from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityComposer";
import {
  wrapper,
  readDraftText,
  getEditor,
  typeInBox,
  waitUntilDraftIs,
  spyOnInsert,
  spyOnFeedRefresh,
  postAndSettle,
  COMPOSER,
  DELETED_COMMENT,
  REFUSAL,
} from "@/views/IndividualManagerApp/SingleIndividualView/CaseActivityFeed/CaseActivityComposer/CaseActivityComposerHarness";
import type { Comment } from "$/models/comments/Comment/Comment";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { CommentClient } from "@/clients/comments/CommentClient";
import type { QueryClient } from "@tanstack/react-query";
import type { MockInstance } from "vitest";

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

describe("CaseActivityComposer when its box is opened again during a post", () => {
  let insert: MockInstance<typeof CommentClient.insert>;
  let refreshFeed: MockInstance<QueryClient["invalidateQueries"]>;
  let post: PromiseWithResolvers<Comment.T>;

  /** Posts an update, leaves before the answer, and comes back. */
  async function _postLeaveAndReturn(): Promise<void> {
    post = Promise.withResolvers<Comment.T>();
    insert = spyOnInsert().mockReturnValue(post.promise);
    refreshFeed = spyOnFeedRefresh();
    const { unmount } = render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(1);
    });
    unmount();
    render(COMPOSER, { wrapper: wrapper });
    expect(screen.getByRole("textbox")).toHaveTextContent("Called the clinic");
  }

  /** Answers the first send, and waits until the answer was handled. */
  async function _answer(comment: Comment.T): Promise<void> {
    const refreshCount = refreshFeed.mock.calls.length;
    await act(async () => {
      post.resolve(comment);
    });
    await waitFor(() => {
      expect(refreshFeed.mock.calls.length).toBeGreaterThan(refreshCount);
    });
  }

  function _succeed(): Promise<void> {
    return _answer({} as Comment.T);
  }

  it("inserts once and empties the box that came back", async () => {
    await _postLeaveAndReturn();
    await _succeed();
    fireEvent.click(screen.getByRole("button", { name: "Post" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Post" })).toBeDisabled();
    });
    expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(readDraftText("u1")).toBeUndefined();
  });

  it("sends the same IDs when the box that came back is posted first", async () => {
    await _postLeaveAndReturn();
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(2);
    });
    await _succeed();

    expect(insert.mock.calls[0]?.[0].intention).toBeDefined();
    expect(insert.mock.calls[1]).toEqual(insert.mock.calls[0]);
    await waitFor(() => {
      expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    });
  });

  it("keeps newly typed text and gives it a new intention", async () => {
    await _postLeaveAndReturn();
    typeInBox("New: ");
    await waitUntilDraftIs("New: Called the clinic");
    await _succeed();

    expect(screen.getByRole("textbox")).toHaveTextContent(
      "New: Called the clinic",
    );
    expect(readDraftText("u1")).toBe("New: Called the clinic");
    // Typing back to the text that was posted starts another comment.
    act(() => {
      getEditor().commands.deleteRange({ from: 1, to: 6 });
    });
    insert.mockResolvedValue({} as Comment.T);
    const nextAttempt = await postAndSettle(insert);
    expect(nextAttempt.data).toEqual(insert.mock.calls[0]![0].data);
    expect(nextAttempt.intention).not.toEqual(
      insert.mock.calls[0]![0].intention,
    );
  });

  it("keeps the text when the post fails", async () => {
    await _postLeaveAndReturn();
    await act(async () => {
      post.reject(new Error("offline"));
    });

    await waitFor(() => {
      expect(notifyError).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByRole("textbox")).toHaveTextContent("Called the clinic");
    expect(readDraftText("u1")).toBe("Called the clinic");
  });

  it("empties the box whose send fails when the closed box posted the update", async () => {
    vi.spyOn(Logger, "error").mockImplementation(() => {});
    await _postLeaveAndReturn();
    const secondSend = Promise.withResolvers<Comment.T>();
    insert.mockReturnValue(secondSend.promise);
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(2);
    });
    await _succeed();
    await act(async () => {
      secondSend.reject(new Error("lost answer"));
    });

    await waitFor(() => {
      expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    });
    expect(notifyError).not.toHaveBeenCalled();
  });

  it("posts nothing new when the update was posted and deleted before the first answer", async () => {
    await _postLeaveAndReturn();
    insert.mockResolvedValue({} as Comment.T);
    await postAndSettle(insert);
    await _answer(DELETED_COMMENT);

    expect(insert).toHaveBeenCalledTimes(2);
  });

  it("keeps newer text when the closed box posts again because its comment was deleted", async () => {
    await _postLeaveAndReturn();
    typeInBox("New: ");
    await waitUntilDraftIs("New: Called the clinic");
    insert.mockResolvedValue({} as Comment.T);
    await _answer(DELETED_COMMENT);
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(2);
      expect(refreshFeed).toHaveBeenCalledTimes(2);
    });

    expect(insert.mock.calls[1]![0].data.bodyText).toBe("Called the clinic");
    expect(screen.getByRole("textbox")).toHaveTextContent(
      "New: Called the clinic",
    );
    expect(readDraftText("u1")).toBe("New: Called the clinic");
  });

  it("posts nothing more when a box finds the comment deleted after the other posted it again", async () => {
    await _postLeaveAndReturn();
    const secondSend = Promise.withResolvers<Comment.T>();
    insert.mockReturnValueOnce(secondSend.promise);
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(2);
    });
    insert.mockResolvedValue({} as Comment.T);
    await _answer(DELETED_COMMENT);
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(3);
      expect(readDraftText("u1")).toBeUndefined();
    });
    await act(async () => {
      secondSend.resolve(DELETED_COMMENT);
    });

    // The box keeps its text until its own send is over.
    await waitFor(() => {
      expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    });
    expect(insert).toHaveBeenCalledTimes(3);
    expect(notifyError).not.toHaveBeenCalled();
  });

  it("posts nothing more when a box finds the comment refused after the other posted it", async () => {
    await _postLeaveAndReturn();
    const secondSend = Promise.withResolvers<Comment.T>();
    insert.mockReturnValueOnce(secondSend.promise);
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(2);
    });
    await _succeed();
    await act(async () => {
      secondSend.reject(REFUSAL);
    });

    await waitFor(() => {
      expect(screen.getByRole("textbox")).toHaveTextContent(/^$/);
    });
    expect(insert).toHaveBeenCalledTimes(2);
    expect(notifyError).not.toHaveBeenCalled();
  });

  it("gives one new intention to both boxes that find the comment deleted", async () => {
    await _postLeaveAndReturn();
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(2);
    });
    insert.mockResolvedValue({} as Comment.T);
    await _answer(DELETED_COMMENT);
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(4);
    });

    const [, second, third, fourth] = insert.mock.calls;
    expect(third![0].intention).not.toEqual(second![0].intention);
    expect(fourth![0]).toEqual(third![0]);
  });

  it("posts nothing more when the other box posted the update again during the feed refresh", async () => {
    await _postLeaveAndReturn();
    const refresh = Promise.withResolvers<void>();
    refreshFeed.mockReturnValueOnce(refresh.promise);
    await _answer(DELETED_COMMENT);
    insert
      .mockResolvedValueOnce(DELETED_COMMENT)
      .mockResolvedValue({} as Comment.T);
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(3);
      expect(readDraftText("u1")).toBeUndefined();
    });
    const refreshCount = refreshFeed.mock.calls.length;
    await act(async () => {
      refresh.resolve();
    });
    expect(insert).toHaveBeenCalledTimes(3);
    expect(refreshFeed).toHaveBeenCalledTimes(refreshCount);
    expect(readDraftText("u1")).toBeUndefined();
  });

  it("keeps the same words written again when the first send is answered late", async () => {
    await _postLeaveAndReturn();
    insert.mockResolvedValue({} as Comment.T);
    await postAndSettle(insert);
    typeInBox("Called the clinic");
    await waitUntilDraftIs("Called the clinic");
    await _succeed();

    expect(screen.getByRole("textbox")).toHaveTextContent("Called the clinic");
    expect(readDraftText("u1")).toBe("Called the clinic");
  });

  it("logs a failed send without a message when the box that came back posted the update", async () => {
    const logError = vi.spyOn(Logger, "error").mockImplementation(() => {});
    await _postLeaveAndReturn();
    insert.mockResolvedValue({} as Comment.T);
    await postAndSettle(insert);
    const lostAnswer = new Error("lost answer");
    await act(async () => {
      post.reject(lostAnswer);
    });

    await waitFor(() => {
      expect(logError).toHaveBeenCalledWith(lostAnswer, expect.anything());
    });
    expect(notifyError).not.toHaveBeenCalled();
  });

  it("keeps the next box's text when the answer comes as the first box closes", async () => {
    post = Promise.withResolvers<Comment.T>();
    insert = spyOnInsert()
      .mockReturnValueOnce(post.promise)
      .mockRejectedValue(new Error("lost answer"));
    const { unmount } = render(COMPOSER, { wrapper: wrapper });
    typeInBox("Called the clinic");
    fireEvent.click(screen.getByRole("button", { name: "Post" }));
    await waitFor(() => {
      expect(insert).toHaveBeenCalledTimes(1);
    });
    unmount();
    await act(async () => {
      post.resolve({} as Comment.T);
    });
    render(COMPOSER, { wrapper: wrapper });
    typeInBox("No answer");
    await postAndSettle(insert);
    // Longer than the delay after which a box stores what it holds.
    await new Promise((resolve) => {
      setTimeout(resolve, 450);
    });

    expect(readDraftText("u1")).toBe("No answer");
  });

  it.each([
    {
      whose: "another person",
      userId: "ben",
      workspaceId: "w1",
      individualId: "i1",
    },
    {
      whose: "another case",
      userId: "u1",
      workspaceId: "w1",
      individualId: "i2",
    },
    {
      whose: "another workspace",
      userId: "u1",
      workspaceId: "w2",
      individualId: "i1",
    },
  ])(
    "leaves the same words in the box of $whose alone",
    async ({ userId, workspaceId, individualId }) => {
      post = Promise.withResolvers<Comment.T>();
      insert = spyOnInsert().mockReturnValue(post.promise);
      refreshFeed = spyOnFeedRefresh();
      const { unmount } = render(COMPOSER, { wrapper: wrapper });
      typeInBox("No answer");
      fireEvent.click(screen.getByRole("button", { name: "Post" }));
      await waitFor(() => {
        expect(insert).toHaveBeenCalledTimes(1);
      });
      unmount();
      signedInUser.id = userId;
      render(
        <CaseActivityComposer
          workspaceId={workspaceId as Workspace.Id}
          individualId={individualId as Individual.Id}
          mentionCandidates={[]}
        />,
        { wrapper: wrapper },
      );
      typeInBox("No answer");
      expect(readDraftText("u1")).toBe("No answer");
      await _succeed();

      // The draft of the box that posted is gone, so its post was handled.
      expect(readDraftText("u1")).toBeUndefined();
      expect(screen.getByRole("textbox")).toHaveTextContent(/^No answer$/);
    },
  );
});
